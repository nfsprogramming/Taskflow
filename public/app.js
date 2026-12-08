const $ = id => document.getElementById(id);
let token = localStorage.getItem('token'), tasks = [], editing = null, registering = false, socket;
const columns = { todo: 'To do', doing: 'In progress', done: 'Done' };

async function api(url, method = 'GET', body) {
  const res = await fetch('/api/' + url, {
    method, body: body && JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }
  });
  const data = await res.json();
  if (!res.ok) {
    if (res.status === 401 && url !== 'login') logout();
    throw new Error(data.error);
  }
  return data;
}

async function load() {
  tasks = await api('tasks');
  render();
}

function start() {
  $('auth').hidden = !!token;
  $('app').hidden = !token;
  if (!token) return;
  $('hello').textContent = `Hi, ${localStorage.getItem('name')}`;
  socket = io({ auth: { token } });
  socket.on('tasks:changed', load);
  socket.on('connect', load); // also refreshes after a reconnect
}

function logout() {
  localStorage.clear();
  socket?.disconnect();
  token = null; tasks = []; render(); start();
}

// Build elements with textContent so task text can never run as HTML
function el(tag, text, className) {
  const e = document.createElement(tag);
  e.textContent = text || '';
  if (className) e.className = className;
  return e;
}

function render() {
  const q = $('search').value.toLowerCase();
  $('board').replaceChildren(...Object.entries(columns).map(([status, label]) => {
    const list = tasks.filter(t => t.status === status && `${t.title} ${t.description}`.toLowerCase().includes(q));
    const col = el('div', '', 'column');
    col.append(el('h3', `${label} (${list.length})`));
    if (!list.length) col.append(el('p', 'No tasks here yet.'));
    list.forEach(t => {
      const card = el('article', '', `task ${t.priority}`);
      const edit = el('button', 'Edit'), del = el('button', 'Delete');
      edit.onclick = () => openForm(t);
      del.onclick = () => confirm('Delete this task?') && run(() => api(`tasks/${t.id}`, 'DELETE'));
      card.append(el('strong', t.title), el('p', t.description),
        el('small', `${t.priority} priority${t.due ? ', due ' + t.due : ''}`), edit, del);
      col.append(card);
    });
    return col;
  }));
}

async function run(action) {
  $('appError').textContent = '';
  try { await action(); await load(); }
  catch (e) { $('appError').textContent = e.message; }
}

function openForm(task) {
  editing = task?.id || null;
  const f = $('taskForm');
  f.reset();
  if (task) ['title', 'description', 'status', 'priority', 'due'].forEach(k => f.elements[k].value = task[k] || '');
  $('formTitle').textContent = task ? 'Edit task' : 'New task';
  $('dialog').showModal();
}

$('taskForm').onsubmit = e => {
  e.preventDefault();
  const body = Object.fromEntries(new FormData(e.target));
  $('dialog').close();
  run(() => api(editing ? `tasks/${editing}` : 'tasks', editing ? 'PUT' : 'POST', body));
};

$('authForm').onsubmit = async e => {
  e.preventDefault();
  $('authError').textContent = '';
  try {
    const data = await api(registering ? 'register' : 'login', 'POST', Object.fromEntries(new FormData(e.target)));
    token = data.token;
    localStorage.setItem('token', token);
    localStorage.setItem('name', data.name);
    e.target.reset();
    start();
  } catch (err) { $('authError').textContent = err.message; }
};

$('switch').onclick = () => {
  registering = !registering;
  const f = $('authForm');
  f.elements.name.hidden = !registering;
  f.elements.name.required = registering;
  $('authTitle').textContent = f.querySelector('button').textContent = registering ? 'Sign up' : 'Log in';
  $('switch').textContent = registering ? 'I already have an account' : 'Create an account';
};

$('add').onclick = () => openForm();
$('cancel').onclick = () => $('dialog').close();
$('search').oninput = render;
$('logout').onclick = logout;
start();
