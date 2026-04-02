import { Router, Response, NextFunction } from 'express';
import { pool } from '../db/index.js';
import { authenticate, requireRole, AuthRequest } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

const BASE_SELECT = `
  SELECT p.*, d.specialization AS doctor_specialization
  FROM prescriptions p
  LEFT JOIN doctors d ON d.id = p.doctor_id
`;

// ── GET /api/prescriptions ─────────────────────────────────────────────────────
router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { role, id } = req.user!;
    let query: string;
    let params: unknown[];

    if (role === 'student') {
      query = `${BASE_SELECT} WHERE p.student_id = $1 ORDER BY p.issued_at DESC`;
      params = [id];
    } else if (role === 'doctor') {
      query = `${BASE_SELECT} WHERE p.doctor_id = $1 ORDER BY p.issued_at DESC`;
      params = [id];
    } else {
      query = `${BASE_SELECT} ORDER BY p.issued_at DESC`;
      params = [];
    }

    const { rows } = await pool.query(query, params);
    res.json(rows);
  } catch (err) { next(err); }
});

// ── GET /api/prescriptions/:id ─────────────────────────────────────────────────
router.get('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { rows } = await pool.query(`${BASE_SELECT} WHERE p.id = $1`, [req.params.id]);
    if (!rows[0]) { res.status(404).json({ error: 'Not found' }); return; }
    res.json(rows[0]);
  } catch (err) { next(err); }
});

// ── POST /api/prescriptions ────────────────────────────────────────────────────
router.post('/', requireRole('doctor'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { studentId, diagnosis, notes, drugs } = req.body as {
      studentId: string; diagnosis: string; notes?: string; drugs: object[];
    };

    if (!studentId || !diagnosis || !Array.isArray(drugs) || drugs.length === 0) {
      res.status(400).json({ error: 'studentId, diagnosis and at least one drug are required' }); return;
    }

    const { rows: [student] } = await pool.query(
      `SELECT u.name FROM users u WHERE u.id = $1 AND u.role = 'student'`,
      [studentId],
    );
    if (!student) { res.status(404).json({ error: 'Student not found' }); return; }

    const { rows: [rx] } = await pool.query(
      `INSERT INTO prescriptions (student_id, student_name, doctor_id, doctor_name, diagnosis, notes, drugs)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
       RETURNING *`,
      [studentId, student.name, req.user!.id, req.user!.name, diagnosis, notes ?? null, JSON.stringify(drugs)],
    );

    res.status(201).json(rx);
  } catch (err) { next(err); }
});

export default router;
