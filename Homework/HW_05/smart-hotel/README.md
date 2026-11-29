# SMART HOTEL — мережева архітектура багатокомпонентного вебзастосунку

## Опис проєкту

**SMART HOTEL** — навчальний багатоконтейнерний вебзастосунок для перегляду та бронювання готельних номерів.

Проєкт створено на основі React, TypeScript, Node.js, Express і PostgreSQL. Мета роботи — продемонструвати взаємодію Docker-контейнерів через власні мережі, використання Docker DNS, ізоляцію внутрішніх сервісів та збереження даних після перезапуску.

## Реалізований функціонал

- перегляд каталогу готельних номерів;
- відображення ціни, місткості та опису номера;
- реєстрація та авторизація користувача;
- створення бронювання на вибрані дати;
- автоматичний розрахунок загальної вартості;
- перегляд власних бронювань після повторного входу;
- збереження користувачів і бронювань у PostgreSQL;
- збереження даних після зупинки та повторного запуску контейнерів.

## Використані технології

| Компонент | Технології |
|---|---|
| Frontend | React, TypeScript, Vite, Nginx |
| Основний API | Node.js, Express, JSON Web Token |
| Авторизація | Node.js, Express, bcryptjs, JSON Web Token |
| База даних | PostgreSQL 17 |
| Контейнеризація | Docker, Docker Compose |
| Мережевий доступ | Docker bridge networks, Docker DNS, Nginx reverse proxy |

## Архітектура сервісів

Застосунок складається із чотирьох контейнерів.

| Compose-сервіс | Контейнер | Внутрішній порт | Призначення |
|---|---|---:|---|
| `frontend` | `hotel-frontend` | `80` | React-інтерфейс і Nginx reverse proxy |
| `backend` | `hotel-backend` | `3000` | Робота з номерами та бронюваннями, шлюз до авторизації |
| `auth-service` | `hotel-auth` | `4000` | Реєстрація, перевірка пароля та створення JWT |
| `database` | `hotel-db` | `5432` | Зберігання користувачів, номерів і бронювань |

Зовні опубліковано лише порт frontend:

```text
localhost:8080 → hotel-frontend:80
```

Порти `3000`, `4000` і `5432` доступні лише контейнерам у відповідних Docker-мережах.

## Схема мережевої архітектури

```mermaid
flowchart LR
    Browser[Браузер] -->|localhost:8080| Frontend[frontend :80]
    Frontend -->|hotel-web-network| Backend[backend :3000]
    Backend -->|hotel-services-network| Auth[auth-service :4000]
    Backend -->|hotel-data-network| DB[(database :5432)]
    Auth -->|hotel-data-network| DB
```

## Docker-мережі

| Мережа | Підключені сервіси | Призначення |
|---|---|---|
| `hotel-web-network` | frontend, backend | Передавання API-запитів від Nginx до backend |
| `hotel-services-network` | backend, auth-service | Взаємодія основного API із сервісом авторизації |
| `hotel-data-network` | backend, auth-service, database | Доступ серверних сервісів до PostgreSQL |

Мережі `hotel-services-network` і `hotel-data-network` мають параметр `internal: true` та використовуються лише для внутрішньої взаємодії.

### Матриця мережевого доступу

| Джерело | Ціль | Доступ | Причина |
|---|---|---|---|
| Browser | frontend | Так | Опублікований порт `8080` |
| Browser | backend | Ні | Порт `3000` не опублікований |
| frontend | backend | Так | Спільна `hotel-web-network` |
| frontend | auth-service | Ні | Немає спільної мережі |
| frontend | database | Ні | Немає спільної мережі |
| backend | auth-service | Так | Спільна `hotel-services-network` |
| backend | database | Так | Спільна `hotel-data-network` |
| auth-service | database | Так | Спільна `hotel-data-network` |

## Взаємодія через Docker DNS

У конфігурації не використовуються фіксовані IP-адреси. Контейнери звертаються один до одного за DNS-іменами Compose-сервісів:

- Nginx пересилає `/api` на `http://backend:3000`;
- backend звертається до `http://auth-service:4000`;
- backend і auth-service підключаються до PostgreSQL за адресою `database:5432`.

Вбудований DNS Docker визначає актуальну IP-адресу сервісу. Після повторного створення контейнера його IP може змінитися, але DNS-ім'я залишається тим самим.

## Маршрут запиту авторизації

1. Браузер надсилає `POST /api/auth/login` на `localhost:8080`.
2. Nginx у frontend-контейнері пересилає запит на `backend:3000`.
3. Backend звертається до `auth-service:4000`.
4. Auth-service знаходить користувача в `database:5432` і перевіряє пароль.
5. Після успішної перевірки JWT повертається користувачу через backend і Nginx.

## База даних

Схема створюється файлом `database/init.sql` під час першого запуску PostgreSQL.

| Таблиця | Призначення |
|---|---|
| `users` | Ім'я, email, хеш пароля та роль користувача |
| `rooms` | Номер, назва, опис, ціна, місткість і доступність |
| `bookings` | Користувач, номер, дати проживання та загальна вартість |

До `rooms` автоматично додаються стартові номери: **Стандарт**, **Комфорт** і **Люкс**.

Дані зберігаються в іменованому volume `smart-hotel_hotel-data`, тому не втрачаються після `docker compose stop`, `docker compose start` або `docker compose down` без параметра `-v`.

## Структура проєкту

```text
smart-hotel/
├── frontend/
│   ├── src/
│   │   ├── App.tsx
│   │   ├── main.tsx
│   │   └── styles.css
│   ├── Dockerfile
│   ├── nginx.conf
│   ├── package.json
│   └── vite.config.ts
├── backend/
│   ├── src/index.js
│   ├── Dockerfile
│   └── package.json
├── auth-service/
│   ├── src/index.js
│   ├── Dockerfile
│   └── package.json
├── database/
│   └── init.sql
├── docker-compose.yml
├── .env.example
└── README.md
```

## Призначення основних файлів

| Файл | Відповідальність |
|---|---|
| `frontend/src/App.tsx` | Інтерфейс, реєстрація, вхід, каталог, створення і перегляд бронювань |
| `frontend/src/styles.css` | Адаптивне оформлення сторінки |
| `frontend/nginx.conf` | Публікація React-збірки та проксі `/api` до `backend:3000` |
| `frontend/Dockerfile` | Multi-stage збірка React і запуск готових файлів через Nginx |
| `backend/src/index.js` | API номерів і бронювань, перевірка JWT, звернення до auth-service |
| `auth-service/src/index.js` | Реєстрація, хешування пароля, вхід і створення JWT |
| `database/init.sql` | Таблиці PostgreSQL і стартові номери |
| `docker-compose.yml` | Сервіси, залежності, healthcheck, volume, порти та мережі |
| `.env.example` | Приклад змінних середовища |

## Dockerfile власних сервісів

Окремі Dockerfile створено для:

- `frontend`;
- `backend`;
- `auth-service`.

Для бази використовується офіційний образ `postgres:17-alpine`. Початкова схема передається контейнеру через `init.sql`.

## Запуск проєкту

```powershell
Copy-Item .env.example .env
docker compose up --build -d
```

Застосунок відкривається за адресою:

```text
http://localhost:8080
```

Перевірка контейнерів і мереж:

```powershell
docker compose ps
docker network ls
docker network inspect hotel-web-network
docker network inspect hotel-services-network
docker network inspect hotel-data-network
```

## Перевірка мережевої архітектури

### 1. Docker DNS

```powershell
docker exec hotel-frontend getent hosts backend
docker exec hotel-frontend wget -qO- http://backend:3000/health
docker exec hotel-backend getent hosts auth-service
docker exec hotel-backend wget -qO- http://auth-service:4000/health
docker exec hotel-backend getent hosts database
```

Health endpoints повертають:

```json
{"status":"ok","service":"backend"}
```

```json
{"status":"ok","service":"auth"}
```

Результат підтверджує пошук контейнерів за DNS-іменами, а не за IP-адресами.

### 2. Внутрішній та опублікований порти

```powershell
curl.exe http://localhost:8080
curl.exe http://localhost:3000/health
docker exec hotel-frontend wget -qO- http://backend:3000/health
```

Frontend доступний через опублікований порт `8080`. Прямий запит до `localhost:3000` не встановлює з'єднання, але `backend:3000` доступний frontend-контейнеру у спільній мережі.

### 3. Ізоляція сервісів

```powershell
docker exec hotel-frontend getent hosts backend
docker exec hotel-frontend sh -c "getent hosts database || echo database-not-found"
docker exec hotel-frontend sh -c "getent hosts auth-service || echo auth-service-not-found"
```

Frontend знаходить backend, але отримує `database-not-found` і `auth-service-not-found`. Це підтверджує відсутність спільної мережі з внутрішніми сервісами.

### 4. Повторне створення контейнера

```powershell
docker inspect -f "{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}" hotel-backend
docker compose up -d --force-recreate backend
docker inspect -f "{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}" hotel-backend
docker exec hotel-frontend wget -qO- http://backend:3000/health
```

IP-адреса може змінитися, але ім'я `backend` продовжує працювати, оскільки Docker DNS реєструє новий контейнер автоматично.

### 5. Зміна мережевої конфігурації

```powershell
docker network disconnect hotel-web-network hotel-backend
docker exec hotel-frontend sh -c "getent hosts backend || echo backend-not-found"
docker network connect hotel-web-network hotel-backend
docker exec hotel-frontend wget -qO- http://backend:3000/health
```

Після відключення backend зникає з DNS frontend-мережі. Після повторного підключення DNS-доступ і робота API відновлюються.

### 6. Зупинка та повторний запуск

```powershell
docker compose stop
docker compose ps -a
docker compose start
docker compose ps
```

Після запуску сайт знову доступний, користувач може увійти, а створені раніше бронювання залишаються в базі даних.

## Результат

У проєкті реалізовано чотири контейнери, три власні bridge-мережі, окремий сервіс авторизації, внутрішню базу PostgreSQL і єдину зовнішню точку входу через Nginx. Контейнери використовують DNS-імена замість IP-адрес, а сервіси без необхідності прямої взаємодії не мають спільної мережі.

Виконано вимоги щодо багатокомпонентної архітектури, публікації frontend, мережевої ізоляції, перевірки Docker DNS, дослідження внутрішніх портів та збереження стану після перезапуску.

## Матеріали для підтвердження роботи

До роботи додаються скриншоти:

1. вебзастосунку з каталогом номерів і бронюваннями;
2. `docker compose ps` із чотирма контейнерами;
3. `docker network ls`;
4. `docker network inspect hotel-web-network`;
5. `docker network inspect hotel-services-network`;
6. `docker network inspect hotel-data-network`;
7. успішних DNS-перевірок;
8. недоступності `localhost:3000`;
9. ізоляції database та auth-service від frontend;
10. стану контейнерів після `stop` і після `start`;
11. збережених бронювань після повторного запуску.
