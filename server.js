const express = require('express');
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');
const { DatabaseSync } = require('node:sqlite');

// Use JWT_SECRET if set, otherwise create a random one once and keep it locally
const secretFile = path.join(__dirname, '.secret');
if (!process.env.JWT_SECRET && !fs.existsSync(secretFile))
  fs.writeFileSync(secretFile, crypto.randomBytes(32).toString('hex'));
const SECRET = process.env.JWT_SECRET || fs.readFileSync(secretFile, 'utf8');

const db = new DatabaseSync(path.join(__dirname, 'tasks.db'));
db.exec(`
  CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL, password TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS tasks (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL,
    title TEXT NOT NULL, description TEXT, status TEXT NOT NULL, priority TEXT NOT NULL, due TEXT);
`);

const app = express();
const server = http.createServer(app);
const io = new Server(server);
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const session = u => ({ name: u.name, token: jwt.sign({ id: u.id }, SECRET, { expiresIn: '7d' }) });

app.post('/api/register', (req, res) => {
  const name = String(req.body.name || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (!name || !email.includes('@') || password.length < 6)
    return res.status(400).json({ error: 'Enter a name, a valid email and a password of 6+ characters.' });
  if (db.prepare('SELECT id FROM users WHERE email = ?').get(email))
    return res.status(409).json({ error: 'That email already has an account. Log in instead.' });
  const r = db.prepare('INSERT INTO users (name, email, password) VALUES (?, ?, ?)')
    .run(name, email, bcrypt.hashSync(password, 10));
  res.status(201).json(session({ id: Number(r.lastInsertRowid), name }));
});

app.post('/api/login', (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const u = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!u || !bcrypt.compareSync(String(req.body.password || ''), u.password))
    return res.status(401).json({ error: 'Wrong email or password.' });
  res.json(session(u));
});

function auth(req, res, next) {
  try {
    req.userId = jwt.verify((req.headers.authorization || '').split(' ')[1], SECRET).id;
    next();
  } catch { res.status(401).json({ error: 'Please log in again.' }); }
}

function clean(b) {
  const title = String(b.title || '').trim().slice(0, 120);
  if (!title) return null;
  return [title, String(b.description || '').slice(0, 1000),
    ['todo', 'doing', 'done'].includes(b.status) ? b.status : 'todo',
    ['low', 'medium', 'high'].includes(b.priority) ? b.priority : 'medium',
    String(b.due || '').slice(0, 10)];
}
const changed = id => io.to(`user:${id}`).emit('tasks:changed');

app.get('/api/tasks', auth, (req, res) =>
  res.json(db.prepare('SELECT * FROM tasks WHERE user_id = ? ORDER BY id DESC').all(req.userId)));

app.post('/api/tasks', auth, (req, res) => {
  const t = clean(req.body);
  if (!t) return res.status(400).json({ error: 'A task needs a title.' });
  db.prepare('INSERT INTO tasks (title, description, status, priority, due, user_id) VALUES (?,?,?,?,?,?)')
    .run(...t, req.userId);
  changed(req.userId);
  res.status(201).json({ ok: true });
});

app.put('/api/tasks/:id', auth, (req, res) => {
  const t = clean(req.body);
  if (!t) return res.status(400).json({ error: 'A task needs a title.' });
  const r = db.prepare('UPDATE tasks SET title=?, description=?, status=?, priority=?, due=? WHERE id=? AND user_id=?')
    .run(...t, Number(req.params.id), req.userId);
  if (!r.changes) return res.status(404).json({ error: 'Task not found.' });
  changed(req.userId);
  res.json({ ok: true });
});

app.delete('/api/tasks/:id', auth, (req, res) => {
  const r = db.prepare('DELETE FROM tasks WHERE id=? AND user_id=?').run(Number(req.params.id), req.userId);
  if (!r.changes) return res.status(404).json({ error: 'Task not found.' });
  changed(req.userId);
  res.json({ ok: true });
});

io.use((socket, next) => {
  try { socket.userId = jwt.verify(socket.handshake.auth.token, SECRET).id; next(); }
  catch { next(new Error('unauthorized')); }
});
io.on('connection', s => s.join(`user:${s.userId}`));

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`TaskFlow running at http://localhost:${PORT}`));
