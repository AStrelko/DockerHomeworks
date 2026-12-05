-- init.sql виконується PostgreSQL автоматично лише під час першого створення
-- порожнього named volume. Повторний restart контейнера не дублює дані.

-- Головна таблиця проєктів. CHECK обмежує статус визначеним набором значень.
CREATE TABLE IF NOT EXISTS projects (
  id SERIAL PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status VARCHAR(20) NOT NULL DEFAULT 'planned'
    CHECK (status IN ('planned', 'active', 'completed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Кожне завдання належить одному проєкту. ON DELETE CASCADE означає,
-- що видалення проєкту автоматично видаляє всі пов'язані завдання.
CREATE TABLE IF NOT EXISTS tasks (
  id SERIAL PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title VARCHAR(160) NOT NULL,
  assignee VARCHAR(100) NOT NULL,
  priority VARCHAR(20) NOT NULL DEFAULT 'medium'
    CHECK (priority IN ('low', 'medium', 'high')),
  status VARCHAR(20) NOT NULL DEFAULT 'planned'
    CHECK (status IN ('planned', 'in_progress', 'completed')),
  due_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Демонстраційні проєкти дозволяють побачити інтерфейс одразу після запуску.
INSERT INTO projects (name, description, status)
VALUES
  ('Docker Compose Homework', 'Багатоконтейнерний застосунок для вивчення Docker Compose.', 'active'),
  ('English Trainer Mobile', 'Мобільний застосунок для вивчення англійських слів.', 'planned');

-- Початкові завдання демонструють різні статуси, пріоритети та дедлайни.
INSERT INTO tasks (project_id, title, assignee, priority, status, due_date)
VALUES
  (1, 'Створити compose.yaml', 'Андрій', 'high', 'completed', CURRENT_DATE),
  (1, 'Перевірити збереження PostgreSQL', 'Андрій', 'high', 'in_progress', CURRENT_DATE + 1),
  (1, 'Підготувати README та скриншоти', 'Андрій', 'medium', 'planned', CURRENT_DATE + 2),
  (2, 'Спланувати новий режим тренування', 'Андрій', 'low', 'planned', CURRENT_DATE + 7);
