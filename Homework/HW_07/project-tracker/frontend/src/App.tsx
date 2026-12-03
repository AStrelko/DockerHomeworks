import { FormEvent, useCallback, useEffect, useState } from 'react';

type ProjectStatus = 'planned' | 'active' | 'completed';
type TaskStatus = 'planned' | 'in_progress' | 'completed';

type Project = {
  id: number;
  name: string;
  description: string;
  status: ProjectStatus;
  task_count: number;
  completed_count: number;
};

type Task = {
  id: number;
  project_id: number;
  project_name: string;
  title: string;
  assignee: string;
  priority: 'low' | 'medium' | 'high';
  status: TaskStatus;
  due_date: string | null;
};

type Stats = { projects: number; tasks: number; in_progress: number; completed: number };

const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000';

const projectStatusText: Record<ProjectStatus, string> = {
  planned: 'Заплановано', active: 'Активний', completed: 'Завершено',
};
const taskStatusText: Record<TaskStatus, string> = {
  planned: 'Заплановано', in_progress: 'У роботі', completed: 'Виконано',
};
const priorityText = { low: 'Низький', medium: 'Середній', high: 'Високий' };

export default function App() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [stats, setStats] = useState<Stats>({ projects: 0, tasks: 0, in_progress: 0, completed: 0 });
  const [projectFilter, setProjectFilter] = useState('');
  const [taskFilter, setTaskFilter] = useState('');
  const [selectedProject, setSelectedProject] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const projectParams = new URLSearchParams({ status: projectFilter });
      const taskParams = new URLSearchParams({ status: taskFilter, projectId: selectedProject });
      const [projectsResponse, tasksResponse, statsResponse] = await Promise.all([
        fetch(`${apiUrl}/api/projects?${projectParams}`),
        fetch(`${apiUrl}/api/tasks?${taskParams}`),
        fetch(`${apiUrl}/api/stats`),
      ]);
      if (!projectsResponse.ok || !tasksResponse.ok || !statsResponse.ok) throw new Error();
      setProjects(await projectsResponse.json());
      setTasks(await tasksResponse.json());
      setStats(await statsResponse.json());
    } catch {
      setMessage('Не вдалося з’єднатися з backend');
    } finally {
      setLoading(false);
    }
  }, [projectFilter, taskFilter, selectedProject]);

  useEffect(() => { loadData(); }, [loadData]);

  async function request(path: string, options: RequestInit) {
    const response = await fetch(`${apiUrl}${path}`, {
      ...options,
      headers: { 'Content-Type': 'application/json', ...options.headers },
    });
    if (!response.ok) {
      const data = await response.json();
      throw new Error(data.message || 'Помилка запиту');
    }
    return response;
  }

  async function createProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = Object.fromEntries(new FormData(form));
    try {
      await request('/api/projects', { method: 'POST', body: JSON.stringify(body) });
      form.reset(); setMessage('Проєкт успішно створено'); await loadData();
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Помилка'); }
  }

  async function createTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    const body = { ...values, projectId: Number(values.projectId) };
    try {
      await request('/api/tasks', { method: 'POST', body: JSON.stringify(body) });
      form.reset(); setMessage('Завдання успішно створено'); await loadData();
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Помилка'); }
  }

  async function changeTaskStatus(id: number, status: TaskStatus) {
    await request(`/api/tasks/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
    await loadData();
  }

  async function removeTask(id: number) {
    if (!confirm('Видалити завдання?')) return;
    await request(`/api/tasks/${id}`, { method: 'DELETE' });
    setMessage('Завдання видалено'); await loadData();
  }

  return <>
    <header><div className="brand"><span>PT</span><div><strong>PROJECT TRACKER</strong><small>Docker Compose workspace</small></div></div><div className="connection"><i></i> Backend: localhost:3000</div></header>
    <main>
      <section className="hero"><p className="eyebrow">КОМАНДНА РОБОТА</p><h1>Проєкти під контролем</h1><p>Плануйте завдання, призначайте виконавців і відстежуйте прогрес в одному багатоконтейнерному застосунку.</p></section>
      {message && <div className="message"><span>{message}</span><button onClick={() => setMessage('')}>×</button></div>}

      <section className="stats"><article><span>Проєкти</span><strong>{stats.projects}</strong></article><article><span>Усі завдання</span><strong>{stats.tasks}</strong></article><article><span>У роботі</span><strong>{stats.in_progress}</strong></article><article><span>Виконано</span><strong>{stats.completed}</strong></article></section>

      <section className="forms"><form onSubmit={createProject}><p className="eyebrow">НОВИЙ ПРОЄКТ</p><h2>Створити проєкт</h2><input name="name" placeholder="Назва проєкту" required/><textarea name="description" placeholder="Короткий опис"/><select name="status" defaultValue="planned"><option value="planned">Заплановано</option><option value="active">Активний</option><option value="completed">Завершено</option></select><button>Додати проєкт</button></form>
      <form onSubmit={createTask}><p className="eyebrow">НОВЕ ЗАВДАННЯ</p><h2>Додати завдання</h2><select name="projectId" required defaultValue=""><option value="" disabled>Оберіть проєкт</option>{projects.map(project => <option key={project.id} value={project.id}>{project.name}</option>)}</select><input name="title" placeholder="Назва завдання" required/><input name="assignee" placeholder="Виконавець" required/><div className="form-row"><select name="priority" defaultValue="medium"><option value="low">Низький пріоритет</option><option value="medium">Середній пріоритет</option><option value="high">Високий пріоритет</option></select><input name="dueDate" type="date"/></div><button>Додати завдання</button></form></section>

      <section className="workspace"><div className="projects-panel"><div className="section-title"><div><p className="eyebrow">ПРОЄКТИ</p><h2>Портфель</h2></div><select value={projectFilter} onChange={e => setProjectFilter(e.target.value)}><option value="">Усі статуси</option><option value="planned">Заплановані</option><option value="active">Активні</option><option value="completed">Завершені</option></select></div><div className="project-list">{projects.map(project => { const progress = project.task_count ? Math.round(project.completed_count / project.task_count * 100) : 0; return <article key={project.id} className={selectedProject === String(project.id) ? 'selected' : ''} onClick={() => setSelectedProject(selectedProject === String(project.id) ? '' : String(project.id))}><div><span className={`badge ${project.status}`}>{projectStatusText[project.status]}</span><small>{project.task_count} завдань</small></div><h3>{project.name}</h3><p>{project.description}</p><div className="progress"><span style={{width:`${progress}%`}}></span></div><small>{progress}% виконано</small></article>; })}</div></div>

      <div className="tasks-panel"><div className="section-title"><div><p className="eyebrow">ЗАВДАННЯ</p><h2>{selectedProject ? 'Завдання проєкту' : 'Усі завдання'}</h2></div><select value={taskFilter} onChange={e => setTaskFilter(e.target.value)}><option value="">Усі статуси</option><option value="planned">Заплановано</option><option value="in_progress">У роботі</option><option value="completed">Виконано</option></select></div>{loading ? <p className="empty">Завантаження…</p> : tasks.length === 0 ? <p className="empty">Завдань не знайдено.</p> : <div className="task-list">{tasks.map(task => <article key={task.id}><div className="task-main"><div><span className={`priority ${task.priority}`}>{priorityText[task.priority]}</span><small>{task.project_name}</small></div><h3>{task.title}</h3><p>Виконавець: <b>{task.assignee}</b>{task.due_date && <> · до {new Date(task.due_date).toLocaleDateString('uk-UA')}</>}</p></div><div className="task-actions"><select value={task.status} onChange={e => changeTaskStatus(task.id, e.target.value as TaskStatus)}><option value="planned">{taskStatusText.planned}</option><option value="in_progress">{taskStatusText.in_progress}</option><option value="completed">{taskStatusText.completed}</option></select><button onClick={() => removeTask(task.id)}>Видалити</button></div></article>)}</div>}</div></section>
    </main><footer>PROJECT TRACKER · React + Node.js + PostgreSQL · Docker Compose</footer>
  </>;
}
