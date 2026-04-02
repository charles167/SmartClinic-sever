import { Router, Response, NextFunction } from 'express';
import { pool } from '../db/index.js';
import { authenticate, AuthRequest } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

// ── GET /api/conversations ─────────────────────────────────────────────────────
router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    const { rows } = await pool.query(
      `SELECT c.*,
              CASE WHEN c.participant_a = $1 THEN ub.name ELSE ua.name END AS other_name,
              CASE WHEN c.participant_a = $1 THEN ub.id   ELSE ua.id   END AS other_id,
              CASE WHEN c.participant_a = $1 THEN ub.role ELSE ua.role END AS other_role,
              CASE WHEN c.participant_a = $1 THEN ub.last_seen ELSE ua.last_seen END AS other_last_seen,
              (SELECT content   FROM messages m WHERE m.conversation_id = c.id ORDER BY created_at DESC LIMIT 1) AS last_message,
              (SELECT created_at FROM messages m WHERE m.conversation_id = c.id ORDER BY created_at DESC LIMIT 1) AS last_message_at,
              (SELECT COUNT(*)  FROM messages m WHERE m.conversation_id = c.id AND m.sender_id != $1 AND m.is_read = FALSE) AS unread_count
       FROM conversations c
       JOIN users ua ON ua.id = c.participant_a
       JOIN users ub ON ub.id = c.participant_b
       WHERE c.participant_a = $1 OR c.participant_b = $1
       ORDER BY last_message_at DESC NULLS LAST`,
      [userId],
    );
    res.json(rows);
  } catch (err) { next(err); }
});

// ── POST /api/conversations ────────────────────────────────────────────────────
// Start or get existing conversation with another user
router.post('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { participantId } = req.body as { participantId: string };
    if (!participantId) { res.status(400).json({ error: 'participantId is required' }); return; }
    if (participantId === req.user!.id) { res.status(400).json({ error: 'Cannot message yourself' }); return; }

    // Ensure consistent ordering for the UNIQUE constraint
    const [a, b] = [req.user!.id, participantId].sort();

    const { rows: [conv] } = await pool.query(
      `INSERT INTO conversations (participant_a, participant_b)
       VALUES ($1, $2)
       ON CONFLICT (participant_a, participant_b) DO UPDATE SET participant_a = EXCLUDED.participant_a
       RETURNING *`,
      [a, b],
    );
    res.status(201).json(conv);
  } catch (err) { next(err); }
});

// ── GET /api/conversations/:id/messages ───────────────────────────────────────
router.get('/:id/messages', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    const { rows: [conv] } = await pool.query('SELECT * FROM conversations WHERE id = $1', [req.params.id]);
    if (!conv || (conv.participant_a !== userId && conv.participant_b !== userId)) {
      res.status(403).json({ error: 'Forbidden' }); return;
    }

    const { rows } = await pool.query(
      `SELECT * FROM messages WHERE conversation_id = $1 ORDER BY created_at ASC`,
      [req.params.id],
    );

    // Mark incoming messages as read
    await pool.query(
      `UPDATE messages SET is_read = TRUE
       WHERE conversation_id = $1 AND sender_id != $2 AND is_read = FALSE`,
      [req.params.id, userId],
    );

    res.json(rows);
  } catch (err) { next(err); }
});

// ── POST /api/conversations/:id/messages ──────────────────────────────────────
router.post('/:id/messages', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    const { content } = req.body as { content: string };
    if (!content?.trim()) { res.status(400).json({ error: 'content is required' }); return; }

    const { rows: [conv] } = await pool.query('SELECT * FROM conversations WHERE id = $1', [req.params.id]);
    if (!conv || (conv.participant_a !== userId && conv.participant_b !== userId)) {
      res.status(403).json({ error: 'Forbidden' }); return;
    }

    const { rows: [msg] } = await pool.query(
      `INSERT INTO messages (conversation_id, sender_id, content)
       VALUES ($1, $2, $3) RETURNING *`,
      [req.params.id, userId, content.trim()],
    );
    res.status(201).json(msg);
  } catch (err) { next(err); }
});

export default router;
