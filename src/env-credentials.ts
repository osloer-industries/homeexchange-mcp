export function readHeadlessLoginCredentials():
  | { email: string; password: string }
  | undefined {
  const email = process.env['HOMEEXCHANGE_EMAIL']?.trim();
  const password = process.env['HOMEEXCHANGE_PASSWORD'];
  if (!email || email.length === 0 || !password || password.length === 0) {
    return undefined;
  }
  return { email, password };
}