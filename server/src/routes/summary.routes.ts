import { Router, Response } from 'express';
import { query } from '../db/pool';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth';

const router = Router();

// GET /api/summary — Ringkasan saldo kas kelas langsung dari view PostgreSQL
router.get('/', requireAuth, async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const result = await query<{
      total_masuk: number;
      total_keluar: number;
      saldo_bersih: number;
      total_members: number;
    }>(`SELECT * FROM v_kas_summary`);

    const row = result.rows[0] || {
      total_masuk: 0,
      total_keluar: 0,
      saldo_bersih: 0,
      total_members: 0,
    };

    res.json({
      success: true,
      summary: {
        totalMasuk: Number(row.total_masuk) || 0,
        totalKeluar: Number(row.total_keluar) || 0,
        saldoBersih: Number(row.saldo_bersih) || 0,
        totalMembers: Number(row.total_members) || 0,
      },
    });
  } catch (error) {
    console.error('Summary error:', error);
    res.status(500).json({ success: false, message: 'Gagal memuat ringkasan kas kelas.' });
  }
});

export default router;

