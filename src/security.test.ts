import { describe, expect, it } from 'vitest';
import {
  isHomeExchangeApiUrl,
  isHomeExchangeHostname,
  isHomeExchangeOAuthTokenUrl,
  userIdFromPathname,
} from './security';

describe('isHomeExchangeHostname', () => {
  it.each([
    'homeexchange.com',
    'www.homeexchange.com',
    '.api.homeexchange.com',
    'BFF.HOMEEXCHANGE.COM',
  ])('accepts trusted hostname %s', (hostname) => {
    expect(isHomeExchangeHostname(hostname)).toBe(true);
  });

  it.each([
    'evilhomeexchange.com',
    'homeexchange.com.example.org',
    'example.org',
  ])('rejects untrusted hostname %s', (hostname) => {
    expect(isHomeExchangeHostname(hostname)).toBe(false);
  });
});

describe('userIdFromPathname', () => {
  it.each([
    ['/users/3778496/profile', '3778496'],
    ['/members/42', '42'],
    ['/v1/homes/99', null],
  ])('extracts user id from %s', (pathname, expected) => {
    expect(userIdFromPathname(pathname)).toBe(expected);
  });
});

describe('isHomeExchangeOAuthTokenUrl', () => {
  it('accepts only the HomeExchange Auth0 token endpoint', () => {
    expect(isHomeExchangeOAuthTokenUrl(new URL('https://auth.homeexchange.com/oauth/token'))).toBe(true);
    expect(isHomeExchangeOAuthTokenUrl(new URL('https://auth.homeexchange.com/oauth/device/code'))).toBe(
      false,
    );
    expect(isHomeExchangeOAuthTokenUrl(new URL('https://evil.homeexchange.com/oauth/token'))).toBe(false);
  });
});

describe('isHomeExchangeApiUrl', () => {
  it.each([
    'https://api.homeexchange.com/v1/users/1',
    'https://bff.homeexchange.com/v3/conversations/me',
  ])('accepts trusted API URL %s', (value) => {
    expect(isHomeExchangeApiUrl(new URL(value))).toBe(true);
  });

  it('rejects cleartext API origins', () => {
    const url = new URL('https://api.homeexchange.com/v1/users/1');
    url.protocol = 'http:';
    expect(isHomeExchangeApiUrl(url)).toBe(false);
  });

  it.each([
    'https://homeexchange.com/api',
    'https://api.homeexchange.com.example.org/v1/users/1',
  ])('rejects untrusted API URL %s', (value) => {
    expect(isHomeExchangeApiUrl(new URL(value))).toBe(false);
  });
});
