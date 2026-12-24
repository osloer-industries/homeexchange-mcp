import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  api,
  invalidateSessionCache,
  InvalidSessionError,
  SessionExpiredError,
  UpstreamBlockedError,
  UpstreamHttpError,
  UpstreamNetworkError,
  UpstreamParseError,
} from './api';
import { endpointTemplateFromUrl } from './errors';

const { fetchMock } = vi.hoisted(() => ({
  fetchMock: vi.fn<typeof fetch>(),
}));

const mockSession = {
  token: 'Bearer test-token',
  cookies: [
    { name: 'trusted', value: 'yes', domain: '.homeexchange.com' },
    { name: 'untrusted', value: 'no', domain: 'evilhomeexchange.com' },
  ],
  userId: '123',
};

const readSessionFileMock = vi.fn<(sessionPath: string) => typeof mockSession>(() => mockSession);

vi.mock('./session', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./session')>();
  return {
    ...actual,
    resolveSessionPath: () => MOCK_SESSION_PATH,
    readSessionFile: (...args: [string]) => readSessionFileMock(...args),
    subscribeSessionFileUpdates: () => () => undefined,
  };
});

vi.stubGlobal('fetch', fetchMock);

const USERS_ME_PATH = '/v1/users/123';
const MOCK_SESSION_PATH = '/mock/homeexchange/session.json';

function responseStatusText(status: number): string {
  if (status === 500) return 'Internal Server Error';
  if (status === 204) return 'No Content';
  if (status === 404) return 'Not Found';
  if (status === 403) return 'Forbidden';
  if (status === 429) return 'Too Many Requests';
  return 'OK';
}

function response(body: string | null, status = 200, headers?: Record<string, string>): Response {
  return new Response(body, {
    status,
    statusText: responseStatusText(status),
    ...(headers ? { headers } : {}),
  });
}

function isRequestInit(value: unknown): value is RequestInit {
  return typeof value === 'object' && value !== null;
}

function fetchCall(index: number): [URL, RequestInit] {
  const call: unknown = fetchMock.mock.calls[index];
  if (!Array.isArray(call) || !(call[0] instanceof URL) || !isRequestInit(call[1])) {
    throw new Error(`Expected fetch call ${index}`);
  }
  return [call[0], call[1]];
}

describe('endpointTemplateFromUrl', () => {
  it('replaces numeric path segments with :id', () => {
    const url = new URL('https://api.homeexchange.com/v1/homes/1950607/calendar');
    expect(endpointTemplateFromUrl(url)).toBe('/v1/homes/:id/calendar');
    expect(endpointTemplateFromUrl(url)).not.toContain('1950607');
  });
});

describe('api client', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    invalidateSessionCache();
    readSessionFileMock.mockReset();
    readSessionFileMock.mockImplementation(() => mockSession);
    fetchMock.mockReset();
    fetchMock.mockImplementation(() => Promise.resolve(response(JSON.stringify({ ok: true }))));
    delete process.env['HOMEEXCHANGE_MIN_INTERVAL_MS'];
  });

  it('sends authenticated requests only to the API origin', async () => {
    await expect(api.get(USERS_ME_PATH, { include: 'profile' })).resolves.toEqual({ ok: true });

    const [url, init] = fetchCall(0);
    expect(url.toString()).toBe(`https://api.homeexchange.com${USERS_ME_PATH}?include=profile`);
    expect(init.headers).toMatchObject({
      Authorization: 'Bearer test-token',
      Cookie: 'trusted=yes',
    });
  });

  it('supports BFF reads and writes', async () => {
    await api.bff('/v3/conversations/me');
    await api.bffPost('/v3/conversations', { message: 'hello' }, { locale: 'en' }, { 'X-Test': 'yes' });

    expect(fetchCall(0)[0].origin).toBe('https://bff.homeexchange.com');
    expect(fetchCall(1)[1]).toMatchObject({
      method: 'POST',
      body: JSON.stringify({ message: 'hello' }),
      headers: expect.objectContaining({ 'x-test': 'yes' }),
    });
  });

  it('supports BFF PATCH requests with optional bodies and parameters', async () => {
    await api.bffPatch('/exchange/123/pre-approve', { approved: true }, { locale: 'en' });
    await api.bffPatch('/v1/conversations/123/archive');

    const [firstUrl, firstInit] = fetchCall(0);
    expect(firstUrl.toString()).toBe('https://bff.homeexchange.com/exchange/123/pre-approve?locale=en');
    expect(firstInit).toMatchObject({
      method: 'PATCH',
      body: JSON.stringify({ approved: true }),
    });
    expect(fetchCall(1)[1]).toMatchObject({ method: 'PATCH' });
    expect(fetchCall(1)[1]).not.toHaveProperty('body');
  });

  it('supports API writes and deletes', async () => {
    await api.post('/v1/messages', { content: 'hello' });
    await api.del('/v1/messages/123');

    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({ method: 'POST' });
    expect(fetchMock.mock.calls[1]?.[1]).toMatchObject({ method: 'DELETE' });
  });

  it('reports an expired session with the configured session path', async () => {
    fetchMock.mockResolvedValueOnce(response('private response', 401));

    const error: unknown = await api.get(USERS_ME_PATH).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(SessionExpiredError);
    expect(error).toMatchObject({
      name: 'SessionExpiredError',
      sessionPath: MOCK_SESSION_PATH,
    });
    expect(String(error)).not.toContain('private response');
  });

  it('maps server errors without leaking long 5xx bodies', async () => {
    fetchMock.mockResolvedValueOnce(response('x'.repeat(300), 500));

    const error: unknown = await api.get(USERS_ME_PATH).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(UpstreamHttpError);
    expect(String(error)).not.toContain('x'.repeat(200));
    expect(error).toMatchObject({ endpointTemplate: '/v1/users/:id' });
  });

  it('maps 404 responses with a truncated client error body', async () => {
    fetchMock.mockResolvedValueOnce(response('missing resource', 404));

    await expect(api.get(USERS_ME_PATH)).rejects.toThrow('HTTP 404');
  });

  it('maps blocked responses for 403 and 429', async () => {
    fetchMock.mockResolvedValueOnce(response('', 403));
    await expect(api.get(USERS_ME_PATH)).rejects.toBeInstanceOf(UpstreamBlockedError);

    fetchMock.mockResolvedValueOnce(response('', 429, { 'retry-after': '30' }));
    const blocked: unknown = await api.get(USERS_ME_PATH).catch((caught: unknown) => caught);
    expect(blocked).toBeInstanceOf(UpstreamBlockedError);
    expect(String(blocked)).toContain('30');
  });

  it('maps HTML responses to blocked errors', async () => {
    fetchMock.mockResolvedValueOnce(response('<html><body>challenge</body></html>', 200));

    await expect(api.get(USERS_ME_PATH)).rejects.toBeInstanceOf(UpstreamBlockedError);
  });

  it('maps invalid JSON to parse errors', async () => {
    fetchMock.mockResolvedValueOnce(response('not-json', 200, { 'content-type': 'application/json' }));

    const error: unknown = await api.get(USERS_ME_PATH).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(UpstreamParseError);
  });

  it('maps connection resets to UpstreamNetworkError', async () => {
    const resetError = new Error('socket hang up');
    Object.assign(resetError, { code: 'ECONNRESET' });
    fetchMock.mockRejectedValueOnce(resetError);
    const error: unknown = await api.get(USERS_ME_PATH).catch((caught: unknown) => caught);
    expect(error).toMatchObject({ cause: 'reset' });
  });

  it('maps DNS failures to UpstreamNetworkError', async () => {
    const dnsError = new Error('getaddrinfo ENOTFOUND');
    Object.assign(dnsError, { code: 'ENOTFOUND' });
    fetchMock.mockRejectedValueOnce(dnsError);

    const error: unknown = await api.get(USERS_ME_PATH).catch((caught: unknown) => caught);
    expect(error).toMatchObject({ cause: 'dns' });
  });

  it('maps network timeouts to UpstreamNetworkError', async () => {
    const timeoutError = new Error('timed out');
    timeoutError.name = 'TimeoutError';
    fetchMock.mockRejectedValueOnce(timeoutError);

    const error: unknown = await api.get(USERS_ME_PATH).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(UpstreamNetworkError);
    expect(error).toMatchObject({ cause: 'timeout' });
  });

  it('handles successful empty responses', async () => {
    fetchMock.mockResolvedValueOnce(response(null, 204));

    await expect(api.del('/v1/messages/123')).resolves.toEqual({});
  });

  it('surfaces invalid session errors instead of UpstreamNetworkError', async () => {
    readSessionFileMock.mockImplementation(() => {
      throw new InvalidSessionError(MOCK_SESSION_PATH, 'schema validation failed');
    });

    const error: unknown = await api.get(USERS_ME_PATH).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(InvalidSessionError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('maps response body read failures to UpstreamNetworkError', async () => {
    const brokenResponse = response(JSON.stringify({ ok: true }));
    vi.spyOn(brokenResponse, 'text').mockRejectedValue(
      Object.assign(new Error('aborted'), { code: 'ECONNRESET' }),
    );
    fetchMock.mockResolvedValueOnce(brokenResponse);

    const error: unknown = await api.get(USERS_ME_PATH).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(UpstreamNetworkError);
    expect(String(error)).toContain('reading the response body');
  });

  it('serializes concurrent requests when HOMEEXCHANGE_MIN_INTERVAL_MS is set', async () => {
    process.env['HOMEEXCHANGE_MIN_INTERVAL_MS'] = '40';
    let inFlight = 0;
    let maxInFlight = 0;
    fetchMock.mockImplementation(() => {
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      return new Promise<Response>((resolve) => {
        setTimeout(() => {
          inFlight -= 1;
          resolve(response(JSON.stringify({ ok: true })));
        }, 5);
      });
    });

    await Promise.all([api.get(USERS_ME_PATH), api.get(USERS_ME_PATH)]);
    expect(maxInFlight).toBe(1);
  });
});