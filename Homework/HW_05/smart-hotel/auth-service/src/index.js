import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import pg from 'pg';

const app = express();
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
app.use(express.json());

app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'auth' }));

app.post('/register', async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password || password.length < 6) return res.status(400).json({ message: 'Заповніть поля. Пароль — від 6 символів' });
  try {
    const hash = await bcrypt.hash(password, 10);
    const result = await pool.query('INSERT INTO users(name,email,password_hash) VALUES($1,$2,$3) RETURNING id,name,email,role', [name, email.toLowerCase(), hash]);
    res.status(201).json(result.rows[0]);
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ message: 'Такий email вже зареєстрований' });
    throw error;
  }
});

app.post('/login', async (req, res) => {
  const { email, password } = req.body;
  const result = await pool.query('SELECT * FROM users WHERE email=$1', [email?.toLowerCase()]);
  const user = result.rows[0];
  if (!user || !(await bcrypt.compare(password || '', user.password_hash))) return res.status(401).json({ message: 'Невірний email або пароль' });
  const publicUser = { id: user.id, name: user.name, email: user.email, role: user.role };
  const token = jwt.sign(publicUser, process.env.JWT_SECRET, { expiresIn: '2h' });
  res.json({ token, user: publicUser });
});

app.use((err, _req, res, _next) => { console.error(err); res.status(500).json({ message: 'Помилка сервісу авторизації' }); });
app.listen(process.env.PORT || 4000, () => console.log('Auth service started'));
