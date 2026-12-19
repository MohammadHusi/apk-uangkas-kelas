import { Router, Response } from 'express';
import { query } from '../db/pool';
import {
  AuthenticatedRequest,
  requireAuth,
  requireBendahara,
} from '../middleware/auth';
import {
  formatISOToIndonesianDate,
  formatRupiahDigits,
  getTodayWIBISO,
  parseIndonesianDateToISO,
  parseRupiahToInt,
} from '../utils/format';

const router = Router();

interface ExpenseJoinedRow {
  id: string;
  title: string;
  category: string;
  amount: number;
  expense_date: Date | string;
  icon: string | null;
  created_by: string | null;
  author_name: string | null;
  created_at: Date;
}

function mapExpenseRow(row: ExpenseJoinedRow) {
  const isWithin24Hours = Date.now() - new Date(row.created_at).getTime() < 24 * 60 * 60 * 1000;
  return {
    id: row.id,
    title: row.title,
    date: formatISOToIndonesianDate(row.expense_date),
    category: row.category || 'Operasional Kas',
    author: row.author_name ? `Oleh: ${row.author_name}` : 'Oleh: Bendahara',
    amount: `-Rp ${formatRupiahDigits(row.amount)}`,
    amountNumber: Number(row.amount) || 0,
    icon: row.icon || 'payments',
    isRecent: isWithin24Hours,
  };
}

// GET /api/expenses — Daftar pengeluaran kas yang tercatat di PostgreSQL
router.get('/', requireAuth, async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const result = await query<ExpenseJoinedRow>(
      `SELECT
         e.id, e.title, e.category, e.amount, e.expense_date, e.icon, e.created_by, e.created_at,
         u.name AS author_name
       FROM expenses e
       LEFT JOIN users u ON u.id = e.created_by
       ORDER BY e.expense_date DESC, e.created_at DESC`
    );

    res.json({
      success: true,
      expenses: result.rows.map(mapExpenseRow),
    });
  } catch (error) {
    console.error('Get expenses error:', error);
    res.status(500).json({ success: false, message: 'Gagal memuat riwayat pengeluaran kas.' });
  }
});

// POST /api/expenses — Tambah catatan pengeluaran kas (khusus Bendahara)
router.post('/', requireAuth, requireBendahara, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const title = String(req.body?.title || '').trim();
    const category = String(req.body?.category || 'Operasional Kas').trim();
    const amount = parseRupiahToInt(req.body?.amount, 0);
    const icon = req.body?.icon ? String(req.body.icon).trim() : 'payments';
    const expenseDate =
      req.body?.date && req.body.date !== 'Hari ini'
        ? parseIndonesianDateToISO(req.body.date)
        : getTodayWIBISO();

    if (!title || amount <= 0) {
      res.status(400).json({
        success: false,
        message: 'Deskripsi dan nominal pengeluaran (> 0) wajib diisi.',
      });
      return;
    }

    const inserted = await query<{ id: string }>(
      `INSERT INTO expenses (title, category, amount, expense_date, icon, created_by)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id`,
      [title, category, amount, expenseDate, icon, req.user!.id]
    );

    const joined = await query<ExpenseJoinedRow>(
      `SELECT
         e.id, e.title, e.category, e.amount, e.expense_date, e.icon, e.created_by, e.created_at,
         u.name AS author_name
       FROM expenses e
       LEFT JOIN users u ON u.id = e.created_by
       WHERE e.id = $1
       LIMIT 1`,
      [inserted.rows[0].id]
    );

    res.status(201).json({ success: true, expense: mapExpenseRow(joined.rows[0]) });
  } catch (error) {
    console.error('Create expense error:', error);
    res.status(500).json({ success: false, message: 'Gagal menyimpan data pengeluaran kas.' });
  }
});

// PUT /api/expenses/:id — Edit catatan pengeluaran kas (khusus Bendahara)
router.put('/:id', requireAuth, requireBendahara, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const expenseId = String(req.params.id);
    const existingRes = await query<ExpenseJoinedRow>(
      `SELECT id, title, category, amount, expense_date, icon, created_by, created_at, NULL::text AS author_name
       FROM expenses WHERE id = $1 LIMIT 1`,
      [expenseId]
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      res.status(404).json({ success: false, message: 'Data pengeluaran tidak ditemukan.' });
      return;
    }

    const nextTitle =
      req.body?.title !== undefined ? String(req.body.title).trim() : existing.title;
    const nextCategory =
      req.body?.category !== undefined ? String(req.body.category).trim() : existing.category;
    const nextAmount =
      req.body?.amount !== undefined ? parseRupiahToInt(req.body.amount, existing.amount) : existing.amount;
    const nextIcon =
      req.body?.icon !== undefined ? String(req.body.icon).trim() : existing.icon;

    if (!nextTitle || nextAmount <= 0) {
      res.status(400).json({
        success: false,
        message: 'Deskripsi dan nominal pengeluaran (> 0) wajib diisi.',
      });
      return;
    }

    await query(
      `UPDATE expenses SET title = $1, category = $2, amount = $3, icon = $4 WHERE id = $5`,
      [nextTitle, nextCategory, nextAmount, nextIcon, expenseId]
    );

    const joined = await query<ExpenseJoinedRow>(
      `SELECT
         e.id, e.title, e.category, e.amount, e.expense_date, e.icon, e.created_by, e.created_at,
         u.name AS author_name
       FROM expenses e
       LEFT JOIN users u ON u.id = e.created_by
       WHERE e.id = $1
       LIMIT 1`,
      [expenseId]
    );

    res.json({ success: true, expense: mapExpenseRow(joined.rows[0]) });
  } catch (error) {
    console.error('Update expense error:', error);
    res.status(500).json({ success: false, message: 'Gagal memperbarui pengeluaran kas.' });
  }
});

// DELETE /api/expenses/:id — Hapus satu pengeluaran (khusus Bendahara)
router.delete('/:id', requireAuth, requireBendahara, async (req: AuthenticatedRequest, res: Response) => {
  try {
    await query(`DELETE FROM expenses WHERE id = $1`, [String(req.params.id)]);
    res.json({ success: true });
  } catch (error) {
    console.error('Delete expense error:', error);
    res.status(500).json({ success: false, message: 'Gagal menghapus pengeluaran kas.' });
  }
});

// DELETE /api/expenses — Hapus seluruh pengeluaran (khusus Bendahara)
router.delete('/', requireAuth, requireBendahara, async (_req: AuthenticatedRequest, res: Response) => {
  try {
    await query(`DELETE FROM expenses`);
    res.json({ success: true });
  } catch (error) {
    console.error('Delete all expenses error:', error);
    res.status(500).json({ success: false, message: 'Gagal menghapus semua pengeluaran kas.' });
  }
});

export default router;

