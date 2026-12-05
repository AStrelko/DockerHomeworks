# PROJECT TRACKER

## Фінальний проєкт курсу Docker

**PROJECT TRACKER** — багатоконтейнерний вебзастосунок для керування командними проєктами та завданнями. Користувач може створювати й редагувати проєкти, планувати завдання, призначати виконавців, контролювати дедлайни, фільтрувати інформацію та переглядати загальний прогрес.

Проєкт демонструє повний цикл роботи з Docker: створення власних образів, запуск декількох залежних сервісів через Docker Compose, взаємодію через Docker DNS, healthcheck, змінні середовища, власну мережу та постійне зберігання PostgreSQL у named volume.

---

## 1. Мета проєкту

Мета — об'єднати матеріал курсу Docker в одному завершеному застосунку:

- контейнеризувати frontend і backend за допомогою власних Dockerfile;
- використати готовий офіційний образ PostgreSQL;
- описати всю інфраструктуру в одному `compose.yaml`;
- налаштувати порядок запуску через `depends_on` та healthcheck;
- організувати взаємодію контейнерів через власну bridge-мережу;
- винести конфігурацію в environment variables;
- забезпечити збереження даних після видалення контейнерів;
- показати різницю між внутрішніми та опублікованими портами;
- створити функціональний інтерфейс для демонстрації роботи всієї системи.

---

## 2. Реалізований функціонал

### Проєкти

- створення нового проєкту;
- редагування назви, опису та статусу;
- швидка зміна статусу без відкриття форми;
- видалення проєкту разом із пов'язаними завданнями;
- пошук за назвою або описом;
- фільтрація за статусом;
- розрахунок відсотка виконання кожного проєкту;
- вибір проєкту для перегляду тільки його завдань.

### Завдання

- створення та повне редагування завдання;
- призначення виконавця;
- встановлення пріоритету, статусу та дедлайну;
- швидка зміна статусу;
- видалення;
- пошук за назвою завдання або назвою проєкту;
- фільтрація за статусом, пріоритетом і виконавцем;
- автоматичне визначення прострочених завдань;
- сортування спочатку за пріоритетом, а потім за дедлайном.

### Dashboard

- загальна кількість проєктів;
- кількість активних проєктів;
- загальна кількість завдань;
- завдання в роботі та виконані завдання;
- кількість прострочених завдань;
- загальний відсоток виконання;
- індикатор доступності backend і database;
- адаптивний інтерфейс для різної ширини екрана.

---

## 3. Технології

| Частина | Технології | Призначення |
|---|---|---|
| Frontend | React 19, TypeScript, Vite | Інтерфейс, форми, фільтри та API-запити |
| Web server | Nginx Alpine | Видача production-збірки React |
| Backend | Node.js 22, Express 5 | REST API та бізнес-логіка |
| Database | PostgreSQL 17 Alpine | Постійне зберігання проєктів і завдань |
| Containers | Docker, Docker Compose | Збірка, запуск та взаємодія сервісів |
| Network | Docker bridge network | Внутрішній зв'язок контейнерів через DNS |
| Storage | Docker named volume | Збереження PostgreSQL незалежно від контейнера |

---

## 4. Архітектура

```mermaid
flowchart LR
    Browser[Браузер] -->|localhost:5173| Frontend[frontend / Nginx :80]
    Browser -->|localhost:3000/api| Backend[backend / Express :3000]
    Backend -->|database:5432| Database[(PostgreSQL)]
    Database --- Volume[(project-tracker-data)]
```

Застосунок складається з трьох незалежних контейнерів:

| Compose-сервіс | Контейнер | Внутрішній порт | Опублікований порт |
|---|---|---:|---:|
| `frontend` | `tracker-frontend` | `80` | `5173` |
| `backend` | `tracker-backend` | `3000` | `127.0.0.1:3000` |
| `database` | `tracker-database` | `5432` | не публікується |

### Чому frontend використовує `localhost:3000`

React-код виконується у браузері на хост-комп'ютері. Внутрішнє DNS-ім'я `backend` доступне лише контейнерам у Docker-мережі, тому браузер надсилає API-запити на опублікований порт `http://localhost:3000`.

### Чому backend використовує `database:5432`

Backend і PostgreSQL підключені до `project-tracker-network`. Вбудований Docker DNS перетворює ім'я Compose-сервісу `database` на актуальну IP-адресу контейнера. Фіксовані IP-адреси в конфігурації не потрібні.

---

## 5. Docker-рішення

### Frontend Dockerfile

Frontend використовує **multi-stage build**:

1. `node:22-alpine` встановлює залежності та запускає `npm run build`;
2. з першого етапу копіюється лише готова папка `dist`;
3. фінальний `nginx:1.27-alpine` видає статичні файли на порту `80`;
4. вихідний код і Node.js не потрапляють до production-образу;
5. healthcheck перевіряє адресу `/health`.

### Backend Dockerfile

- використовується компактний `node:22-alpine`;
- залежності встановлюються через відтворювану команду `npm ci --omit=dev`;
- manifests копіюються окремо для ефективного Docker cache;
- процес працює від непривілейованого користувача `node`;
- внутрішній порт — `3000`.

### PostgreSQL

- використовується готовий `postgres:17-alpine`;
- `init.sql` монтується read-only до `/docker-entrypoint-initdb.d/`;
- скрипт створює таблиці та стартові записи лише для нового порожнього Volume;
- healthcheck `pg_isready` повідомляє Compose, коли БД готова приймати підключення.

### Named volume

```text
project-tracker-data → /var/lib/postgresql/data
```

Volume існує окремо від контейнера. Тому `docker compose down` видаляє контейнер PostgreSQL, але не видаляє дані. Команда `docker compose down -v` видаляє і Volume разом із даними.

---

## 6. Структура проєкту

```text
project-tracker/
├── backend/
│   ├── src/
│   │   └── index.js          # REST API, валідація та SQL-запити
│   ├── .dockerignore         # Виключення з backend build context
│   ├── Dockerfile            # Образ Node.js API
│   ├── package.json
│   └── package-lock.json
├── database/
│   └── init.sql              # Схема, зв'язки та початкові дані
├── frontend/
│   ├── src/
│   │   ├── App.tsx           # UI, CRUD, фільтри та робота з API
│   │   ├── main.tsx          # Точка входу React
│   │   └── styles.css        # Дизайн і адаптивність
│   ├── .dockerignore
│   ├── Dockerfile            # Multi-stage Node.js → Nginx
│   ├── nginx.conf            # SPA routing, cache і health endpoint
│   ├── index.html
│   ├── package.json
│   ├── package-lock.json
│   ├── tsconfig.json
│   └── vite.config.ts
├── .env.example              # Приклад змінних без локальних секретів
├── .gitignore
├── compose.yaml              # Сервіси, мережа, Volume та healthcheck
├── package.json              # Допоміжні Docker-команди
└── README.md                 # Звіт і документація для захисту
```

---

## 7. Основні файли та відповідальність

### `backend/src/index.js`

| Частина | Відповідальність |
|---|---|
| `pg.Pool` | Пул підключень до PostgreSQL |
| `parseId()` | Перевірка числових route/query параметрів |
| `/health` | Перевірка backend і database |
| `/api/stats` | Агрегована статистика dashboard |
| `/api/assignees` | Унікальні виконавці для фільтра |
| `/api/projects` | CRUD, пошук, статуси та прогрес проєктів |
| `/api/tasks` | CRUD і комбінована фільтрація завдань |
| error middleware | Єдина відповідь для неочікуваних помилок |

Усі значення користувача передаються до PostgreSQL окремими параметрами `$1`, `$2` тощо. Це безпечніше за складання SQL із введеного тексту.

### `frontend/src/App.tsx`

| Функція або стан | Призначення |
|---|---|
| `loadData()` | Паралельно завантажує проєкти, завдання, статистику та виконавців |
| `request()` | Універсальна обробка POST/PUT/PATCH/DELETE |
| `runAction()` | Спільна обробка успіху, помилки й оновлення UI |
| `submitProject()` | Створення або редагування проєкту |
| `submitTask()` | Створення або редагування завдання |
| `change...Status()` | Швидка зміна статусу |
| `removeProject()` | Видалення з підтвердженням і CASCADE |
| `removeTask()` | Видалення завдання з підтвердженням |
| filter states | Параметри серверної фільтрації |
| modal states | Керування формами створення та редагування |

### `database/init.sql`

Створює зв'язок **one-to-many**:

```text
projects (1) ──────── (many) tasks
```

Зовнішній ключ `tasks.project_id` посилається на `projects.id`. Параметр `ON DELETE CASCADE` підтримує цілісність даних при видаленні проєкту.

---

## 8. REST API

### Системні endpoints

| Метод | Адреса | Результат |
|---|---|---|
| GET | `/health` | Стан backend і database |
| GET | `/api/stats` | Розширена статистика |
| GET | `/api/assignees` | Список виконавців |

### Projects

| Метод | Адреса | Дія |
|---|---|---|
| GET | `/api/projects` | Список, пошук і фільтр статусу |
| GET | `/api/projects/:id` | Один проєкт із прогресом |
| POST | `/api/projects` | Створити проєкт |
| PUT | `/api/projects/:id` | Повністю оновити проєкт |
| PATCH | `/api/projects/:id/status` | Змінити тільки статус |
| DELETE | `/api/projects/:id` | Видалити проєкт і його завдання |

### Tasks

| Метод | Адреса | Дія |
|---|---|---|
| GET | `/api/tasks` | Список із комбінованими фільтрами |
| POST | `/api/tasks` | Створити завдання |
| PUT | `/api/tasks/:id` | Повністю оновити завдання |
| PATCH | `/api/tasks/:id/status` | Змінити тільки статус |
| DELETE | `/api/tasks/:id` | Видалити завдання |

Приклад комбінованого запиту:

```text
GET /api/tasks?status=in_progress&priority=high&assignee=Андрій&search=Docker
```

---

## 9. Змінні середовища

Робочий `.env` не додається до Git. Репозиторій містить лише `.env.example`:

| Змінна | Приклад | Призначення |
|---|---|---|
| `FRONTEND_PORT` | `5173` | Порт сайту на хості |
| `BACKEND_PORT` | `3000` | Порт REST API на хості |
| `POSTGRES_DB` | `project_tracker` | Назва бази |
| `POSTGRES_USER` | `tracker_user` | Користувач PostgreSQL |
| `POSTGRES_PASSWORD` | `tracker_password` | Пароль для навчального середовища |
| `DATABASE_VOLUME` | `project-tracker-data` | Явне ім'я named volume |

---

## 10. Запуск і перевірка

```powershell
Copy-Item .env.example .env
docker compose config
docker compose up --build -d
docker compose ps
```

Після запуску:

- frontend: <http://localhost:5173>;
- backend healthcheck: <http://localhost:3000/health>.

Корисні команди:

```powershell
# Журнали всіх сервісів
docker compose logs -f

# Журнал одного сервісу
docker compose logs --tail 50 backend

# Перебудова тільки frontend
docker compose build frontend
docker compose up -d --no-deps --force-recreate frontend

# Перевірка мережі та Volume
docker network inspect project-tracker-network
docker volume inspect project-tracker-data

# Зупинка без видалення
docker compose stop
docker compose start

# Видалення контейнерів і мережі зі збереженням Volume
docker compose down

# Повне видалення разом із даними
docker compose down -v
```

---

## 11. Виконані Docker-експерименти

| Експеримент | Фактичний результат |
|---|---|
| `docker compose config` | Конфігурація пройшла перевірку |
| `docker compose up --build -d` | Створено образи, мережу, Volume і три контейнери |
| `stop` → `start` | Контейнери зупинилися й запустилися, дані збереглися |
| `down` → `up` | Контейнери та мережа створилися заново, дані залишилися у Volume |
| Збірка одного сервісу | Перебудовано тільки frontend |
| Зміна порту | Frontend успішно працював через порт `8080` |
| Зупинка database | Backend утратив доступ до даних і відновився після запуску БД |
| Неправильний `portz` | Compose повідомив про помилку schema |
| `down -v` | Volume та користувацькі дані видалилися |
| Повторний `up` | Новий Volume створено, `init.sql` повернув стартові дані |

Різниця основних команд:

| Команда | Контейнери | Мережа | Named volume |
|---|---|---|---|
| `docker compose stop` | зупиняє | залишає | залишає |
| `docker compose down` | видаляє | видаляє | залишає |
| `docker compose down -v` | видаляє | видаляє | видаляє |

---

## 12. Перевірка функціоналу

### Візуальна перевірка

1. Відкрити dashboard і переконатися, що стартові проєкти відображаються.
2. Створити проєкт і завдання через модальні форми.
3. Відредагувати створені записи.
4. Змінити статуси та перевірити перерахунок прогресу.
5. Перевірити пошук і всі фільтри.
6. Створити завдання з минулою датою й перевірити позначку «Прострочено».
7. Видалити проєкт і переконатися, що його завдання також зникли.
8. Зменшити ширину браузера й перевірити адаптивність.

### Технічна перевірка

Під час підготовки фінальної версії виконано:

```powershell
node --check backend/src/index.js
npm run build --prefix frontend
```

Синтаксис backend коректний, TypeScript-перевірка та production-збірка frontend завершуються без помилок.

---

## 13.  Висновок

У фінальному проєкті створено завершену трирівневу систему: React/Nginx frontend, Express backend і PostgreSQL database. Кожний компонент має окрему відповідальність та працює у власному контейнері. Docker Compose об'єднує сервіси, керує їхнім порядком запуску, мережею, конфігурацією і сховищем даних.

Проєкт демонструє, що контейнер є змінним і може бути безпечно пересозданий, тоді як важливі дані PostgreSQL зберігаються окремо в named volume. Власна bridge-мережа та Docker DNS забезпечують стабільну взаємодію без фіксованих IP-адрес. Healthcheck робить запуск передбачуваним, а multi-stage build зменшує фінальний frontend-образ і відокремлює процес збірки від production-сервера.

**Статус:** фінальний проєкт готовий до демонстрації та захисту.
