export type UpstreamNetworkCause = 'timeout' | 'dns' | 'reset' | 'other';

export class InvalidSessionError extends Error {
  readonly sessionPath: string;

  constructor(sessionPath: string, reason: string) {
    super(`Invalid session file at ${sessionPath}: ${reason}`);
    this.name = 'InvalidSessionError';
    this.sessionPath = sessionPath;
  }
}

export class UpstreamHttpError extends Error {
  readonly endpointTemplate: string;
  readonly status: number;
  readonly retryAfterSeconds?: number | undefined;

  constructor(status: number, endpointTemplate: string, message: string, retryAfterSeconds?: number) {
    super(message);
    this.name = 'UpstreamHttpError';
    this.status = status;
    this.endpointTemplate = endpointTemplate;
    if (retryAfterSeconds !== undefined) {
      this.retryAfterSeconds = retryAfterSeconds;
    }
  }
}

export class UpstreamNetworkError extends Error {
  override readonly cause: UpstreamNetworkCause;
  readonly endpointTemplate: string;

  constructor(endpointTemplate: string, cause: UpstreamNetworkCause, message: string) {
    super(message);
    this.name = 'UpstreamNetworkError';
    this.endpointTemplate = endpointTemplate;
    this.cause = cause;
  }
}

export class UpstreamParseError extends Error {
  readonly contentType: string | undefined;
  readonly endpointTemplate: string;

  constructor(endpointTemplate: string, contentType: string | undefined, message: string) {
    super(message);
    this.name = 'UpstreamParseError';
    this.endpointTemplate = endpointTemplate;
    this.contentType = contentType;
  }
}

export class UpstreamBlockedError extends Error {
  readonly endpointTemplate: string;

  constructor(endpointTemplate: string, message: string) {
    super(message);
    this.name = 'UpstreamBlockedError';
    this.endpointTemplate = endpointTemplate;
  }
}

export function endpointTemplateFromUrl(url: URL): string {
  return url.pathname.replaceAll(/\/\d+(?=\/|$)/g, '/:id');
}

export function looksLikeHtmlBody(text: string): boolean {
  const trimmed = text.trimStart().slice(0, 256).toLowerCase();
  return trimmed.startsWith('<!doctype html') || trimmed.startsWith('<html');
}

export function clientErrorMessage(body: string, maxLength = 200): string {
  return body.slice(0, maxLength);
}