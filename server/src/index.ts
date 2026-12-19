import express from 'express';
import cors from 'cors';
import { env } from './config/env';
import { pool } from './db/pool';
import authRoutes from './routes/auth.routes';
import studentsRoutes from './routes/students.routes';
import periodsRoutes from './routes/periods.routes';
import paymentsRoutes from './routes/payments.routes';
import expensesRoutes from './routes/expenses.routes';
import summaryRoutes from './routes/summary.routes';

const app = express();

const allowedOrigins = env.corsOrigin
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins.includes('*') ? true : allowedOrigins,
    credentials: true,
  })
);
app.use(express.json());

app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ success: true, status: 'ok', database: 'postgresql' });
  } catch (error) {
    console.error('Healthcheck database error:', error);
    res.status(500).json({
      success: false,
      status: 'error',
      message: 'Tidak dapat terhubung ke PostgreSQL lokal.',
    });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/students', studentsRoutes);
app.use('/api/periods', periodsRoutes);
app.use('/api/payments', paymentsRoutes);
app.use('/api/expenses', expensesRoutes);
app.use('/api/summary', summaryRoutes);

app.use((_req, res) => {
  res.status(404).json({ success: false, message: 'Endpoint API tidak ditemukan.' });
});

app.listen(env.port, '0.0.0.0', () => {
  console.log(`Kas Kelas API server berjalan di http://0.0.0.0:${env.port}/api`);
});

