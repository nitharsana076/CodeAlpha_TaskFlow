const { pool } = require('../db');

const COMMENT_SELECT_SQL = `
  SELECT c.comment_id, c.task_id, c.user_id,
         u.username, c.comment_text, c.created_at
  FROM comments c
  LEFT JOIN users u ON c.user_id = u.user_id
`;

function parsePositiveInt(value) {
  if (typeof value === 'boolean' || value === null || value === undefined || value === '') {
    return null;
  }
  const str = String(value).trim();
  if (!/^[1-9]\d*$/.test(str)) {
    return null;
  }
  const num = Number(str);
  return Number.isSafeInteger(num) ? num : null;
}

// GET /api/comments/task/:taskId
async function getCommentsByTask(req, res) {
  const taskId = parsePositiveInt(req.params.taskId);
  if (!taskId) {
    return res.status(400).json({ error: 'taskId must be a positive integer.' });
  }

  try {
    const [rows] = await pool.execute(
      `${COMMENT_SELECT_SQL}
       WHERE c.task_id = ?
       ORDER BY c.created_at ASC, c.comment_id ASC`,
      [taskId]
    );

    return res.json(rows);
  } catch (error) {
    console.error('Error fetching comments:', error.code || error.message);
    return res.status(500).json({ error: 'Failed to fetch comments.' });
  }
}

// POST /api/comments
async function createComment(req, res) {
  const body = req.body || {};
  const { task_id, user_id, comment_text } = body;

  const taskId = parsePositiveInt(task_id);
  if (!taskId) {
    return res.status(400).json({ error: 'task_id is required and must be a positive integer.' });
  }

  const userId = parsePositiveInt(user_id);
  if (!userId) {
    return res.status(400).json({ error: 'user_id is required and must be a positive integer.' });
  }

  if (typeof comment_text !== 'string' || comment_text.trim().length === 0) {
    return res.status(400).json({ error: 'comment_text is required and must be a non-empty string.' });
  }
  const trimmedText = comment_text.trim();

  try {
    const [result] = await pool.execute(
      `INSERT INTO comments (task_id, user_id, comment_text)
       VALUES (?, ?, ?)`,
      [taskId, userId, trimmedText]
    );

    const [rows] = await pool.execute(
      `${COMMENT_SELECT_SQL}
       WHERE c.comment_id = ?`,
      [result.insertId]
    );

    const io = req.app.get('io');
    if (io) {
      io.emit('commentAdded', rows[0]);
    }

    return res.status(201).json(rows[0]);
  } catch (error) {
    if (error.code === 'ER_NO_REFERENCED_ROW_2') {
      return res.status(400).json({ error: 'Referenced task_id or user_id does not exist.' });
    }
    console.error('Error creating comment:', error.code || error.message);
    return res.status(500).json({ error: 'Failed to create comment.' });
  }
}

// DELETE /api/comments/:id
async function deleteComment(req, res) {
  const commentId = parsePositiveInt(req.params.id);
  if (!commentId) {
    return res.status(400).json({ error: 'Comment ID must be a positive integer.' });
  }

  try {
    const [existingRows] = await pool.execute(
      'SELECT comment_id, task_id FROM comments WHERE comment_id = ?',
      [commentId]
    );

    if (existingRows.length === 0) {
      return res.status(404).json({ error: 'Comment not found.' });
    }

    const [result] = await pool.execute(
      'DELETE FROM comments WHERE comment_id = ?',
      [commentId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Comment not found.' });
    }

    const io = req.app.get('io');
    if (io) {
      io.emit('commentDeleted', {
        comment_id: commentId,
        task_id: existingRows[0].task_id,
      });
    }

    return res.json({
      message: 'Comment deleted successfully.',
      comment_id: commentId,
    });
  } catch (error) {
    console.error('Error deleting comment:', error.code || error.message);
    return res.status(500).json({ error: 'Failed to delete comment.' });
  }
}

module.exports = {
  getCommentsByTask,
  createComment,
  deleteComment,
};
