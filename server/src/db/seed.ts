import bcrypt from 'bcryptjs';
import { pool } from './pool';
import { runMigrations } from './migrate';

async function seed(): Promise<void> {
  await runMigrations();

  // Seed akun Bendahara default hanya jika belum ada akun bendahara aktif
  const existingBendahara = await pool.query(
    `SELECT id FROM users WHERE role = 'bendahara' AND is_active = TRUE LIMIT 1`
  );

  if (existingBendahara.rowCount === 0) {
    const passwordHash = await bcrypt.hash('password123', 10);
    await pool.query(
      `INSERT INTO users (name, nim, username, password_hash, role)
       VALUES ($1, $2, $3, $4, 'bendahara')
       ON CONFLICT (username) DO NOTHING`,
      ['Mohammad Husi', '1234567890', 'bendahara', passwordHash]
    );
    console.log('Seed akun Bendahara default (username: bendahara, pass: password123) berhasil.');
  } else {
    console.log('Akun Bendahara sudah tersedia, skip seed.');
  }
}

if (require.main === module) {
  seed()
    .then(() => pool.end())
    .catch((err) => {
      console.error('Gagal menjalankan seed PostgreSQL:', err);
      process.exit(1);
    });
}

