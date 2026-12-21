const { pool } = require('../db');
const { createNotificationRecord } = require('./notificationController');

const VALID_STATUSES = ['todo', 'in_progress', 'in_review', 'done'];
const VALID_PRIORITIES = ['low', 'medium', 'high', 'urgent'];

const TASK_SELECT_SQL = `
  SELECT t.task_id, t.project_id, p.project_name,
         t.assigned_to, u.username AS assigned_username,
         t.title, t.description, t.status, t.priority,
         t.due_date, t.created_at, t.updated_at
  FROM tasks t
  LEFT JOIN projects p ON t.project_id = p.project_id
  LEFT JOIN users u ON t.assigned_to = u.user_id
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

function isValidDateString(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

// GET /api/tasks
async function getAllTasks(req, res) {
  try {
    const conditions = [];
    const params = [];

    if (req.query.project_id !== undefined) {
      const projectId = parsePositiveInt(req.query.project_id);
      if (!projectId) {
        return res.status(400).json({ error: 'project_id must be a positive integer.' });
      }
      conditions.push('t.project_id = ?');
      params.push(projectId);
    }

    if (req.query.assigned_to !== undefined) {
      const assignedTo = parsePositiveInt(req.query.assigned_to);
      if (!assignedTo) {
        return res.status(400).json({ error: 'assigned_to must be a positive integer.' });
      }
      conditions.push('t.assigned_to = ?');
      params.push(assignedTo);
    }

    if (req.query.status !== undefined) {
      if (!VALID_STATUSES.includes(req.query.status)) {
        return res.status(400).json({
          error: `status must be one of: ${VALID_STATUSES.join(', ')}.`,
        });
      }
      conditions.push('t.status = ?');
      params.push(req.query.status);
    }

    if (req.query.priority !== undefined) {
      if (!VALID_PRIORITIES.includes(req.query.priority)) {
        return res.status(400).json({
          error: `priority must be one of: ${VALID_PRIORITIES.join(', ')}.`,
        });
      }
      conditions.push('t.priority = ?');
      params.push(req.query.priority);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const [rows] = await pool.execute(
      `${TASK_SELECT_SQL}
       ${whereClause}
       ORDER BY t.created_at DESC`,
      params
    );

    return res.json(rows);
  } catch (error) {
    console.error('Error fetching tasks:', error.code || error.message);
    return res.status(500).json({ error: 'Failed to fetch tasks.' });
  }
}

// GET /api/tasks/project/:projectId
async function getTasksByProject(req, res) {
  const projectId = parsePositiveInt(req.params.projectId);
  if (!projectId) {
    return res.status(400).json({ error: 'projectId must be a positive integer.' });
  }

  try {
    const conditions = ['t.project_id = ?'];
    const params = [projectId];

    if (req.query.status !== undefined) {
      if (!VALID_STATUSES.includes(req.query.status)) {
        return res.status(400).json({
          error: `status must be one of: ${VALID_STATUSES.join(', ')}.`,
        });
      }
      conditions.push('t.status = ?');
      params.push(req.query.status);
    }

    if (req.query.priority !== undefined) {
      if (!VALID_PRIORITIES.includes(req.query.priority)) {
        return res.status(400).json({
          error: `priority must be one of: ${VALID_PRIORITIES.join(', ')}.`,
        });
      }
      conditions.push('t.priority = ?');
      params.push(req.query.priority);
    }

    const [rows] = await pool.execute(
      `${TASK_SELECT_SQL}
       WHERE ${conditions.join(' AND ')}
       ORDER BY t.created_at DESC`,
      params
    );

    return res.json(rows);
  } catch (error) {
    console.error('Error fetching project tasks:', error.code || error.message);
    return res.status(500).json({ error: 'Failed to fetch project tasks.' });
  }
}

// GET /api/tasks/:id
async function getTaskById(req, res) {
  const taskId = parsePositiveInt(req.params.id);
  if (!taskId) {
    return res.status(400).json({ error: 'Task ID must be a positive integer.' });
  }

  try {
    const [rows] = await pool.execute(
      `${TASK_SELECT_SQL}
       WHERE t.task_id = ?`,
      [taskId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Task not found.' });
    }

    return res.json(rows[0]);
  } catch (error) {
    console.error('Error fetching task:', error.code || error.message);
    return res.status(500).json({ error: 'Failed to fetch task.' });
  }
}

// POST /api/tasks
async function createTask(req, res) {
  const body = req.body || {};
  const {
    project_id,
    assigned_to = null,
    title,
    description = null,
    status = 'todo',
    priority = 'medium',
    due_date = null,
  } = body;

  const projectId = parsePositiveInt(project_id);
  if (!projectId) {
    return res.status(400).json({ error: 'project_id is required and must be a positive integer.' });
  }

  let assignedTo = null;
  if (assigned_to !== null) {
    assignedTo = parsePositiveInt(assigned_to);
    if (!assignedTo) {
      return res.status(400).json({ error: 'assigned_to must be a positive integer or null.' });
    }
  }

  if (typeof title !== 'string' || title.trim().length === 0) {
    return res.status(400).json({ error: 'title is required and must be a non-empty string.' });
  }
  const trimmedTitle = title.trim();
  if (trimmedTitle.length > 200) {
    return res.status(400).json({ error: 'title must be 200 characters or fewer.' });
  }

  if (description !== null && typeof description !== 'string') {
    return res.status(400).json({ error: 'description must be a string or null.' });
  }

  if (!VALID_STATUSES.includes(status)) {
    return res.status(400).json({
      error: `status must be one of: ${VALID_STATUSES.join(', ')}.`,
    });
  }

  if (!VALID_PRIORITIES.includes(priority)) {
    return res.status(400).json({
      error: `priority must be one of: ${VALID_PRIORITIES.join(', ')}.`,
    });
  }

  if (due_date !== null && !isValidDateString(due_date)) {
    return res.status(400).json({ error: 'due_date must be a valid YYYY-MM-DD date string or null.' });
  }

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [result] = await connection.execute(
      `INSERT INTO tasks (project_id, assigned_to, title, description, status, priority, due_date)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [projectId, assignedTo, trimmedTitle, description, status, priority, due_date]
    );

    let createdNotification = null;
    if (assignedTo) {
      const notificationMessage = `New task assigned: "${trimmedTitle}"`;
      createdNotification = await createNotificationRecord(
        assignedTo,
        notificationMessage,
        connection
      );
    }

    await connection.commit();

    const [rows] = await pool.execute(
      `${TASK_SELECT_SQL}
       WHERE t.task_id = ?`,
      [result.insertId]
    );

    const io = req.app.get('io');
    if (io) {
      io.emit('taskCreated', rows[0]);
      if (createdNotification) {
        io.emit('notificationCreated', createdNotification);
      }
    }

    return res.status(201).json(rows[0]);
  } catch (error) {
    if (connection) {
      await connection.rollback().catch(() => {});
    }
    if (error.code === 'ER_NO_REFERENCED_ROW_2') {
      return res.status(400).json({ error: 'Referenced project_id or assigned_to user does not exist.' });
    }
    console.error('Error creating task:', error.code || error.message);
    return res.status(500).json({ error: 'Failed to create task.' });
  } finally {
    if (connection) {
      connection.release();
    }
  }
}

// PUT / PATCH /api/tasks/:id
async function updateTask(req, res) {
  const taskId = parsePositiveInt(req.params.id);
  if (!taskId) {
    return res.status(400).json({ error: 'Task ID must be a positive integer.' });
  }

  const body = req.body || {};
  const has = (key) => Object.prototype.hasOwnProperty.call(body, key);
  const updates = [];
  const params = [];

  if (has('project_id')) {
    const projectId = parsePositiveInt(body.project_id);
    if (!projectId) {
      return res.status(400).json({ error: 'project_id must be a positive integer.' });
    }
    updates.push('project_id = ?');
    params.push(projectId);
  }

  if (has('assigned_to')) {
    if (body.assigned_to === null) {
      updates.push('assigned_to = ?');
      params.push(null);
    } else {
      const assignedTo = parsePositiveInt(body.assigned_to);
      if (!assignedTo) {
        return res.status(400).json({ error: 'assigned_to must be a positive integer or null.' });
      }
      updates.push('assigned_to = ?');
      params.push(assignedTo);
    }
  }

  if (has('title')) {
    if (typeof body.title !== 'string' || body.title.trim().length === 0) {
      return res.status(400).json({ error: 'title must be a non-empty string.' });
    }
    const trimmedTitle = body.title.trim();
    if (trimmedTitle.length > 200) {
      return res.status(400).json({ error: 'title must be 200 characters or fewer.' });
    }
    updates.push('title = ?');
    params.push(trimmedTitle);
  }

  if (has('description')) {
    if (body.description !== null && typeof body.description !== 'string') {
      return res.status(400).json({ error: 'description must be a string or null.' });
    }
    updates.push('description = ?');
    params.push(body.description);
  }

  if (has('status')) {
    if (!VALID_STATUSES.includes(body.status)) {
      return res.status(400).json({
        error: `status must be one of: ${VALID_STATUSES.join(', ')}.`,
      });
    }
    updates.push('status = ?');
    params.push(body.status);
  }

  if (has('priority')) {
    if (!VALID_PRIORITIES.includes(body.priority)) {
      return res.status(400).json({
        error: `priority must be one of: ${VALID_PRIORITIES.join(', ')}.`,
      });
    }
    updates.push('priority = ?');
    params.push(body.priority);
  }

  if (has('due_date')) {
    if (body.due_date !== null && !isValidDateString(body.due_date)) {
      return res.status(400).json({ error: 'due_date must be a valid YYYY-MM-DD date string or null.' });
    }
    updates.push('due_date = ?');
    params.push(body.due_date);
  }

  if (updates.length === 0) {
    return res.status(400).json({ error: 'Provide at least one valid field to update.' });
  }

  params.push(taskId);

  try {
    const [result] = await pool.execute(
      `UPDATE tasks
       SET ${updates.join(', ')}
       WHERE task_id = ?`,
      params
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Task not found.' });
    }

    const [rows] = await pool.execute(
      `${TASK_SELECT_SQL}
       WHERE t.task_id = ?`,
      [taskId]
    );

    const io = req.app.get('io');
    if (io) {
      io.emit('taskUpdated', rows[0]);
    }

    return res.json(rows[0]);
  } catch (error) {
    if (error.code === 'ER_NO_REFERENCED_ROW_2') {
      return res.status(400).json({ error: 'Referenced project_id or assigned_to user does not exist.' });
    }
    console.error('Error updating task:', error.code || error.message);
    return res.status(500).json({ error: 'Failed to update task.' });
  }
}

// DELETE /api/tasks/:id
async function deleteTask(req, res) {
  const taskId = parsePositiveInt(req.params.id);
  if (!taskId) {
    return res.status(400).json({ error: 'Task ID must be a positive integer.' });
  }

  try {
    const [existingRows] = await pool.execute(
      'SELECT task_id, project_id FROM tasks WHERE task_id = ?',
      [taskId]
    );

    if (existingRows.length === 0) {
      return res.status(404).json({ error: 'Task not found.' });
    }

    const [result] = await pool.execute(
      'DELETE FROM tasks WHERE task_id = ?',
      [taskId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Task not found.' });
    }

    const io = req.app.get('io');
    if (io) {
      io.emit('taskDeleted', {
        task_id: taskId,
        project_id: existingRows[0].project_id,
      });
    }

    return res.json({
      message: 'Task deleted successfully.',
      task_id: taskId,
    });
  } catch (error) {
    console.error('Error deleting task:', error.code || error.message);
    return res.status(500).json({ error: 'Failed to delete task.' });
  }
}

module.exports = {
  getAllTasks,
  getTasksByProject,
  getTaskById,
  createTask,
  updateTask,
  deleteTask,
};
