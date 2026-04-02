import { Router, Response, NextFunction } from 'express';
import { pool } from '../db/index.js';
import { authenticate, requireRole, AuthRequest } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

// ── GET /api/complaints ────────────────────────────────────────────────────────
// student → own; doctor → own + unassigned; admin → all
router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { role, id } = req.user!;
    let query: string;
    let params: unknown[];

    if (role === 'student') {
      query = `SELECT * FROM complaints WHERE student_id = $1 ORDER BY created_at DESC`;
      params = [id];
    } else if (role === 'doctor') {
      query = `SELECT * FROM complaints WHERE doctor_id = $1 OR doctor_id IS NULL ORDER BY created_at DESC`;
      params = [id];
    } else {
      query = `SELECT * FROM complaints ORDER BY created_at DESC`;
      params = [];
    }

    const { rows } = await pool.query(query, params);
    res.json(rows);
  } catch (err) { next(err); }
});

// ── GET /api/complaints/:id ────────────────────────────────────────────────────
router.get('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { rows } = await pool.query('SELECT * FROM complaints WHERE id = $1', [req.params.id]);
    if (!rows[0]) { res.status(404).json({ error: 'Not found' }); return; }
    res.json(rows[0]);
  } catch (err) { next(err); }
});

// ── POST /api/complaints ───────────────────────────────────────────────────────
router.post('/', requireRole('student'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { description, symptoms, priority, aiAnalysis } = req.body as {
      description: string; symptoms: string[]; priority: string; aiAnalysis?: string;
    };

    if (!description || !priority) {
      res.status(400).json({ error: 'description and priority are required' }); return;
    }

    const { rows: [complaint] } = await pool.query(
      `INSERT INTO complaints (student_id, student_name, description, symptoms, priority, ai_analysis)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [req.user!.id, req.user!.name, description, symptoms ?? [], priority, aiAnalysis ?? null],
    );

    res.status(201).json(complaint);
  } catch (err) { next(err); }
});

// ── PATCH /api/complaints/:id ──────────────────────────────────────────────────
// doctor: claim (set doctor_id, status=in_progress) or resolve
// admin: any status update
router.patch('/:id', requireRole('doctor', 'admin'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { status, claim } = req.body as { status?: string; claim?: boolean };
    const { id: userId, role } = req.user!;

    const { rows: [existing] } = await pool.query('SELECT * FROM complaints WHERE id = $1', [req.params.id]);
    if (!existing) { res.status(404).json({ error: 'Not found' }); return; }

    if (role === 'doctor') {
      if (claim) {
        // Claim unassigned complaint
        if (existing.doctor_id) { res.status(409).json({ error: 'Complaint already claimed' }); return; }
        const { rows: [updated] } = await pool.query(
          `UPDATE complaints SET doctor_id = $1, status = 'in_progress', updated_at = NOW()
           WHERE id = $2 RETURNING *`,
          [userId, req.params.id],
        );
        res.json(updated); return;
      }
      if (existing.doctor_id !== userId) {
        res.status(403).json({ error: 'Not your complaint' }); return;
      }
    }

    if (status && !['pending', 'in_progress', 'resolved'].includes(status)) {
      res.status(400).json({ error: 'Invalid status' }); return;
    }

    const { rows: [updated] } = await pool.query(
      `UPDATE complaints SET status = COALESCE($1, status), updated_at = NOW()
       WHERE id = $2 RETURNING *`,
      [status ?? null, req.params.id],
    );
    res.json(updated);
  } catch (err) { next(err); }
});

export default router;
