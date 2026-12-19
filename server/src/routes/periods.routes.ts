import { Router, Response } from 'express';
import { query, withTransaction } from '../db/pool';
import {
  AuthenticatedRequest,
  requireAuth,
  requireBendahara,
} from '../middleware/auth';
import {
  formatISOToIndonesianDate,
  formatRupiah,
  formatRupiahDigits,
  parseIndonesianDateToISO,
  parseRupiahToInt,
} from '../utils/format';

const router = Router();

interface PeriodRekapRow {
  period_id: string;
  period_name: string;
  amount_per_student: number;
  due_date: Date | string;
  is_active: boolean;
  created_at: Date | string;
  total_members: number;
  paid_count: number;
  pending_count: number;
  collected_amount: number;
  target_amount: number;
}

function mapPeriodRow(row: PeriodRekapRow) {
  const cleanName = row.period_name.replace(/\s*\(Aktif\)/i, '').trim();
  const totalMhs = Number(row.total_members) || 0;
  const lunasCount = Number(row.paid_count) || 0;
  const targetPercent = totalMhs > 0 ? Math.round((lunasCount / totalMhs) * 100) : 0;

  return {
    id: row.period_id,
    name: cleanName,
    label: row.is_active ? `${cleanName} (Aktif)` : cleanName,
    cost: formatRupiahDigits(row.amount_per_student),
    amountPerStudent: Number(row.amount_per_student),
    dueDate: formatISOToIndonesianDate(row.due_date),
    createdAt: new Date(row.created_at).getTime(),
    isActive: Boolean(row.is_active),
    targetPercent,
    lunasCount,
    pendingCount: Number(row.pending_count) || 0,
    totalMhs,
    collected: formatRupiah(Number(row.collected_amount) || 0),
    target: formatRupiah(Number(row.target_amount) || 0),
  };
}

async function fetchMappedPeriods() {
  const result = await query<PeriodRekapRow>(
    `SELECT * FROM v_period_rekap ORDER BY created_at DESC`
  );
  return result.rows.map(mapPeriodRow);
}

async function fetchMappedPeriodById(id: string) {
  const result = await query<PeriodRekapRow>(
    `SELECT * FROM v_period_rekap WHERE period_id = $1 LIMIT 1`,
    [id]
  );
  return result.rows[0] ? mapPeriodRow(result.rows[0]) : null;
}

// GET /api/periods — Semua periode beserta statistik pembayarannya dari PostgreSQL
router.get('/', requireAuth, async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const periods = await fetchMappedPeriods();
    const active = periods.find((p) => p.isActive) || periods[0] || null;
    res.json({
      success: true,
      periods,
      activePeriodId: active?.id || '',
    });
  } catch (error) {
    console.error('Get periods error:', error);
    res.status(500).json({ success: false, message: 'Gagal memuat daftar periode kas.' });
  }
});

// POST /api/periods — Buka & aktifkan periode kas baru (khusus Bendahara)
router.post('/', requireAuth, requireBendahara, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const rawName = String(req.body?.name || '').replace(/\s*\(Aktif\)/i, '').trim();
    const amountPerStudent = parseRupiahToInt(req.body?.cost ?? req.body?.amountPerStudent, 15000);
    const dueDateISO = parseIndonesianDateToISO(req.body?.dueDate);

    if (!rawName) {
      res.status(400).json({ success: false, message: 'Nama periode wajib diisi.' });
      return;
    }

    if (amountPerStudent <= 0) {
      res.status(400).json({ success: false, message: 'Tarif iuran kas harus lebih dari 0.' });
      return;
    }

    const createdId = await withTransaction(async (client) => {
      await client.query(`UPDATE periods SET is_active = FALSE WHERE is_active = TRUE`);
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO periods (name, amount_per_student, due_date, is_active, created_by)
         VALUES ($1, $2, $3, TRUE, $4)
         RETURNING id`,
        [rawName, amountPerStudent, dueDateISO, req.user!.id]
      );
      return inserted.rows[0].id;
    });

    const period = await fetchMappedPeriodById(createdId);
    res.status(201).json({ success: true, period });
  } catch (error) {
    console.error('Create period error:', error);
    res.status(500).json({ success: false, message: 'Gagal membuat periode kas baru.' });
  }
});

// PUT /api/periods/:id — Perbarui data periode (khusus Bendahara)
router.put('/:id', requireAuth, requireBendahara, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const periodId = String(req.params.id);
    const existingRes = await query<{
      id: string;
      name: string;
      amount_per_student: number;
      due_date: Date | string;
    }>(`SELECT id, name, amount_per_student, due_date FROM periods WHERE id = $1 LIMIT 1`, [periodId]);

    const existing = existingRes.rows[0];
    if (!existing) {
      res.status(404).json({ success: false, message: 'Periode tidak ditemukan.' });
      return;
    }

    const nextName =
      req.body?.name !== undefined
        ? String(req.body.name).replace(/\s*\(Aktif\)/i, '').trim()
        : existing.name;
    const nextAmount =
      req.body?.cost !== undefined || req.body?.amountPerStudent !== undefined
        ? parseRupiahToInt(req.body?.cost ?? req.body?.amountPerStudent, existing.amount_per_student)
        : existing.amount_per_student;
    const nextDueDate =
      req.body?.dueDate !== undefined
        ? parseIndonesianDateToISO(req.body.dueDate)
        : String(existing.due_date).slice(0, 10);

    if (!nextName || nextAmount <= 0) {
      res.status(400).json({ success: false, message: 'Nama periode dan tarif valid wajib diisi.' });
      return;
    }

    await query(
      `UPDATE periods SET name = $1, amount_per_student = $2, due_date = $3 WHERE id = $4`,
      [nextName, nextAmount, nextDueDate, periodId]
    );

    const period = await fetchMappedPeriodById(periodId);
    res.json({ success: true, period });
  } catch (error) {
    console.error('Update period error:', error);
    res.status(500).json({ success: false, message: 'Gagal memperbarui periode kas.' });
  }
});

// PATCH /api/periods/:id/activate — Setel satu periode menjadi aktif (khusus Bendahara)
router.patch('/:id/activate', requireAuth, requireBendahara, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const periodId = String(req.params.id);
    const found = await query<{ id: string }>(`SELECT id FROM periods WHERE id = $1 LIMIT 1`, [periodId]);
    if (!found.rowCount) {
      res.status(404).json({ success: false, message: 'Periode tidak ditemukan.' });
      return;
    }

    await withTransaction(async (client) => {
      await client.query(`UPDATE periods SET is_active = FALSE WHERE is_active = TRUE`);
      await client.query(`UPDATE periods SET is_active = TRUE WHERE id = $1`, [periodId]);
    });

    const period = await fetchMappedPeriodById(periodId);
    res.json({ success: true, period });
  } catch (error) {
    console.error('Activate period error:', error);
    res.status(500).json({ success: false, message: 'Gagal mengaktifkan periode.' });
  }
});

// DELETE /api/periods/:id — Hapus satu periode (khusus Bendahara)
router.delete('/:id', requireAuth, requireBendahara, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const periodId = String(req.params.id);
    await withTransaction(async (client) => {
      const deleted = await client.query<{ is_active: boolean }>(
        `DELETE FROM periods WHERE id = $1 RETURNING is_active`,
        [periodId]
      );
      if (deleted.rows[0]?.is_active) {
        const nextLatest = await client.query<{ id: string }>(
          `SELECT id FROM periods ORDER BY created_at DESC LIMIT 1`
        );
        if (nextLatest.rows[0]) {
          await client.query(`UPDATE periods SET is_active = TRUE WHERE id = $1`, [
            nextLatest.rows[0].id,
          ]);
        }
      }
    });

    res.json({ success: true });
  } catch (error) {
    console.error('Delete period error:', error);
    res.status(500).json({ success: false, message: 'Gagal menghapus periode kas.' });
  }
});

// DELETE /api/periods — Hapus seluruh periode (khusus Bendahara)
router.delete('/', requireAuth, requireBendahara, async (_req: AuthenticatedRequest, res: Response) => {
  try {
    await query(`DELETE FROM periods`);
    res.json({ success: true });
  } catch (error) {
    console.error('Delete all periods error:', error);
    res.status(500).json({ success: false, message: 'Gagal menghapus semua periode kas.' });
  }
});

export default router;

