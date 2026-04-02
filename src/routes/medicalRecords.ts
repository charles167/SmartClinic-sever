import { Router, Response, NextFunction } from 'express';
import { pool } from '../db/index.js';
import { authenticate, requireRole, AuthRequest } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

// ── GET /api/medical-records ───────────────────────────────────────────────────
router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { role, id } = req.user!;
    const targetId = role === 'student' ? id : (req.query.studentId as string | undefined);

    if (!targetId) {
      const { rows } = await pool.query('SELECT * FROM medical_records ORDER BY date DESC');
      res.json(rows); return;
    }

    const { rows } = await pool.query(
      'SELECT * FROM medical_records WHERE student_id = $1 ORDER BY date DESC',
      [targetId],
    );
    res.json(rows);
  } catch (err) { next(err); }
});

// ── GET /api/medical-records/:id ──────────────────────────────────────────────
router.get('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { rows } = await pool.query('SELECT * FROM medical_records WHERE id = $1', [req.params.id]);
    if (!rows[0]) { res.status(404).json({ error: 'Not found' }); return; }
    res.json(rows[0]);
  } catch (err) { next(err); }
});

// ── POST /api/medical-records ──────────────────────────────────────────────────
router.post('/', requireRole('doctor', 'admin'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { studentId, title, category, description, date, attachments } = req.body as {
      studentId: string; title: string; category: string;
      description: string; date: string; attachments?: string[];
    };

    if (!studentId || !title || !category || !description || !date) {
      res.status(400).json({ error: 'studentId, title, category, description and date are required' }); return;
    }

    const { rows: [record] } = await pool.query(
      `INSERT INTO medical_records (student_id, title, category, description, date, doctor_name, attachments)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [studentId, title, category, description, date, req.user!.role === 'doctor' ? req.user!.name : null, attachments ?? []],
    );

    res.status(201).json(record);
  } catch (err) { next(err); }
});

export default router;
