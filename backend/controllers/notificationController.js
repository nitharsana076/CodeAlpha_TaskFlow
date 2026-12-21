const { pool } = require('../db');

const NOTIFICATION_SELECT_SQL = `
  SELECT notification_id, user_id, message, is_read, created_at
  FROM notifications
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

// GET /api/notifications/:userId
async function getNotificationsByUser(req, res) {
  const userId = parsePositiveInt(req.params.userId);
  if (!userId) {
    return res.status(400).json({ error: 'userId must be a positive integer.' });
  }

  try {
    const [rows] = await pool.execute(
      `${NOTIFICATION_SELECT_SQL}
       WHERE user_id = ?
       ORDER BY created_at DESC, notification_id DESC`,
      [userId]
    );

    return res.json(rows);
  } catch (error) {
    console.error('Error fetching notifications:', error.code || error.message);
    return res.status(500).json({ error: 'Failed to fetch notifications.' });
  }
}

// PATCH /api/notifications/:id/read
async function markNotificationRead(req, res) {
  const notificationId = parsePositiveInt(req.params.id);
  if (!notificationId) {
    return res.status(400).json({ error: 'Notification ID must be a positive integer.' });
  }

  try {
    const [result] = await pool.execute(
      `UPDATE notifications
       SET is_read = 1
       WHERE notification_id = ?`,
      [notificationId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Notification not found.' });
    }

    const [rows] = await pool.execute(
      `${NOTIFICATION_SELECT_SQL}
       WHERE notification_id = ?`,
      [notificationId]
    );

    return res.json(rows[0]);
  } catch (error) {
    console.error('Error marking notification as read:', error.code || error.message);
    return res.status(500).json({ error: 'Failed to mark notification as read.' });
  }
}

// DELETE /api/notifications/:id
async function deleteNotification(req, res) {
  const notificationId = parsePositiveInt(req.params.id);
  if (!notificationId) {
    return res.status(400).json({ error: 'Notification ID must be a positive integer.' });
  }

  try {
    const [result] = await pool.execute(
      'DELETE FROM notifications WHERE notification_id = ?',
      [notificationId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Notification not found.' });
    }

    return res.json({
      message: 'Notification deleted successfully.',
      notification_id: notificationId,
    });
  } catch (error) {
    console.error('Error deleting notification:', error.code || error.message);
    return res.status(500).json({ error: 'Failed to delete notification.' });
  }
}

async function createNotificationRecord(userId, message, executor = pool) {
  const trimmedMessage = String(message).trim().slice(0, 500);
  const [result] = await executor.execute(
    `INSERT INTO notifications (user_id, message)
     VALUES (?, ?)`,
    [userId, trimmedMessage]
  );

  const [rows] = await executor.execute(
    `${NOTIFICATION_SELECT_SQL}
     WHERE notification_id = ?`,
    [result.insertId]
  );

  return rows[0];
}

module.exports = {
  getNotificationsByUser,
  markNotificationRead,
  deleteNotification,
  createNotificationRecord,
};
