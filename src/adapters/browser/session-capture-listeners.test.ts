import { describe, expect, it, vi } from 'vitest';
import type { LoginPage, LoginResponse } from '../../application/ports/browser';
import { bindSessionCaptureListeners } from './session-capture-listeners';

describe('bindSessionCaptureListeners', () => {
  it('captures OAuth refresh tokens from Auth0 responses', async () => {
    const state = {
      token: null,
      oauth: undefined,
      userId: null,
      cookies: [],
    };
    let responseListener: ((response: LoginResponse) => void) | undefined;

    const page: LoginPage = {
      goto: () => Promise.resolve(),
      on: () => undefined,
      onResponse(listener) {
        responseListener = listener;
      },
    };

    bindSessionCaptureListeners(page, state, () => undefined);
    responseListener?.({
      url: () => 'https://auth.homeexchange.com/oauth/token',
      request: () => ({
        headers: () => ({}),
        url: () => 'https://auth.homeexchange.com/oauth/token',
        postData: () => JSON.stringify({ client_id: 'client-abc', grant_type: 'authorization_code' }),
      }),
      json: () => Promise.resolve({
        access_token: 'access',
        refresh_token: 'refresh-token',
        expires_in: 3600,
        token_type: 'Bearer',
      }),
    });

    await vi.waitFor(() => expect(state.token).toBe('Bearer access'));
    expect(state.oauth).toMatchObject({
      clientId: 'client-abc',
      refreshToken: 'refresh-token',
    });
  });
});