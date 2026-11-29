/**
 * Основний backend-сервіс застосунку SMART HOTEL.
 *
 * Відповідає за:
 * - отримання списку номерів;
 * - створення та перегляд бронювань;
 * - перевірку JWT;
 * - передавання запитів до окремого сервісу авторизації.
 */

import express from 'express';
import jwt from 'jsonwebtoken';
import pg from 'pg';

// Створюємо Express-застосунок.
const app = express();

// Підключаємося до PostgreSQL за адресою зі змінної середовища.
const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
});

// DNS-адреса окремого сервісу авторизації в Docker-мережі.
const authUrl = process.env.AUTH_SERVICE_URL;

// Секретний ключ для перевірки JWT користувача.
const jwtSecret = process.env.JWT_SECRET;

// Дозволяємо серверу приймати JSON у тілі запиту.
app.use(express.json());

/**
 * Middleware для захисту маршрутів.
 * Перевіряє JWT із заголовка Authorization.
 */
function requireAuth(req, res, next) {
  // Отримуємо токен і видаляємо префікс Bearer.
  const token = req.headers.authorization?.replace('Bearer ', '');

  try {
    // Перевіряємо токен і зберігаємо дані користувача в запиті.
    req.user = jwt.verify(token, jwtSecret);

    // Передаємо керування наступному обробнику.
    next();
  } catch {
    res.status(401).json({
      message: 'Потрібна авторизація',
    });
  }
}

/**
 * Технічний маршрут для перевірки стану backend.
 */
app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'backend',
  });
});

/**
 * Передає запит входу до окремого сервісу авторизації.
 */
app.post('/api/auth/login', async (req, res) => {
  try {
    const response = await fetch(`${authUrl}/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(req.body),
    });

    // Повертаємо клієнту статус і відповідь auth-service.
    res.status(response.status).json(await response.json());
  } catch {
    res.status(503).json({
      message: 'Сервіс авторизації недоступний',
    });
  }
});

/**
 * Передає запит реєстрації до сервісу авторизації.
 */
app.post('/api/auth/register', async (req, res) => {
  try {
    const response = await fetch(`${authUrl}/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(req.body),
    });

    // Повертаємо клієнту результат реєстрації.
    res.status(response.status).json(await response.json());
  } catch {
    res.status(503).json({
      message: 'Сервіс авторизації недоступний',
    });
  }
});

/**
 * Повертає всі готельні номери.
 * Цей маршрут доступний без авторизації.
 */
app.get('/api/rooms', async (_req, res) => {
  const result = await pool.query(
      'SELECT * FROM rooms ORDER BY id',
  );

  res.json(result.rows);
});

/**
 * Повертає бронювання поточного користувача.
 * Маршрут захищений middleware requireAuth.
 */
app.get('/api/bookings', requireAuth, async (req, res) => {
  const result = await pool.query(
      `SELECT
         b.id,
         r.title,
         r.number,
         b.check_in,
         b.check_out,
         b.total_price
       FROM bookings b
              JOIN rooms r ON r.id = b.room_id
       WHERE b.user_id = $1
       ORDER BY b.created_at DESC`,
      [req.user.id],
  );

  res.json(result.rows);
});

/**
 * Створює нове бронювання для авторизованого користувача.
 */
app.post('/api/bookings', requireAuth, async (req, res) => {
  const { roomId, checkIn, checkOut } = req.body;

  // Шукаємо доступний номер за його ідентифікатором.
  const room = await pool.query(
      'SELECT * FROM rooms WHERE id = $1 AND available = TRUE',
      [roomId],
  );

  if (!room.rowCount) {
    return res.status(404).json({
      message: 'Номер недоступний',
    });
  }

  // Обчислюємо кількість ночей між датами заїзду та виїзду.
  const millisecondsPerDay = 86_400_000;
  const nights = Math.ceil(
      (new Date(checkOut) - new Date(checkIn)) / millisecondsPerDay,
  );

  // Дата виїзду повинна бути пізніше за дату заїзду.
  if (nights < 1) {
    return res.status(400).json({
      message: 'Перевірте дати бронювання',
    });
  }

  // Розраховуємо повну вартість проживання.
  const pricePerNight = Number(room.rows[0].price_per_night);
  const total = pricePerNight * nights;

  // Додаємо бронювання до бази даних.
  const result = await pool.query(
      `INSERT INTO bookings (
       user_id,
       room_id,
       check_in,
       check_out,
       total_price
     )
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
      [req.user.id, roomId, checkIn, checkOut, total],
  );

  res.status(201).json(result.rows[0]);
});

/**
 * Загальний обробник непередбачених помилок сервера.
 */
app.use((err, _req, res, _next) => {
  console.error(err);

  res.status(500).json({
    message: 'Помилка сервера',
  });
});

// Запускаємо backend на порту зі змінної середовища.
app.listen(process.env.PORT || 3000, () => {
  console.log('Backend started');
});