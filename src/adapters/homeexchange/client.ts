import * as fs from 'node:fs';
import {
  clientErrorMessage,
  endpointTemplateFromUrl,
  looksLikeHtmlBody,
  InvalidSessionError,
  UpstreamBlockedError,
  UpstreamHttpError,
  UpstreamNetworkError,
  UpstreamParseError,
} from '../../errors';
import { loadOptionalDotEnv } from '../../env';
import { HOMEEXCHANGE_API_ORIGINS } from '../../domain/homeexchange-origins';
import {
  readSessionFile,
  resolveSessionPath,
  subscribeSessionFileUpdates,
  type Session,
} from '../../session';
import { isHomeExchangeApiUrl, isHomeExchangeHostname } from '../../security';
import {
  proactivelyRefreshSessionIfNeeded,
  recoverSessionAfterAuthFailure,
} from './session-recovery';

loadOptionalDotEnv();

export interface HomeExchangeClient {
  bff(endpoint: string, params?: Record<string, string>): Promise<unknown>;
  bffPost(
    endpoint: string,
    body: unknown,
    params?: Record<string, string>,
    headers?: Record<string, string>,
  ): Promise<unknown>;
  bffPatch(endpoint: string, body?: unknown, params?: Record<string, string>): Promise<unknown>;
  bffDel(endpoint: string, params?: Record<string, string>): Promise<unknown>;
  del(endpoint: string, params?: Record<string, string>): Promise<unknown>;
  get(endpoint: string, params?: Record<string, string>): Promise<unknown>;
  post(endpoint: string, body: unknown, params?: Record<string, string>): Promise<unknown>;
}

export class SessionExpiredError extends Error {
  readonly sessionPath: string;

  constructor(sessionPath: string) {
    super(
      `Session expired. Re-run \`npm run login\` to refresh credentials (session file: ${sessionPath}).`,
    );
    this.name = 'SessionExpiredError';
    this.sessionPath = sessionPath;
  }
}

let cachedSession: Session | undefined;
let cachedSessionPath: string | undefined;
let cachedMtimeMs: number | undefined;

function currentSessionPath(): string {
  return resolveSessionPath();
}

function loadSession(): Session {
  const resolved = currentSessionPath();
  let mtimeMs: number | undefined;
  try {
    mtimeMs = fs.statSync(resolved).mtimeMs;
  } catch {
    mtimeMs = undefined;
  }
  if (
    cachedSession !== undefined
    && cachedSessionPath === resolved
    && mtimeMs !== undefined
    && cachedMtimeMs === mtimeMs
  ) {
    return cachedSession;
  }
  const loadedSession = readSessionFile(resolved);
  cachedSessionPath = resolved;
  cachedMtimeMs = mtimeMs;
  cachedSession = loadedSession;
  return loadedSession;
}

/** Clears in-memory session cache (tests and after login). */
export function invalidateSessionCache(): void {
  cachedSession = undefined;
  cachedSessionPath = undefined;
  cachedMtimeMs = undefined;
}

subscribeSessionFileUpdates(invalidateSessionCache);

function session(): Session {
  return loadSession();
}

function cookieHeader(current: Session): string {
  return current.cookies
    .filter((c) => isHomeExchangeHostname(c.domain))
    .map((c) => `${c.name}=${c.value}`)
    .join('; ');
}

function baseHeaders(current: Session): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'Accept-Language': 'en',
    ...(current.token ? { Authorization: current.token } : {}),
    Cookie: cookieHeader(current),
  };
}

function mergeHeaders(base: Record<string, string>, override?: RequestInit['headers']): Record<string, string> {
  if (!override) return base;
  const headers = new Headers(base);
  new Headers(override).forEach((value, name) => headers.set(name, value));
  return Object.fromEntries(headers.entries());
}

function endpointUrl(base: string, endpoint: string, params?: Record<string, string>): URL {
  const url = new URL(`${base}${endpoint}`);
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      url.searchParams.set(key, value);
    }
  }
  return url;
}

function timeoutMs(): number {
  const raw = process.env['HOMEEXCHANGE_TIMEOUT_MS'];
  const parsed = raw === undefined ? 15_000 : Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 15_000;
}

function minIntervalMs(): number {
  const raw = process.env['HOMEEXCHANGE_MIN_INTERVAL_MS'];
  const parsed = raw === undefined ? 0 : Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

let paceQueue: Promise<void> = Promise.resolve();
let nextPaceSlotAt = 0;

async function pace(): Promise<void> {
  const gap = minIntervalMs();
  if (gap <= 0) return;
  const turn = paceQueue.then(async () => {
    const now = Date.now();
    const waitUntil = Math.max(nextPaceSlotAt, now);
    const delay = waitUntil - now;
    if (delay > 0) {
      await new Promise<void>((resolve) => {
        setTimeout(resolve, delay);
      });
    }
    nextPaceSlotAt = Date.now() + gap;
  });
  paceQueue = turn.catch(() => undefined);
  await turn;
}

function parseResponseJson(text: string): unknown {
  return JSON.parse(text);
}

function throwForFailedResponse(
  res: Response,
  template: string,
  text: string,
): never {
  if (res.status === 403 || res.status === 429) {
    const retryAfter = res.headers.get('retry-after');
    const retryAfterSeconds = retryAfter ? Number(retryAfter) : undefined;
    const retryNote =
      retryAfterSeconds !== undefined && Number.isFinite(retryAfterSeconds)
        ? ` Retry after ${retryAfterSeconds} seconds.`
        : '';
    throw new UpstreamBlockedError(
      template,
      `HomeExchange returned ${res.status} for ${template}.${retryNote}`,
    );
  }
  if (res.status >= 500) {
    throw new UpstreamHttpError(
      res.status,
      template,
      `HTTP ${res.status} ${res.statusText} for ${template}.`,
    );
  }
  const detail = clientErrorMessage(text);
  throw new UpstreamHttpError(
    res.status,
    template,
    detail.length > 0
      ? `HTTP ${res.status} ${res.statusText} for ${template}: ${detail}`
      : `HTTP ${res.status} ${res.statusText} for ${template}.`,
  );
}

function networkCauseFromError(error: unknown): 'timeout' | 'dns' | 'reset' | 'other' {
  if (!(error instanceof Error)) return 'other';
  const code = 'code' in error && typeof error.code === 'string' ? error.code : '';
  if (error.name === 'TimeoutError' || code === 'ETIMEDOUT' || code === 'ABORT_ERR') return 'timeout';
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') return 'dns';
  if (code === 'ECONNRESET' || code === 'EPIPE') return 'reset';
  return 'other';
}

async function recoverAfterUnauthorized(
  sessionPath: string,
  allowAuthRecovery: boolean,
): Promise<boolean> {
  if (!allowAuthRecovery) return false;
  return recoverSessionAfterAuthFailure(sessionPath, invalidateSessionCache);
}

async function readResponseText(res: Response, template: string): Promise<string> {
  try {
    return await res.text();
  } catch (error: unknown) {
    const cause = networkCauseFromError(error);
    const label = cause === 'timeout' ? 'timed out' : 'failed';
    throw new UpstreamNetworkError(
      template,
      cause,
      `Request to ${template} ${label} while reading the response body.`,
    );
  }
}

function parseSuccessfulResponse(
  res: Response,
  template: string,
  text: string,
): unknown {
  const contentType = res.headers.get('content-type') ?? undefined;
  if (!text) return {};
  if (looksLikeHtmlBody(text)) {
    throw new UpstreamBlockedError(
      template,
      `Expected JSON from ${template} but received an HTML response (possible bot challenge).`,
    );
  }
  try {
    return parseResponseJson(text);
  } catch {
    throw new UpstreamParseError(template, contentType, `Could not parse JSON from ${template}.`);
  }
}

async function fetchUpstream(
  url: URL,
  init: RequestInit,
  current: Session,
  template: string,
): Promise<Response> {
  const signal = AbortSignal.timeout(timeoutMs());
  try {
    return await fetch(url, {
      ...init,
      signal,
      headers: mergeHeaders(baseHeaders(current), init.headers),
    });
  } catch (error: unknown) {
    if (error instanceof InvalidSessionError) {
      throw error;
    }
    const cause = networkCauseFromError(error);
    const label = cause === 'timeout' ? 'timed out' : 'failed';
    throw new UpstreamNetworkError(template, cause, `Request to ${template} ${label}.`);
  }
}

async function request(url: URL, init: RequestInit = {}, allowAuthRecovery = true): Promise<unknown> {
  if (!isHomeExchangeApiUrl(url)) {
    throw new Error(`Refusing request to untrusted origin: ${url.origin}`);
  }

  await pace();
  const template = endpointTemplateFromUrl(url);
  const sessionPath = currentSessionPath();
  let current = session();
  await proactivelyRefreshSessionIfNeeded(sessionPath, current, invalidateSessionCache).catch(() => undefined);
  current = session();

  const res = await fetchUpstream(url, init, current, template);

  if (res.status === 401) {
    if (await recoverAfterUnauthorized(sessionPath, allowAuthRecovery)) {
      return request(url, init, false);
    }
    throw new SessionExpiredError(sessionPath);
  }

  const text = await readResponseText(res, template);

  if (!res.ok) {
    throwForFailedResponse(res, template, text);
  }

  return parseSuccessfulResponse(res, template, text);
}

export const api: HomeExchangeClient = {
  bff(endpoint: string, params?: Record<string, string>): Promise<unknown> {
    return request(endpointUrl(HOMEEXCHANGE_API_ORIGINS.bff, endpoint, params));
  },

  bffPost(
    endpoint: string,
    body: unknown,
    params?: Record<string, string>,
    headers?: Record<string, string>,
  ): Promise<unknown> {
    return request(endpointUrl(HOMEEXCHANGE_API_ORIGINS.bff, endpoint, params), {
      method: 'POST',
      body: JSON.stringify(body),
      ...(headers ? { headers } : {}),
    });
  },

  bffPatch(endpoint: string, body?: unknown, params?: Record<string, string>): Promise<unknown> {
    const requestInit: RequestInit = { method: 'PATCH' };
    if (body !== undefined) {
      requestInit.body = JSON.stringify(body);
    }
    return request(endpointUrl(HOMEEXCHANGE_API_ORIGINS.bff, endpoint, params), requestInit);
  },

  bffDel(endpoint: string, params?: Record<string, string>): Promise<unknown> {
    return request(endpointUrl(HOMEEXCHANGE_API_ORIGINS.bff, endpoint, params), { method: 'DELETE' });
  },

  get(endpoint: string, params?: Record<string, string>): Promise<unknown> {
    return request(endpointUrl(HOMEEXCHANGE_API_ORIGINS.api, endpoint, params));
  },

  post(endpoint: string, body: unknown, params?: Record<string, string>): Promise<unknown> {
    return request(endpointUrl(HOMEEXCHANGE_API_ORIGINS.api, endpoint, params), {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  del(endpoint: string, params?: Record<string, string>): Promise<unknown> {
    return request(endpointUrl(HOMEEXCHANGE_API_ORIGINS.api, endpoint, params), { method: 'DELETE' });
  },
};