import fs from 'fs';
import path from 'path';
import { pool } from './pool';

export async function runMigrations(): Promise<void> {
  const schemaPath = path.resolve(__dirname, '../../sql/schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');
  await pool.query(sql);
}

if (require.main === module) {
  runMigrations()
    .then(() => {
      console.log('Migrasi schema PostgreSQL berhasil dijalankan.');
      return pool.end();
    })
    .catch((err) => {
      console.error('Gagal menjalankan migrasi PostgreSQL:', err);
      process.exit(1);
    });
}

