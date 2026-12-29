import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Signed personalized-invite tokens for links like /?invite=<token>.
 *
 * The token carries ONLY the invite id (no guest name, no party size —
 * those are loaded from the database), plus an HMAC-SHA256 signature
 * keyed with the server secret (JWT_SECRET, domain-separated below).
 * Guests cannot forge or alter a token: changing the id or any other
 * character invalidates the signature, and unsigned/legacy links
 * (?guest=Name&party=N&invite=ID) are simply ignored by the server.
 */
const DOMAIN = 'wedding-invite:v1';

function signature(payload: string, secret: string): string {
  return createHmac('sha256', secret).update(`${DOMAIN}.${payload}`).digest('base64url');
}

export function signInviteToken(inviteId: number, secret: string): string {
  const payload = Buffer.from(JSON.stringify({ v: 1, id: inviteId }), 'utf8').toString('base64url');
  return `${payload}.${signature(payload, secret)}`;
}

/** Returns the invite id for a genuine token, or null for anything else. */
export function verifyInviteToken(token: unknown, secret: string): number | null {
  if (typeof token !== 'string' || token.length === 0 || token.length > 200) return null;
  const dot = token.indexOf('.');
  if (dot <= 0 || dot !== token.lastIndexOf('.')) return null;
  const payload = token.slice(0, dot);
  const given = Buffer.from(token.slice(dot + 1), 'utf8');
  const expected = Buffer.from(signature(payload, secret), 'utf8');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      v?: unknown; id?: unknown;
    };
    return parsed.v === 1 && Number.isInteger(parsed.id) && (parsed.id as number) > 0
      ? (parsed.id as number)
      : null;
  } catch {
    return null;
  }
}
