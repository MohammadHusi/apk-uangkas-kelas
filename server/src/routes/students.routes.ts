import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import { query } from '../db/pool';
import {
  AuthenticatedRequest,
  AuthUser,
  requireAuth,
  requireBendahara,
} from '../middleware/auth';

const router = Router();

// GET /api/students — Daftar seluruh anggota kelas aktif (Bendahara + Mahasiswa)
router.get('/', requireAuth, async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const result = await query<AuthUser>(
      `SELECT id, name, nim, username, role
       FROM users
       WHERE is_active = TRUE
       ORDER BY (CASE WHEN role = 'bendahara' THEN 0 ELSE 1 END) ASC, name ASC`
    );
    res.json({ success: true, students: result.rows });
  } catch (error) {
    console.error('Get students error:', error);
    res.status(500).json({ success: false, message: 'Gagal memuat daftar mahasiswa.' });
  }
});

// POST /api/students — Tambah akun mahasiswa oleh Bendahara (tanpa mengubah sesi login bendahara)
router.post('/', requireAuth, requireBendahara, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const name = String(req.body?.name || '').trim();
    const nim = String(req.body?.nim || '').trim();
    const username = String(req.body?.username || '').trim().toLowerCase();
    const password = String(req.body?.password || '').trim();

    if (!name || !nim || !username || !password) {
      res.status(400).json({ success: false, message: 'Nama, NIM, username, dan password wajib diisi.' });
      return;
    }

    if (password.length < 4) {
      res.status(400).json({ success: false, message: 'Password minimal 4 karakter.' });
      return;
    }

    const existingNim = await query<{ id: string }>(`SELECT id FROM users WHERE nim = $1 LIMIT 1`, [nim]);
    if (existingNim.rowCount && existingNim.rowCount > 0) {
      res.status(409).json({
        success: false,
        message: `Nomor NIM ${nim} sudah terdaftar di sistem.`,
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
        message: `Username @${username} sudah digunakan oleh akun lain.`,
      });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const result = await query<AuthUser>(
      `INSERT INTO users (name, nim, username, password_hash, role)
       VALUES ($1, $2, $3, $4, 'mahasiswa')
       RETURNING id, name, nim, username, role`,
      [name, nim, username, passwordHash]
    );

    res.status(201).json({ success: true, student: result.rows[0] });
  } catch (error) {
    console.error('Create student error:', error);
    res.status(500).json({ success: false, message: 'Gagal menambahkan akun mahasiswa.' });
  }
});

// PUT /api/students/:id — Edit akun sendiri (Mahasiswa/Bendahara) atau edit akun anggota lain (khusus Bendahara)
router.put('/:id', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const targetId = String(req.params.id);
    const actor = req.user!;

    if (actor.role !== 'bendahara' && actor.id !== targetId) {
      res.status(403).json({
        success: false,
        message: 'Anda hanya dapat mengubah profil akun milik Anda sendiri.',
      });
      return;
    }

    const currentResult = await query<AuthUser & { password_hash: string }>(
      `SELECT id, name, nim, username, role, password_hash FROM users WHERE id = $1 AND is_active = TRUE LIMIT 1`,
      [targetId]
    );
    const current = currentResult.rows[0];
    if (!current) {
      res.status(404).json({ success: false, message: 'Akun tidak ditemukan.' });
      return;
    }

    const nextName = req.body?.name !== undefined ? String(req.body.name).trim() : current.name;
    const nextNim = req.body?.nim !== undefined ? String(req.body.nim).trim() : current.nim;
    const nextUsername =
      req.body?.username !== undefined
        ? String(req.body.username).trim().toLowerCase()
        : current.username;
    const rawPassword = req.body?.password !== undefined ? String(req.body.password).trim() : '';

    if (!nextName || !nextNim || !nextUsername) {
      res.status(400).json({ success: false, message: 'Nama, NIM, dan username wajib diisi.' });
      return;
    }

    if (rawPassword && rawPassword.length < 4) {
      res.status(400).json({ success: false, message: 'Password baru minimal 4 karakter.' });
      return;
    }

    const duplicateNim = await query<{ id: string }>(
      `SELECT id FROM users WHERE nim = $1 AND id <> $2 LIMIT 1`,
      [nextNim, targetId]
    );
    if (duplicateNim.rowCount && duplicateNim.rowCount > 0) {
      res.status(409).json({ success: false, message: 'NIM tersebut sudah terdaftar pada akun lain.' });
      return;
    }

    const duplicateUsername = await query<{ id: string }>(
      `SELECT id FROM users WHERE LOWER(username) = $1 AND id <> $2 LIMIT 1`,
      [nextUsername, targetId]
    );
    if (duplicateUsername.rowCount && duplicateUsername.rowCount > 0) {
      res.status(409).json({ success: false, message: 'Username tersebut sudah digunakan oleh akun lain.' });
      return;
    }

    const nextPasswordHash = rawPassword
      ? await bcrypt.hash(rawPassword, 10)
      : current.password_hash;

    const updatedResult = await query<AuthUser>(
      `UPDATE users
       SET name = $1, nim = $2, username = $3, password_hash = $4
       WHERE id = $5
       RETURNING id, name, nim, username, role`,
      [nextName, nextNim, nextUsername, nextPasswordHash, targetId]
    );

    res.json({ success: true, student: updatedResult.rows[0] });
  } catch (error) {
    console.error('Update student error:', error);
    res.status(500).json({ success: false, message: 'Gagal memperbarui data akun.' });
  }
});

// DELETE /api/students/:id — Hapus akun mahasiswa (Bendahara utama tidak dapat dihapus)
router.delete('/:id', requireAuth, requireBendahara, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const targetId = String(req.params.id);
    const targetResult = await query<AuthUser>(
      `SELECT id, role FROM users WHERE id = $1 LIMIT 1`,
      [targetId]
    );
    const target = targetResult.rows[0];
    if (!target) {
      res.status(404).json({ success: false, message: 'Akun mahasiswa tidak ditemukan.' });
      return;
    }
    if (target.role === 'bendahara') {
      res.status(400).json({
        success: false,
        message: 'Akun Bendahara utama tidak dapat dihapus.',
      });
      return;
    }

    await query(`DELETE FROM users WHERE id = $1`, [targetId]);
    res.json({ success: true });
  } catch (error) {
    console.error('Delete student error:', error);
    res.status(500).json({ success: false, message: 'Gagal menghapus akun mahasiswa.' });
  }
});

export default router;

