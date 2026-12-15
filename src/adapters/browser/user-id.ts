export function getUserId(url: URL): string | null {
  return /\/(?:users|members)\/(\d+)/.exec(url.pathname)?.[1] ?? null;
}