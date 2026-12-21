# TaskFlow

A full-stack Project Management Tool built with Node.js, Express.js, MySQL, Socket.io, and a vanilla HTML/CSS/JavaScript dashboard.

## Features

- **Projects:** Create projects and browse them as clickable cards to filter tasks.
- **Tasks:** Create, view, edit, delete, and filter tasks by project, status (`todo`, `in_progress`, `in_review`, `done`), and priority (`low`, `medium`, `high`, `urgent`).
- **Comments:** Add, view, and delete task comments in chronological order.
- **Notifications:** Automatic notifications are created and pushed in real time when a new task is assigned to a user; users can view, mark as read, and delete notifications.
- **Real-Time Updates:** Live updates via Socket.io across connected clients for projects, tasks, comments, and assigned-task notifications.
- **Responsive Dashboard:** Clean light-theme UI that adapts across desktop, tablet, and mobile screens.

## Tech Stack

- **Frontend:** HTML5, CSS3, Vanilla JavaScript
- **Backend:** Node.js, Express.js
- **Database:** MySQL (`mysql2/promise`, InnoDB, `utf8mb4`)
- **Real-Time:** Socket.io

## Folder Structure

```text
TaskFlow/
├── frontend/
│   ├── index.html
│   ├── style.css
│   └── script.js
├── backend/
│   ├── controllers/
│   │   ├── commentController.js
│   │   ├── notificationController.js
│   │   ├── projectController.js
│   │   └── taskController.js
│   ├── routes/
│   │   ├── commentRoutes.js
│   │   ├── notificationRoutes.js
│   │   ├── projectRoutes.js
│   │   └── taskRoutes.js
│   ├── middleware/
│   ├── db.js
│   ├── server.js
│   ├── database.sql
│   ├── .env.example
│   └── package.json
├── .gitignore
└── README.md
```

## Setup Instructions

### 1. Prerequisites

- [Node.js](https://nodejs.org/) (v18+ recommended)
- [MySQL Server](https://dev.mysql.com/downloads/) (and optionally MySQL Workbench)

### 2. Initialize the Database

Execute [backend/database.sql](backend/database.sql) in MySQL Workbench or the MySQL CLI to create `taskflow_db` and its 6 tables (`users`, `projects`, `project_members`, `tasks`, `comments`, `notifications`).

Because user registration/login routes are not yet implemented, add at least one user row to `users` before creating projects or comments (using a bcrypt-hashed password, never plain text):

```powershell
cd backend
npm install
node -e "const bcrypt = require('bcrypt'); bcrypt.hash(process.argv[1], 10).then(console.log);" "YOUR_PASSWORD"
```

Then run in MySQL Workbench:

```sql
USE taskflow_db;

INSERT IGNORE INTO users (username, email, password)
VALUES ('TaskFlow User', 'taskflow.test@example.com', '<PASTE_BCRYPT_HASH_HERE>');
```

### 3. Configure Environment Variables

Copy `backend/.env.example` to `backend/.env` and fill in your local MySQL credentials:

```env
PORT=5000
DB_HOST=localhost
DB_PORT=3306
DB_USER=your_mysql_username
DB_PASSWORD=your_mysql_password
DB_NAME=taskflow_db
```

> **Note:** `backend/.env` is ignored by `.gitignore` and must never be committed to Git.

### 4. Verify Database Connection & Start the Backend

```powershell
cd backend
npm install
node db.js        # Verifies MySQL connection
npm run dev       # Starts with nodemon (or use `npm start` for node server.js)
```

The API and Socket.io server run on `http://localhost:5000`.

### 5. Open the Frontend

With the backend running, open `frontend/index.html` in a browser (or serve `frontend/` using an extension like VS Code Live Server).

Use the **User ID** control in the navbar (defaults to `1`, saved in `localStorage`) to match the `user_id` created in Step 2.

## API Endpoints

| Resource | Method | Endpoint | Description |
| --- | --- | --- | --- |
| Health | `GET` | `/` | Check server status |
| Projects | `GET` | `/api/projects` | List projects (`?owner_id=`) |
| Projects | `GET` | `/api/projects/:id` | Get a project by ID |
| Projects | `POST` | `/api/projects` | Create a project (adds owner to `project_members`) |
| Tasks | `GET` | `/api/tasks` | List tasks (`?project_id=&assigned_to=&status=&priority=`) |
| Tasks | `GET` | `/api/tasks/project/:projectId` | List tasks for a project (`?status=&priority=`) |
| Tasks | `GET` | `/api/tasks/:id` | Get a task by ID |
| Tasks | `POST` | `/api/tasks` | Create a task (auto-creates notification if `assigned_to` is set) |
| Tasks | `PUT` / `PATCH` | `/api/tasks/:id` | Update task fields |
| Tasks | `DELETE` | `/api/tasks/:id` | Delete a task |
| Comments | `GET` | `/api/comments/task/:taskId` | List comments for a task |
| Comments | `POST` | `/api/comments` | Add a comment |
| Comments | `DELETE` | `/api/comments/:id` | Delete a comment |
| Notifications | `GET` | `/api/notifications/:userId` | List notifications for a user |
| Notifications | `PATCH` | `/api/notifications/:id/read` | Mark a notification as read |
| Notifications | `DELETE` | `/api/notifications/:id` | Delete a notification |

## Socket.io Events

| Event | Trigger |
| --- | --- |
| `projectCreated` | A new project is created |
| `taskCreated` | A new task is created |
| `taskUpdated` | A task is updated |
| `taskDeleted` | A task is deleted (`{ task_id, project_id }`) |
| `commentAdded` | A comment is added |
| `commentDeleted` | A comment is deleted (`{ comment_id, task_id }`) |
| `notificationCreated` | A notification is created after assigning a new task |

## Current Limitations / Recommended Next Steps

- **Authentication:** `bcrypt` and `jsonwebtoken` are installed in `backend/package.json`, and `backend/middleware/` is ready for future auth routes, but endpoints are currently unauthenticated and use the editable **User ID** field in the dashboard.
- **CORS:** Configured with open development defaults (`cors()` and Socket.io `origin: '*'`). Restrict allowed origins before deploying to production.
- **Re-assignment notifications:** Automatic notifications currently trigger when a task is *created* with `assigned_to`. You can extend `updateTask` if you also want notifications when `assigned_to` changes.
