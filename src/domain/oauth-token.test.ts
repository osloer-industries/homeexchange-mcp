import { describe, expect, it } from 'vitest';
import {
  accessTokenExpiresAtMs,
  bearerAuthorizationFromTokenResponse,
  jwtAccessTokenExpiresAtMs,
  parseClientIdFromTokenPostData,
  parseOAuthTokenResponse,
} from './oauth-token';

describe('oauth token helpers', () => {
  it('parses OAuth token responses and authorization headers', () => {
    const parsed = parseOAuthTokenResponse({
      access_token: 'abc',
      refresh_token: 'refresh',
      expires_in: 3600,
      token_type: 'Bearer',
    });
    expect(parsed?.access_token).toBe('abc');
    if (!parsed) throw new Error('expected parsed OAuth token response');
    expect(bearerAuthorizationFromTokenResponse(parsed)).toBe('Bearer abc');
    expect(accessTokenExpiresAtMs(60, 1_000)).toBe(61_000);
  });

  it('extracts JWT expiry and client_id from token requests', () => {
    const payload = Buffer.from(JSON.stringify({ exp: 1_700_000_000 }), 'utf8').toString('base64url');
    const authorization = `Bearer header.${payload}.sig`;
    expect(jwtAccessTokenExpiresAtMs(authorization)).toBe(1_700_000_000_000);

    expect(parseClientIdFromTokenPostData(JSON.stringify({ client_id: 'client-123' }))).toBe('client-123');
    expect(parseClientIdFromTokenPostData('grant_type=refresh_token&client_id=form-client')).toBe('form-client');
  });

  it('handles invalid payloads and alternate token metadata', () => {
    expect(parseOAuthTokenResponse({ access_token: '' })).toBeUndefined();
    expect(accessTokenExpiresAtMs(undefined)).toBeUndefined();

    expect(bearerAuthorizationFromTokenResponse({
      access_token: 'tok',
      token_type: 'MAC',
    })).toBe('MAC tok');

    expect(jwtAccessTokenExpiresAtMs(null)).toBeUndefined();
    expect(jwtAccessTokenExpiresAtMs('not-a-jwt')).toBeUndefined();

    expect(parseClientIdFromTokenPostData('{not-json')).toBeUndefined();
    expect(parseClientIdFromTokenPostData('grant_type=refresh_token')).toBeUndefined();
  });
});