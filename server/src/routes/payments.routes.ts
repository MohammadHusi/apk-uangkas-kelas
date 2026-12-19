import { Router, Response } from 'express';
import { query, withTransaction } from '../db/pool';
import {
  AuthenticatedRequest,
  requireAuth,
  requireBendahara,
} from '../middleware/auth';
import { formatTimestampLabel } from '../utils/format';

const router = Router();

interface PaymentJoinedRow {
  id: string;
  period_id: string;
  student_id: string;
  student_nim: string;
  student_name: string;
  student_username: string;
  status: 'belum_lunas' | 'pending' | 'lunas' | 'susulan';
  amount_paid: number;
  requested_at: Date | null;
  paid_at: Date | null;
  verified_by: string | null;
  note: string | null;
}

function formatDateOnlyShort(d: Date): string {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const wib = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  return `${wib.getUTCDate()} ${months[wib.getUTCMonth()] || 'Jan'} ${wib.getUTCFullYear()}`;
}

function formatTimeOnlyWIB(d: Date): string {
  const wib = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  const hh = String(wib.getUTCHours()).padStart(2, '0');
  const mm = String(wib.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${mm} WIB`;
}

function mapPaymentRow(row: PaymentJoinedRow) {
  const isPaid = row.status === 'lunas' || row.status === 'susulan';
  const isPending = row.status === 'pending';

  let paidAtLabel: string | undefined;
  if (row.status === 'susulan') {
    paidAtLabel = row.paid_at ? `Bayar Susulan (${formatDateOnlyShort(row.paid_at)})` : 'Bayar Susulan';
  } else if (row.status === 'lunas') {
    paidAtLabel = row.paid_at ? formatTimestampLabel(row.paid_at) : 'Lunas';
  } else if (row.status === 'pending') {
    paidAtLabel = row.requested_at
      ? `Menunggu Verifikasi (${formatTimeOnlyWIB(row.requested_at)})`
      : 'Menunggu Verifikasi';
  }

  return {
    id: row.id,
    periodId: row.period_id,
    studentId: row.student_id,
    studentNim: row.student_nim,
    studentName: row.student_name,
    studentUsername: row.student_username,
    status: row.status,
    amountPaid: Number(row.amount_paid) || 0,
    isPaid,
    isPending,
    isSusulan: row.status === 'susulan',
    paidAt: paidAtLabel,
    note: row.note || undefined,
  };
}

// GET /api/payments — Ambil seluruh catatan pembayaran yang terintegrasi dengan users & periods
router.get('/', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const periodId = req.query.periodId ? String(req.query.periodId) : null;
    const params: unknown[] = [];
    let whereClause = '';
    if (periodId) {
      params.push(periodId);
      whereClause = 'WHERE pay.period_id = $1';
    }

    const result = await query<PaymentJoinedRow>(
      `SELECT
         pay.id,
         pay.period_id,
         pay.student_id,
         u.nim AS student_nim,
         u.name AS student_name,
         u.username AS student_username,
         pay.status,
         pay.amount_paid,
         pay.requested_at,
         pay.paid_at,
         pay.verified_by,
         pay.note
       FROM payments pay
       INNER JOIN users u ON u.id = pay.student_id
       INNER JOIN periods p ON p.id = pay.period_id
       ${whereClause}
       ORDER BY pay.updated_at DESC`,
      params
    );

    res.json({
      success: true,
      payments: result.rows.map(mapPaymentRow),
    });
  } catch (error) {
    console.error('Get payments error:', error);
    res.status(500).json({ success: false, message: 'Gagal memuat data pembayaran kas.' });
  }
});

// POST /api/payments/request — Mahasiswa (atau Bendahara sebagai anggota) mengajukan konfirmasi bayar
router.post('/request', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const periodId = String(req.body?.periodId || '').trim();
    const note = req.body?.note ? String(req.body.note).trim() : null;
    const studentId = req.user!.id;

    if (!periodId) {
      res.status(400).json({ success: false, message: 'periodId wajib diisi.' });
      return;
    }

    const payment = await withTransaction(async (client) => {
      const periodRes = await client.query<{ id: string }>(
        `SELECT id FROM periods WHERE id = $1 LIMIT 1`,
        [periodId]
      );
      if (!periodRes.rowCount) {
        throw { status: 404, message: 'Periode kas tidak ditemukan.' };
      }

      const existingRes = await client.query<{ status: string }>(
        `SELECT status FROM payments WHERE period_id = $1 AND student_id = $2 LIMIT 1`,
        [periodId, studentId]
      );
      const existingStatus = existingRes.rows[0]?.status;
      if (existingStatus === 'lunas' || existingStatus === 'susulan') {
        throw { status: 409, message: 'Tagihan Anda untuk periode ini sudah berstatus LUNAS.' };
      }

      await client.query(
        `INSERT INTO payments (period_id, student_id, status, amount_paid, requested_at, paid_at, verified_by, note)
         VALUES ($1, $2, 'pending', 0, NOW(), NULL, NULL, $3)
         ON CONFLICT (period_id, student_id)
         DO UPDATE SET
           status = 'pending',
           amount_paid = 0,
           requested_at = NOW(),
           paid_at = NULL,
           verified_by = NULL,
           note = COALESCE($3, payments.note)`,
        [periodId, studentId, note]
      );

      const joined = await client.query<PaymentJoinedRow>(
        `SELECT
           pay.id, pay.period_id, pay.student_id,
           u.nim AS student_nim, u.name AS student_name, u.username AS student_username,
           pay.status, pay.amount_paid, pay.requested_at, pay.paid_at, pay.verified_by, pay.note
         FROM payments pay
         INNER JOIN users u ON u.id = pay.student_id
         WHERE pay.period_id = $1 AND pay.student_id = $2
         LIMIT 1`,
        [periodId, studentId]
      );
      return mapPaymentRow(joined.rows[0]);
    });

    res.json({ success: true, payment });
  } catch (error: unknown) {
    const customErr = error as { status?: number; message?: string };
    if (customErr?.status) {
      res.status(customErr.status).json({ success: false, message: customErr.message });
      return;
    }
    console.error('Request payment error:', error);
    res.status(500).json({ success: false, message: 'Gagal mengajukan konfirmasi pembayaran.' });
  }
});

// PUT /api/payments — Bendahara menyetujui/menandai lunas/susulan atau membatalkan status pembayaran
router.put('/', requireAuth, requireBendahara, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const periodId = String(req.body?.periodId || '').trim();
    const studentIdInput = req.body?.studentId ? String(req.body.studentId).trim() : '';
    const identifierInput = req.body?.studentIdentifier
      ? String(req.body.studentIdentifier).trim().toLowerCase()
      : '';
    const status = String(req.body?.status || '').trim() as
      | 'belum_lunas'
      | 'pending'
      | 'lunas'
      | 'susulan';
    const note = req.body?.note ? String(req.body.note).trim() : null;

    if (!periodId || (!studentIdInput && !identifierInput)) {
      res.status(400).json({
        success: false,
        message: 'periodId dan studentId/studentIdentifier wajib diisi.',
      });
      return;
    }

    if (!['belum_lunas', 'pending', 'lunas', 'susulan'].includes(status)) {
      res.status(400).json({
        success: false,
        message: 'Status pembayaran tidak valid.',
      });
      return;
    }

    const payment = await withTransaction(async (client) => {
      const periodRes = await client.query<{ id: string; amount_per_student: number }>(
        `SELECT id, amount_per_student FROM periods WHERE id = $1 LIMIT 1`,
        [periodId]
      );
      const period = periodRes.rows[0];
      if (!period) {
        throw { status: 404, message: 'Periode kas tidak ditemukan.' };
      }

      const studentRes = studentIdInput
        ? await client.query<{ id: string }>(
            `SELECT id FROM users WHERE id = $1 AND is_active = TRUE LIMIT 1`,
            [studentIdInput]
          )
        : await client.query<{ id: string }>(
            `SELECT id FROM users
             WHERE is_active = TRUE AND (nim = $1 OR LOWER(username) = $1 OR LOWER(name) = $1)
             LIMIT 1`,
            [identifierInput]
          );

      const student = studentRes.rows[0];
      if (!student) {
        throw { status: 404, message: 'Akun mahasiswa tidak ditemukan.' };
      }

      const isPaid = status === 'lunas' || status === 'susulan';
      const amountPaid = isPaid ? period.amount_per_student : 0;
      const now = new Date();
      const requestedAtVal = status === 'pending' ? now : null;
      const paidAtVal = isPaid ? now : null;
      const verifiedByVal = isPaid ? req.user!.id : null;

      await client.query(
        `INSERT INTO payments (
           period_id, student_id, status, amount_paid, requested_at, paid_at, verified_by, note
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (period_id, student_id)
         DO UPDATE SET
           status = EXCLUDED.status,
           amount_paid = EXCLUDED.amount_paid,
           requested_at = CASE
             WHEN EXCLUDED.status = 'pending' THEN COALESCE(payments.requested_at, EXCLUDED.requested_at)
             WHEN EXCLUDED.status = 'belum_lunas' THEN NULL
             ELSE payments.requested_at
           END,
           paid_at = CASE
             WHEN EXCLUDED.status IN ('lunas', 'susulan') THEN COALESCE(payments.paid_at, EXCLUDED.paid_at)
             ELSE NULL
           END,
           verified_by = EXCLUDED.verified_by,
           note = COALESCE(EXCLUDED.note, payments.note)`,
        [periodId, student.id, status, amountPaid, requestedAtVal, paidAtVal, verifiedByVal, note]
      );

      const joined = await client.query<PaymentJoinedRow>(
        `SELECT
           pay.id, pay.period_id, pay.student_id,
           u.nim AS student_nim, u.name AS student_name, u.username AS student_username,
           pay.status, pay.amount_paid, pay.requested_at, pay.paid_at, pay.verified_by, pay.note
         FROM payments pay
         INNER JOIN users u ON u.id = pay.student_id
         WHERE pay.period_id = $1 AND pay.student_id = $2
         LIMIT 1`,
        [periodId, student.id]
      );
      return mapPaymentRow(joined.rows[0]);
    });

    res.json({ success: true, payment });
  } catch (error: unknown) {
    const customErr = error as { status?: number; message?: string };
    if (customErr?.status) {
      res.status(customErr.status).json({ success: false, message: customErr.message });
      return;
    }
    console.error('Update payment error:', error);
    res.status(500).json({ success: false, message: 'Gagal memperbarui status pembayaran.' });
  }
});

export default router;

