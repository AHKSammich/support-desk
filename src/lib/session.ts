import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/** `desk` is the visitor's private copy of the data. It stays the same when they switch accounts. */
export type Session = { desk: string; user: User | null };
export type User = { email: string; name: string; role: "customer" | "owner" };

/** Demo accounts. Anyone can pick one, so the app must only ever hold made-up data. */
export const DEMO_USERS: readonly User[] = [
  { email: "priya@example.com", name: "Priya", role: "customer" },
  { email: "victor@example.com", name: "Victor", role: "customer" },
  { email: "owner@example.com", name: "Shop owner", role: "owner" },
];

export const COOKIE = "support_desk_session";
export const MAX_AGE_SECONDS = 8 * 60 * 60;

const shared = globalThis as typeof globalThis & { supportDeskSecret?: string };
function secret(): string {
  const set = process.env.SESSION_SECRET;
  if (set && set.length >= 32) return set;
  if (process.env.NODE_ENV === "production") throw new Error("Set SESSION_SECRET to at least 32 random characters.");
  return (shared.supportDeskSecret ??= randomBytes(32).toString("hex"));
}

const sign = (body: string) => createHmac("sha256", secret()).update(body).digest("base64url");

export function makeToken(desk: string, email: string | null, now = Date.now()): string {
  const body = Buffer.from(JSON.stringify({ desk, email, exp: now + MAX_AGE_SECONDS * 1000 })).toString("base64url");
  return `${body}.${sign(body)}`;
}

export function readToken(token: string | undefined, now = Date.now()): Session | null {
  const [body, mac, extra] = (token ?? "").split(".");
  if (!body || !mac || extra !== undefined) return null;
  const given = Buffer.from(mac);
  const expected = Buffer.from(sign(body));
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  const { desk, email, exp } = JSON.parse(Buffer.from(body, "base64url").toString()) as { desk: string; email: string | null; exp: number };
  if (exp < now) return null;
  // The role comes from the server's list, not from the cookie.
  return { desk, user: DEMO_USERS.find((u) => u.email === email) ?? null };
}
