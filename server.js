'use strict';
/*
 * Painel de rotina — servidor local.
 * Sem dependências: usa só módulos do Node (http + node:sqlite, Node >= 22.5).
 * Dados em ./data/painel.db (SQLite, modo WAL) com backup diário automático em ./data/backups.
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');

let DatabaseSync;
try { ({ DatabaseSync } = require('node:sqlite')); }
catch {
  console.error('Este app precisa do Node.js 22.5 ou mais novo (módulo node:sqlite). Versão atual: ' + process.version);
  process.exit(1);
}

const VERSION = '1.0.0';
const PUBLIC_DIR = path.join(__dirname, 'public');
const KEEP_BACKUPS = 14;
const MOODS = ['', 'Ótimo', 'Bem', 'Ok', 'Cansado', 'Difícil'];
const DEFAULT_SETTINGS = { name: '', waterGoal: 8, cupMl: 250, focusMin: 25, longFocusMin: 50, breakMin: 5 };

/* ---------------- datas (sempre no fuso local) ---------------- */
const pad = n => String(n).padStart(2, '0');
const dateKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const nowStamp = () => { const d = new Date(); return `${dateKey(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; };
const parseKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (k, n) => { const d = parseKey(k); d.setDate(d.getDate() + n); return dateKey(d); };
const weekday = k => parseKey(k).getDay();
const isDateKey = k => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k) && dateKey(parseKey(k)) === k;

/* ---------------- validação ---------------- */
class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const bad = m => new HttpError(400, m);
const notFound = what => new HttpError(404, `${what} não encontrado`);
function text(v, field, max = 200) {
  if (typeof v !== 'string' || !v.trim()) throw bad(`${field} é obrigatório`);
  const t = v.trim();
  if (t.length > max) throw bad(`${field} muito longo (máx. ${max} caracteres)`);
  return t;
}
function time(v) { if (typeof v !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) throw bad('Horário inválido (use HH:MM)'); return v; }
function int(v, field, min, max) { const n = Number(v); if (!Number.isInteger(n) || n < min || n > max) throw bad(`${field} deve ser um número inteiro entre ${min} e ${max}`); return n; }
function date(v) { if (!isDateKey(v)) throw bad('Data inválida (use AAAA-MM-DD)'); return v; }
function weekdays(v) { if (typeof v !== 'string' || !/^[0-6]{1,7}$/.test(v)) throw bad('Dias da semana inválidos'); return [...new Set(v)].sort().join(''); }
function optDate(v) { return v == null || v === '' ? null : date(v); }
const optTime = v => v == null || v === '' ? null : time(v);
const optText = max => v => {
  if (v == null) return '';
  if (typeof v !== 'string') throw bad('Texto inválido');
  const t = v.trim();
  if (t.length > max) throw bad(`Texto muito longo (máx. ${max} caracteres)`);
  return t;
};
const bool = v => v ? 1 : 0;
const num = (field, min, max) => v => { const n = Number(v); if (v === null || v === '' || !Number.isFinite(n) || n < min || n > max) throw bad(`${field} inválido`); return n; };
const oneOf = (field, list) => v => { if (!list.includes(v)) throw bad(`${field} inválido`); return v; };
const newId = () => crypto.randomUUID();

/* ---------------- banco ---------------- */
const MIGRATIONS = [`
  CREATE TABLE routine(id TEXT PRIMARY KEY, time TEXT NOT NULL, text TEXT NOT NULL, days TEXT NOT NULL DEFAULT '0123456', created_at TEXT NOT NULL, deleted_at TEXT);
  CREATE TABLE routine_log(date TEXT NOT NULL, routine_id TEXT NOT NULL REFERENCES routine(id) ON DELETE CASCADE, done_at TEXT NOT NULL, PRIMARY KEY(date, routine_id));
  CREATE TABLE tasks(id TEXT PRIMARY KEY, text TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0, priority INTEGER NOT NULL DEFAULT 0, due TEXT, created_at TEXT NOT NULL, done_at TEXT, deleted_at TEXT);
  CREATE TABLE habits(id TEXT PRIMARY KEY, name TEXT NOT NULL, position INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, deleted_at TEXT);
  CREATE TABLE habit_log(habit_id TEXT NOT NULL REFERENCES habits(id) ON DELETE CASCADE, date TEXT NOT NULL, PRIMARY KEY(habit_id, date));
  CREATE TABLE days(date TEXT PRIMARY KEY, water INTEGER NOT NULL DEFAULT 0, mood TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', updated_at TEXT);
  CREATE TABLE focus_sessions(id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL, minutes INTEGER NOT NULL, kind TEXT NOT NULL DEFAULT 'focus', ended_at TEXT NOT NULL);
  CREATE TABLE settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE INDEX idx_routine_log_date ON routine_log(date);
  CREATE INDEX idx_habit_log_date ON habit_log(date);
  CREATE INDEX idx_focus_date ON focus_sessions(date);
`, `
  ALTER TABLE tasks ADD COLUMN project TEXT NOT NULL DEFAULT '';
  ALTER TABLE tasks ADD COLUMN member_id TEXT;
  CREATE TABLE users(id TEXT PRIMARY KEY, name TEXT NOT NULL, pass TEXT NOT NULL, created_at TEXT NOT NULL);
  CREATE TABLE sessions(token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL);
  CREATE TABLE events(id TEXT PRIMARY KEY, date TEXT NOT NULL, time TEXT, duration INTEGER NOT NULL DEFAULT 60, title TEXT NOT NULL, place TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT, deleted_at TEXT);
  CREATE TABLE notes(id TEXT PRIMARY KEY, title TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '', pinned INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT, deleted_at TEXT);
  CREATE TABLE workouts(id TEXT PRIMARY KEY, date TEXT NOT NULL, time TEXT, duration INTEGER NOT NULL DEFAULT 30, title TEXT NOT NULL, kind TEXT NOT NULL DEFAULT '', done INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT, deleted_at TEXT);
  CREATE TABLE transactions(id TEXT PRIMARY KEY, date TEXT NOT NULL, description TEXT NOT NULL, category TEXT NOT NULL DEFAULT '', amount INTEGER NOT NULL, type TEXT NOT NULL DEFAULT 'out', created_at TEXT NOT NULL, updated_at TEXT, deleted_at TEXT);
  CREATE TABLE goals(id TEXT PRIMARY KEY, title TEXT NOT NULL, current REAL NOT NULL DEFAULT 0, target REAL NOT NULL DEFAULT 1, unit TEXT NOT NULL DEFAULT '', deadline TEXT, area TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT, done_at TEXT, deleted_at TEXT);
  CREATE TABLE members(id TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL DEFAULT '', contact TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT, deleted_at TEXT);
  CREATE INDEX idx_events_date ON events(date);
  CREATE INDEX idx_workouts_date ON workouts(date);
  CREATE INDEX idx_tx_date ON transactions(date);
`];
// Tabelas que entram no backup/exportação (usuário e sessões ficam de fora de propósito).
const TABLES = ['settings', 'members', 'routine', 'routine_log', 'tasks', 'habits', 'habit_log', 'days', 'focus_sessions', 'events', 'notes', 'workouts', 'transactions', 'goals'];

let db, DATA_DIR, BACKUP_DIR;

function openDb() {
  DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
  BACKUP_DIR = path.join(DATA_DIR, 'backups');
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const file = path.join(DATA_DIR, 'painel.db');
  const isNew = !fs.existsSync(file);
  db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000; PRAGMA synchronous=NORMAL;');
  const ver = db.prepare('PRAGMA user_version').get().user_version;
  for (let i = ver; i < MIGRATIONS.length; i++) {
    db.exec('BEGIN');
    try { db.exec(MIGRATIONS[i]); db.exec(`PRAGMA user_version=${i + 1}`); db.exec('COMMIT'); }
    catch (e) { db.exec('ROLLBACK'); throw e; }
  }
  if (isNew && process.env.SEED !== '0') seed();
}

function tx(fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const r = fn(); db.exec('COMMIT'); return r; }
  catch (e) { db.exec('ROLLBACK'); throw e; }
}
const all = (sql, ...a) => db.prepare(sql).all(...a).map(r => ({ ...r }));
const one = (sql, ...a) => { const r = db.prepare(sql).get(...a); return r ? { ...r } : null; };
const run = (sql, ...a) => db.prepare(sql).run(...a);

/* ---------------- ajustes ---------------- */
function getSettings() {
  const s = { ...DEFAULT_SETTINGS };
  for (const r of all('SELECT key, value FROM settings')) if (r.key in s) s[r.key] = typeof s[r.key] === 'number' ? Number(r.value) : r.value;
  return s;
}
function setSettings(p) {
  const n = getSettings();
  if ('name' in p) n.name = typeof p.name === 'string' ? p.name.trim().slice(0, 40) : '';
  if ('waterGoal' in p) n.waterGoal = int(p.waterGoal, 'Meta de água', 1, 20);
  if ('cupMl' in p) n.cupMl = int(p.cupMl, 'Tamanho do copo', 50, 1000);
  if ('focusMin' in p) n.focusMin = int(p.focusMin, 'Foco curto', 1, 180);
  if ('longFocusMin' in p) n.longFocusMin = int(p.longFocusMin, 'Foco longo', 1, 240);
  if ('breakMin' in p) n.breakMin = int(p.breakMin, 'Pausa', 1, 60);
  const st = db.prepare('INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
  tx(() => { for (const k of Object.keys(DEFAULT_SETTINGS)) st.run(k, String(n[k])); });
  return n;
}

/* ---------------- regras de dia ---------------- */
// Um item "existe" num dia se foi criado até esse dia e não foi apagado até ele.
const existsOn = (row, d) => row.created_at.slice(0, 10) <= d && (!row.deleted_at || row.deleted_at.slice(0, 10) > d);

function habitStreaks(dates, d) {
  const set = new Set(dates);
  let cur = 0, k = set.has(d) ? d : addDays(d, -1);
  while (set.has(k)) { cur++; k = addDays(k, -1); }
  let best = 0, run_ = 0, prev = null;
  for (const x of [...set].sort()) { run_ = prev && addDays(prev, 1) === x ? run_ + 1 : 1; best = Math.max(best, run_); prev = x; }
  return { streak: cur, best };
}

function habitView(h, d) {
  const dates = all('SELECT date FROM habit_log WHERE habit_id = ?', h.id).map(r => r.date);
  const set = new Set(dates);
  const week = [6, 5, 4, 3, 2, 1, 0].map(n => { const k = addDays(d, -n); return { date: k, done: set.has(k) }; });
  return { id: h.id, name: h.name, week, ...habitStreaks(dates, d) };
}

function dayView(d) {
  const today = dateKey(), wd = String(weekday(d));
  const done = new Set(all('SELECT routine_id FROM routine_log WHERE date = ?', d).map(r => r.routine_id));
  const routine = all('SELECT * FROM routine ORDER BY time, created_at')
    .filter(r => r.days.includes(wd) && (existsOn(r, d) || (d >= today && !r.deleted_at)))
    .map(r => ({ id: r.id, time: r.time, text: r.text, days: r.days, done: done.has(r.id) }));
  const tasks = listTasks();
  const habits = all('SELECT * FROM habits WHERE deleted_at IS NULL ORDER BY position, created_at').map(h => habitView(h, d));
  const day = one('SELECT water, mood, note FROM days WHERE date = ?', d) || { water: 0, mood: '', note: '' };
  const f = one("SELECT COALESCE(SUM(minutes), 0) AS minutes, COUNT(*) AS sessions FROM focus_sessions WHERE date = ? AND kind != 'break'", d);
  return { date: d, today, settings: getSettings(), routine, tasks, habits, day, focus: f };
}

function taskOut(t) {
  return { id: t.id, text: t.text, done: !!t.done, priority: t.priority, due: t.due, project: t.project || '', member_id: t.member_id || null, created_at: t.created_at, done_at: t.done_at };
}
function listTasks() {
  return all(`SELECT * FROM tasks WHERE deleted_at IS NULL AND (done = 0 OR done_at >= ?)
    ORDER BY done, priority DESC, due IS NULL, due, created_at`, addDays(dateKey(), -7)).map(taskOut);
}

function patchDay(d, p) {
  const cur = one('SELECT water, mood, note FROM days WHERE date = ?', d) || { water: 0, mood: '', note: '' };
  if ('water' in p) cur.water = int(p.water, 'Água', 0, 40);
  if ('mood' in p) { if (!MOODS.includes(p.mood)) throw bad('Humor inválido'); cur.mood = p.mood; }
  if ('note' in p) { if (typeof p.note !== 'string' || p.note.length > 20000) throw bad('Nota inválida'); cur.note = p.note; }
  run(`INSERT INTO days(date, water, mood, note, updated_at) VALUES(?, ?, ?, ?, ?)
       ON CONFLICT(date) DO UPDATE SET water = excluded.water, mood = excluded.mood, note = excluded.note, updated_at = excluded.updated_at`,
    d, cur.water, cur.mood, cur.note, nowStamp());
  return cur;
}

function stats(n) {
  const to = dateKey(), from = addDays(to, -(n - 1)), s = getSettings();
  const routine = all('SELECT id, days, created_at, deleted_at FROM routine');
  const habits = all('SELECT id, created_at, deleted_at FROM habits');
  const rlog = all('SELECT date, routine_id FROM routine_log WHERE date BETWEEN ? AND ?', from, to);
  const hlog = all('SELECT date, habit_id FROM habit_log WHERE date BETWEEN ? AND ?', from, to);
  const days = new Map(all('SELECT * FROM days WHERE date BETWEEN ? AND ?', from, to).map(r => [r.date, r]));
  const focus = new Map(all("SELECT date, SUM(minutes) AS m FROM focus_sessions WHERE kind != 'break' AND date BETWEEN ? AND ? GROUP BY date", from, to).map(r => [r.date, r.m]));
  const out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const wd = String(weekday(d));
    const rSet = new Set(routine.filter(r => r.days.includes(wd) && existsOn(r, d)).map(r => r.id));
    const hSet = new Set(habits.filter(h => existsOn(h, d)).map(h => h.id));
    const rDone = rlog.filter(l => l.date === d && rSet.has(l.routine_id)).length;
    const hDone = hlog.filter(l => l.date === d && hSet.has(l.habit_id)).length;
    const day = days.get(d) || { water: 0, mood: '' };
    const parts = [[rDone, rSet.size], [hDone, hSet.size], [Math.min(day.water, s.waterGoal), s.waterGoal]].filter(p => p[1] > 0);
    const score = parts.length ? parts.reduce((a, [x, t]) => a + x / t, 0) / parts.length : 0;
    out.push({ date: d, score: Math.round(score * 1000) / 1000, routineDone: rDone, routineTotal: rSet.size, habitsDone: hDone, habitsTotal: hSet.size, water: day.water, mood: day.mood, focus: focus.get(d) || 0 });
  }
  const tracked = out.filter(x => x.score > 0);
  const moods = {};
  for (const x of out) if (x.mood) moods[x.mood] = (moods[x.mood] || 0) + 1;
  return {
    from, to, days: out,
    summary: {
      avgScore: tracked.length ? tracked.reduce((a, x) => a + x.score, 0) / tracked.length : 0,
      goodDays: out.filter(x => x.score >= 0.8).length,
      focusTotal: out.reduce((a, x) => a + x.focus, 0),
      avgWater: tracked.length ? tracked.reduce((a, x) => a + x.water, 0) / tracked.length : 0,
      topMood: Object.entries(moods).sort((a, b) => b[1] - a[1])[0]?.[0] || '',
    },
  };
}

/* ---------------- backup / exportação ---------------- */
function backup(tag = dateKey()) {
  const file = path.join(BACKUP_DIR, `painel-${tag}.db`);
  if (fs.existsSync(file)) fs.unlinkSync(file);
  db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
  const files = fs.readdirSync(BACKUP_DIR).filter(f => /^painel-.*\.db$/.test(f))
    .map(f => ({ f, t: fs.statSync(path.join(BACKUP_DIR, f)).mtimeMs })).sort((a, b) => b.t - a.t);
  for (const x of files.slice(KEEP_BACKUPS)) fs.unlinkSync(path.join(BACKUP_DIR, x.f));
  return path.basename(file);
}
function dailyBackup() {
  if (fs.existsSync(path.join(BACKUP_DIR, `painel-${dateKey()}.db`))) return;
  try { console.log('Backup diário:', backup()); } catch (e) { console.error('Falha no backup:', e.message); }
}
const stampTag = () => nowStamp().replace(/[: ]/g, '-');

function exportAll() {
  const tables = {};
  for (const t of TABLES) tables[t] = all(`SELECT * FROM ${t}`);
  return { app: 'painel-rotina', version: VERSION, exported_at: nowStamp(), tables };
}
function wipe() { for (const t of [...TABLES].reverse()) db.exec(`DELETE FROM ${t}`); }
function importAll(data) {
  if (!data || data.app !== 'painel-rotina' || typeof data.tables !== 'object' || !data.tables) throw bad('Este arquivo não é um backup do Painel de rotina');
  backup('antes-de-importar-' + stampTag());
  tx(() => {
    wipe();
    const cache = {};
    for (const t of TABLES) {
      const rows = data.tables[t];
      if (rows == null) continue;
      if (!Array.isArray(rows)) throw bad(`Tabela ${t} inválida no backup`);
      const cols = all(`PRAGMA table_info(${t})`).map(c => c.name);
      for (const r of rows) {
        if (!r || typeof r !== 'object') throw bad(`Linha inválida em ${t}`);
        const ks = cols.filter(c => c in r);
        if (!ks.length) continue;
        for (const k of ks) if (r[k] !== null && !['string', 'number'].includes(typeof r[k])) throw bad(`Valor inválido em ${t}.${k}`);
        const sql = `INSERT INTO ${t}(${ks.join(',')}) VALUES(${ks.map(() => '?').join(',')})`;
        (cache[sql] ||= db.prepare(sql)).run(...ks.map(k => r[k]));
      }
    }
  });
}

/* ---------------- dados de exemplo (só na primeira execução) ---------------- */
function seed() {
  const today = dateKey(), start = addDays(today, -27), created = start + ' 07:00:00';
  let s = 42; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
  const R = [['06:30', 'Acordar e beber água', '0123456'], ['06:45', 'Alongamento 10 min', '0123456'], ['07:15', 'Café da manhã', '0123456'],
    ['08:00', 'Bloco de foco: trabalho principal', '12345'], ['12:30', 'Almoço sem tela', '0123456'], ['18:00', 'Treino', '135'],
    ['21:30', 'Leitura 20 páginas', '0123456'], ['22:30', 'Desligar telas e dormir', '0123456']];
  const H = [['Meditar', .6], ['Exercício', .65], ['Ler', .8], ['Sem açúcar', .4]];
  const M = ['Ótimo', 'Bem', 'Bem', 'Ok', 'Cansado'];
  tx(() => {
    const rows = R.map(([t, x, dd]) => { const i = newId(); run('INSERT INTO routine(id, time, text, days, created_at) VALUES(?,?,?,?,?)', i, t, x, dd, created); return { i, dd }; });
    const hs = H.map(([n, p], k) => { const i = newId(); run('INSERT INTO habits(id, name, position, created_at) VALUES(?,?,?,?)', i, n, k, created); return { i, p }; });
    for (let k = 27; k >= 0; k--) {
      const d = addDays(today, -k), wd = String(weekday(d)), isToday = k === 0, rate = .55 + rnd() * .4;
      rows.forEach((r, j) => { if (r.dd.includes(wd) && (isToday ? j < 3 : rnd() < rate)) run('INSERT INTO routine_log VALUES(?,?,?)', d, r.i, d + ' 12:00:00'); });
      hs.forEach((h, j) => { if (isToday ? j === 2 : rnd() < h.p) run('INSERT INTO habit_log VALUES(?,?)', h.i, d); });
      run('INSERT INTO days(date, water, mood, note, updated_at) VALUES(?,?,?,?,?)', d, isToday ? 3 : Math.round(4 + rnd() * 5), isToday ? 'Bem' : M[Math.floor(rnd() * M.length)], '', d + ' 22:00:00');
      const nf = isToday ? 1 : Math.floor(rnd() * 4);
      for (let f = 0; f < nf; f++) run("INSERT INTO focus_sessions(date, minutes, kind, ended_at) VALUES(?, 25, 'focus', ?)", d, d + ' 10:00:00');
    }
    const T = [['Pagar conta de luz', 1, today, 0], ['Responder e-mails pendentes', 0, null, 1], ['Agendar consulta no dentista', 0, addDays(today, 3), 0], ['Revisar orçamento do mês', 1, addDays(today, 1), 0]];
    for (const [x, p, due, dn] of T) run('INSERT INTO tasks(id, text, priority, due, done, created_at, done_at) VALUES(?,?,?,?,?,?,?)', newId(), x, p, due, dn, created, dn ? nowStamp() : null);
    const ins = (t, o) => { const r = { id: newId(), created_at: created, ...o }; const ks = Object.keys(r); run(`INSERT INTO ${t}(${ks.join(',')}) VALUES(${ks.map(() => '?').join(',')})`, ...ks.map(k => r[k])); return r.id; };
    const ana = ins('members', { name: 'Ana Souza', role: 'Design', contact: 'ana@exemplo.com' });
    const leo = ins('members', { name: 'Leo Martins', role: 'Desenvolvimento', contact: '(11) 95555-0142' });
    ins('tasks', { text: 'Revisar protótipo da nova tela', priority: 1, due: today, project: 'Site', member_id: ana });
    ins('tasks', { text: 'Corrigir bug do login', priority: 0, due: addDays(today, 2), project: 'Site', member_id: leo });
    ins('events', { date: today, time: '10:00', duration: 30, title: 'Reunião de alinhamento', place: 'Google Meet' });
    ins('events', { date: today, time: '16:30', duration: 60, title: 'Dentista', place: 'Clínica Sorriso' });
    ins('events', { date: addDays(today, 2), time: '19:00', duration: 120, title: 'Jantar com a família', place: '' });
    ins('notes', { title: 'Ideias para o fim de semana', body: 'Trilha no parque\nTestar receita de pão\nOrganizar o armário', pinned: 1 });
    ins('notes', { title: 'Livros para ler', body: 'Hábitos Atômicos\nO Poder do Hábito\nEssencialismo', pinned: 0 });
    for (let k = 13; k >= -6; k--) {
      const d = addDays(today, -k), wd = weekday(d);
      if ([1, 3, 4].includes(wd)) ins('workouts', { date: d, time: '18:00', duration: 60, title: 'Musculação', kind: 'Academia', done: k > 0 ? (rnd() < .8 ? 1 : 0) : 0 });
      if ([2, 6].includes(wd)) ins('workouts', { date: d, time: '07:00', duration: 30, title: 'Corrida 5 km', kind: 'Cardio', done: k > 0 ? (rnd() < .7 ? 1 : 0) : 0 });
    }
    const month = today.slice(0, 8);
    ins('transactions', { date: month + '05', description: 'Salário', category: 'Renda', amount: 650000, type: 'in' });
    const spend = [['Aluguel', 'Moradia', 180000, '05'], ['Mercado', 'Alimentação', 42350, '07'], ['Academia', 'Saúde', 11990, '08'], ['Internet', 'Moradia', 9990, '10'], ['Restaurante', 'Alimentação', 8740, '12'], ['Combustível', 'Transporte', 23000, '14'], ['Farmácia', 'Saúde', 6420, '18'], ['Cinema', 'Lazer', 5600, '20']];
    for (const [x, c, a, dd] of spend) { const d = month + dd; if (d <= today) ins('transactions', { date: d, description: x, category: c, amount: a, type: 'out' }); }
    ins('transactions', { date: today, description: 'Café', category: 'Alimentação', amount: 1250, type: 'out' });
    ins('goals', { title: 'Ler 12 livros no ano', current: 9, target: 12, unit: 'livros', deadline: today.slice(0, 4) + '-12-31', area: 'Pessoal' });
    ins('goals', { title: 'Reserva de emergência', current: 7800, target: 15000, unit: 'R$', deadline: null, area: 'Finanças' });
    ins('goals', { title: 'Correr 100 km no mês', current: 42, target: 100, unit: 'km', deadline: addDays(today, 20), area: 'Fitness' });
    run("INSERT INTO settings(key, value) VALUES('sample', '1')");
  });
}

/* ---------------- rotas ---------------- */
const routes = [];
const route = (m, p, h, pub = false) => routes.push({ m, re: new RegExp('^' + p.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), h, pub });
const need = (row, what) => { if (!row) throw notFound(what); return row; };
const isSample = () => !!one("SELECT 1 AS x FROM settings WHERE key = 'sample'");
const clearSample = () => run("DELETE FROM settings WHERE key = 'sample'");

route('GET', '/api/health', () => ({ ok: true, version: VERSION, time: nowStamp() }), true);

/* ---------------- conta e sessão ---------------- */
const SESSION_DAYS = 30;
const COOKIE = 'painel_sid';
const hashPass = (p, salt = crypto.randomBytes(16).toString('hex')) => salt + ':' + crypto.scryptSync(p, salt, 64).toString('hex');
function checkPass(p, stored) {
  const [salt, h] = String(stored).split(':');
  const a = Buffer.from(h || '', 'hex'), b = crypto.scryptSync(String(p), salt || '', 64);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function sessionUser(req) {
  const m = new RegExp(`(?:^|;\\s*)${COOKIE}=([a-f0-9]{64})`).exec(req.headers.cookie || '');
  if (!m) return null;
  const s = one('SELECT u.id, u.name, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?', m[1]);
  return s && s.expires_at > Date.now() ? { id: s.id, name: s.name, token: m[1] } : null;
}
function startSession(userId, data) {
  const t = crypto.randomBytes(32).toString('hex');
  run('DELETE FROM sessions WHERE expires_at < ?', Date.now());
  run('INSERT INTO sessions(token, user_id, expires_at) VALUES(?,?,?)', t, userId, Date.now() + SESSION_DAYS * 864e5);
  return { __res: true, data, headers: { 'Set-Cookie': `${COOKIE}=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_DAYS * 86400}` } };
}
const password = v => { if (typeof v !== 'string' || v.length < 4 || v.length > 200) throw bad('A senha precisa ter pelo menos 4 caracteres'); return v; };
const failures = { n: 0, at: 0 };
route('GET', '/api/auth/status', ({ req }) => {
  const u = one('SELECT name FROM users LIMIT 1'), s = sessionUser(req);
  return { hasUser: !!u, name: u ? u.name : '', user: s ? { id: s.id, name: s.name } : null };
}, true);
route('POST', '/api/auth/setup', ({ body }) => {
  if (one('SELECT id FROM users LIMIT 1')) throw new HttpError(409, 'A conta já foi criada. Entre com sua senha.');
  const u = { id: newId(), name: text(body.name, 'Nome', 40), pass: hashPass(password(body.password)) };
  run('INSERT INTO users(id, name, pass, created_at) VALUES(?,?,?,?)', u.id, u.name, u.pass, nowStamp());
  return startSession(u.id, { user: { id: u.id, name: u.name } });
}, true);
route('POST', '/api/auth/login', ({ body }) => {
  if (failures.n >= 5 && Date.now() - failures.at < 30000) throw new HttpError(429, 'Muitas tentativas. Espere 30 segundos.');
  const u = one('SELECT * FROM users LIMIT 1');
  if (!u) throw new HttpError(409, 'Nenhuma conta criada ainda');
  if (typeof body.password !== 'string' || !checkPass(body.password, u.pass)) { failures.n++; failures.at = Date.now(); throw new HttpError(401, 'Senha incorreta'); }
  failures.n = 0;
  return startSession(u.id, { user: { id: u.id, name: u.name } });
}, true);
route('POST', '/api/auth/logout', ({ req }) => {
  const s = sessionUser(req);
  if (s) run('DELETE FROM sessions WHERE token = ?', s.token);
  return { __res: true, data: { ok: true }, headers: { 'Set-Cookie': `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0` } };
}, true);
route('PATCH', '/api/auth/account', ({ body, user }) => {
  const u = one('SELECT * FROM users WHERE id = ?', user.id);
  if ('name' in body) u.name = text(body.name, 'Nome', 40);
  if (body.newPassword) {
    if (!checkPass(body.currentPassword || '', u.pass)) throw bad('Senha atual incorreta');
    u.pass = hashPass(password(body.newPassword));
    run('DELETE FROM sessions WHERE user_id = ? AND token != ?', u.id, user.token);
  }
  run('UPDATE users SET name = ?, pass = ? WHERE id = ?', u.name, u.pass, u.id);
  return { id: u.id, name: u.name };
});

/* ---------------- visão "Hoje" ---------------- */
route('GET', '/api/overview', ({ query, user }) => {
  const d = date(query.get('date') || dateKey());
  const logged = new Set(all('SELECT habit_id FROM habit_log WHERE date = ?', d).map(r => r.habit_id));
  return {
    date: d, name: user.name,
    events: all('SELECT * FROM events WHERE deleted_at IS NULL AND date = ? ORDER BY time IS NULL, time', d),
    tasks: all('SELECT * FROM tasks WHERE deleted_at IS NULL AND done = 0 AND due IS NOT NULL AND due <= ? ORDER BY due, priority DESC, created_at', d).map(taskOut),
    habits: all('SELECT id, name FROM habits WHERE deleted_at IS NULL ORDER BY position, created_at').map(h => ({ ...h, done: logged.has(h.id) })),
    workouts: all('SELECT * FROM workouts WHERE deleted_at IS NULL AND date = ? ORDER BY time IS NULL, time', d).map(w => ({ ...w, done: !!w.done })),
    spending: {
      total: one("SELECT COALESCE(SUM(amount), 0) AS t FROM transactions WHERE deleted_at IS NULL AND type = 'out' AND date = ?", d).t,
      items: all("SELECT * FROM transactions WHERE deleted_at IS NULL AND type = 'out' AND date = ? ORDER BY created_at DESC LIMIT 3", d),
    },
    goals: all('SELECT * FROM goals WHERE deleted_at IS NULL AND done_at IS NULL ORDER BY deadline IS NULL, deadline, created_at LIMIT 4'),
  };
});

/* ---------------- cadastros simples (agenda, notas, treinos, finanças, metas, equipe) ---------------- */
const longText = max => v => { if (v == null) return ''; if (typeof v !== 'string' || v.length > max) throw bad('Texto inválido ou longo demais'); return v; };
const ENTITIES = {
  events: { label: 'Compromisso', order: 'date, time IS NULL, time', range: true, f: {
    date: [date], time: [optTime, null], duration: [v => int(v, 'Duração', 0, 1440), 60], title: [v => text(v, 'Título', 120)], place: [optText(120), ''] } },
  notes: { label: 'Nota', order: 'pinned DESC, COALESCE(updated_at, created_at) DESC', f: {
    title: [optText(120), ''], body: [longText(50000), ''], pinned: [bool, 0] } },
  workouts: { label: 'Treino', order: 'date, time IS NULL, time', range: true, f: {
    date: [date], time: [optTime, null], duration: [v => int(v, 'Duração', 1, 600), 30], title: [v => text(v, 'Treino', 80)], kind: [optText(40), ''], done: [bool, 0] } },
  transactions: { label: 'Lançamento', order: 'date DESC, created_at DESC', range: true, f: {
    date: [date], description: [v => text(v, 'Descrição', 120)], category: [optText(40), ''], amount: [v => int(v, 'Valor (centavos)', 1, 1e11)], type: [oneOf('Tipo', ['out', 'in']), 'out'] } },
  goals: { label: 'Meta', order: 'done_at IS NOT NULL, deadline IS NULL, deadline, created_at', f: {
    title: [v => text(v, 'Meta', 120)], current: [num('Valor atual', -1e12, 1e12), 0], target: [num('Alvo', 1e-6, 1e12), 1], unit: [optText(20), ''], deadline: [optDate, null], area: [optText(40), ''] } },
  members: { label: 'Membro', order: 'name COLLATE NOCASE', f: {
    name: [v => text(v, 'Nome', 60)], role: [optText(60), ''], contact: [optText(120), ''] } },
};
for (const [name, e] of Object.entries(ENTITIES)) {
  const cols = Object.keys(e.f);
  const out = r => { const o = { ...r }; delete o.deleted_at; if ('done' in o) o.done = !!o.done; if ('pinned' in o) o.pinned = !!o.pinned; return o; };
  const fix = r => { if (name === 'goals') r.done_at = r.current >= r.target ? (r.done_at || nowStamp()) : null; return r; };
  route('GET', `/api/${name}`, ({ query }) => {
    let sql = `SELECT * FROM ${name} WHERE deleted_at IS NULL`; const args = [];
    if (e.range && query.get('from')) { sql += ' AND date >= ?'; args.push(date(query.get('from'))); }
    if (e.range && query.get('to')) { sql += ' AND date <= ?'; args.push(date(query.get('to'))); }
    return all(`${sql} ORDER BY ${e.order}`, ...args).map(out);
  });
  route('POST', `/api/${name}`, ({ body }) => {
    const row = { id: newId(), created_at: nowStamp() };
    for (const [k, spec] of Object.entries(e.f)) row[k] = body[k] === undefined && spec.length > 1 ? spec[1] : spec[0](body[k]);
    fix(row);
    const ks = Object.keys(row);
    run(`INSERT INTO ${name}(${ks.join(', ')}) VALUES(${ks.map(() => '?').join(', ')})`, ...ks.map(k => row[k]));
    return out(one(`SELECT * FROM ${name} WHERE id = ?`, row.id));
  });
  route('PATCH', `/api/${name}/:id`, ({ params, body }) => {
    const row = need(one(`SELECT * FROM ${name} WHERE id = ? AND deleted_at IS NULL`, params.id), e.label);
    for (const [k, spec] of Object.entries(e.f)) if (k in body) row[k] = spec[0](body[k]);
    row.updated_at = nowStamp(); fix(row);
    const ks = [...cols, 'updated_at', ...(name === 'goals' ? ['done_at'] : [])];
    run(`UPDATE ${name} SET ${ks.map(k => k + ' = ?').join(', ')} WHERE id = ?`, ...ks.map(k => row[k]), row.id);
    return out(row);
  });
  route('DELETE', `/api/${name}/:id`, ({ params }) => { need(run(`UPDATE ${name} SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL`, nowStamp(), params.id).changes, e.label); return { ok: true }; });
  route('POST', `/api/${name}/:id/restore`, ({ params }) => { need(run(`UPDATE ${name} SET deleted_at = NULL WHERE id = ?`, params.id).changes, e.label); return { ok: true }; });
}
route('GET', '/api/day/:date', ({ params }) => ({ ...dayView(date(params.date)), sample: isSample() }));
route('PATCH', '/api/day/:date', ({ params, body }) => patchDay(date(params.date), body));
route('GET', '/api/stats', ({ query }) => stats(int(query.get('days') || 30, 'Dias', 7, 366)));
route('GET', '/api/settings', () => getSettings());
route('PATCH', '/api/settings', ({ body }) => setSettings(body));

// rotina
route('POST', '/api/routine', ({ body }) => {
  const r = { id: newId(), time: time(body.time), text: text(body.text, 'Texto'), days: weekdays(body.days ?? '0123456'), created_at: nowStamp() };
  run('INSERT INTO routine(id, time, text, days, created_at) VALUES(?,?,?,?,?)', r.id, r.time, r.text, r.days, r.created_at);
  return { id: r.id, time: r.time, text: r.text, days: r.days, done: false };
});
route('PATCH', '/api/routine/:id', ({ params, body }) => {
  const r = need(one('SELECT * FROM routine WHERE id = ? AND deleted_at IS NULL', params.id), 'Passo');
  if ('time' in body) r.time = time(body.time);
  if ('text' in body) r.text = text(body.text, 'Texto');
  if ('days' in body) r.days = weekdays(body.days);
  run('UPDATE routine SET time = ?, text = ?, days = ? WHERE id = ?', r.time, r.text, r.days, r.id);
  return { id: r.id, time: r.time, text: r.text, days: r.days };
});
route('DELETE', '/api/routine/:id', ({ params }) => { need(run('UPDATE routine SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL', nowStamp(), params.id).changes, 'Passo'); return { ok: true }; });
route('POST', '/api/routine/:id/restore', ({ params }) => { need(run('UPDATE routine SET deleted_at = NULL WHERE id = ?', params.id).changes, 'Passo'); return { ok: true }; });
route('PUT', '/api/routine/:id/done/:date', ({ params, body }) => {
  const d = date(params.date);
  need(one('SELECT id FROM routine WHERE id = ?', params.id), 'Passo');
  if (body.done) run('INSERT OR IGNORE INTO routine_log VALUES(?,?,?)', d, params.id, nowStamp());
  else run('DELETE FROM routine_log WHERE date = ? AND routine_id = ?', d, params.id);
  return { done: !!body.done };
});

// tarefas
const memberId = v => {
  if (v == null || v === '') return null;
  if (typeof v !== 'string' || !one('SELECT id FROM members WHERE id = ? AND deleted_at IS NULL', v)) throw bad('Responsável não encontrado');
  return v;
};
route('GET', '/api/tasks', () => listTasks());
route('POST', '/api/tasks', ({ body }) => {
  const t = { id: newId(), text: text(body.text, 'Tarefa', 300), priority: body.priority ? 1 : 0, due: optDate(body.due), project: optText(40)(body.project), member_id: memberId(body.member_id), created_at: nowStamp() };
  run('INSERT INTO tasks(id, text, priority, due, project, member_id, created_at) VALUES(?,?,?,?,?,?,?)', t.id, t.text, t.priority, t.due, t.project, t.member_id, t.created_at);
  return taskOut({ ...t, done: 0, done_at: null });
});
route('POST', '/api/tasks/clear-done', () => {
  const ids = all('SELECT id FROM tasks WHERE done = 1 AND deleted_at IS NULL').map(r => r.id);
  run('UPDATE tasks SET deleted_at = ? WHERE done = 1 AND deleted_at IS NULL', nowStamp());
  return { ids };
});
route('POST', '/api/tasks/restore', ({ body }) => {
  if (!Array.isArray(body.ids) || body.ids.some(i => typeof i !== 'string')) throw bad('Lista de ids inválida');
  const st = db.prepare('UPDATE tasks SET deleted_at = NULL WHERE id = ?');
  tx(() => body.ids.forEach(i => st.run(i)));
  return { ok: true };
});
route('PATCH', '/api/tasks/:id', ({ params, body }) => {
  const t = need(one('SELECT * FROM tasks WHERE id = ? AND deleted_at IS NULL', params.id), 'Tarefa');
  if ('text' in body) t.text = text(body.text, 'Tarefa', 300);
  if ('priority' in body) t.priority = body.priority ? 1 : 0;
  if ('due' in body) t.due = optDate(body.due);
  if ('project' in body) t.project = optText(40)(body.project);
  if ('member_id' in body) t.member_id = memberId(body.member_id);
  if ('done' in body && !!body.done !== !!t.done) { t.done = body.done ? 1 : 0; t.done_at = body.done ? nowStamp() : null; }
  run('UPDATE tasks SET text = ?, priority = ?, due = ?, project = ?, member_id = ?, done = ?, done_at = ? WHERE id = ?', t.text, t.priority, t.due, t.project, t.member_id, t.done, t.done_at, t.id);
  return taskOut(t);
});
route('DELETE', '/api/tasks/:id', ({ params }) => { need(run('UPDATE tasks SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL', nowStamp(), params.id).changes, 'Tarefa'); return { ok: true }; });

// hábitos
route('POST', '/api/habits', ({ body }) => {
  const h = { id: newId(), name: text(body.name, 'Nome do hábito', 60), created_at: nowStamp() };
  const pos = one('SELECT COALESCE(MAX(position), -1) + 1 AS p FROM habits').p;
  run('INSERT INTO habits(id, name, position, created_at) VALUES(?,?,?,?)', h.id, h.name, pos, h.created_at);
  return habitView(h, date(body.date ?? dateKey()));
});
route('PATCH', '/api/habits/:id', ({ params, body }) => {
  need(one('SELECT id FROM habits WHERE id = ? AND deleted_at IS NULL', params.id), 'Hábito');
  const name = text(body.name, 'Nome do hábito', 60);
  run('UPDATE habits SET name = ? WHERE id = ?', name, params.id);
  return { id: params.id, name };
});
route('DELETE', '/api/habits/:id', ({ params }) => { need(run('UPDATE habits SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL', nowStamp(), params.id).changes, 'Hábito'); return { ok: true }; });
route('POST', '/api/habits/:id/restore', ({ params }) => { need(run('UPDATE habits SET deleted_at = NULL WHERE id = ?', params.id).changes, 'Hábito'); return { ok: true }; });
route('PUT', '/api/habits/:id/done/:date', ({ params, body }) => {
  const d = date(params.date);
  const h = need(one('SELECT * FROM habits WHERE id = ?', params.id), 'Hábito');
  if (body.done) run('INSERT OR IGNORE INTO habit_log VALUES(?,?)', h.id, d);
  else run('DELETE FROM habit_log WHERE habit_id = ? AND date = ?', h.id, d);
  const view = date(body.view ?? d);
  return habitView(h, view);
});

// foco
route('POST', '/api/focus', ({ body }) => {
  const d = date(body.date), m = int(body.minutes, 'Minutos', 1, 600);
  const kind = ['focus', 'long', 'break'].includes(body.kind) ? body.kind : 'focus';
  run('INSERT INTO focus_sessions(date, minutes, kind, ended_at) VALUES(?,?,?,?)', d, m, kind, nowStamp());
  return one("SELECT COALESCE(SUM(minutes), 0) AS minutes, COUNT(*) AS sessions FROM focus_sessions WHERE date = ? AND kind != 'break'", d);
});

// backup
route('GET', '/api/export', () => ({ __download: `painel-rotina-${dateKey()}.json`, data: exportAll() }));
route('POST', '/api/import', ({ body }) => { importAll(body); return { ok: true }; });
route('POST', '/api/backup', () => ({ file: backup(stampTag()) }));
route('POST', '/api/reset', ({ body }) => {
  const f = backup('antes-de-zerar-' + stampTag());
  tx(() => { const s = all('SELECT * FROM settings'); wipe(); for (const r of s) if (r.key !== 'sample') run('INSERT INTO settings VALUES(?,?)', r.key, r.value); });
  if (body.sample) seed();
  return { ok: true, backup: f };
});
route('POST', '/api/sample/keep', () => { clearSample(); return { ok: true }; });

/* ---------------- servidor HTTP ---------------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);
const SEC_HEADERS = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY' };

function sendJson(res, status, obj, extra = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...SEC_HEADERS, ...extra });
  res.end(JSON.stringify(obj));
}
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > limit) { reject(new HttpError(413, 'Requisição grande demais')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { const v = JSON.parse(Buffer.concat(chunks).toString('utf8')); resolve(v && typeof v === 'object' ? v : {}); }
      catch { reject(bad('JSON inválido')); }
    });
    req.on('error', reject);
  });
}
function serveStatic(res, pathname) {
  let p;
  try { p = decodeURIComponent(pathname); } catch { res.writeHead(400); return res.end(); }
  if (p === '/') p = '/index.html';
  const file = path.normalize(path.join(PUBLIC_DIR, p));
  if (!file.startsWith(PUBLIC_DIR + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Não encontrado'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache', ...SEC_HEADERS });
    res.end(buf);
  });
}

function createServer({ host }) {
  const strictHost = LOOPBACK.has(host);
  return http.createServer(async (req, res) => {
    const t0 = Date.now();
    const url = new URL(req.url, 'http://localhost');
    res.on('finish', () => { if (url.pathname.startsWith('/api/') && process.env.QUIET !== '1') console.log(`${req.method} ${url.pathname} ${res.statusCode} ${Date.now() - t0}ms`); });
    // Protege contra DNS rebinding: só aceita acesso pelo próprio computador.
    const hostName = (req.headers.host || '').replace(/:\d+$/, '').toLowerCase();
    if (strictHost && !LOOPBACK.has(hostName)) { res.writeHead(403); return res.end('Host não permitido'); }
    if (!url.pathname.startsWith('/api/')) {
      if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
      return serveStatic(res, url.pathname);
    }
    try {
      let match = null, allowed = false;
      for (const r of routes) {
        const m = r.re.exec(url.pathname);
        if (!m) continue;
        allowed = true;
        if (r.m === req.method) { match = { r, params: m.groups || {} }; break; }
      }
      if (!match) throw new HttpError(allowed ? 405 : 404, allowed ? 'Método não permitido' : 'Rota não encontrada');
      const user = sessionUser(req);
      if (!match.r.pub && !user) throw new HttpError(401, 'Entre na sua conta para continuar');
      let body = {};
      if (['POST', 'PUT', 'PATCH'].includes(req.method)) {
        // Exigir JSON impede que outros sites enviem formulários para cá.
        if (!(req.headers['content-type'] || '').startsWith('application/json')) throw new HttpError(415, 'Envie JSON (Content-Type: application/json)');
        body = await readBody(req, url.pathname === '/api/import' ? 25e6 : 1e6);
      }
      const result = match.r.h({ params: match.params, query: url.searchParams, body, req, user });
      if (result && result.__res) return sendJson(res, 200, result.data, result.headers);
      if (result && result.__download) return sendJson(res, 200, result.data, { 'Content-Disposition': `attachment; filename="${result.__download}"` });
      sendJson(res, 200, result);
    } catch (e) {
      const status = e.status || (/constraint/i.test(e.message) ? 409 : 500);
      if (status === 500) console.error(e);
      sendJson(res, status, { error: status === 500 ? 'Erro interno do servidor' : e.message });
    }
  });
}

function start({ port = Number(process.env.PORT) || 3210, host = process.env.HOST || '127.0.0.1', open = false } = {}) {
  openDb();
  dailyBackup();
  const backupTimer = setInterval(dailyBackup, 60 * 60 * 1000);
  backupTimer.unref();
  const server = createServer({ host });
  server.on('error', e => {
    if (e.code === 'EADDRINUSE') console.error(`A porta ${port} já está em uso. Feche o outro processo ou use outra porta: PORT=3211 npm start`);
    else console.error(e);
    process.exit(1);
  });
  server.listen(port, host, () => {
    const url = `http://${host === '0.0.0.0' ? 'localhost' : host === '127.0.0.1' ? 'localhost' : host}:${server.address().port}`;
    if (process.env.QUIET !== '1') console.log(`\n  Painel de rotina rodando em ${url}\n  Dados: ${path.join(DATA_DIR, 'painel.db')}\n  Para parar: Ctrl+C\n`);
    if (open) {
      const cmd = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
      execFile(cmd[0], cmd[1], () => {});
    }
  });
  const stop = () => { clearInterval(backupTimer); server.close(); try { db.close(); } catch {} };
  server.stop = stop;
  return server;
}

module.exports = { start, dateKey, addDays };

if (require.main === module) {
  const server = start({ open: process.argv.includes('--open') });
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { console.log('\nEncerrando…'); server.stop(); process.exit(0); });
}
