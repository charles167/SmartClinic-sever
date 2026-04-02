import { Router, Response, NextFunction } from 'express';
import { pool } from '../db/index.js';
import { authenticate, requireRole, AuthRequest } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

// ── GET /api/appointments ──────────────────────────────────────────────────────
router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { role, id } = req.user!;
    let query: string;
    let params: unknown[];

    if (role === 'student') {
      query = `SELECT * FROM appointments WHERE student_id = $1 ORDER BY date DESC, time`;
      params = [id];
    } else if (role === 'doctor') {
      query = `SELECT * FROM appointments WHERE doctor_id = $1 ORDER BY date DESC, time`;
      params = [id];
    } else {
      query = `SELECT * FROM appointments ORDER BY date DESC, time`;
      params = [];
    }

    const { rows } = await pool.query(query, params);
    res.json(rows);
  } catch (err) { next(err); }
});

// ── GET /api/appointments/:id ──────────────────────────────────────────────────
router.get('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { rows } = await pool.query('SELECT * FROM appointments WHERE id = $1', [req.params.id]);
    if (!rows[0]) { res.status(404).json({ error: 'Not found' }); return; }
    res.json(rows[0]);
  } catch (err) { next(err); }
});

// ── POST /api/appointments ─────────────────────────────────────────────────────
router.post('/', requireRole('student'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { doctorId, date, time, reason } = req.body as {
      doctorId: string; date: string; time: string; reason: string;
    };

    if (!doctorId || !date || !time || !reason) {
      res.status(400).json({ error: 'doctorId, date, time and reason are required' }); return;
    }

    const { rows: [doctor] } = await pool.query(
      `SELECT u.name FROM users u JOIN doctors d ON d.id = u.id WHERE u.id = $1 AND d.status = 'approved'`,
      [doctorId],
    );
    if (!doctor) { res.status(404).json({ error: 'Doctor not found or not approved' }); return; }

    const { rows: [appt] } = await pool.query(
      `INSERT INTO appointments (student_id, student_name, doctor_id, doctor_name, date, time, reason)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [req.user!.id, req.user!.name, doctorId, doctor.name, date, time, reason],
    );

    res.status(201).json(appt);
  } catch (err) { next(err); }
});

// ── PATCH /api/appointments/:id/status ────────────────────────────────────────
router.patch('/:id/status', requireRole('doctor', 'admin'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { status, notes } = req.body as { status: string; notes?: string };
    const validStatuses = ['pending', 'approved', 'completed', 'rejected'];

    if (!status || !validStatuses.includes(status)) {
      res.status(400).json({ error: `status must be one of: ${validStatuses.join(', ')}` }); return;
    }

    const { rows: [existing] } = await pool.query('SELECT * FROM appointments WHERE id = $1', [req.params.id]);
    if (!existing) { res.status(404).json({ error: 'Not found' }); return; }

    if (req.user!.role === 'doctor' && existing.doctor_id !== req.user!.id) {
      res.status(403).json({ error: 'Not your appointment' }); return;
    }

    const { rows: [updated] } = await pool.query(
      `UPDATE appointments SET status = $1, notes = COALESCE($2, notes) WHERE id = $3 RETURNING *`,
      [status, notes ?? null, req.params.id],
    );
    res.json(updated);
  } catch (err) { next(err); }
});

export default router;
