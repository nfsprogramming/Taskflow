# TaskFlow

A multi-user task management web application with authentication, per-user task isolation, a three-column Kanban board, live search, and real-time synchronization.

## Features

- **User Authentication:** Register (`POST /api/register`) and log in (`POST /api/login`) with `bcryptjs` password hashing (10 salt rounds) and HMAC-signed 7-day JWT sessions stored in browser `localStorage`.
- **Per-User Data Isolation:** All `/api/tasks` routes verify `Authorization: Bearer <token>` and scope database queries to `user_id`; Socket.IO connections authenticate on handshake and join user-specific rooms (`user:<id>`).
- **Kanban Task Management:** Create, edit, and delete tasks across three status columns (`To do`, `In progress`, `Done`) with column counts, `low` / `medium` / `high` priority borders, optional due dates, a `<dialog>` modal editor, and delete confirmation.
- **Live Search:** Instant client-side filtering across task titles and descriptions.
- **Real-Time Synchronization:** Mutations emit `tasks:changed` over Socket.IO to the authenticated user's room, keeping open tabs and devices in sync (including refresh on reconnect).
- **Responsive & Accessible UI:** Single-column layout below `760px`, XSS-safe DOM rendering via `textContent`, `:focus-visible` focus rings, `role="alert"` error banners, `aria-label` controls, and `prefers-reduced-motion` support.

## Tech Stack

- **Runtime:** Node.js (`>=24`, using built-in `node:sqlite`, `http`, `fs`, `path`, and `crypto`)
- **Backend:** Express (`^4.21.2`), Socket.IO (`^4.8.1`), `jsonwebtoken` (`^9.0.2`), `bcryptjs` (`^2.4.3`)
- **Database:** SQLite via `node:sqlite` (`DatabaseSync`, stored in `tasks.db`)
- **Frontend:** Vanilla HTML5, CSS3, ES6+ JavaScript, Socket.IO client (`/socket.io/socket.io.js`), Google Fonts (`Manrope`, `Unbounded`)

## Prerequisites

- [Node.js](https://nodejs.org/) **24.0.0 or newer** (required for the built-in `node:sqlite` module, declared in `package.json` `engines`)
- npm (bundled with Node.js)

## Installation

```bash
git clone https://github.com/nfsprogramming/Taskflow.git
cd Taskflow
npm install
```

## Configuration

TaskFlow reads two optional environment variables in `server.js`:

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3000` | Port for the HTTP and Socket.IO server |
| `JWT_SECRET` | Auto-generated | Secret used to sign and verify JWT tokens |

If `JWT_SECRET` is not set, `server.js` generates a random 32-byte hex secret on first startup and writes it to `.secret` in the project root. The SQLite database is created automatically at `tasks.db` on startup. Both `.secret` and `tasks.db` are ignored by Git.

## Usage

Start the server:

```bash
npm start
```

Open `http://localhost:3000` in your browser, create an account (name, email containing `@`, password of at least 6 characters), and manage tasks from the board.

### Validation Rules

- **Registration:** `name` is required, `email` must include `@`, and `password` must be at least 6 characters.
- **Tasks:** `title` is required (trimmed, max 120 chars), `description` max 1000 chars, `status` in `todo | doing | done` (default `todo`), `priority` in `low | medium | high` (default `medium`), `due` max 10 chars (`YYYY-MM-DD`).

### API & Real-Time Reference

All `/api/tasks` endpoints require `Authorization: Bearer <token>`.

| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/api/register` | Create an account and return `{ name, token }` (`201`) |
| `POST` | `/api/login` | Authenticate and return `{ name, token }` (`200`) |
| `GET` | `/api/tasks` | List all tasks belonging to the authenticated user (`id DESC`) |
| `POST` | `/api/tasks` | Create a task (`201`) and emit `tasks:changed` |
| `PUT` | `/api/tasks/:id` | Update an owned task (`200`) and emit `tasks:changed` |
| `DELETE` | `/api/tasks/:id` | Delete an owned task (`200`) and emit `tasks:changed` |

**Socket.IO:** Clients connect with `io({ auth: { token } })` and listen for `tasks:changed` (plus `connect` for reconnect refresh).

## Project Structure

```text
.
├── .github/
│   └── workflows/
│       └── release.yml
├── public/
│   ├── app.js
│   ├── index.html
│   └── style.css
├── .gitignore
├── LICENSE
├── package-lock.json
├── package.json
├── README.md
└── server.js
```

## Testing

No automated test suite or linter is currently configured in `package.json`. You can verify syntax and start the server locally with:

```bash
node --check server.js
node --check public/app.js
npm start
```

## Build & Releases

TaskFlow runs directly on Node.js with no compilation or bundling step (`npm start` runs `node server.js`).

Portable release bundles and SHA-256 checksums are published on [GitHub Releases](https://github.com/nfsprogramming/Taskflow/releases) and can also be built automatically on `v*` tag pushes via `.github/workflows/release.yml`.

If downloading a portable release archive:

1. Extract the archive and verify its SHA-256 checksum against `checksums.txt`.
2. Ensure Node.js `>= 24` is installed.
3. Run `npm start` inside the extracted folder (or `npm ci --omit=dev && npm start` if using a source archive).

## Limitations

- Local SQLite (`tasks.db`) and `.secret` file storage are designed for single-instance deployment; scaling across multiple instances requires setting `JWT_SECRET` and externalizing database and Socket.IO state.
- No email verification, password reset flow, rate limiting, or server-side token revocation (7-day JWTs are stored in browser `localStorage`).
- Email validation checks only for `@` (`email.includes('@')`).
- `public/index.html` loads `Manrope` and `Unbounded` fonts from Google Fonts CDN (falling back to system `sans-serif` when offline).
- No automated unit/integration test suite or linter config is included yet.

## Contributing

1. Fork the repository and create a feature branch.
2. Keep changes focused and verify `node --check server.js`, `node --check public/app.js`, and manual end-to-end flows locally.
3. Open a pull request describing what changed and how it was tested.

## License

This project is licensed under the [MIT License](LICENSE).
