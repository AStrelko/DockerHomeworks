/**
 * Головний компонент PROJECT TRACKER.
 *
 * Тут зосереджено навчальну логіку застосунку: завантаження даних із REST API,
 * CRUD-операції, фільтрація, керування модальними формами та відображення станів.
 * Для фінального проєкту код навмисно залишено в одному добре прокоментованому
 * компоненті, щоб на захисті було легко простежити повний потік даних.
 */

import { FormEvent, useCallback, useEffect, useState } from 'react';

type ProjectStatus = 'planned' | 'active' | 'completed';
type TaskStatus = 'planned' | 'in_progress' | 'completed';
type Priority = 'low' | 'medium' | 'high';
type ModalName = 'project' | 'task' | null;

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
  priority: Priority;
  status: TaskStatus;
  due_date: string | null;
  is_overdue: boolean;
};

type Stats = {
  projects: number;
  active_projects: number;
  tasks: number;
  in_progress: number;
  completed: number;
  overdue: number;
  completion_rate: number;
};

const emptyStats: Stats = {
  projects: 0, active_projects: 0, tasks: 0,
  in_progress: 0, completed: 0, overdue: 0, completion_rate: 0,
};

// VITE_API_URL підставляється під час Docker build. Браузер працює поза
// Docker-мережею, тому звертається до опублікованого localhost:3000.
const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000';

const projectStatusText: Record<ProjectStatus, string> = {
  planned: 'Заплановано', active: 'Активний', completed: 'Завершено',
};
const taskStatusText: Record<TaskStatus, string> = {
  planned: 'Заплановано', in_progress: 'У роботі', completed: 'Виконано',
};
const priorityText: Record<Priority, string> = {
  low: 'Низький', medium: 'Середній', high: 'Високий',
};

export default function App() {
  // Дані, отримані від backend.
  const [projects, setProjects] = useState<Project[]>([]);
  const [catalogProjects, setCatalogProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [assignees, setAssignees] = useState<string[]>([]);
  const [stats, setStats] = useState<Stats>(emptyStats);

  // Стан фільтрів. Кожна зміна автоматично викликає loadData через useEffect.
  const [selectedProject, setSelectedProject] = useState('');
  const [projectStatus, setProjectStatus] = useState('');
  const [taskStatus, setTaskStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [assignee, setAssignee] = useState('');
  const [search, setSearch] = useState('');

  // UI-стани: завантаження, повідомлення, доступність API та модальні форми.
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [apiOnline, setApiOnline] = useState(false);
  const [modal, setModal] = useState<ModalName>(null);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [editingTask, setEditingTask] = useState<Task | null>(null);

  /**
   * Одночасно завантажує всі потрібні частини dashboard.
   * Promise.all зменшує загальний час очікування, бо запити виконуються паралельно.
   */
  const loadData = useCallback(async () => {
    setLoading(true);
    const projectParams = new URLSearchParams({ status: projectStatus, search });
    const taskParams = new URLSearchParams({
      projectId: selectedProject, status: taskStatus,
      priority, assignee, search,
    });

    try {
      const responses = await Promise.all([
        fetch(`${apiUrl}/api/projects?${projectParams}`),
        fetch(`${apiUrl}/api/projects`),
        fetch(`${apiUrl}/api/tasks?${taskParams}`),
        fetch(`${apiUrl}/api/stats`),
        fetch(`${apiUrl}/api/assignees`),
      ]);
      if (responses.some((response) => !response.ok)) throw new Error('API request failed');

      const [visibleProjects, allProjects, taskList, dashboardStats, people] =
        await Promise.all(responses.map((response) => response.json()));

      setProjects(visibleProjects);
      setCatalogProjects(allProjects);
      setTasks(taskList);
      setStats(dashboardStats);
      setAssignees(people);
      setApiOnline(true);
    } catch {
      setApiOnline(false);
      setMessage('Backend або database тимчасово недоступні');
    } finally {
      setLoading(false);
    }
  }, [projectStatus, taskStatus, selectedProject, priority, assignee, search]);

  useEffect(() => { loadData(); }, [loadData]);

  // Універсальна функція для POST, PUT, PATCH і DELETE запитів.
  async function request(path: string, options: RequestInit) {
    const response = await fetch(`${apiUrl}${path}`, {
      ...options,
      headers: { 'Content-Type': 'application/json', ...options.headers },
    });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.message || 'Не вдалося виконати операцію');
    }
    return response;
  }

  // Показує повідомлення про результат і не дублює try/catch у кожній дії.
  async function runAction(action: () => Promise<void>, successMessage: string) {
    try {
      await action();
      setMessage(successMessage);
      setModal(null);
      setEditingProject(null);
      setEditingTask(null);
      await loadData();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Невідома помилка');
    }
  }

  // Одна форма обслуговує і створення, і редагування проєкту.
  async function submitProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget));
    await runAction(async () => {
      await request(editingProject ? `/api/projects/${editingProject.id}` : '/api/projects', {
        method: editingProject ? 'PUT' : 'POST', body: JSON.stringify(body),
      });
    }, editingProject ? 'Проєкт оновлено' : 'Новий проєкт створено');
  }

  // Аналогічно форма завдання автоматично перемикається між POST і PUT.
  async function submitTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const body = { ...values, projectId: Number(values.projectId) };
    await runAction(async () => {
      await request(editingTask ? `/api/tasks/${editingTask.id}` : '/api/tasks', {
        method: editingTask ? 'PUT' : 'POST', body: JSON.stringify(body),
      });
    }, editingTask ? 'Завдання оновлено' : 'Нове завдання створено');
  }

  async function changeProjectStatus(id: number, status: ProjectStatus) {
    await runAction(async () => {
      await request(`/api/projects/${id}/status`, {
        method: 'PATCH', body: JSON.stringify({ status }),
      });
    }, 'Статус проєкту змінено');
  }

  async function changeTaskStatus(id: number, status: TaskStatus) {
    await runAction(async () => {
      await request(`/api/tasks/${id}/status`, {
        method: 'PATCH', body: JSON.stringify({ status }),
      });
    }, 'Статус завдання змінено');
  }

  async function removeProject(project: Project) {
    if (!confirm(`Видалити проєкт «${project.name}» разом із його завданнями?`)) return;
    await runAction(async () => {
      await request(`/api/projects/${project.id}`, { method: 'DELETE' });
      if (selectedProject === String(project.id)) setSelectedProject('');
    }, 'Проєкт і пов’язані завдання видалено');
  }

  async function removeTask(task: Task) {
    if (!confirm(`Видалити завдання «${task.title}»?`)) return;
    await runAction(async () => {
      await request(`/api/tasks/${task.id}`, { method: 'DELETE' });
    }, 'Завдання видалено');
  }

  function openProjectModal(project: Project | null = null) {
    setEditingProject(project);
    setModal('project');
  }

  function openTaskModal(task: Task | null = null) {
    setEditingTask(task);
    setModal('task');
  }

  function resetFilters() {
    setSelectedProject(''); setProjectStatus(''); setTaskStatus('');
    setPriority(''); setAssignee(''); setSearch('');
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">PT</span>
          <div><strong>PROJECT TRACKER</strong><small>Docker final project</small></div>
        </div>
        <div className="topbar-actions">
          <div className={`connection ${apiOnline ? 'online' : 'offline'}`}>
            <i /> {apiOnline ? 'Усі сервіси працюють' : 'Сервіс недоступний'}
          </div>
          <button className="icon-button" onClick={loadData} title="Оновити дані">↻</button>
        </div>
      </header>

      <main>
        <section className="hero">
          <div>
            <p className="eyebrow">РОБОЧИЙ ПРОСТІР КОМАНДИ</p>
            <h1>Керуйте роботою.<br/><span>Бачте результат.</span></h1>
            <p>Проєкти, дедлайни та прогрес команди в одному наочному просторі.</p>
          </div>
          <div className="hero-progress">
            <div className="progress-ring" style={{'--progress': `${stats.completion_rate * 3.6}deg`} as React.CSSProperties}>
              <span>{stats.completion_rate}%</span>
            </div>
            <div><strong>Загальний прогрес</strong><small>{stats.completed} із {stats.tasks} завдань виконано</small></div>
          </div>
        </section>

        {message && <div className="toast"><span>{message}</span><button onClick={() => setMessage('')}>×</button></div>}

        <section className="stats-grid">
          <article><div className="stat-icon violet">▦</div><div><span>Усі проєкти</span><strong>{stats.projects}</strong><small>{stats.active_projects} активних</small></div></article>
          <article><div className="stat-icon blue">✓</div><div><span>Усі завдання</span><strong>{stats.tasks}</strong><small>{stats.in_progress} зараз у роботі</small></div></article>
          <article><div className="stat-icon green">↗</div><div><span>Виконано</span><strong>{stats.completed}</strong><small>{stats.completion_rate}% від загальної кількості</small></div></article>
          <article className={stats.overdue ? 'danger-card' : ''}><div className="stat-icon coral">!</div><div><span>Прострочено</span><strong>{stats.overdue}</strong><small>{stats.overdue ? 'Потребують уваги' : 'Дедлайни під контролем'}</small></div></article>
        </section>

        <section className="toolbar">
          <div className="search-box"><span>⌕</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Пошук проєктів і завдань…" /></div>
          <div className="toolbar-buttons">
            <button className="secondary-button" onClick={() => openTaskModal()}>＋ Завдання</button>
            <button className="primary-button" onClick={() => openProjectModal()}>＋ Новий проєкт</button>
          </div>
        </section>

        <section className="dashboard-grid">
          <aside className="projects-panel panel">
            <div className="panel-heading">
              <div><p className="eyebrow">ПОРТФЕЛЬ</p><h2>Проєкти</h2></div>
              <select value={projectStatus} onChange={(event) => setProjectStatus(event.target.value)}>
                <option value="">Усі статуси</option><option value="planned">Заплановані</option>
                <option value="active">Активні</option><option value="completed">Завершені</option>
              </select>
            </div>

            <div className="project-list">
              {projects.length === 0 && <div className="empty-state"><b>Проєктів не знайдено</b><span>Змініть фільтр або створіть новий.</span></div>}
              {projects.map((project) => {
                const progress = project.task_count
                  ? Math.round(project.completed_count / project.task_count * 100) : 0;
                return (
                  <article key={project.id} className={selectedProject === String(project.id) ? 'project-card selected' : 'project-card'}
                    onClick={() => setSelectedProject(selectedProject === String(project.id) ? '' : String(project.id))}>
                    <div className="project-card-top">
                      <span className={`badge ${project.status}`}>{projectStatusText[project.status]}</span>
                      <div className="card-menu">
                        <button onClick={(event) => { event.stopPropagation(); openProjectModal(project); }} title="Редагувати">✎</button>
                        <button onClick={(event) => { event.stopPropagation(); removeProject(project); }} title="Видалити">×</button>
                      </div>
                    </div>
                    <h3>{project.name}</h3><p>{project.description || 'Опис проєкту не додано.'}</p>
                    <div className="project-meta"><span>{project.task_count} завдань</span><strong>{progress}%</strong></div>
                    <div className="progress-line"><span style={{ width: `${progress}%` }} /></div>
                    <select className="project-status-select" value={project.status}
                      onClick={(event) => event.stopPropagation()}
                      onChange={(event) => changeProjectStatus(project.id, event.target.value as ProjectStatus)}>
                      <option value="planned">Заплановано</option><option value="active">Активний</option><option value="completed">Завершено</option>
                    </select>
                  </article>
                );
              })}
            </div>
          </aside>

          <section className="tasks-panel panel">
            <div className="panel-heading tasks-heading">
              <div><p className="eyebrow">РОБОЧИЙ ПРОЦЕС</p><h2>{selectedProject ? 'Завдання проєкту' : 'Усі завдання'}</h2></div>
              <button className="text-button" onClick={resetFilters}>Очистити фільтри</button>
            </div>

            <div className="filters">
              <select value={taskStatus} onChange={(event) => setTaskStatus(event.target.value)}>
                <option value="">Будь-який статус</option><option value="planned">Заплановано</option>
                <option value="in_progress">У роботі</option><option value="completed">Виконано</option>
              </select>
              <select value={priority} onChange={(event) => setPriority(event.target.value)}>
                <option value="">Будь-який пріоритет</option><option value="high">Високий</option>
                <option value="medium">Середній</option><option value="low">Низький</option>
              </select>
              <select value={assignee} onChange={(event) => setAssignee(event.target.value)}>
                <option value="">Усі виконавці</option>{assignees.map((person) => <option key={person}>{person}</option>)}
              </select>
            </div>

            {loading ? <div className="loader"><i/><span>Завантажуємо дані…</span></div>
              : tasks.length === 0 ? <div className="empty-state large"><b>Завдань не знайдено</b><span>Спробуйте змінити фільтри або додайте перше завдання.</span></div>
              : <div className="task-list">{tasks.map((task) => (
                <article key={task.id} className={`task-card ${task.is_overdue ? 'overdue' : ''}`}>
                  <div className={`priority-bar ${task.priority}`} />
                  <div className="task-content">
                    <div className="task-labels"><span className={`priority ${task.priority}`}>{priorityText[task.priority]}</span><span className="project-label">{task.project_name}</span>{task.is_overdue && <span className="overdue-label">Прострочено</span>}</div>
                    <h3>{task.title}</h3>
                    <div className="task-details"><span><i>●</i>{task.assignee}</span><span>◷ {task.due_date ? new Date(task.due_date).toLocaleDateString('uk-UA') : 'Без дедлайну'}</span></div>
                  </div>
                  <div className="task-actions">
                    <select value={task.status} onChange={(event) => changeTaskStatus(task.id, event.target.value as TaskStatus)}>
                      <option value="planned">{taskStatusText.planned}</option><option value="in_progress">{taskStatusText.in_progress}</option><option value="completed">{taskStatusText.completed}</option>
                    </select>
                    <div><button onClick={() => openTaskModal(task)} title="Редагувати">✎</button><button className="delete-button" onClick={() => removeTask(task)} title="Видалити">×</button></div>
                  </div>
                </article>
              ))}</div>}
          </section>
        </section>
      </main>

      <footer><span>PROJECT TRACKER</span><p>React · Node.js · PostgreSQL · Docker Compose</p><small>Фінальний навчальний проєкт</small></footer>

      {modal === 'project' && (
        <div className="modal-backdrop" onMouseDown={() => setModal(null)}>
          <form key={editingProject?.id || 'new-project'} className="modal-card" onSubmit={submitProject} onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-heading"><div><p className="eyebrow">{editingProject ? 'РЕДАГУВАННЯ' : 'НОВИЙ ПРОЄКТ'}</p><h2>{editingProject ? 'Оновити проєкт' : 'Створити проєкт'}</h2></div><button type="button" onClick={() => setModal(null)}>×</button></div>
            <label>Назва<input name="name" defaultValue={editingProject?.name} minLength={3} maxLength={120} placeholder="Наприклад, Online Store" required /></label>
            <label>Опис<textarea name="description" defaultValue={editingProject?.description} placeholder="Коротко опишіть мету проєкту" /></label>
            <label>Статус<select name="status" defaultValue={editingProject?.status || 'planned'}><option value="planned">Заплановано</option><option value="active">Активний</option><option value="completed">Завершено</option></select></label>
            <div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setModal(null)}>Скасувати</button><button className="primary-button">{editingProject ? 'Зберегти зміни' : 'Створити проєкт'}</button></div>
          </form>
        </div>
      )}

      {modal === 'task' && (
        <div className="modal-backdrop" onMouseDown={() => setModal(null)}>
          <form key={editingTask?.id || 'new-task'} className="modal-card wide" onSubmit={submitTask} onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-heading"><div><p className="eyebrow">{editingTask ? 'РЕДАГУВАННЯ' : 'НОВЕ ЗАВДАННЯ'}</p><h2>{editingTask ? 'Оновити завдання' : 'Додати завдання'}</h2></div><button type="button" onClick={() => setModal(null)}>×</button></div>
            <label>Проєкт<select name="projectId" defaultValue={editingTask?.project_id || selectedProject} required><option value="" disabled>Оберіть проєкт</option>{catalogProjects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>
            <label>Назва<input name="title" defaultValue={editingTask?.title} minLength={3} placeholder="Що потрібно зробити?" required /></label>
            <div className="form-grid"><label>Виконавець<input name="assignee" defaultValue={editingTask?.assignee} placeholder="Ім’я виконавця" required /></label><label>Дедлайн<input name="dueDate" type="date" defaultValue={editingTask?.due_date?.slice(0, 10)} /></label></div>
            <div className="form-grid"><label>Пріоритет<select name="priority" defaultValue={editingTask?.priority || 'medium'}><option value="low">Низький</option><option value="medium">Середній</option><option value="high">Високий</option></select></label><label>Статус<select name="status" defaultValue={editingTask?.status || 'planned'}><option value="planned">Заплановано</option><option value="in_progress">У роботі</option><option value="completed">Виконано</option></select></label></div>
            <div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setModal(null)}>Скасувати</button><button className="primary-button">{editingTask ? 'Зберегти зміни' : 'Додати завдання'}</button></div>
          </form>
        </div>
      )}
    </div>
  );
}
