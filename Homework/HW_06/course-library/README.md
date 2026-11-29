# COURSE LIBRARY — звіт про постійне зберігання даних у Docker

## Мета роботи

Метою роботи було створення багатоконтейнерного вебзастосунку, дані якого не залежать від життєвого циклу контейнерів. У проєкті досліджено іменовані Docker Volumes, резервне копіювання, відновлення, одночасний доступ двох контейнерів та режим readonly.

## Опис застосунку

**COURSE LIBRARY** — бібліотека навчальних матеріалів. Користувач може завантажувати конспекти, презентації, домашні роботи, архіви коду та інші файли.

Реалізовані можливості:

- додавання файлів розміром до 20 МБ;
- збереження назви, категорії, MIME-типу, розміру та дати;
- перегляд списку матеріалів;
- пошук за назвою;
- фільтрація за категорією;
- сортування за назвою або датою;
- зміна напрямку сортування;
- перегляд детальної інформації;
- завантаження файлу на комп'ютер;
- видалення матеріалу.

## Використані технології

| Частина | Технології |
|---|---|
| Frontend | React, TypeScript, Vite |
| Web server | Nginx |
| Backend | Node.js, Express, Multer |
| Контейнеризація | Docker, Docker Compose |
| Зберігання | Docker Named Volumes |

## Архітектура

Застосунок складається з двох власних контейнерів і двох незалежних сховищ.

```mermaid
flowchart LR
    Browser[Браузер] -->|localhost:8080| Frontend[course-frontend]
    Frontend -->|backend:3000| Backend[course-backend]
    Backend --> Files[(course-files)]
    Backend --> Metadata[(course-metadata)]
```

| Компонент | Призначення |
|---|---|
| `course-frontend` | React-інтерфейс і Nginx reverse proxy |
| `course-backend` | REST API та операції з файлами |
| `course-files` | Фізичні файли користувачів |
| `course-metadata` | JSON-файл із метаданими матеріалів |

Frontend доступний з браузера через `localhost:8080`. Backend не має опублікованого порту та доступний frontend-контейнеру за Docker DNS-іменем `backend:3000`.

## Обґрунтування поділу сховищ

Для даних створено два окремі Docker Volumes:

- `course-files` містить бінарні файли користувачів;
- `course-metadata` містить `files.json` із назвою, категорією, оригінальним ім'ям, MIME-типом, розміром і датою завантаження.

Такий поділ дозволяє незалежно резервувати файли й метадані, спрощує перевірку вмісту та відокремлює великі бінарні дані від структурованої інформації застосунку.

## Структура проєкту

```text
course-library/
├── backend/
│   ├── src/index.js
│   ├── Dockerfile
│   ├── package.json
│   └── package-lock.json
├── frontend/
│   ├── src/
│   │   ├── App.tsx
│   │   ├── main.tsx
│   │   └── styles.css
│   ├── Dockerfile
│   ├── nginx.conf
│   ├── package.json
│   └── vite.config.ts
├── backups/
│   └── .gitkeep
├── Screenshots/
├── docker-compose.yml
├── .env.example
└── README.md
```

## Призначення основних файлів

| Файл | Відповідальність |
|---|---|
| `frontend/src/App.tsx` | Інтерфейс, завантаження, пошук, сортування, деталі та видалення |
| `frontend/src/styles.css` | Адаптивне оформлення застосунку |
| `frontend/nginx.conf` | Публікація frontend і проксі `/api` до backend |
| `frontend/Dockerfile` | Multi-stage збірка React та запуск через Nginx |
| `backend/src/index.js` | REST API, збереження файлів і робота з метаданими |
| `backend/Dockerfile` | Образ Node.js backend |
| `docker-compose.yml` | Контейнери, мережа, healthcheck, порти та Volumes |
| `.env.example` | Назви сховищ і максимальний розмір файлу |

## Запуск проєкту

```powershell
Copy-Item .env.example .env
docker compose up --build -d
docker compose ps
```

Адреса застосунку:

```text
http://localhost:8080
```

Під час перевірки обидва контейнери успішно запустилися, а backend отримав стан `healthy`.

## Перевірка Docker Volumes

Після запуску були створені два іменовані сховища:

```powershell
docker volume ls
docker volume inspect course-files
docker volume inspect course-metadata
```

Підключення до backend:

```text
course-files    -> /data/files
course-metadata -> /data/metadata
```

У застосунок було завантажено декілька матеріалів різних типів. Пошук, сортування, категоризація, перегляд інформації, скачування та видалення працювали успішно.

## Дослідження життєвого циклу

### Зупинка та повторний запуск

Контейнери було зупинено та запущено повторно:

```powershell
docker compose stop
docker compose ps -a
docker compose start
docker compose ps
```

Після запуску backend знову отримав стан `healthy`, frontend став доступним через порт `8080`, а всі матеріали залишилися в бібліотеці.

### Видалення backend-контейнера

Backend було видалено та створено повторно:

```powershell
docker compose rm -s -f backend
docker compose up -d backend
docker compose restart frontend
```

Volumes не видалялися. Новий backend підключився до тих самих сховищ, після чого список матеріалів і скачування файлів продовжили працювати.

**Результат:** дані належать Docker Volumes, а не файловій системі контейнера.

## Резервне копіювання

Для резервного копіювання використовувався тимчасовий контейнер Alpine. Початкові сховища підключалися до нього в режимі readonly, а архіви записувалися до папки `backups` на комп'ютері.

Файли:

```powershell
docker run --rm `
  -v course-files:/source:ro `
  -v "${PWD}\backups:/backup" `
  alpine `
  tar -czf /backup/course-files-backup.tar.gz -C /source .
```

Метадані:

```powershell
docker run --rm `
  -v course-metadata:/source:ro `
  -v "${PWD}\backups:/backup" `
  alpine `
  tar -czf /backup/course-metadata-backup.tar.gz -C /source .
```

Було створено:

- `course-files-backup.tar.gz` — архів фізичних файлів;
- `course-metadata-backup.tar.gz` — архів метаданих.

Архіви зберігалися за межами контейнерів і Volumes. Файли резервних копій виключено з Git через `.gitignore`.

## Відновлення даних

Для перевірки було створено два нові сховища:

```powershell
docker volume create course-files-restored
docker volume create course-metadata-restored
```

Фізичні файли та метадані було розпаковано в нові Volumes:

```powershell
docker run --rm `
  -v course-files-restored:/target `
  -v "${PWD}\backups:/backup:ro" `
  alpine `
  tar -xzf /backup/course-files-backup.tar.gz -C /target

docker run --rm `
  -v course-metadata-restored:/target `
  -v "${PWD}\backups:/backup:ro" `
  alpine `
  tar -xzf /backup/course-metadata-backup.tar.gz -C /target
```

Застосунок було переключено на відновлені сховища через змінні `FILES_VOLUME` і `METADATA_VOLUME`. Після запуску всі записи відображалися, а фізичні файли успішно скачувалися.

Після завершення перевірки застосунок було повернуто до початкових `course-files` і `course-metadata`. Відновлені Volumes залишено як підтвердження експерименту.

## Експеримент зі спільним Volume

До `course-files-restored` одночасно було підключено backend і додатковий контейнер `volume-observer`.

```powershell
docker run -d `
  --name volume-observer `
  -v course-files-restored:/data `
  alpine `
  sleep infinity

docker exec volume-observer `
  sh -c "echo shared-volume-test > /data/experiment.txt"

docker exec course-backend `
  cat /data/files/experiment.txt
```

Backend прочитав значення `shared-volume-test`, створене іншим контейнером.

**Результат:** контейнери бачать зміни одного Volume одразу. Спільне читання є зручним, але одночасний запис без блокувань може спричинити конфлікти, частково записані файли або втрату оновлень.

Після перевірки контейнер `volume-observer` і тестовий файл було видалено.

## Експеримент readonly

Сховище було підключено до тимчасового контейнера в режимі readonly:

```powershell
docker run --rm `
  -v course-files-restored:/data:ro `
  alpine `
  ls -la /data
```

Читання списку файлів виконалося успішно. Спроба запису:

```powershell
docker run --rm `
  -v course-files-restored:/data:ro `
  alpine `
  sh -c "touch /data/readonly-test.txt"
```

завершилася очікуваною помилкою:

```text
touch: /data/readonly-test.txt: Read-only file system
```

**Результат:** режим readonly дозволяє безпечно читати або резервувати дані, але забороняє створення, зміну та видалення файлів.

## Підсумкова таблиця перевірок

| Перевірка | Результат |
|---|---|
| Завантаження та скачування | Успішно |
| Пошук, категорії та сортування | Успішно |
| `docker compose stop/start` | Дані збережено |
| Видалення backend | Дані збережено |
| Backup у `.tar.gz` | Створено два архіви |
| Restore у нові Volumes | Дані відновлено |
| Два контейнери з одним Volume | Зміни доступні обом контейнерам |
| Readonly Volume | Читання дозволено, запис заборонено |

## Скриншоти

Папка `Screenshots` містить підтвердження:

1. роботи застосунку;
2. контейнерів і створених Volumes;
3. зупинки та повторного запуску;
4. пересоздання backend;
5. створення backup-архівів;
6. створення та підключення відновлених Volumes;
7. роботи застосунку з відновленими даними;
8. спільного доступу двох контейнерів;
9. помилки запису до readonly Volume;
10. результатів `docker volume inspect`.

## Висновок

У роботі реалізовано вебзастосунок із двома контейнерами та двома окремими Docker Volumes. Експерименти підтвердили, що дані зберігаються після зупинки, видалення та повторного створення контейнера.

Резервне копіювання дозволило перенести файли й метадані до нових сховищ. Одночасне підключення одного Volume забезпечує спільний доступ, але потребує контролю конкурентного запису. Режим readonly захищає дані від змін і підходить для читання та створення резервних копій.
