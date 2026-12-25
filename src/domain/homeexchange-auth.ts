export const HOMEEXCHANGE_AUTH_TOKEN_URL = 'https://auth.homeexchange.com/oauth/token';

export function isHomeExchangeOAuthTokenUrl(url: URL): boolean {
  return (
    url.protocol === 'https:'
    && url.hostname.toLowerCase() === 'auth.homeexchange.com'
    && url.pathname === '/oauth/token'
  );
}