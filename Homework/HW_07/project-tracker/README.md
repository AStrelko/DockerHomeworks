# PROJECT TRACKER — звіт до домашньої роботи Docker Compose

## Мета роботи

Мета проєкту — створити та запустити багатоконтейнерний застосунок за допомогою одного файла `compose.yaml`. Застосунок дає змогу створювати проєкти й завдання, призначати виконавців, змінювати статуси та переглядати загальну статистику.

У роботі використано три окремі сервіси:

- `frontend` — React + TypeScript + Vite;
- `backend` — Node.js + Express;
- `database` — PostgreSQL 17.

## Архітектура

```mermaid
flowchart LR
    B[Браузер] -->|localhost:5173| F[frontend]
    B -->|localhost:3000/api| A[backend]
    A -->|database:5432| D[(PostgreSQL)]
    D --- V[(project-tracker-data)]
```

Усі контейнери підключені до bridge-мережі `project-tracker-network`. Backend звертається до PostgreSQL за DNS-іменем сервісу `database`. Дані бази зберігаються в іменованому Volume `project-tracker-data`.

### Чому браузер не використовує адресу `http://backend:3000`

Ім'я `backend` відоме лише контейнерам усередині Docker-мережі. Браузер працює на хост-комп'ютері та не використовує внутрішній DNS Docker Compose. Тому React-застосунок надсилає запити на опублікований порт `http://localhost:3000`, а backend підключається до БД через `database:5432`.

## Структура проєкту

| Файл або папка | Призначення |
|---|---|
| `compose.yaml` | Опис сервісів, мережі, Volume, портів, змінних і залежностей |
| `frontend/Dockerfile` | Образ React-застосунку з Vite dev server |
| `frontend/src/App.tsx` | Інтерфейс, форми, фільтри та API-запити |
| `backend/Dockerfile` | Образ Node.js API |
| `backend/src/index.js` | REST API та робота з PostgreSQL |
| `database/init.sql` | Таблиці й початкові дані, що створюються для нового Volume |
| `.env.example` | Приклад параметрів середовища без секретів |

## Використані можливості Compose

- `services` — три частини застосунку;
- `build` — складання власних образів frontend і backend;
- `image` — назви власних образів та готовий образ `postgres:17-alpine`;
- `ports` — публікація портів 5173 і 3000;
- `environment` — параметри API й бази даних;
- `volumes` — постійне зберігання PostgreSQL;
- `networks` — спільна ізольована мережа;
- `depends_on` — запуск залежних сервісів після успішного healthcheck;
- `healthcheck` — перевірка готовності database і backend;
- `restart` — автоматичний перезапуск контейнерів.

## Запуск і перевірка

У PowerShell потрібно перейти до кореня проєкту та створити локальний `.env`:

```powershell
Copy-Item .env.example .env
docker compose config
docker compose up --build -d
docker compose ps
```

Після запуску:

- сайт: <http://localhost:5173>;
- healthcheck backend: <http://localhost:3000/health>.

Перегляд журналів:

```powershell
docker compose logs -f
docker compose logs backend
docker compose logs database
```

Перевірка мережі та Volume:

```powershell
docker network inspect project-tracker-network
docker volume inspect project-tracker-data
```

## Експерименти за завданням

### 1. Запуск без ручного створення контейнерів

Команда `docker compose up --build -d` самостійно створює образи, мережу, Volume та всі контейнери. Команди `docker run` для основного застосунку не потрібні.

### 2. Перебудова лише одного сервісу

```powershell
docker compose build frontend
docker compose up -d --no-deps frontend
docker compose ps
```

Backend і database під час цього експерименту не перебудовуються.

### 3. Зміна опублікованого порту

У `.env` тимчасово змінюється:

```env
FRONTEND_PORT=8080
```

Після команди `docker compose up -d` сайт відкривається на `http://localhost:8080`. Після перевірки значення повертається до `5173`.

### 4. Тимчасове видалення сервісу

Для безпечного експерименту можна зупинити database:

```powershell
docker compose stop database
docker compose ps -a
docker compose logs backend
docker compose start database
docker compose restart backend
```

Без database backend не може виконувати SQL-запити. Після запуску БД робота відновлюється.

### 5. Навмисно неправильний параметр

Фінальний `compose.yaml` не пошкоджується. Створюється тимчасова копія, де, наприклад, `ports` замінюється на неіснуючий параметр `portz`:

```powershell
Copy-Item compose.yaml compose.invalid.yaml
# У compose.invalid.yaml тимчасово замінити ports на portz.
docker compose -f compose.invalid.yaml config
Remove-Item compose.invalid.yaml
```

Compose повідомляє про невідому властивість. Це демонструє користь команди `docker compose config` до запуску.

### 6. Порівняння `stop`, `down` і `down -v`

| Команда | Контейнери | Мережа | Volume і дані |
|---|---|---|---|
| `docker compose stop` | зупиняє, але не видаляє | залишається | залишаються |
| `docker compose down` | видаляє | видаляє | залишаються |
| `docker compose down -v` | видаляє | видаляє | **видаляє разом із даними** |

Перевірка збереження даних після звичайного перезапуску:

```powershell
# Спочатку створити власний проєкт через сайт.
docker compose stop
docker compose start
# Проєкт залишається.

docker compose down
docker compose up -d
# Проєкт також залишається, бо Volume не видалений.
```

Демонстрація втрати даних виконується лише наприкінці, після потрібних скриншотів:

```powershell
docker compose down -v
docker compose up --build -d
```

Створені користувачем записи видаляються. `init.sql` виконується для нового Volume, тому в застосунку знову з'являються лише стартові записи.

## Фактичні результати виконання

Усі перевірки були виконані у Windows PowerShell з Docker Desktop. Отримано такі результати:

- `docker compose config` успішно сформував підсумкову конфігурацію без помилок;
- frontend і backend були зібрані з власних Dockerfile;
- створено bridge-мережу `project-tracker-network`, до якої підключено три контейнери;
- створено локальний іменований Volume `project-tracker-data`;
- контейнери `tracker-database` і `tracker-backend` успішно проходять healthcheck;
- після `docker compose stop` та `docker compose start` тестовий проєкт залишився в базі;
- після `docker compose down` та `docker compose up -d` контейнери й мережа були створені повторно, а дані збереглися у Volume;
- команда `docker compose build frontend` перебудувала лише frontend-сервіс;
- frontend успішно працював після зміни опублікованого порту з `5173` на `8080`;
- після зупинки database backend утратив доступ до даних, а після відновлення database робота застосунку відновилася;
- перевірка тимчасового файла з параметром `portz` завершилася очікуваною помилкою схеми;
- `docker compose down -v` видалив контейнери, мережу та `project-tracker-data`;
- після наступного `docker compose up -d` Volume було створено заново, а `init.sql` відновив стартові записи;
- користувацький проєкт `Docker Persistence Test` після видалення Volume зник, що підтвердило втрату даних при використанні `down -v`.

Фінальний стан: три сервіси запущено, backend і database мають статус `healthy`, frontend доступний за адресою `http://localhost:5173`.

## Запропоновані скриншоти для звіту

Скриншоти до Git-репозиторію не додаються та передаються викладачеві окремо.

1. Працюючий сайт зі списком проєктів і завдань.
2. `docker compose config` без помилок.
3. `docker compose up --build -d`.
4. `docker compose ps` зі статусами `healthy` та `running`.
5. `docker network inspect project-tracker-network`.
6. `docker volume inspect project-tracker-data`.
7. Власний запис до та після `stop/start` або `down/up`.
8. Помилка валідації тимчасового `compose.invalid.yaml`.
9. Результат зміни порту на 8080.
10. Втрата власного запису після `down -v` і повторна поява стартових даних.

## Висновок

У роботі створено багатоконтейнерний застосунок, який повністю запускається однією командою Docker Compose. Налаштовано взаємодію сервісів через Docker DNS, healthcheck, змінні середовища, власну мережу та постійне зберігання PostgreSQL. Експерименти підтверджують різницю між життєвим циклом контейнерів і життєвим циклом даних у Volume.
