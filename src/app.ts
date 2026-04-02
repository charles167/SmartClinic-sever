import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import dotenv from 'dotenv';

dotenv.config();

import authRouter         from './routes/auth.js';
import complaintsRouter   from './routes/complaints.js';
import appointmentsRouter from './routes/appointments.js';
import prescriptionsRouter from './routes/prescriptions.js';
import medicalRecordsRouter from './routes/medicalRecords.js';
import conversationsRouter from './routes/conversations.js';
import adminRouter         from './routes/admin.js';
import usersRouter         from './routes/users.js';
import { errorHandler }   from './middleware/errorHandler.js';

const app = express();

// ── Security headers ──────────────────────────────────────────────────────────
app.use(helmet());

// ── CORS ──────────────────────────────────────────────────────────────────────
const allowedOrigins = [
  process.env.CLIENT_ORIGIN ?? 'http://localhost:3000',
  process.env.ADMIN_ORIGIN  ?? 'http://localhost:3001',
];
app.use(cors({
  origin: (origin, cb) => {
    // Allow requests with no origin (e.g. curl, mobile apps)
    if (!origin || allowedOrigins.includes(origin)) cb(null, true);
    else cb(new Error(`CORS: ${origin} not allowed`));
  },
  credentials: true,
}));

// ── Body parsing ──────────────────────────────────────────────────────────────
app.use(express.json({ limit: '1mb' }));

// ── Health check ──────────────────────────────────────────────────────────────
app.get('/health', (_req, res) => res.json({ status: 'ok' }));

// ── Routes ────────────────────────────────────────────────────────────────────
app.use('/api/auth',           authRouter);
app.use('/api/complaints',     complaintsRouter);
app.use('/api/appointments',   appointmentsRouter);
app.use('/api/prescriptions',  prescriptionsRouter);
app.use('/api/medical-records', medicalRecordsRouter);
app.use('/api/conversations',  conversationsRouter);
app.use('/api/admin',          adminRouter);
app.use('/api',                usersRouter);

// ── 404 ───────────────────────────────────────────────────────────────────────
app.use((_req, res) => res.status(404).json({ error: 'Not found' }));

// ── Error handler ─────────────────────────────────────────────────────────────
app.use(errorHandler);

export default app;
