import { z } from 'zod';
import { HOMEEXCHANGE_AUTH_TOKEN_URL, isHomeExchangeOAuthTokenUrl } from '../../domain/homeexchange-auth';
import {
  accessTokenExpiresAtMs,
  bearerAuthorizationFromTokenResponse,
  parseOAuthTokenResponse,
} from '../../domain/oauth-token';
import { type Session, writeSessionFile } from '../../session';

const oauthRefreshCredentialsSchema = z.object({
  clientId: z.string().min(1),
  refreshToken: z.string().min(1),
});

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
  return oauthRefreshCredentialsSchema.safeParse(session.oauth).success;
}

function parseOAuthRefreshCredentials(session: Session): { clientId: string; refreshToken: string } {
  const parsed = oauthRefreshCredentialsSchema.safeParse(session.oauth);
  if (!parsed.success) {
    throw new OAuthRefreshError('Session file has no OAuth refresh credentials.');
  }
  return parsed.data;
}

export async function refreshOAuthSession(
  sessionPath: string,
  session: Session,
  fetchImpl: typeof fetch = fetch,
): Promise<Session> {
  const credentials = parseOAuthRefreshCredentials(session);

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
        client_id: credentials.clientId,
        refresh_token: credentials.refreshToken,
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
      clientId: credentials.clientId,
      refreshToken: parsed.refresh_token ?? credentials.refreshToken,
      accessTokenExpiresAt: accessTokenExpiresAtMs(parsed.expires_in),
    },
  };
  writeSessionFile(sessionPath, updated);
  return updated;
}