import { Router, Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import { pool } from '../db/index.js';
import { authenticate, AuthRequest } from '../middleware/auth.js';
import type { JwtPayload } from '../types/index.js';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 min
  max: 20,
  message: { error: 'Too many attempts, please try again later' },
  standardHeaders: true,
  legacyHeaders: false,
});

function signToken(payload: JwtPayload): string {
  return jwt.sign(payload, process.env.JWT_SECRET!, { expiresIn: '7d' });
}

// ── POST /api/auth/register ────────────────────────────────────────────────────
router.post('/register', authLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email, password, name, role, matricNo, department, level, specialization, phone } = req.body as Record<string, string>;

    if (!email || !password || !name || !role) {
      res.status(400).json({ error: 'email, password, name and role are required' });
      return;
    }
    if (!['student', 'doctor'].includes(role)) {
      res.status(400).json({ error: 'role must be student or doctor' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters' });
      return;
    }
    if (role === 'student' && (!matricNo || !department || !level)) {
      res.status(400).json({ error: 'matricNo, department and level are required for students' });
      return;
    }
    if (role === 'doctor' && !specialization) {
      res.status(400).json({ error: 'specialization is required for doctors' });
      return;
    }

    const existing = await pool.query('SELECT id FROM users WHERE email = $1', [email.toLowerCase()]);
    if (existing.rows.length > 0) {
      res.status(409).json({ error: 'Email already registered' });
      return;
    }

    const hash = await bcrypt.hash(password, 12);

    const { rows: [user] } = await pool.query<{ id: string; email: string; name: string; role: string }>(
      `INSERT INTO users (email, password_hash, name, role)
       VALUES ($1, $2, $3, $4)
       RETURNING id, email, name, role`,
      [email.toLowerCase(), hash, name.trim(), role],
    );

    if (role === 'student') {
      await pool.query(
        `INSERT INTO students (id, matric_no, department, level, phone)
         VALUES ($1, $2, $3, $4, $5)`,
        [user.id, matricNo.toUpperCase(), department, parseInt(level, 10), phone ?? null],
      );
    } else {
      await pool.query(
        `INSERT INTO doctors (id, specialization, phone)
         VALUES ($1, $2, $3)`,
        [user.id, specialization, phone ?? null],
      );
    }

    const token = signToken({ id: user.id, email: user.email, name: user.name, role: user.role as JwtPayload['role'] });
    res.status(201).json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  } catch (err) {
    next(err);
  }
});

// ── POST /api/auth/login ───────────────────────────────────────────────────────
// Accepts { email, password } OR { matricNo, password } for students
router.post('/login', authLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email, matricNo, password } = req.body as { email?: string; matricNo?: string; password: string };

    if ((!email && !matricNo) || !password) {
      res.status(400).json({ error: 'email (or matricNo) and password are required' });
      return;
    }

    let query: string;
    let param: string;
    if (matricNo) {
      query = `SELECT u.id, u.email, u.name, u.role, u.password_hash
               FROM users u JOIN students s ON s.id = u.id
               WHERE LOWER(s.matric_no) = $1`;
      param = matricNo.toLowerCase();
    } else {
      query = 'SELECT id, email, name, role, password_hash FROM users WHERE email = $1';
      param = email!.toLowerCase();
    }

    const { rows } = await pool.query<{ id: string; email: string; name: string; role: string; password_hash: string }>(query, [param]);

    const user = rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }

    const token = signToken({ id: user.id, email: user.email, name: user.name, role: user.role as JwtPayload['role'] });
    res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  } catch (err) {
    next(err);
  }
});

// ── GET /api/auth/me ───────────────────────────────────────────────────────────
router.get('/me', authenticate, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { rows } = await pool.query(
      `SELECT u.id, u.email, u.name, u.role, u.created_at,
              s.matric_no, s.department, s.level, s.phone AS s_phone, s.status AS s_status,
              d.specialization, d.phone AS d_phone, d.availability, d.rating, d.status AS d_status
       FROM users u
       LEFT JOIN students s ON s.id = u.id
       LEFT JOIN doctors  d ON d.id = u.id
       WHERE u.id = $1`,
      [req.user!.id],
    );

    const row = rows[0];
    if (!row) { res.status(404).json({ error: 'User not found' }); return; }

    const base = { id: row.id, email: row.email, name: row.name, role: row.role, createdAt: row.created_at };
    if (row.role === 'student') {
      res.json({ ...base, matricNo: row.matric_no, department: row.department, level: row.level, phone: row.s_phone, status: row.s_status });
    } else if (row.role === 'doctor') {
      res.json({ ...base, specialization: row.specialization, phone: row.d_phone, availability: row.availability, rating: row.rating, status: row.d_status });
    } else {
      res.json(base);
    }
  } catch (err) {
    next(err);
  }
});

export default router;
