import { z } from 'zod';

const oauthTokenResponseSchema = z.object({
  access_token: z.string().min(1),
  expires_in: z.number().positive().optional(),
  refresh_token: z.string().min(1).optional(),
  token_type: z.string().optional(),
});

export type OAuthTokenResponse = z.infer<typeof oauthTokenResponseSchema>;

export function parseOAuthTokenResponse(payload: unknown): OAuthTokenResponse | undefined {
  const parsed = oauthTokenResponseSchema.safeParse(payload);
  return parsed.success ? parsed.data : undefined;
}

export function bearerAuthorizationFromTokenResponse(response: OAuthTokenResponse): string {
  const tokenType = response.token_type?.trim() || 'Bearer';
  const scheme = tokenType.toLowerCase() === 'bearer' ? 'Bearer' : tokenType;
  return `${scheme} ${response.access_token}`;
}

export function accessTokenExpiresAtMs(expiresInSeconds: number | undefined, nowMs = Date.now()): number | undefined {
  if (expiresInSeconds === undefined) return undefined;
  return nowMs + Math.floor(expiresInSeconds * 1000);
}

export function jwtAccessTokenExpiresAtMs(authorization: string | null): number | undefined {
  if (!authorization) return undefined;
  const trimmed = authorization.trim();
  const withoutBearer = trimmed.startsWith('Bearer ') ? trimmed.slice('Bearer '.length) : trimmed;
  const jwt = withoutBearer.trim();
  const parts = jwt.split('.');
  const payloadPart = parts[1];
  if (parts.length !== 3 || payloadPart === undefined) return undefined;
  try {
    const payloadJson = Buffer.from(payloadPart, 'base64url').toString('utf8');
    const payload: unknown = JSON.parse(payloadJson);
    if (
      typeof payload === 'object'
      && payload !== null
      && 'exp' in payload
      && typeof payload.exp === 'number'
      && Number.isFinite(payload.exp)
    ) {
      return Math.floor(payload.exp * 1000);
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function parseClientIdFromTokenPostData(postData: string | null | undefined): string | undefined {
  if (!postData) return undefined;
  const trimmed = postData.trim();
  if (trimmed.startsWith('{')) {
    try {
      const payload: unknown = JSON.parse(trimmed);
      if (
        typeof payload === 'object'
        && payload !== null
        && 'client_id' in payload
        && typeof payload.client_id === 'string'
        && payload.client_id.length > 0
      ) {
        return payload.client_id;
      }
    } catch {
      return undefined;
    }
    return undefined;
  }
  const params = new URLSearchParams(trimmed);
  const clientId = params.get('client_id');
  return clientId && clientId.length > 0 ? clientId : undefined;
}