import type { NextFunction, Request, Response } from 'express';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { config } from './config';
import { getDb } from './db';

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  createdAt: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: SessionUser;
    }
  }
}

const SESSION_COOKIE = 'muse_session';

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: config.isProd && config.appUrl.startsWith('https://'),
    path: '/',
    maxAge: config.sessionTtlMs,
  };
}

export function createSession(res: Response, userId: string): void {
  const db = getDb();
  const token = randomBytes(32).toString('base64url');
  const now = new Date();
  const expires = new Date(now.getTime() + config.sessionTtlMs);
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now.toISOString());
  db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)').run(
    hashToken(token),
    userId,
    expires.toISOString(),
    now.toISOString(),
  );
  res.cookie(SESSION_COOKIE, token, cookieOptions());
}

export function destroySession(req: Request, res: Response): void {
  const token = req.cookies?.[SESSION_COOKIE] as string | undefined;
  if (token) {
    getDb().prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
  }
  res.clearCookie(SESSION_COOKIE, { path: '/' });
}

export function attachUser(req: Request, _res: Response, next: NextFunction): void {
  const token = req.cookies?.[SESSION_COOKIE] as string | undefined;
  if (!token) {
    next();
    return;
  }
  try {
    const row = getDb()
      .prepare(
        `SELECT u.id AS id, u.email AS email, u.name AS name, u.avatar_url AS avatarUrl, u.created_at AS createdAt
         FROM sessions s JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ? AND s.expires_at > ?`,
      )
      .get(hashToken(token), new Date().toISOString()) as unknown as SessionUser | undefined;
    if (row) req.user = row;
  } catch {
    // An invalid session behaves like a signed-out visitor.
  }
  next();
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Sign in to continue.' });
    return;
  }
  next();
}

export function upsertUser(profile: {
  googleSub: string;
  email: string;
  name: string;
  avatarUrl?: string | null;
}): SessionUser {
  const db = getDb();
  const now = new Date().toISOString();
  const existing = db
    .prepare('SELECT id, email, name, avatar_url AS avatarUrl, created_at AS createdAt FROM users WHERE google_sub = ?')
    .get(profile.googleSub) as unknown as SessionUser | undefined;

  if (existing) {
    db.prepare('UPDATE users SET email = ?, name = ?, avatar_url = ?, updated_at = ? WHERE id = ?').run(
      profile.email,
      profile.name,
      profile.avatarUrl ?? null,
      now,
      existing.id,
    );
    return {
      ...existing,
      email: profile.email,
      name: profile.name,
      avatarUrl: profile.avatarUrl ?? null,
    };
  }

  const user: SessionUser = {
    id: `usr_${randomUUID()}`,
    email: profile.email,
    name: profile.name,
    avatarUrl: profile.avatarUrl ?? null,
    createdAt: now,
  };
  db.prepare(
    'INSERT INTO users (id, google_sub, email, name, avatar_url, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
  ).run(user.id, profile.googleSub, user.email, user.name, user.avatarUrl, now, now);
  return user;
}

export function ensureDevUser(): SessionUser {
  const db = getDb();
  const now = new Date().toISOString();
  const existing = db
    .prepare('SELECT id, email, name, avatar_url AS avatarUrl, created_at AS createdAt FROM users WHERE google_sub = ?')
    .get('dev:local') as unknown as SessionUser | undefined;
  if (existing) return existing;

  const user: SessionUser = {
    id: `usr_${randomUUID()}`,
    email: 'dev@muse.local',
    name: 'Dev Creator',
    avatarUrl: null,
    createdAt: now,
  };
  db.prepare(
    'INSERT INTO users (id, google_sub, email, name, avatar_url, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
  ).run(user.id, 'dev:local', user.email, user.name, null, now, now);
  return user;
}

export async function verifyGoogleCredential(credential: string): Promise<{
  googleSub: string;
  email: string;
  name: string;
  avatarUrl: string | null;
}> {
  if (!config.googleClientId) {
    throw new Error('Google sign-in is not configured on this server.');
  }
  const response = await fetch(
    `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`,
    { signal: AbortSignal.timeout(10_000) },
  );
  if (!response.ok) {
    throw new Error('Google sign-in could not be verified.');
  }
  const payload = (await response.json()) as Record<string, string | number | boolean>;
  const audience = String(payload.aud ?? '');
  const issuer = String(payload.iss ?? '');
  const expires = Number(payload.exp ?? 0);
  const emailVerified = payload.email_verified === true || payload.email_verified === 'true';

  if (audience !== config.googleClientId) throw new Error('Google sign-in audience mismatch.');
  if (issuer !== 'accounts.google.com' && issuer !== 'https://accounts.google.com') {
    throw new Error('Google sign-in issuer mismatch.');
  }
  if (!expires || expires * 1000 < Date.now()) throw new Error('Google sign-in token expired.');
  if (!emailVerified) throw new Error('Google account email is not verified.');
  if (!payload.sub || !payload.email) throw new Error('Google account profile is incomplete.');

  return {
    googleSub: String(payload.sub),
    email: String(payload.email),
    name: String(payload.name || String(payload.email).split('@')[0]),
    avatarUrl: payload.picture ? String(payload.picture) : null,
  };
}
