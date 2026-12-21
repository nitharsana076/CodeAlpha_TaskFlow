const { pool } = require('../db');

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

// GET /api/projects
async function getAllProjects(req, res) {
  try {
    const conditions = [];
    const params = [];

    if (req.query.owner_id !== undefined) {
      const ownerId = parsePositiveInt(req.query.owner_id);
      if (!ownerId) {
        return res.status(400).json({ error: 'owner_id must be a positive integer.' });
      }
      conditions.push('p.owner_id = ?');
      params.push(ownerId);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const [rows] = await pool.execute(
      `SELECT p.project_id, p.project_name, p.description, p.owner_id,
              u.username AS owner_username, p.created_at
       FROM projects p
       LEFT JOIN users u ON p.owner_id = u.user_id
       ${whereClause}
       ORDER BY p.created_at DESC`,
      params
    );

    return res.json(rows);
  } catch (error) {
    console.error('Error fetching projects:', error.code || error.message);
    return res.status(500).json({ error: 'Failed to fetch projects.' });
  }
}

// GET /api/projects/:id
async function getProjectById(req, res) {
  const projectId = parsePositiveInt(req.params.id);
  if (!projectId) {
    return res.status(400).json({ error: 'Project ID must be a positive integer.' });
  }

  try {
    const [rows] = await pool.execute(
      `SELECT p.project_id, p.project_name, p.description, p.owner_id,
              u.username AS owner_username, p.created_at
       FROM projects p
       LEFT JOIN users u ON p.owner_id = u.user_id
       WHERE p.project_id = ?`,
      [projectId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Project not found.' });
    }

    return res.json(rows[0]);
  } catch (error) {
    console.error('Error fetching project:', error.code || error.message);
    return res.status(500).json({ error: 'Failed to fetch project.' });
  }
}

// POST /api/projects
async function createProject(req, res) {
  const body = req.body || {};
  const { project_name, description = null, owner_id } = body;

  if (typeof project_name !== 'string' || project_name.trim().length === 0) {
    return res.status(400).json({ error: 'project_name is required and must be a non-empty string.' });
  }
  const trimmedName = project_name.trim();
  if (trimmedName.length > 120) {
    return res.status(400).json({ error: 'project_name must be 120 characters or fewer.' });
  }

  if (description !== null && typeof description !== 'string') {
    return res.status(400).json({ error: 'description must be a string or null.' });
  }

  const ownerId = parsePositiveInt(owner_id);
  if (!ownerId) {
    return res.status(400).json({ error: 'owner_id is required and must be a positive integer.' });
  }

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [result] = await connection.execute(
      `INSERT INTO projects (project_name, description, owner_id)
       VALUES (?, ?, ?)`,
      [trimmedName, description, ownerId]
    );

    const newProjectId = result.insertId;

    await connection.execute(
      `INSERT INTO project_members (project_id, user_id, role)
       VALUES (?, ?, 'owner')`,
      [newProjectId, ownerId]
    );

    await connection.commit();

    const [rows] = await pool.execute(
      `SELECT p.project_id, p.project_name, p.description, p.owner_id,
              u.username AS owner_username, p.created_at
       FROM projects p
       LEFT JOIN users u ON p.owner_id = u.user_id
       WHERE p.project_id = ?`,
      [newProjectId]
    );

    const io = req.app.get('io');
    if (io) {
      io.emit('projectCreated', rows[0]);
    }

    return res.status(201).json(rows[0]);
  } catch (error) {
    if (connection) {
      await connection.rollback().catch(() => {});
    }
    if (error.code === 'ER_NO_REFERENCED_ROW_2') {
      return res.status(400).json({ error: 'Referenced owner_id does not exist.' });
    }
    console.error('Error creating project:', error.code || error.message);
    return res.status(500).json({ error: 'Failed to create project.' });
  } finally {
    if (connection) {
      connection.release();
    }
  }
}

module.exports = {
  getAllProjects,
  getProjectById,
  createProject,
};
