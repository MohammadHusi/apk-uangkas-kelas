import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { query } from '../db/pool';

export interface AuthUser {
  id: string;
  name: string;
  nim: string;
  username: string;
  role: 'mahasiswa' | 'bendahara';
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

interface JwtPayload {
  sub: string;
  role: 'mahasiswa' | 'bendahara';
}

export function signAuthToken(user: AuthUser): string {
  return jwt.sign(
    { sub: user.id, role: user.role },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'] }
  );
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ success: false, message: 'Sesi login tidak ditemukan. Silakan masuk kembali.' });
    return;
  }

  const token = authHeader.slice(7).trim();
  try {
    const decoded = jwt.verify(token, env.jwtSecret) as JwtPayload;
    const result = await query<AuthUser & { is_active: boolean }>(
      `SELECT id, name, nim, username, role, is_active
       FROM users
       WHERE id = $1
       LIMIT 1`,
      [decoded.sub]
    );

    const user = result.rows[0];
    if (!user || !user.is_active) {
      res.status(401).json({ success: false, message: 'Akun tidak aktif atau tidak ditemukan.' });
      return;
    }

    req.user = {
      id: user.id,
      name: user.name,
      nim: user.nim,
      username: user.username,
      role: user.role,
    };
    next();
  } catch {
    res.status(401).json({ success: false, message: 'Token sesi tidak valid atau kedaluwarsa.' });
  }
}

export function requireBendahara(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.user || req.user.role !== 'bendahara') {
    res.status(403).json({
      success: false,
      message: 'Akses ditolak: fitur ini khusus untuk Bendahara kelas.',
    });
    return;
  }
  next();
}

