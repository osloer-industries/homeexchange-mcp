import {
  accessTokenExpiresAtMs,
  bearerAuthorizationFromTokenResponse,
  jwtAccessTokenExpiresAtMs,
  parseClientIdFromTokenPostData,
  parseOAuthTokenResponse,
} from '../../domain/oauth-token';
import { type LoginPage } from '../../application/ports/browser';
import { isHomeExchangeHostname, isHomeExchangeOAuthTokenUrl } from '../../security';
import { type Session } from '../../session';
import { getUserId } from './user-id';

export type SessionCaptureMutableState = {
  cookies: { domain: string; name: string; value: string }[];
  oauth: Session['oauth'] | undefined;
  token: string | null;
  userId: string | null;
};

export function bindSessionCaptureListeners(
  page: LoginPage,
  state: SessionCaptureMutableState,
  scheduleAutoSave: () => void,
): void {
  const applyOAuthTokenResponse = (body: unknown, clientIdHint: string | undefined): void => {
    const parsed = parseOAuthTokenResponse(body);
    if (!parsed) return;
    state.token = bearerAuthorizationFromTokenResponse(parsed);
    const clientId = clientIdHint ?? state.oauth?.clientId;
    if (clientId && parsed.refresh_token) {
      state.oauth = {
        clientId,
        refreshToken: parsed.refresh_token,
        accessTokenExpiresAt: accessTokenExpiresAtMs(parsed.expires_in)
          ?? jwtAccessTokenExpiresAtMs(state.token),
      };
    } else if (clientId && state.oauth?.refreshToken) {
      state.oauth = {
        clientId: state.oauth.clientId,
        refreshToken: state.oauth.refreshToken,
        accessTokenExpiresAt: accessTokenExpiresAtMs(parsed.expires_in)
          ?? jwtAccessTokenExpiresAtMs(state.token),
      };
    }
    scheduleAutoSave();
  };

  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!isHomeExchangeHostname(url.hostname)) return;

    const authorization = request.headers().authorization;
    if (authorization && authorization !== 'Bearer undefined' && !state.token) {
      state.token = authorization;
      scheduleAutoSave();
    }

    state.userId ??= getUserId(url);
    scheduleAutoSave();
  });

  page.onResponse?.((response) => {
    let responseUrl: URL;
    try {
      responseUrl = new URL(response.url());
    } catch {
      return;
    }
    if (!isHomeExchangeOAuthTokenUrl(responseUrl)) return;
    const clientIdHint = parseClientIdFromTokenPostData(response.request().postData?.() ?? null);
    void response.json().then((body) => {
      applyOAuthTokenResponse(body, clientIdHint);
    }).catch(() => undefined);
  });
}