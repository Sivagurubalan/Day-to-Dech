import crypto from "crypto";
import type { FastifyReply, FastifyRequest } from "fastify";
import { AuthSession } from "@routine/shared";

const RUNTIME_FALLBACK_SECRET = crypto.randomBytes(32).toString("hex");

function getJwtSecret(): string {
  const configured = (process.env.AUTH_JWT_SECRET || process.env.JWT_SECRET || "").trim();
  if (configured.length >= 16) return configured;
  if (process.env.NODE_ENV === "production") {
    throw new Error("AUTH_JWT_SECRET or JWT_SECRET (min 16 chars) is required in production.");
  }
  return RUNTIME_FALLBACK_SECRET;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt_v1$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string | null | undefined): boolean {
  if (!storedHash || !storedHash.startsWith("scrypt_v1$")) return false;
  const parts = storedHash.split("$");
  if (parts.length !== 3) return false;
  const [, salt, hexKey] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hexKey, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function base64UrlDecode(input: string): string {
  const padLen = (4 - (input.length % 4)) % 4;
  const padded = input.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat(padLen);
  return Buffer.from(padded, "base64").toString("utf8");
}

export interface AccessTokenPayload {
  sub: string;
  email?: string | null;
  phoneNumber?: string | null;
  role: string;
  sid: string;
  iat: number;
  exp: number;
}

export function signAccessToken(
  payload: Omit<AccessTokenPayload, "iat" | "exp">,
  ttlSeconds = 15 * 60,
): { token: string; expiresAt: string } {
  const iat = Math.floor(Date.now() / 1000);
  const exp = iat + ttlSeconds;
  const full: AccessTokenPayload = { ...payload, iat, exp };
  const headerB64 = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payloadB64 = base64UrlEncode(JSON.stringify(full));
  const sig = crypto
    .createHmac("sha256", getJwtSecret())
    .update(`${headerB64}.${payloadB64}`)
    .digest();
  return {
    token: `${headerB64}.${payloadB64}.${base64UrlEncode(sig)}`,
    expiresAt: new Date(exp * 1000).toISOString(),
  };
}

export function verifyAccessToken(token: string): AccessTokenPayload | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  const expectedSig = base64UrlEncode(
    crypto.createHmac("sha256", getJwtSecret()).update(`${headerB64}.${payloadB64}`).digest(),
  );
  const a = Buffer.from(sigB64);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(base64UrlDecode(payloadB64)) as AccessTokenPayload;
    if (!parsed?.sub || !parsed?.sid || typeof parsed.exp !== "number") return null;
    if (parsed.exp <= Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function issueSessionTokens(
  db: any,
  user: {
    id: string;
    email?: string | null;
    phoneNumber?: string | null;
    name?: string | null;
    avatarUrl?: string | null;
    authProvider?: string | null;
    googleId?: string | null;
    emailVerified?: boolean | null;
    emailVerifiedAt?: Date | string | null;
    createdAt?: Date | string | null;
    lastLoginAt?: Date | string | null;
    role: string;
  },
  deviceInfo?: string,
): Promise<AuthSession> {
  const now = new Date();
  const updatedUser = await db.user
    .update({
      where: { id: user.id },
      data: { lastLoginAt: now },
    })
    .catch(() => user);

  const refreshToken = `dtd_rt_${crypto.randomBytes(32).toString("hex")}`;
  const refreshExpires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  const session = await db.userSession.create({
    data: {
      userId: user.id,
      tokenHash: sha256Hex(refreshToken),
      deviceInfo: deviceInfo?.slice(0, 120) || "mobile-client",
      expiresAt: refreshExpires,
    },
  });
  const { token: accessToken, expiresAt } = signAccessToken({
    sub: user.id,
    email: updatedUser.email ?? user.email ?? null,
    phoneNumber: updatedUser.phoneNumber ?? user.phoneNumber ?? null,
    role: updatedUser.role ?? user.role,
    sid: session.id,
  });
  const rawVerifiedAt = updatedUser.emailVerifiedAt ?? user.emailVerifiedAt;
  const rawCreatedAt = updatedUser.createdAt ?? user.createdAt;
  return {
    user: {
      id: user.id,
      email: updatedUser.email ?? user.email ?? null,
      phoneNumber: updatedUser.phoneNumber ?? user.phoneNumber ?? null,
      name: updatedUser.name ?? user.name ?? null,
      avatarUrl: updatedUser.avatarUrl ?? user.avatarUrl ?? null,
      authProvider: ((updatedUser.authProvider ?? user.authProvider) ||
        (user.phoneNumber ? "phone" : "email")) as "google" | "email" | "phone",
      googleId: updatedUser.googleId ?? user.googleId ?? null,
      emailVerified: Boolean(updatedUser.emailVerified ?? user.emailVerified ?? false),
      emailVerifiedAt: rawVerifiedAt ? new Date(rawVerifiedAt).toISOString() : null,
      createdAt: rawCreatedAt ? new Date(rawCreatedAt).toISOString() : null,
      lastLoginAt: now.toISOString(),
      role: updatedUser.role ?? user.role,
    },
    accessToken,
    refreshToken,
    expiresAt,
  };
}

export async function requireAuth(
  req: FastifyRequest,
  reply: FastifyReply,
  db: any,
  expectedUserId?: string,
): Promise<AccessTokenPayload | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    reply.code(401).send({ error: "Authentication required" });
    return null;
  }
  const token = authHeader.slice(7).trim();
  const payload = verifyAccessToken(token);
  if (!payload) {
    reply.code(401).send({ error: "Invalid or expired session token" });
    return null;
  }

  const session = await db.userSession.findUnique({
    where: { id: payload.sid },
    select: { id: true, userId: true, revokedAt: true, expiresAt: true },
  });
  if (!session || session.revokedAt || new Date(session.expiresAt).getTime() <= Date.now()) {
    reply.code(401).send({ error: "Session revoked or expired" });
    return null;
  }

  const userRecord = await db.user.findUnique({ where: { id: payload.sub } });
  if (
    userRecord &&
    userRecord.email &&
    userRecord.authProvider !== "phone" &&
    userRecord.emailVerified === false
  ) {
    reply.code(403).send({
      error: "Verify your email address before accessing protected resources.",
      code: "EMAIL_NOT_VERIFIED",
    });
    return null;
  }

  if (expectedUserId && payload.sub !== expectedUserId) {
    reply.code(403).send({ error: "Forbidden: cross-account access denied" });
    return null;
  }

  return payload;
}
