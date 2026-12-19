import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import { query } from '../db/pool';
import {
  AuthenticatedRequest,
  AuthUser,
  requireAuth,
  signAuthToken,
} from '../middleware/auth';

const router = Router();

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_SEC = 60;

// Rate limit sederhana untuk identifier yang belum terdaftar
const unknownFailureTracker = new Map<string, { attempts: number; lockedUntil: number }>();

interface UserRow extends AuthUser {
  password_hash: string;
  is_active: boolean;
  failed_login_attempts: number;
  locked_until: Date | null;
}

// GET /api/auth/bootstrap — Cek ketersediaan slot bendahara sebelum login
router.get('/bootstrap', async (_req, res: Response) => {
  try {
    const result = await query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM users WHERE role = 'bendahara' AND is_active = TRUE`
    );
    const hasBendaharaRegistered = Number(result.rows[0]?.count || '0') > 0;
    res.json({ success: true, hasBendaharaRegistered });
  } catch (error) {
    console.error('Bootstrap error:', error);
    res.status(500).json({ success: false, message: 'Gagal memeriksa status sistem.' });
  }
});

// POST /api/auth/register — Daftar akun baru (mahasiswa atau bendahara tunggal)
router.post('/register', async (req, res: Response) => {
  try {
    const name = String(req.body?.name || '').trim();
    const nim = String(req.body?.nim || '').trim();
    const username = String(req.body?.username || '').trim().toLowerCase();
    const password = String(req.body?.password || '').trim();
    const role: 'mahasiswa' | 'bendahara' =
      req.body?.role === 'bendahara' ? 'bendahara' : 'mahasiswa';

    if (!name || !nim || !username || !password) {
      res.status(400).json({
        success: false,
        message: 'Nama, NIM, username, dan password wajib diisi.',
      });
      return;
    }

    if (password.length < 6) {
      res.status(400).json({
        success: false,
        message: 'Password minimal 6 karakter.',
      });
      return;
    }

    if (role === 'bendahara') {
      const existingBendahara = await query<{ name: string }>(
        `SELECT name FROM users WHERE role = 'bendahara' AND is_active = TRUE LIMIT 1`
      );
      if (existingBendahara.rowCount && existingBendahara.rows[0]) {
        res.status(409).json({
          success: false,
          message: `Pendaftaran ditolak: Jabatan Bendahara sudah terisi oleh ${existingBendahara.rows[0].name}. Dalam satu kelas hanya boleh ada 1 Bendahara.`,
        });
        return;
      }
    }

    const existingNim = await query<{ id: string }>(
      `SELECT id FROM users WHERE nim = $1 LIMIT 1`,
      [nim]
    );
    if (existingNim.rowCount && existingNim.rowCount > 0) {
      res.status(409).json({
        success: false,
        message: `Nomor NIM ${nim} sudah terdaftar di sistem. Silakan langsung login dengan NIM ini.`,
      });
      return;
    }

    const existingUsername = await query<{ id: string }>(
      `SELECT id FROM users WHERE LOWER(username) = $1 LIMIT 1`,
      [username]
    );
    if (existingUsername.rowCount && existingUsername.rowCount > 0) {
      res.status(409).json({
        success: false,
        message: `Username @${username} sudah digunakan. Silakan gunakan username lain atau login ke akun Anda.`,
      });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const insertResult = await query<AuthUser>(
      `INSERT INTO users (name, nim, username, password_hash, role)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, name, nim, username, role`,
      [name, nim, username, passwordHash, role]
    );

    const user = insertResult.rows[0];
    const token = signAuthToken(user);

    res.status(201).json({
      success: true,
      token,
      user,
    });
  } catch (error: unknown) {
    const pgErr = error as { code?: string; constraint?: string };
    if (pgErr?.code === '23505') {
      res.status(409).json({
        success: false,
        message: 'Data NIM, username, atau jabatan bendahara sudah terdaftar.',
      });
      return;
    }
    console.error('Register error:', error);
    res.status(500).json({ success: false, message: 'Gagal mendaftarkan akun ke PostgreSQL.' });
  }
});

// POST /api/auth/login — Login dengan username atau NIM + proteksi brute-force di PostgreSQL
router.post('/login', async (req, res: Response) => {
  try {
    const identifier = String(req.body?.identifier || '').trim().toLowerCase();
    const password = String(req.body?.password || '').trim();

    if (!identifier || !password) {
      res.status(400).json({
        success: false,
        message: 'Username/NIM dan password wajib diisi.',
      });
      return;
    }

    const userResult = await query<UserRow>(
      `SELECT id, name, nim, username, password_hash, role, is_active, failed_login_attempts, locked_until
       FROM users
       WHERE (LOWER(username) = $1 OR nim = $1) AND is_active = TRUE
       LIMIT 1`,
      [identifier]
    );

    const user = userResult.rows[0];

    if (!user) {
      const now = Date.now();
      const tracker = unknownFailureTracker.get(identifier) || { attempts: 0, lockedUntil: 0 };
      if (tracker.lockedUntil > now) {
        const remainingSeconds = Math.ceil((tracker.lockedUntil - now) / 1000);
        res.status(429).json({
          success: false,
          remainingSeconds,
          message: `Terlalu banyak percobaan gagal. Silakan tunggu ${remainingSeconds} detik.`,
        });
        return;
      }
      tracker.attempts += 1;
      if (tracker.attempts >= MAX_FAILED_ATTEMPTS) {
        tracker.lockedUntil = now + LOCKOUT_DURATION_SEC * 1000;
        unknownFailureTracker.set(identifier, tracker);
        res.status(429).json({
          success: false,
          remainingSeconds: LOCKOUT_DURATION_SEC,
          message: `Terlalu banyak percobaan gagal (${tracker.attempts}/${MAX_FAILED_ATTEMPTS}). Login dikunci sementara selama ${LOCKOUT_DURATION_SEC} detik.`,
        });
        return;
      }
      unknownFailureTracker.set(identifier, tracker);
      const attemptsLeft = MAX_FAILED_ATTEMPTS - tracker.attempts;
      res.status(401).json({
        success: false,
        attemptsLeft,
        message: `Akun atau NIM ini belum terdaftar. (Sisa percobaan: ${attemptsLeft}x)`,
      });
      return;
    }

    if (user.locked_until && user.locked_until.getTime() > Date.now()) {
      const remainingSeconds = Math.ceil((user.locked_until.getTime() - Date.now()) / 1000);
      res.status(429).json({
        success: false,
        remainingSeconds,
        message: `Akun terkunci sementara karena terlalu banyak percobaan gagal. Silakan tunggu ${remainingSeconds} detik.`,
      });
      return;
    }

    const isPasswordValid = await bcrypt.compare(password, user.password_hash);
    if (!isPasswordValid) {
      const nextAttempts = (user.locked_until && user.locked_until.getTime() <= Date.now() ? 0 : user.failed_login_attempts) + 1;
      if (nextAttempts >= MAX_FAILED_ATTEMPTS) {
        const lockUntil = new Date(Date.now() + LOCKOUT_DURATION_SEC * 1000);
        await query(
          `UPDATE users SET failed_login_attempts = $1, locked_until = $2 WHERE id = $3`,
          [nextAttempts, lockUntil, user.id]
        );
        res.status(429).json({
          success: false,
          remainingSeconds: LOCKOUT_DURATION_SEC,
          message: `Terlalu banyak percobaan gagal (${nextAttempts}/${MAX_FAILED_ATTEMPTS}). Login dikunci sementara selama ${LOCKOUT_DURATION_SEC} detik demi keamanan akun.`,
        });
        return;
      }

      await query(
        `UPDATE users SET failed_login_attempts = $1, locked_until = NULL WHERE id = $2`,
        [nextAttempts, user.id]
      );
      const attemptsLeft = MAX_FAILED_ATTEMPTS - nextAttempts;
      res.status(401).json({
        success: false,
        attemptsLeft,
        message: `Password yang Anda masukkan salah. (Sisa percobaan: ${attemptsLeft}x)`,
      });
      return;
    }

    // Login sukses: reset counter kegagalan
    if (user.failed_login_attempts > 0 || user.locked_until) {
      await query(
        `UPDATE users SET failed_login_attempts = 0, locked_until = NULL WHERE id = $1`,
        [user.id]
      );
    }
    unknownFailureTracker.delete(identifier);

    const safeUser: AuthUser = {
      id: user.id,
      name: user.name,
      nim: user.nim,
      username: user.username,
      role: user.role,
    };
    const token = signAuthToken(safeUser);

    res.json({
      success: true,
      token,
      user: safeUser,
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan saat login ke database.' });
  }
});

// GET /api/auth/me — Ambil data user aktif dari JWT token
router.get('/me', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  res.json({ success: true, user: req.user });
});

export default router;

