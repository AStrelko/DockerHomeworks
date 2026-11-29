import { FormEvent, useCallback, useEffect, useState } from 'react';

type CourseFile = {
  id: string;
  title: string;
  category: string;
  originalName: string;
  mimeType: string;
  size: number;
  uploadedAt: string;
};

const categories = ['Конспекти', 'Презентації', 'Домашні роботи', 'Код та проєкти', 'Інше'];

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / 1024 ** 2).toFixed(1)} МБ`;
}

export default function App() {
  const [files, setFiles] = useState<CourseFile[]>([]);
  const [selected, setSelected] = useState<CourseFile | null>(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [sort, setSort] = useState('date');
  const [order, setOrder] = useState('desc');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  const loadFiles = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ search, category, sort, order });
    try {
      const response = await fetch(`/api/files?${params}`);
      if (!response.ok) throw new Error();
      setFiles(await response.json());
    } catch {
      setMessage('Не вдалося отримати матеріали');
    } finally {
      setLoading(false);
    }
  }, [search, category, sort, order]);

  useEffect(() => { loadFiles(); }, [loadFiles]);

  async function uploadFile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setUploading(true);
    setMessage('');
    const form = event.currentTarget;
    try {
      const response = await fetch('/api/files', { method: 'POST', body: new FormData(form) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message);
      setMessage(`Матеріал «${data.title}» успішно додано`);
      form.reset();
      await loadFiles();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Помилка завантаження');
    } finally {
      setUploading(false);
    }
  }

  async function removeFile(file: CourseFile) {
    if (!confirm(`Видалити матеріал «${file.title}»?`)) return;
    const response = await fetch(`/api/files/${file.id}`, { method: 'DELETE' });
    if (!response.ok) {
      const data = await response.json();
      return setMessage(data.message || 'Не вдалося видалити файл');
    }
    if (selected?.id === file.id) setSelected(null);
    setMessage('Матеріал видалено');
    await loadFiles();
  }

  return <>
    <header><div className="brand"><span>CL</span><div><strong>COURSE LIBRARY</strong><small>Навчальні матеріали в Docker Volume</small></div></div><div className="storage"><b>{files.length}</b><span>матеріалів знайдено</span></div></header>
    <main>
      <section className="hero"><div><p className="eyebrow">ПЕРСОНАЛЬНА БІБЛІОТЕКА</p><h1>Знання, які завжди залишаються з вами</h1><p>Завантажуйте конспекти, презентації та проєкти. Контейнери можна пересоздати — матеріали збережуться у Docker Volumes.</p></div></section>

      {message && <div className="message"><span>{message}</span><button onClick={() => setMessage('')}>×</button></div>}

      <section className="upload-panel"><div><p className="eyebrow">НОВИЙ МАТЕРІАЛ</p><h2>Додати до бібліотеки</h2><p>Максимальний розмір файлу — 20 МБ.</p></div><form onSubmit={uploadFile}><label>Назва<input name="title" placeholder="Наприклад, Конспект Docker Volume" required /></label><label>Категорія<select name="category" defaultValue="Конспекти">{categories.map(item => <option key={item}>{item}</option>)}</select></label><label className="file-input">Файл<input name="file" type="file" required /></label><button disabled={uploading}>{uploading ? 'Завантаження…' : 'Додати матеріал'}</button></form></section>

      <section className="library"><div className="section-heading"><div><p className="eyebrow">СХОВИЩЕ</p><h2>Навчальні матеріали</h2></div></div><div className="toolbar"><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Пошук за назвою…"/><select value={category} onChange={e => setCategory(e.target.value)}><option value="">Усі категорії</option>{categories.map(item => <option key={item}>{item}</option>)}</select><select value={sort} onChange={e => setSort(e.target.value)}><option value="date">За датою</option><option value="name">За назвою</option></select><button className="icon-button" onClick={() => setOrder(order === 'asc' ? 'desc' : 'asc')} title="Змінити напрямок">{order === 'asc' ? '↑' : '↓'}</button></div>

        {loading ? <p className="state">Завантаження…</p> : files.length === 0 ? <p className="state">Матеріалів не знайдено.</p> : <div className="file-grid">{files.map(file => <article key={file.id}><div className="file-top"><span className="file-icon">{file.originalName.split('.').pop()?.slice(0,4).toUpperCase() || 'FILE'}</span><span className="category">{file.category}</span></div><h3>{file.title}</h3><p className="filename">{file.originalName}</p><div className="meta"><span>{formatBytes(file.size)}</span><span>{new Date(file.uploadedAt).toLocaleDateString('uk-UA')}</span></div><div className="actions"><button onClick={() => setSelected(file)}>Докладніше</button><a href={`/api/files/${file.id}/download`}>Завантажити</a><button className="danger" onClick={() => removeFile(file)}>Видалити</button></div></article>)}</div>}
      </section>
    </main>

    {selected && <div className="modal-backdrop" onClick={() => setSelected(null)}><section className="modal" onClick={e => e.stopPropagation()}><button className="close" onClick={() => setSelected(null)}>×</button><p className="eyebrow">ІНФОРМАЦІЯ ПРО ФАЙЛ</p><h2>{selected.title}</h2><dl><div><dt>Оригінальна назва</dt><dd>{selected.originalName}</dd></div><div><dt>Категорія</dt><dd>{selected.category}</dd></div><div><dt>Тип</dt><dd>{selected.mimeType}</dd></div><div><dt>Розмір</dt><dd>{formatBytes(selected.size)}</dd></div><div><dt>Додано</dt><dd>{new Date(selected.uploadedAt).toLocaleString('uk-UA')}</dd></div></dl><a className="download" href={`/api/files/${selected.id}/download`}>Завантажити файл</a></section></div>}

    <footer>COURSE LIBRARY · Docker Volume Homework · 2026</footer>
  </>;
}
