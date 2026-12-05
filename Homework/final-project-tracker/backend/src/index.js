/**
 * PROJECT TRACKER — основний REST API фінального Docker-проєкту.
 *
 * Сервіс приймає HTTP-запити, перевіряє дані, виконує безпечні
 * параметризовані SQL-запити та повертає JSON-відповіді frontend-клієнту.
 */

import express from 'express';
import cors from 'cors';
import pg from 'pg';

const app = express();
const port = Number(process.env.PORT || 3000);

// Параметри надходять із compose.yaml. Усередині Docker DB_HOST=database —
// це DNS-ім'я сервісу PostgreSQL, а не фіксована IP-адреса.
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
app.use(express.json({ limit: '100kb' }));

// Перетворює параметр маршруту на додатний integer або повертає null.
function parseId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

// Healthcheck перевіряє не лише Node.js, а й реальне з'єднання з PostgreSQL.
app.get('/health', async (_req, res) => {
  await pool.query('SELECT 1');
  res.json({ status: 'ok', service: 'project-tracker-backend', database: 'connected' });
});

// Розширена статистика для інформаційних карток dashboard.
app.get('/api/stats', async (_req, res) => {
  const result = await pool.query(`
    SELECT
      (SELECT COUNT(*)::int FROM projects) AS projects,
      (SELECT COUNT(*)::int FROM projects WHERE status = 'active') AS active_projects,
      (SELECT COUNT(*)::int FROM tasks) AS tasks,
      (SELECT COUNT(*)::int FROM tasks WHERE status = 'in_progress') AS in_progress,
      (SELECT COUNT(*)::int FROM tasks WHERE status = 'completed') AS completed,
      (SELECT COUNT(*)::int FROM tasks
        WHERE due_date < CURRENT_DATE AND status <> 'completed') AS overdue,
      CASE WHEN (SELECT COUNT(*) FROM tasks) = 0 THEN 0
        ELSE ROUND(
          (SELECT COUNT(*) FROM tasks WHERE status = 'completed')::numeric * 100 /
          (SELECT COUNT(*) FROM tasks)
        )::int
      END AS completion_rate
  `);
  res.json(result.rows[0]);
});

// Унікальні виконавці наповнюють окремий frontend-фільтр.
app.get('/api/assignees', async (_req, res) => {
  const result = await pool.query(`
    SELECT DISTINCT assignee FROM tasks
    WHERE assignee <> '' ORDER BY assignee
  `);
  res.json(result.rows.map((row) => row.assignee));
});

// Список проєктів підтримує фільтр статусу та текстовий пошук.
app.get('/api/projects', async (req, res) => {
  const status = String(req.query.status || '');
  const search = String(req.query.search || '').trim();
  const values = [];
  const conditions = [];

  if (projectStatuses.includes(status)) {
    values.push(status);
    conditions.push(`p.status = $${values.length}`);
  }
  if (search) {
    values.push(`%${search}%`);
    conditions.push(`(p.name ILIKE $${values.length} OR p.description ILIKE $${values.length})`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const result = await pool.query(`
    SELECT p.*,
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

// Детальна інформація про один проєкт.
app.get('/api/projects/:id', async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ message: 'Некоректний id проєкту' });

  const result = await pool.query(`
    SELECT p.*, COUNT(t.id)::int AS task_count,
      COUNT(t.id) FILTER (WHERE t.status = 'completed')::int AS completed_count
    FROM projects p LEFT JOIN tasks t ON t.project_id = p.id
    WHERE p.id = $1 GROUP BY p.id
  `, [id]);
  if (!result.rowCount) return res.status(404).json({ message: 'Проєкт не знайдено' });
  res.json(result.rows[0]);
});

app.post('/api/projects', async (req, res) => {
  const name = String(req.body.name || '').trim();
  const description = String(req.body.description || '').trim();
  const status = projectStatuses.includes(req.body.status) ? req.body.status : 'planned';

  if (name.length < 3) return res.status(400).json({ message: 'Назва має містити щонайменше 3 символи' });
  if (name.length > 120) return res.status(400).json({ message: 'Назва проєкту занадто довга' });

  const result = await pool.query(
    `INSERT INTO projects (name, description, status)
     VALUES ($1, $2, $3) RETURNING *`,
    [name, description, status],
  );
  res.status(201).json(result.rows[0]);
});

// Повне редагування назви, опису та статусу проєкту.
app.put('/api/projects/:id', async (req, res) => {
  const id = parseId(req.params.id);
  const name = String(req.body.name || '').trim();
  const description = String(req.body.description || '').trim();
  const status = req.body.status;

  if (!id) return res.status(400).json({ message: 'Некоректний id проєкту' });
  if (name.length < 3 || name.length > 120) {
    return res.status(400).json({ message: 'Назва має містити від 3 до 120 символів' });
  }
  if (!projectStatuses.includes(status)) {
    return res.status(400).json({ message: 'Невідомий статус проєкту' });
  }

  const result = await pool.query(
    `UPDATE projects SET name = $1, description = $2, status = $3
     WHERE id = $4 RETURNING *`,
    [name, description, status, id],
  );
  if (!result.rowCount) return res.status(404).json({ message: 'Проєкт не знайдено' });
  res.json(result.rows[0]);
});

// Швидка зміна лише статусу без надсилання всього об'єкта.
app.patch('/api/projects/:id/status', async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ message: 'Некоректний id проєкту' });
  if (!projectStatuses.includes(req.body.status)) {
    return res.status(400).json({ message: 'Невідомий статус проєкту' });
  }

  const result = await pool.query(
    'UPDATE projects SET status = $1 WHERE id = $2 RETURNING *',
    [req.body.status, id],
  );
  if (!result.rowCount) return res.status(404).json({ message: 'Проєкт не знайдено' });
  res.json(result.rows[0]);
});

// ON DELETE CASCADE автоматично видаляє всі завдання цього проєкту.
app.delete('/api/projects/:id', async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ message: 'Некоректний id проєкту' });

  const result = await pool.query('DELETE FROM projects WHERE id = $1 RETURNING id', [id]);
  if (!result.rowCount) return res.status(404).json({ message: 'Проєкт не знайдено' });
  res.status(204).end();
});

// Комбінована фільтрація завдань за проєктом, статусом, пріоритетом,
// виконавцем та текстовим пошуком.
app.get('/api/tasks', async (req, res) => {
  const projectId = parseId(req.query.projectId);
  const status = String(req.query.status || '');
  const priority = String(req.query.priority || '');
  const assignee = String(req.query.assignee || '').trim();
  const search = String(req.query.search || '').trim();
  const values = [];
  const conditions = [];

  if (projectId) { values.push(projectId); conditions.push(`t.project_id = $${values.length}`); }
  if (taskStatuses.includes(status)) { values.push(status); conditions.push(`t.status = $${values.length}`); }
  if (priorities.includes(priority)) { values.push(priority); conditions.push(`t.priority = $${values.length}`); }
  if (assignee) { values.push(assignee); conditions.push(`t.assignee = $${values.length}`); }
  if (search) {
    values.push(`%${search}%`);
    conditions.push(`(t.title ILIKE $${values.length} OR p.name ILIKE $${values.length})`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const result = await pool.query(`
    SELECT t.*, p.name AS project_name,
      (t.due_date < CURRENT_DATE AND t.status <> 'completed') AS is_overdue
    FROM tasks t JOIN projects p ON p.id = t.project_id
    ${where}
    ORDER BY CASE t.priority WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END,
      t.due_date NULLS LAST, t.created_at DESC
  `, values);
  res.json(result.rows);
});

app.post('/api/tasks', async (req, res) => {
  const projectId = parseId(req.body.projectId);
  const title = String(req.body.title || '').trim();
  const assignee = String(req.body.assignee || '').trim();
  const priority = priorities.includes(req.body.priority) ? req.body.priority : 'medium';
  const status = taskStatuses.includes(req.body.status) ? req.body.status : 'planned';
  const dueDate = req.body.dueDate || null;

  if (!projectId || title.length < 3 || !assignee) {
    return res.status(400).json({ message: 'Заповніть проєкт, назву та виконавця' });
  }

  try {
    const result = await pool.query(
      `INSERT INTO tasks (project_id, title, assignee, priority, status, due_date)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [projectId, title, assignee, priority, status, dueDate],
    );
    res.status(201).json(result.rows[0]);
  } catch (error) {
    if (error.code === '23503') return res.status(404).json({ message: 'Проєкт не знайдено' });
    throw error;
  }
});

// Повне редагування завдання через PUT.
app.put('/api/tasks/:id', async (req, res) => {
  const id = parseId(req.params.id);
  const projectId = parseId(req.body.projectId);
  const title = String(req.body.title || '').trim();
  const assignee = String(req.body.assignee || '').trim();
  const { priority, status } = req.body;
  const dueDate = req.body.dueDate || null;

  if (!id || !projectId || title.length < 3 || !assignee) {
    return res.status(400).json({ message: 'Перевірте обов’язкові поля завдання' });
  }
  if (!priorities.includes(priority) || !taskStatuses.includes(status)) {
    return res.status(400).json({ message: 'Некоректний статус або пріоритет' });
  }

  try {
    const result = await pool.query(
      `UPDATE tasks SET project_id = $1, title = $2, assignee = $3,
       priority = $4, status = $5, due_date = $6
       WHERE id = $7 RETURNING *`,
      [projectId, title, assignee, priority, status, dueDate, id],
    );
    if (!result.rowCount) return res.status(404).json({ message: 'Завдання не знайдено' });
    res.json(result.rows[0]);
  } catch (error) {
    if (error.code === '23503') return res.status(404).json({ message: 'Проєкт не знайдено' });
    throw error;
  }
});

app.patch('/api/tasks/:id/status', async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ message: 'Некоректний id завдання' });
  if (!taskStatuses.includes(req.body.status)) {
    return res.status(400).json({ message: 'Невідомий статус завдання' });
  }

  const result = await pool.query(
    'UPDATE tasks SET status = $1 WHERE id = $2 RETURNING *',
    [req.body.status, id],
  );
  if (!result.rowCount) return res.status(404).json({ message: 'Завдання не знайдено' });
  res.json(result.rows[0]);
});

app.delete('/api/tasks/:id', async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ message: 'Некоректний id завдання' });

  const result = await pool.query('DELETE FROM tasks WHERE id = $1 RETURNING id', [id]);
  if (!result.rowCount) return res.status(404).json({ message: 'Завдання не знайдено' });
  res.status(204).end();
});

// Єдиний error middleware перетворює неочікувану помилку на HTTP 500.
app.use((error, _req, res, _next) => {
  console.error('Unhandled backend error:', error);
  res.status(500).json({ message: 'Внутрішня помилка сервера' });
});

app.listen(port, () => console.log(`Project Tracker backend started on port ${port}`));
