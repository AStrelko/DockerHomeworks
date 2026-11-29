/**
 * Backend бібліотеки навчальних матеріалів.
 * Файли та їх метадані зберігаються у двох окремих Docker Volumes.
 */

import express from 'express';
import multer from 'multer';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';

const app = express();
const port = Number(process.env.PORT || 3000);
const filesDirectory = process.env.FILES_DIR || '/data/files';
const metadataFile = process.env.METADATA_FILE || '/data/metadata/files.json';
const maximumFileSize = Number(process.env.MAX_FILE_SIZE_MB || 20) * 1024 * 1024;

const categories = ['Конспекти', 'Презентації', 'Домашні роботи', 'Код та проєкти', 'Інше'];

await mkdir(filesDirectory, { recursive: true });
await mkdir(path.dirname(metadataFile), { recursive: true });

// Створюємо JSON-файл метаданих під час першого запуску.
try {
  await readFile(metadataFile, 'utf8');
} catch {
  await writeFile(metadataFile, '[]', 'utf8');
}

const storage = multer.diskStorage({
  destination: (_req, _file, callback) => callback(null, filesDirectory),
  filename: (_req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();
    callback(null, `${randomUUID()}${extension}`);
  },
});

const upload = multer({ storage, limits: { fileSize: maximumFileSize } });
app.use(express.json());

async function readMetadata() {
  return JSON.parse(await readFile(metadataFile, 'utf8'));
}

// Запис через тимчасовий файл зменшує ризик пошкодження JSON.
async function writeMetadata(items) {
  const temporaryFile = `${metadataFile}.tmp`;
  await writeFile(temporaryFile, JSON.stringify(items, null, 2), 'utf8');
  await rename(temporaryFile, metadataFile);
}

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'course-library-backend' });
});

app.get('/api/categories', (_req, res) => res.json(categories));

// Пошук, фільтрація та сортування списку файлів.
app.get('/api/files', async (req, res) => {
  const search = String(req.query.search || '').trim().toLowerCase();
  const category = String(req.query.category || '');
  const sort = req.query.sort === 'name' ? 'name' : 'date';
  const order = req.query.order === 'asc' ? 1 : -1;

  let items = await readMetadata();
  if (search) items = items.filter(item => item.title.toLowerCase().includes(search) || item.originalName.toLowerCase().includes(search));
  if (category) items = items.filter(item => item.category === category);

  items.sort((a, b) => {
    const left = sort === 'name' ? a.title.toLowerCase() : new Date(a.uploadedAt).getTime();
    const right = sort === 'name' ? b.title.toLowerCase() : new Date(b.uploadedAt).getTime();
    return left < right ? -1 * order : left > right ? 1 * order : 0;
  });

  res.json(items);
});

app.get('/api/files/:id', async (req, res) => {
  const item = (await readMetadata()).find(file => file.id === req.params.id);
  if (!item) return res.status(404).json({ message: 'Матеріал не знайдено' });
  res.json(item);
});

app.get('/api/files/:id/download', async (req, res) => {
  const item = (await readMetadata()).find(file => file.id === req.params.id);
  if (!item) return res.status(404).json({ message: 'Матеріал не знайдено' });
  res.download(path.join(filesDirectory, item.storedName), item.originalName);
});

app.post('/api/files', upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'Оберіть файл' });

  const title = String(req.body.title || req.file.originalname).trim();
  const category = categories.includes(req.body.category) ? req.body.category : 'Інше';
  const item = {
    id: randomUUID(),
    title,
    category,
    originalName: req.file.originalname,
    storedName: req.file.filename,
    mimeType: req.file.mimetype || 'application/octet-stream',
    size: req.file.size,
    uploadedAt: new Date().toISOString(),
  };

  const items = await readMetadata();
  items.push(item);
  await writeMetadata(items);
  res.status(201).json(item);
});

app.delete('/api/files/:id', async (req, res) => {
  const items = await readMetadata();
  const item = items.find(file => file.id === req.params.id);
  if (!item) return res.status(404).json({ message: 'Матеріал не знайдено' });

  await unlink(path.join(filesDirectory, item.storedName)).catch(error => {
    if (error.code !== 'ENOENT') throw error;
  });
  await writeMetadata(items.filter(file => file.id !== item.id));
  res.status(204).end();
});

app.use((error, _req, res, _next) => {
  console.error(error);
  if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ message: 'Файл перевищує дозволений розмір' });
  }
  if (error?.code === 'EROFS') return res.status(503).json({ message: 'Сховище підключено лише для читання' });
  res.status(500).json({ message: 'Внутрішня помилка сервера' });
});

app.listen(port, () => console.log(`Course Library backend started on port ${port}`));
