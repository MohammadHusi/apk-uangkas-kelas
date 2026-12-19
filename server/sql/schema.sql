-- ============================================================================
-- Skema Database Relasional PostgreSQL: Uang Kas Kelas (kaskelas)
-- Terintegrasi untuk Mahasiswa dan Bendahara (Dual Peran: Anggota + Admin)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Fungsi trigger otomatis untuk memperbarui kolom updated_at
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 2. Tabel users (Menyimpan seluruh anggota kelas: mahasiswa & 1 bendahara)
--    Bendahara tetap bagian dari anggota kelas yang memiliki tagihan iuran pribadi
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) NOT NULL,
  nim VARCHAR(30) NOT NULL UNIQUE,
  username VARCHAR(50) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'mahasiswa' CHECK (role IN ('mahasiswa', 'bendahara')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  failed_login_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Aturan bisnis: Maksimal 1 akun dengan role 'bendahara' dalam satu kelas
CREATE UNIQUE INDEX IF NOT EXISTS uq_users_single_bendahara
  ON users (role)
  WHERE role = 'bendahara' AND is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_users_role ON users (role);
CREATE INDEX IF NOT EXISTS idx_users_username_lower ON users (LOWER(username));

DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

-- 3. Tabel periods (Periode / pekan tagihan iuran kas)
CREATE TABLE IF NOT EXISTS periods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL,
  amount_per_student INTEGER NOT NULL CHECK (amount_per_student > 0),
  due_date DATE NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  created_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Maksimal hanya 1 periode yang aktif pada satu waktu
CREATE UNIQUE INDEX IF NOT EXISTS uq_periods_single_active
  ON periods (is_active)
  WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_periods_created_at ON periods (created_at DESC);

DROP TRIGGER IF EXISTS trg_periods_updated_at ON periods;
CREATE TRIGGER trg_periods_updated_at
  BEFORE UPDATE ON periods
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

-- 4. Tabel payments (Relasi pembayaran antara users & periods)
CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  period_id UUID NOT NULL REFERENCES periods(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status VARCHAR(20) NOT NULL DEFAULT 'belum_lunas'
    CHECK (status IN ('belum_lunas', 'pending', 'lunas', 'susulan')),
  amount_paid INTEGER NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
  requested_at TIMESTAMPTZ NULL,
  paid_at TIMESTAMPTZ NULL,
  verified_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
  note TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_payments_period_student UNIQUE (period_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_payments_period_id ON payments (period_id);
CREATE INDEX IF NOT EXISTS idx_payments_student_id ON payments (student_id);
CREATE INDEX IF NOT EXISTS idx_payments_status ON payments (status);

DROP TRIGGER IF EXISTS trg_payments_updated_at ON payments;
CREATE TRIGGER trg_payments_updated_at
  BEFORE UPDATE ON payments
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

-- 5. Tabel expenses (Pengeluaran kas kelas yang dicatat Bendahara)
CREATE TABLE IF NOT EXISTS expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(200) NOT NULL,
  category VARCHAR(60) NOT NULL DEFAULT 'Operasional Kas',
  amount INTEGER NOT NULL CHECK (amount > 0),
  expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
  icon VARCHAR(50) NULL DEFAULT 'payments',
  created_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses (expense_date DESC, created_at DESC);

DROP TRIGGER IF EXISTS trg_expenses_updated_at ON expenses;
CREATE TRIGGER trg_expenses_updated_at
  BEFORE UPDATE ON expenses
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

-- 6. Views ringkasan untuk audit langsung di PostgreSQL
CREATE OR REPLACE VIEW v_period_rekap AS
SELECT
  p.id AS period_id,
  p.name AS period_name,
  p.amount_per_student,
  p.due_date,
  p.is_active,
  p.created_at,
  COUNT(u.id)::INTEGER AS total_members,
  COUNT(pay.id) FILTER (WHERE pay.status IN ('lunas', 'susulan'))::INTEGER AS paid_count,
  COUNT(pay.id) FILTER (WHERE pay.status = 'pending')::INTEGER AS pending_count,
  COALESCE(SUM(pay.amount_paid) FILTER (WHERE pay.status IN ('lunas', 'susulan')), 0)::INTEGER AS collected_amount,
  (COUNT(u.id) * p.amount_per_student)::INTEGER AS target_amount
FROM periods p
CROSS JOIN users u
LEFT JOIN payments pay
  ON pay.period_id = p.id AND pay.student_id = u.id
WHERE u.is_active = TRUE
GROUP BY p.id, p.name, p.amount_per_student, p.due_date, p.is_active, p.created_at;

CREATE OR REPLACE VIEW v_kas_summary AS
SELECT
  COALESCE((SELECT SUM(amount_paid) FROM payments WHERE status IN ('lunas', 'susulan')), 0)::INTEGER AS total_masuk,
  COALESCE((SELECT SUM(amount) FROM expenses), 0)::INTEGER AS total_keluar,
  (
    COALESCE((SELECT SUM(amount_paid) FROM payments WHERE status IN ('lunas', 'susulan')), 0) -
    COALESCE((SELECT SUM(amount) FROM expenses), 0)
  )::INTEGER AS saldo_bersih,
  (SELECT COUNT(*) FROM users WHERE is_active = TRUE)::INTEGER AS total_members;

