import { jwtAccessTokenExpiresAtMs } from '../../domain/oauth-token';
import { readHeadlessLoginCredentials } from '../../env-credentials';
import { loginFromEnvCredentials } from '../browser/headless-env-login';
import { HeadlessLoginError } from '../browser/headless-login-steps';
import { OAuthRefreshError, refreshOAuthSession, sessionHasRefreshableOAuth } from './oauth-refresh';
import { readSessionFile, type Session } from '../../session';

let envReloginInFlight: Promise<void> | undefined;

export function accessTokenNeedsRefresh(session: Session, nowMs = Date.now()): boolean {
  const expiresAt = session.oauth?.accessTokenExpiresAt ?? jwtAccessTokenExpiresAtMs(session.token);
  if (expiresAt === undefined) return false;
  return expiresAt <= nowMs + 60_000;
}

export async function proactivelyRefreshSessionIfNeeded(
  sessionPath: string,
  session: Session,
  onSessionUpdated: () => void,
): Promise<void> {
  if (!sessionHasRefreshableOAuth(session) || !accessTokenNeedsRefresh(session)) {
    return;
  }
  await refreshOAuthSession(sessionPath, session);
  onSessionUpdated();
}

export async function recoverSessionAfterAuthFailure(
  sessionPath: string,
  onSessionUpdated: () => void,
): Promise<boolean> {
  let current: Session;
  try {
    current = readSessionFile(sessionPath);
  } catch {
    return false;
  }

  if (sessionHasRefreshableOAuth(current)) {
    try {
      await refreshOAuthSession(sessionPath, current);
      onSessionUpdated();
      return true;
    } catch (error: unknown) {
      if (!(error instanceof OAuthRefreshError)) {
        throw error;
      }
    }
  }

  if (!readHeadlessLoginCredentials()) {
    return false;
  }

  if (!envReloginInFlight) {
    envReloginInFlight = loginFromEnvCredentials(sessionPath).finally(() => {
      envReloginInFlight = undefined;
    });
  }

  try {
    await envReloginInFlight;
    onSessionUpdated();
    return true;
  } catch (error: unknown) {
    if (error instanceof HeadlessLoginError) {
      return false;
    }
    throw error;
  }
}