/**
 * Основний API сервісу PROJECT TRACKER.
 * Працює з проєктами та завданнями у PostgreSQL.
 */

import express from 'express';
import cors from 'cors';
import pg from 'pg';

const app = express();
const port = Number(process.env.PORT || 3000);

const pool = new pg.Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
});

const projectStatuses = ['planned', 'active', 'completed'];
const taskStatuses = ['planned', 'in_progress', 'completed'];
const priorities = ['low', 'medium', 'high'];

app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:5173' }));
app.use(express.json());

// Healthcheck перевіряє не лише Node.js, а й з'єднання з PostgreSQL.
app.get('/health', async (_req, res) => {
  await pool.query('SELECT 1');
  res.json({ status: 'ok', service: 'project-tracker-backend' });
});

// Загальна статистика для верхньої частини dashboard.
app.get('/api/stats', async (_req, res) => {
  const result = await pool.query(`
    SELECT
      (SELECT COUNT(*)::int FROM projects) AS projects,
      (SELECT COUNT(*)::int FROM tasks) AS tasks,
      (SELECT COUNT(*)::int FROM tasks WHERE status = 'in_progress') AS in_progress,
      (SELECT COUNT(*)::int FROM tasks WHERE status = 'completed') AS completed
  `);
  res.json(result.rows[0]);
});

// Повертає проєкти та кількість їхніх завдань.
app.get('/api/projects', async (req, res) => {
  const status = String(req.query.status || '');
  const values = [];
  let where = '';

  if (projectStatuses.includes(status)) {
    values.push(status);
    where = 'WHERE p.status = $1';
  }

  const result = await pool.query(`
    SELECT
      p.*,
      COUNT(t.id)::int AS task_count,
      COUNT(t.id) FILTER (WHERE t.status = 'completed')::int AS completed_count
    FROM projects p
    LEFT JOIN tasks t ON t.project_id = p.id
    ${where}
    GROUP BY p.id
    ORDER BY p.created_at DESC
  `, values);

  res.json(result.rows);
});

app.post('/api/projects', async (req, res) => {
  const name = String(req.body.name || '').trim();
  const description = String(req.body.description || '').trim();
  const status = projectStatuses.includes(req.body.status) ? req.body.status : 'planned';

  if (!name) return res.status(400).json({ message: 'Вкажіть назву проєкту' });

  const result = await pool.query(
    `INSERT INTO projects (name, description, status)
     VALUES ($1, $2, $3)
     RETURNING *`,
    [name, description, status],
  );
  res.status(201).json(result.rows[0]);
});

app.patch('/api/projects/:id/status', async (req, res) => {
  if (!projectStatuses.includes(req.body.status)) {
    return res.status(400).json({ message: 'Невідомий статус проєкту' });
  }

  const result = await pool.query(
    'UPDATE projects SET status = $1 WHERE id = $2 RETURNING *',
    [req.body.status, req.params.id],
  );
  if (!result.rowCount) return res.status(404).json({ message: 'Проєкт не знайдено' });
  res.json(result.rows[0]);
});

app.delete('/api/projects/:id', async (req, res) => {
  const result = await pool.query('DELETE FROM projects WHERE id = $1 RETURNING id', [req.params.id]);
  if (!result.rowCount) return res.status(404).json({ message: 'Проєкт не знайдено' });
  res.status(204).end();
});

app.get('/api/tasks', async (req, res) => {
  const projectId = Number(req.query.projectId);
  const status = String(req.query.status || '');
  const values = [];
  const conditions = [];

  if (Number.isInteger(projectId) && projectId > 0) {
    values.push(projectId);
    conditions.push(`t.project_id = $${values.length}`);
  }
  if (taskStatuses.includes(status)) {
    values.push(status);
    conditions.push(`t.status = $${values.length}`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const result = await pool.query(`
    SELECT t.*, p.name AS project_name
    FROM tasks t
    JOIN projects p ON p.id = t.project_id
    ${where}
    ORDER BY
      CASE t.priority WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END,
      t.due_date NULLS LAST,
      t.created_at DESC
  `, values);
  res.json(result.rows);
});

app.post('/api/tasks', async (req, res) => {
  const projectId = Number(req.body.projectId);
  const title = String(req.body.title || '').trim();
  const assignee = String(req.body.assignee || '').trim();
  const priority = priorities.includes(req.body.priority) ? req.body.priority : 'medium';
  const status = taskStatuses.includes(req.body.status) ? req.body.status : 'planned';
  const dueDate = req.body.dueDate || null;

  if (!projectId || !title || !assignee) {
    return res.status(400).json({ message: 'Заповніть проєкт, назву та виконавця' });
  }

  try {
    const result = await pool.query(
      `INSERT INTO tasks (project_id, title, assignee, priority, status, due_date)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [projectId, title, assignee, priority, status, dueDate],
    );
    res.status(201).json(result.rows[0]);
  } catch (error) {
    if (error.code === '23503') return res.status(404).json({ message: 'Проєкт не знайдено' });
    throw error;
  }
});

app.patch('/api/tasks/:id/status', async (req, res) => {
  if (!taskStatuses.includes(req.body.status)) {
    return res.status(400).json({ message: 'Невідомий статус завдання' });
  }

  const result = await pool.query(
    'UPDATE tasks SET status = $1 WHERE id = $2 RETURNING *',
    [req.body.status, req.params.id],
  );
  if (!result.rowCount) return res.status(404).json({ message: 'Завдання не знайдено' });
  res.json(result.rows[0]);
});

app.delete('/api/tasks/:id', async (req, res) => {
  const result = await pool.query('DELETE FROM tasks WHERE id = $1 RETURNING id', [req.params.id]);
  if (!result.rowCount) return res.status(404).json({ message: 'Завдання не знайдено' });
  res.status(204).end();
});

app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(500).json({ message: 'Внутрішня помилка сервера' });
});

app.listen(port, () => console.log(`Project Tracker backend started on port ${port}`));
