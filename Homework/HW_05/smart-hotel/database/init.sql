CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(150) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role VARCHAR(30) NOT NULL DEFAULT 'client'
);

CREATE TABLE IF NOT EXISTS rooms (
  id SERIAL PRIMARY KEY,
  number VARCHAR(10) UNIQUE NOT NULL,
  title VARCHAR(100) NOT NULL,
  description TEXT NOT NULL,
  price_per_night NUMERIC(10,2) NOT NULL,
  capacity INTEGER NOT NULL,
  available BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS bookings (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  room_id INTEGER NOT NULL REFERENCES rooms(id),
  check_in DATE NOT NULL,
  check_out DATE NOT NULL,
  total_price NUMERIC(10,2) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO rooms (number, title, description, price_per_night, capacity, available) VALUES
('101', 'Стандарт', 'Затишний номер для однієї або двох осіб.', 1800, 2, TRUE),
('202', 'Комфорт', 'Просторий номер із робочою зоною та балконом.', 2600, 3, TRUE),
('305', 'Люкс', 'Преміальний номер із вітальнею та панорамним видом.', 4200, 4, TRUE)
ON CONFLICT (number) DO NOTHING;
