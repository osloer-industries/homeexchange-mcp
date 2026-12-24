import { HOMEEXCHANGE_AUTH_TOKEN_URL, isHomeExchangeOAuthTokenUrl } from '../../domain/homeexchange-auth';
import {
  accessTokenExpiresAtMs,
  bearerAuthorizationFromTokenResponse,
  parseOAuthTokenResponse,
} from '../../domain/oauth-token';
import { type Session, writeSessionFile } from '../../session';

export class OAuthRefreshError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OAuthRefreshError';
  }
}

function tokenRefreshUrl(): URL {
  const url = new URL(HOMEEXCHANGE_AUTH_TOKEN_URL);
  if (!isHomeExchangeOAuthTokenUrl(url)) {
    throw new OAuthRefreshError('Refusing OAuth token refresh to an untrusted URL.');
  }
  return url;
}

export function sessionHasRefreshableOAuth(session: Session): boolean {
  return Boolean(session.oauth?.refreshToken && session.oauth.clientId);
}

export async function refreshOAuthSession(
  sessionPath: string,
  session: Session,
  fetchImpl: typeof fetch = fetch,
): Promise<Session> {
  const oauth = session.oauth;
  if (!oauth?.refreshToken || !oauth.clientId) {
    throw new OAuthRefreshError('Session file has no OAuth refresh credentials.');
  }

  const url = tokenRefreshUrl();
  const signal = AbortSignal.timeout(15_000);
  let res: Response;
  try {
    res = await fetchImpl(url, {
      method: 'POST',
      signal,
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        grant_type: 'refresh_token',
        client_id: oauth.clientId,
        refresh_token: oauth.refreshToken,
      }),
    });
  } catch {
    throw new OAuthRefreshError('OAuth token refresh request failed.');
  }

  let payload: unknown;
  try {
    payload = await res.json();
  } catch {
    throw new OAuthRefreshError('OAuth token refresh returned a non-JSON response.');
  }

  if (!res.ok) {
    throw new OAuthRefreshError('OAuth token refresh was rejected. Re-run login to establish a new session.');
  }

  const parsed = parseOAuthTokenResponse(payload);
  if (!parsed) {
    throw new OAuthRefreshError('OAuth token refresh returned an unexpected payload.');
  }

  const updated: Session = {
    ...session,
    token: bearerAuthorizationFromTokenResponse(parsed),
    oauth: {
      clientId: oauth.clientId,
      refreshToken: parsed.refresh_token ?? oauth.refreshToken,
      accessTokenExpiresAt: accessTokenExpiresAtMs(parsed.expires_in),
    },
  };
  writeSessionFile(sessionPath, updated);
  return updated;
}