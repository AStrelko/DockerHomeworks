/**
 * Головний компонент frontend-застосунку SMART HOTEL.
 *
 * Відповідає за:
 * - завантаження готельних номерів;
 * - реєстрацію та авторизацію користувача;
 * - створення бронювань;
 * - відображення історії бронювань.
 */

import { FormEvent, useEffect, useState } from 'react';

// Інформація про готельний номер.
type Room = {
  id: number;
  number: string;
  title: string;
  description: string;
  price_per_night: string;
  capacity: number;
};

// Дані авторизованого користувача.
type User = {
  id: number;
  name: string;
  email: string;
  role: string;
};

// Відповідь сервера після успішного входу.
type AuthResult = {
  token: string;
  user: User;
};

// Інформація про створене бронювання.
type Booking = {
  id: number;
  title: string;
  number: string;
  check_in: string;
  check_out: string;
  total_price: string;
};

export default function App() {
  // Список готельних номерів.
  const [rooms, setRooms] = useState<Room[]>([]);

  // Відновлюємо користувача з localStorage після оновлення сторінки.
  const [user, setUser] = useState<User | null>(() =>
      JSON.parse(localStorage.getItem('hotel-user') || 'null'),
  );

  // Зберігаємо JWT для авторизованих запитів.
  const [token, setToken] = useState(
      () => localStorage.getItem('hotel-token') || '',
  );

  // Поточний режим форми: вхід або реєстрація.
  const [mode, setMode] = useState<'login' | 'register'>('login');

  // Повідомлення про результат операції або помилку.
  const [message, setMessage] = useState('');

  // Бронювання поточного користувача.
  const [bookings, setBookings] = useState<Booking[]>([]);

  /**
   * Завантажує каталог номерів під час першого
   * відображення компонента.
   */
  useEffect(() => {
    fetch('/api/rooms')
        .then((response) => response.json())
        .then(setRooms)
        .catch(() => {
          setMessage('Не вдалося завантажити номери');
        });
  }, []);

  /**
   * Після зміни токена завантажує бронювання користувача.
   * Після виходу очищає список бронювань.
   */
  useEffect(() => {
    if (token) {
      loadBookings(token);
    } else {
      setBookings([]);
    }
  }, [token]);

  /**
   * Отримує бронювання авторизованого користувача.
   */
  async function loadBookings(accessToken: string) {
    const response = await fetch('/api/bookings', {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (response.ok) {
      setBookings(await response.json());
    } else if (response.status === 401) {
      // Якщо токен недійсний або застарілий, завершуємо сеанс.
      logout();
    }
  }

  /**
   * Обробляє форму входу або реєстрації.
   */
  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage('');

    // Отримуємо значення всіх полів форми.
    const body = Object.fromEntries(
        new FormData(event.currentTarget),
    );

    const response = await fetch(`/api/auth/${mode}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    const data = await response.json();

    if (!response.ok) {
      setMessage(data.message);
      return;
    }

    // Після реєстрації перемикаємо форму в режим входу.
    if (mode === 'register') {
      setMode('login');
      setMessage('Реєстрація успішна. Тепер увійдіть.');
      event.currentTarget.reset();
      return;
    }

    const auth = data as AuthResult;

    setUser(auth.user);
    setToken(auth.token);

    // Зберігаємо сеанс після оновлення сторінки.
    localStorage.setItem(
        'hotel-user',
        JSON.stringify(auth.user),
    );
    localStorage.setItem('hotel-token', auth.token);
  }

  /**
   * Створює бронювання вибраного номера.
   */
  async function book(roomId: number) {
    if (!token) {
      setMessage('Спочатку увійдіть до системи');
      return;
    }

    // Запитуємо дати заїзду та виїзду.
    const checkIn = prompt('Дата заїзду (РРРР-ММ-ДД):');
    const checkOut = prompt('Дата виїзду (РРРР-ММ-ДД):');

    // Скасовуємо операцію, якщо користувач не ввів дати.
    if (!checkIn || !checkOut) {
      return;
    }

    const response = await fetch('/api/bookings', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        roomId,
        checkIn,
        checkOut,
      }),
    });

    const data = await response.json();

    setMessage(
        response.ok
            ? `Бронювання створено. Вартість: ${data.total_price} грн`
            : data.message,
    );

    // Після успішного бронювання оновлюємо особистий кабінет.
    if (response.ok) {
      await loadBookings(token);
    }
  }

  /**
   * Завершує сеанс користувача.
   */
  function logout() {
    setUser(null);
    setToken('');
    setBookings([]);

    localStorage.removeItem('hotel-user');
    localStorage.removeItem('hotel-token');

    setMessage('Ви вийшли із системи');
  }

  return (
      <>
        <header>
          <div>
            <span className="logo">SH</span>
            <strong>SMART HOTEL</strong>
          </div>

          <nav>
            {user ? (
                <>
                  <span>Вітаємо, {user.name}</span>
                  <button onClick={logout}>
                    Вийти
                  </button>
                </>
            ) : (
                <span>Бронювання без зайвих турбот</span>
            )}
          </nav>
        </header>

        <main>
          {/* Головний інформаційний блок. */}
          <section className="hero">
            <p className="eyebrow">
              КОМФОРТ ПОЧИНАЄТЬСЯ ТУТ
            </p>

            <h1>Знайдіть свій ідеальний номер</h1>

            <p>
              Сучасний готель у центрі міста з чесними
              цінами та швидким бронюванням.
            </p>
          </section>

          {/* Повідомлення про успішну операцію або помилку. */}
          {message && (
              <div className="message">
                {message}
              </div>
          )}

          {/* Форма відображається лише неавторизованому користувачу. */}
          {!user && (
              <section className="auth">
                <div>
                  <h2>
                    {mode === 'login'
                        ? 'Вхід'
                        : 'Створення акаунта'}
                  </h2>

                  <p>
                    Авторизація виконується окремим
                    Docker-сервісом.
                  </p>
                </div>

                <form onSubmit={submitAuth}>
                  {mode === 'register' && (
                      <input
                          name="name"
                          placeholder="Ваше ім’я"
                          required
                      />
                  )}

                  <input
                      name="email"
                      type="email"
                      placeholder="Email"
                      required
                  />

                  <input
                      name="password"
                      type="password"
                      placeholder="Пароль"
                      minLength={6}
                      required
                  />

                  <button type="submit">
                    {mode === 'login'
                        ? 'Увійти'
                        : 'Зареєструватися'}
                  </button>

                  <button
                      className="link"
                      type="button"
                      onClick={() =>
                          setMode(
                              mode === 'login'
                                  ? 'register'
                                  : 'login',
                          )
                      }
                  >
                    {mode === 'login'
                        ? 'Немає акаунта?'
                        : 'Уже є акаунт?'}
                  </button>
                </form>
              </section>
          )}

          {/* Особистий кабінет авторизованого користувача. */}
          {user && (
              <section className="bookings">
                <div className="section-title">
                  <p className="eyebrow">
                    ОСОБИСТИЙ КАБІНЕТ
                  </p>

                  <h2>Мої бронювання</h2>
                </div>

                {bookings.length === 0 ? (
                    <p className="empty">
                      У вас ще немає бронювань.
                    </p>
                ) : (
                    <div className="booking-list">
                      {bookings.map((booking) => (
                          <article key={booking.id}>
                            <div>
                              <strong>{booking.title}</strong>
                              <span>
                        Номер {booking.number}
                      </span>
                            </div>

                            <div>
                              <span>Заїзд</span>
                              <strong>
                                {new Date(
                                    booking.check_in,
                                ).toLocaleDateString('uk-UA')}
                              </strong>
                            </div>

                            <div>
                              <span>Виїзд</span>
                              <strong>
                                {new Date(
                                    booking.check_out,
                                ).toLocaleDateString('uk-UA')}
                              </strong>
                            </div>

                            <div>
                              <span>Вартість</span>
                              <strong>
                                {Number(
                                    booking.total_price,
                                ).toLocaleString('uk-UA')}{' '}
                                грн
                              </strong>
                            </div>
                          </article>
                      ))}
                    </div>
                )}
              </section>
          )}

          {/* Каталог доступних готельних номерів. */}
          <section>
            <div className="section-title">
              <p className="eyebrow">
                НАШІ НОМЕРИ
              </p>

              <h2>Оберіть рівень комфорту</h2>
            </div>

            <div className="rooms">
              {rooms.map((room, index) => (
                  <article key={room.id}>
                    <div
                        className={`room-photo room-${index + 1}`}
                    >
                      <span>№ {room.number}</span>
                    </div>

                    <div className="room-info">
                      <h3>{room.title}</h3>
                      <p>{room.description}</p>

                      <div className="details">
                    <span>
                      До {room.capacity} гостей
                    </span>

                        <strong>
                          {Number(
                              room.price_per_night,
                          ).toLocaleString('uk-UA')}{' '}
                          грн / ніч
                        </strong>
                      </div>

                      <button
                          onClick={() => book(room.id)}
                      >
                        Забронювати
                      </button>
                    </div>
                  </article>
              ))}
            </div>
          </section>
        </main>

        <footer>
          © 2026 SMART HOTEL · Docker Network Homework
        </footer>
      </>
  );
}