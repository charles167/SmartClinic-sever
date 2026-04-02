import { Router, Response, NextFunction } from 'express';
import { pool } from '../db/index.js';
import { authenticate, requireRole, AuthRequest } from '../middleware/auth.js';

const router = Router();
router.use(authenticate, requireRole('admin'));

// ── Students ──────────────────────────────────────────────────────────────────

router.get('/students', async (_req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { rows } = await pool.query(
      `SELECT u.id, u.name, u.email, u.created_at,
              s.matric_no, s.department, s.level, s.phone, s.status
       FROM users u
       JOIN students s ON s.id = u.id
       ORDER BY u.name`,
    );
    res.json(rows);
  } catch (err) { next(err); }
});

router.patch('/students/:id/status', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { status } = req.body as { status: string };
    if (!['active', 'suspended'].includes(status)) {
      res.status(400).json({ error: 'status must be active or suspended' }); return;
    }
    const { rowCount } = await pool.query('UPDATE students SET status = $1 WHERE id = $2', [status, req.params.id]);
    if (!rowCount) { res.status(404).json({ error: 'Student not found' }); return; }
    res.json({ message: 'Student status updated' });
  } catch (err) { next(err); }
});

// ── Doctors ───────────────────────────────────────────────────────────────────

router.get('/doctors', async (_req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { rows } = await pool.query(
      `SELECT u.id, u.name, u.email, u.created_at,
              d.specialization, d.phone, d.availability, d.rating, d.status
       FROM users u
       JOIN doctors d ON d.id = u.id
       ORDER BY u.name`,
    );
    res.json(rows);
  } catch (err) { next(err); }
});

router.patch('/doctors/:id/status', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { status } = req.body as { status: string };
    if (!['pending', 'approved', 'suspended'].includes(status)) {
      res.status(400).json({ error: 'status must be pending, approved, or suspended' }); return;
    }
    const { rowCount } = await pool.query('UPDATE doctors SET status = $1 WHERE id = $2', [status, req.params.id]);
    if (!rowCount) { res.status(404).json({ error: 'Doctor not found' }); return; }
    res.json({ message: 'Doctor status updated' });
  } catch (err) { next(err); }
});

// ── Dashboard stats ───────────────────────────────────────────────────────────

router.get('/stats', async (_req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { rows: [stats] } = await pool.query(`
      SELECT
        (SELECT COUNT(*) FROM students)                               AS total_students,
        (SELECT COUNT(*) FROM doctors   WHERE status = 'approved')   AS active_doctors,
        (SELECT COUNT(*) FROM doctors   WHERE status = 'pending')    AS pending_doctors,
        (SELECT COUNT(*) FROM complaints WHERE status != 'resolved') AS open_complaints,
        (SELECT COUNT(*) FROM appointments WHERE status = 'pending') AS pending_appointments
    `);
    res.json(stats);
  } catch (err) { next(err); }
});

export default router;
