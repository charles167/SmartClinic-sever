import { Router, Response, NextFunction } from 'express';
import { pool } from '../db/index.js';
import { authenticate, AuthRequest } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

// ── GET /api/doctors ── returns approved doctors (any authenticated user) ─────
router.get('/doctors', async (_req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { rows } = await pool.query(
      `SELECT u.id, u.name, u.email, u.last_seen,
              d.specialization, d.rating, d.status,
              CASE
                WHEN u.last_seen IS NULL OR u.last_seen < NOW() - INTERVAL '15 minutes' THEN 'offline'
                WHEN u.last_seen < NOW() - INTERVAL '2 minutes' THEN 'busy'
                ELSE d.availability
              END AS availability
       FROM users u
       JOIN doctors d ON d.id = u.id
       WHERE d.status = 'approved'
       ORDER BY
         CASE WHEN u.last_seen > NOW() - INTERVAL '2 minutes' THEN 0
              WHEN u.last_seen > NOW() - INTERVAL '15 minutes' THEN 1
              ELSE 2 END,
         u.name`,
    );
    res.json(rows);
  } catch (err) { next(err); }
});

// ── GET /api/students ── returns active students (any authenticated user) ─────
router.get('/students', async (_req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { rows } = await pool.query(
      `SELECT u.id, u.name, u.email, u.last_seen,
              s.matric_no, s.department, s.level, s.status,
              CASE
                WHEN u.last_seen IS NULL OR u.last_seen < NOW() - INTERVAL '15 minutes' THEN 'offline'
                WHEN u.last_seen < NOW() - INTERVAL '2 minutes' THEN 'busy'
                ELSE 'online'
              END AS availability
       FROM users u
       JOIN students s ON s.id = u.id
       WHERE s.status = 'active'
       ORDER BY u.name`,
    );
    res.json(rows);
  } catch (err) { next(err); }
});

// ── GET /api/ping ── heartbeat to keep presence alive ────────────────────────
// (last_seen is already updated in authenticate middleware, this just confirms)
router.get('/ping', (_req: AuthRequest, res: Response) => {
  res.json({ ok: true, ts: new Date().toISOString() });
});

// ── PATCH /api/doctors/availability ── doctor sets their own availability ─────
router.patch('/doctors/availability', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { availability } = req.body as { availability: string };
    if (!['online', 'busy', 'offline'].includes(availability)) {
      res.status(400).json({ error: 'Invalid availability value' }); return;
    }
    await pool.query('UPDATE doctors SET availability = $1 WHERE id = $2', [availability, req.user!.id]);
    res.json({ availability });
  } catch (err) { next(err); }
});

export default router;
