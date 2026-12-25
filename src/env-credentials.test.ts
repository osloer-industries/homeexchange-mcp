import { afterEach, describe, expect, it } from 'vitest';
import { readHeadlessLoginCredentials } from './env-credentials';

const SAMPLE_EMAIL = 'user@example.com';

describe('readHeadlessLoginCredentials', () => {
  const previousEmail = process.env['HOMEEXCHANGE_EMAIL'];
  const previousPassword = process.env['HOMEEXCHANGE_PASSWORD'];

  afterEach(() => {
    if (previousEmail === undefined) {
      delete process.env['HOMEEXCHANGE_EMAIL'];
    } else {
      process.env['HOMEEXCHANGE_EMAIL'] = previousEmail;
    }
    if (previousPassword === undefined) {
      delete process.env['HOMEEXCHANGE_PASSWORD'];
    } else {
      process.env['HOMEEXCHANGE_PASSWORD'] = previousPassword;
    }
  });

  it('returns trimmed credentials when both env vars are set', () => {
    process.env['HOMEEXCHANGE_EMAIL'] = `  ${SAMPLE_EMAIL} `;
    process.env['HOMEEXCHANGE_PASSWORD'] = 'secret-password';
    expect(readHeadlessLoginCredentials()).toEqual({
      email: SAMPLE_EMAIL,
      password: 'secret-password',
    });
  });

  it('omits credentials when either env var is missing', () => {
    process.env['HOMEEXCHANGE_EMAIL'] = SAMPLE_EMAIL;
    delete process.env['HOMEEXCHANGE_PASSWORD'];
    expect(readHeadlessLoginCredentials()).toBeUndefined();
  });
});