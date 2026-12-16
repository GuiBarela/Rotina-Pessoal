'use strict';
/*
 * Regras do painel que não dependem do banco: datas, validação, sequências de hábitos,
 * estatísticas, dados de exemplo e conversão de backups.
 * Funciona no navegador (window.L) e no Node (require), para os testes.
 */
(function (root) {
const VERSION = '2.0.0';
const MOODS = ['', 'Ótimo', 'Bem', 'Ok', 'Cansado', 'Difícil'];
const DEFAULT_SETTINGS = { name: '', lang: '', waterGoal: 8, cupMl: 250, focusMin: 25, longFocusMin: 50, breakMin: 5 };
const TABLES = ['settings', 'members', 'routine', 'routine_log', 'tasks', 'habits', 'habit_log', 'days', 'focus_sessions', 'events', 'notes', 'workouts', 'transactions', 'goals'];
const BOOL_COLS = { tasks: ['done'], notes: ['pinned'], workouts: ['done'] };
const COLS = {
  settings: ['key', 'value'],
  members: ['id', 'name', 'role', 'contact', 'created_at', 'updated_at', 'deleted_at'],
  routine: ['id', 'time', 'text', 'days', 'created_at', 'deleted_at'],
  routine_log: ['date', 'routine_id', 'done_at'],
  tasks: ['id', 'text', 'done', 'priority', 'due', 'project', 'member_id', 'created_at', 'done_at', 'deleted_at'],
  habits: ['id', 'name', 'position', 'created_at', 'deleted_at'],
  habit_log: ['habit_id', 'date'],
  days: ['date', 'water', 'mood', 'note', 'updated_at'],
  focus_sessions: ['date', 'minutes', 'kind', 'ended_at'],
  events: ['id', 'date', 'time', 'duration', 'title', 'place', 'created_at', 'updated_at', 'deleted_at'],
  notes: ['id', 'title', 'body', 'pinned', 'created_at', 'updated_at', 'deleted_at'],
  workouts: ['id', 'date', 'time', 'duration', 'title', 'kind', 'done', 'created_at', 'updated_at', 'deleted_at'],
  transactions: ['id', 'date', 'description', 'category', 'amount', 'type', 'created_at', 'updated_at', 'deleted_at'],
  goals: ['id', 'title', 'current', 'target', 'unit', 'deadline', 'area', 'created_at', 'updated_at', 'done_at', 'deleted_at'],
};

/* ---------- datas (sempre no fuso local) ---------- */
const pad = n => String(n).padStart(2, '0');
const dateKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const nowStamp = () => { const d = new Date(); return `${dateKey(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; };
const parseKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (k, n) => { const d = parseKey(k); d.setDate(d.getDate() + n); return dateKey(d); };
const weekday = k => parseKey(k).getDay();
const isDateKey = k => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k) && dateKey(parseKey(k)) === k;
const newId = () => (root.crypto || require('node:crypto')).randomUUID();

/* ---------- validação ---------- */
class AppError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const bad = m => new AppError(400, m);
const notFound = what => new AppError(404, `${what} não encontrado`);
function text(v, field, max = 200) {
  if (typeof v !== 'string' || !v.trim()) throw bad(`${field} é obrigatório`);
  const t = v.trim();
  if (t.length > max) throw bad(`${field} muito longo (máx. ${max} caracteres)`);
  return t;
}
function time(v) { if (typeof v !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) throw bad('Horário inválido (use HH:MM)'); return v; }
function int(v, field, min, max) { const n = Number(v); if (v === null || v === '' || !Number.isInteger(n) || n < min || n > max) throw bad(`${field} deve ser um número inteiro entre ${min} e ${max}`); return n; }
function date(v) { if (!isDateKey(v)) throw bad('Data inválida (use AAAA-MM-DD)'); return v; }
function weekdays(v) { if (typeof v !== 'string' || !/^[0-6]{1,7}$/.test(v)) throw bad('Dias da semana inválidos'); return [...new Set(v)].sort().join(''); }
const optDate = v => v == null || v === '' ? null : date(v);
const optTime = v => v == null || v === '' ? null : time(v);
const optText = max => v => {
  if (v == null) return '';
  if (typeof v !== 'string') throw bad('Texto inválido');
  const t = v.trim();
  if (t.length > max) throw bad(`Texto muito longo (máx. ${max} caracteres)`);
  return t;
};
const longText = max => v => { if (v == null) return ''; if (typeof v !== 'string' || v.length > max) throw bad('Texto inválido ou longo demais'); return v; };
const bool = v => !!v;
const num = (field, min, max) => v => { const n = Number(v); if (v === null || v === '' || !Number.isFinite(n) || n < min || n > max) throw bad(`${field} inválido`); return n; };
const oneOf = (field, list) => v => { if (!list.includes(v)) throw bad(`${field} inválido`); return v; };
const password = v => { if (typeof v !== 'string' || v.length < 6 || v.length > 72) throw bad('A senha precisa ter pelo menos 6 caracteres'); return v; };
const email = v => { if (typeof v !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim())) throw bad('E-mail inválido'); return v.trim().toLowerCase(); };

function cleanSettings(p, cur) {
  const n = { ...cur };
  if ('name' in p) n.name = typeof p.name === 'string' ? p.name.trim().slice(0, 40) : '';
  if ('lang' in p) n.lang = oneOf('Idioma', ['', 'pt', 'en'])(p.lang);
  if ('waterGoal' in p) n.waterGoal = int(p.waterGoal, 'Meta de água', 1, 20);
  if ('cupMl' in p) n.cupMl = int(p.cupMl, 'Tamanho do copo', 50, 1000);
  if ('focusMin' in p) n.focusMin = int(p.focusMin, 'Foco curto', 1, 180);
  if ('longFocusMin' in p) n.longFocusMin = int(p.longFocusMin, 'Foco longo', 1, 240);
  if ('breakMin' in p) n.breakMin = int(p.breakMin, 'Pausa', 1, 60);
  return n;
}
function settingsFromRows(rows) {
  const s = { ...DEFAULT_SETTINGS };
  for (const r of rows) if (r.key in s) s[r.key] = typeof s[r.key] === 'number' ? Number(r.value) : r.value;
  return s;
}

/* ---------- cadastros simples ---------- */
const ENTITIES = {
  events: { label: 'Compromisso', range: true, sort: (a, b) => a.date.localeCompare(b.date) || cmpTime(a, b), f: {
    date: [date], time: [optTime, null], duration: [v => int(v, 'Duração', 0, 1440), 60], title: [v => text(v, 'Título', 120)], place: [optText(120), ''] } },
  notes: { label: 'Nota', sort: (a, b) => (b.pinned - a.pinned) || (b.updated_at || b.created_at).localeCompare(a.updated_at || a.created_at), f: {
    title: [optText(120), ''], body: [longText(50000), ''], pinned: [bool, false] } },
  workouts: { label: 'Treino', range: true, sort: (a, b) => a.date.localeCompare(b.date) || cmpTime(a, b), f: {
    date: [date], time: [optTime, null], duration: [v => int(v, 'Duração', 1, 600), 30], title: [v => text(v, 'Treino', 80)], kind: [optText(40), ''], done: [bool, false] } },
  transactions: { label: 'Lançamento', range: true, sort: (a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at), f: {
    date: [date], description: [v => text(v, 'Descrição', 120)], category: [optText(40), ''], amount: [v => int(v, 'Valor (centavos)', 1, 1e11)], type: [oneOf('Tipo', ['out', 'in']), 'out'] } },
  goals: { label: 'Meta', sort: (a, b) => (!!a.done_at - !!b.done_at) || nullsLast(a.deadline, b.deadline) || a.created_at.localeCompare(b.created_at), f: {
    title: [v => text(v, 'Meta', 120)], current: [num('Valor atual', -1e12, 1e12), 0], target: [num('Alvo', 1e-6, 1e12), 1], unit: [optText(20), ''], deadline: [optDate, null], area: [optText(40), ''] } },
  members: { label: 'Membro', sort: (a, b) => a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' }), f: {
    name: [v => text(v, 'Nome', 60)], role: [optText(60), ''], contact: [optText(120), ''] } },
};
function cmpTime(a, b) { return nullsLast(a.time, b.time); }
function nullsLast(a, b) { if (a == null && b == null) return 0; if (a == null) return 1; if (b == null) return -1; return a < b ? -1 : a > b ? 1 : 0; }
function buildEntity(name, body) {
  const e = ENTITIES[name], row = { id: newId(), created_at: nowStamp() };
  for (const [k, spec] of Object.entries(e.f)) row[k] = body[k] === undefined && spec.length > 1 ? spec[1] : spec[0](body[k]);
  if (name === 'goals') row.done_at = row.current >= row.target ? nowStamp() : null;
  return row;
}
function patchEntity(name, row, body) {
  const e = ENTITIES[name], out = {};
  for (const [k, spec] of Object.entries(e.f)) if (k in body) out[k] = spec[0](body[k]);
  out.updated_at = nowStamp();
  if (name === 'goals') { const m = { ...row, ...out }; out.done_at = m.current >= m.target ? (row.done_at || nowStamp()) : null; }
  return out;
}

/* ---------- tarefas ---------- */
const taskOut = t => ({ id: t.id, text: t.text, done: !!t.done, priority: t.priority, due: t.due, project: t.project || '', member_id: t.member_id || null, created_at: t.created_at, done_at: t.done_at });
const sortTasks = list => list.sort((a, b) => (a.done - b.done) || (b.priority - a.priority) || nullsLast(a.due, b.due) || a.created_at.localeCompare(b.created_at));

/* ---------- regras de dia ---------- */
// Um item "existe" num dia se foi criado até esse dia e não foi apagado até ele.
const existsOn = (row, d) => row.created_at.slice(0, 10) <= d && (!row.deleted_at || row.deleted_at.slice(0, 10) > d);
function habitStreaks(dates, d) {
  const set = new Set(dates);
  let cur = 0, k = set.has(d) ? d : addDays(d, -1);
  while (set.has(k)) { cur++; k = addDays(k, -1); }
  let best = 0, run = 0, prev = null;
  for (const x of [...set].sort()) { run = prev && addDays(prev, 1) === x ? run + 1 : 1; best = Math.max(best, run); prev = x; }
  return { streak: cur, best };
}
function habitView(h, dates, d) {
  const set = new Set(dates);
  const week = [6, 5, 4, 3, 2, 1, 0].map(n => { const k = addDays(d, -n); return { date: k, done: set.has(k) }; });
  return { id: h.id, name: h.name, week, ...habitStreaks(dates, d) };
}
function routineForDay(routine, doneIds, d, today) {
  const wd = String(weekday(d)), done = new Set(doneIds);
  return routine
    .filter(r => r.days.includes(wd) && (existsOn(r, d) || (d >= today && !r.deleted_at)))
    .sort((a, b) => a.time.localeCompare(b.time) || a.created_at.localeCompare(b.created_at))
    .map(r => ({ id: r.id, time: r.time, text: r.text, days: r.days, done: done.has(r.id) }));
}
function computeStats(n, today, s, { routine, habits, rlog, hlog, days, focus }) {
  const from = addDays(today, -(n - 1));
  const dayMap = new Map(days.map(r => [r.date, r]));
  const focusMap = new Map();
  for (const f of focus) if (f.kind !== 'break') focusMap.set(f.date, (focusMap.get(f.date) || 0) + f.minutes);
  const out = [];
  for (let d = from; d <= today; d = addDays(d, 1)) {
    const wd = String(weekday(d));
    const rSet = new Set(routine.filter(r => r.days.includes(wd) && existsOn(r, d)).map(r => r.id));
    const hSet = new Set(habits.filter(h => existsOn(h, d)).map(h => h.id));
    const rDone = rlog.filter(l => l.date === d && rSet.has(l.routine_id)).length;
    const hDone = hlog.filter(l => l.date === d && hSet.has(l.habit_id)).length;
    const day = dayMap.get(d) || { water: 0, mood: '' };
    const parts = [[rDone, rSet.size], [hDone, hSet.size], [Math.min(day.water, s.waterGoal), s.waterGoal]].filter(p => p[1] > 0);
    const score = parts.length ? parts.reduce((a, [x, t]) => a + x / t, 0) / parts.length : 0;
    out.push({ date: d, score: Math.round(score * 1000) / 1000, routineDone: rDone, routineTotal: rSet.size, habitsDone: hDone, habitsTotal: hSet.size, water: day.water, mood: day.mood, focus: focusMap.get(d) || 0 });
  }
  const tracked = out.filter(x => x.score > 0);
  const moods = {};
  for (const x of out) if (x.mood) moods[x.mood] = (moods[x.mood] || 0) + 1;
  return {
    from, to: today, days: out,
    summary: {
      avgScore: tracked.length ? tracked.reduce((a, x) => a + x.score, 0) / tracked.length : 0,
      goodDays: out.filter(x => x.score >= 0.8).length,
      focusTotal: out.reduce((a, x) => a + x.focus, 0),
      avgWater: tracked.length ? tracked.reduce((a, x) => a + x.water, 0) / tracked.length : 0,
      topMood: Object.entries(moods).sort((a, b) => b[1] - a[1])[0]?.[0] || '',
    },
  };
}

/* ---------- backup: mesmo formato do painel local ---------- */
// Aceita backups do painel antigo (SQLite) e do novo; descarta colunas desconhecidas e ajusta tipos.
function normalizeBackup(data) {
  if (!data || data.app !== 'painel-rotina' || typeof data.tables !== 'object' || !data.tables) throw bad('Este arquivo não é um backup do Painel de rotina');
  const out = {};
  for (const t of TABLES) {
    const rows = data.tables[t];
    if (rows == null) { out[t] = []; continue; }
    if (!Array.isArray(rows)) throw bad(`Tabela ${t} inválida no backup`);
    out[t] = rows.map(r => {
      if (!r || typeof r !== 'object') throw bad(`Linha inválida em ${t}`);
      const o = {};
      for (const c of COLS[t]) {
        if (!(c in r)) continue;
        const v = r[c];
        if (v !== null && !['string', 'number', 'boolean'].includes(typeof v)) throw bad(`Valor inválido em ${t}.${c}`);
        o[c] = (BOOL_COLS[t] || []).includes(c) ? !!v : v;
      }
      return o;
    }).filter(o => !(t === 'settings' && o.key === 'sample'));
  }
  return out;
}

/* ---------- dados de exemplo ---------- */
// tr traduz os textos de exemplo para o idioma da pessoa (o humor fica sempre na chave em português).
function sampleData(today = dateKey(), tr = s => s) {
  const start = addDays(today, -27), created = start + ' 07:00:00';
  let s = 42; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
  const T = Object.fromEntries(TABLES.map(t => [t, []]));
  const add = (t, o) => { const r = { id: newId(), created_at: created, ...o }; T[t].push(r); return r.id; };
  const R = [['06:30', 'Acordar e beber água', '0123456'], ['06:45', 'Alongamento 10 min', '0123456'], ['07:15', 'Café da manhã', '0123456'],
    ['08:00', 'Bloco de foco: trabalho principal', '12345'], ['12:30', 'Almoço sem tela', '0123456'], ['18:00', 'Treino', '135'],
    ['21:30', 'Leitura 20 páginas', '0123456'], ['22:30', 'Desligar telas e dormir', '0123456']];
  const H = [['Meditar', .6], ['Exercício', .65], ['Ler', .8], ['Sem açúcar', .4]];
  const M = ['Ótimo', 'Bem', 'Bem', 'Ok', 'Cansado'];
  const rows = R.map(([time, text, days]) => ({ i: add('routine', { time, text, days }), days }));
  const hs = H.map(([name, p], position) => ({ i: add('habits', { name, position }), p }));
  for (let k = 27; k >= 0; k--) {
    const d = addDays(today, -k), wd = String(weekday(d)), isToday = k === 0, rate = .55 + rnd() * .4;
    rows.forEach((r, j) => { if (r.days.includes(wd) && (isToday ? j < 3 : rnd() < rate)) T.routine_log.push({ date: d, routine_id: r.i, done_at: d + ' 12:00:00' }); });
    hs.forEach((h, j) => { if (isToday ? j === 2 : rnd() < h.p) T.habit_log.push({ habit_id: h.i, date: d }); });
    T.days.push({ date: d, water: isToday ? 3 : Math.round(4 + rnd() * 5), mood: isToday ? 'Bem' : M[Math.floor(rnd() * M.length)], note: '', updated_at: d + ' 22:00:00' });
    const nf = isToday ? 1 : Math.floor(rnd() * 4);
    for (let f = 0; f < nf; f++) T.focus_sessions.push({ date: d, minutes: 25, kind: 'focus', ended_at: d + ' 10:00:00' });
  }
  const task = (text, priority, due, done, project = '', member_id = null) => add('tasks', { text, priority, due, done, project, member_id, done_at: done ? nowStamp() : null });
  task('Pagar conta de luz', 1, today, false); task('Responder e-mails pendentes', 0, null, true);
  task('Agendar consulta no dentista', 0, addDays(today, 3), false); task('Revisar orçamento do mês', 1, addDays(today, 1), false);
  task('Revisar protótipo da nova tela', 1, today, false, 'Site'); task('Corrigir bug do login', 0, addDays(today, 2), false, 'Site');
  add('events', { date: today, time: '10:00', duration: 30, title: 'Reunião de alinhamento', place: 'Google Meet' });
  add('events', { date: today, time: '16:30', duration: 60, title: 'Dentista', place: 'Clínica Sorriso' });
  add('events', { date: addDays(today, 2), time: '19:00', duration: 120, title: 'Jantar com a família', place: '' });
  add('notes', { title: 'Ideias para o fim de semana', body: 'Trilha no parque\nTestar receita de pão\nOrganizar o armário', pinned: true });
  add('notes', { title: 'Livros para ler', body: 'Hábitos Atômicos\nO Poder do Hábito\nEssencialismo', pinned: false });
  for (let k = 13; k >= -6; k--) {
    const d = addDays(today, -k), wd = weekday(d);
    if ([1, 3, 4].includes(wd)) add('workouts', { date: d, time: '18:00', duration: 60, title: 'Musculação', kind: 'Academia', done: k > 0 && rnd() < .8 });
    if ([2, 6].includes(wd)) add('workouts', { date: d, time: '07:00', duration: 30, title: 'Corrida 5 km', kind: 'Cardio', done: k > 0 && rnd() < .7 });
  }
  const month = today.slice(0, 8);
  add('transactions', { date: month + '05', description: 'Salário', category: 'Renda', amount: 650000, type: 'in' });
  const spend = [['Aluguel', 'Moradia', 180000, '05'], ['Mercado', 'Alimentação', 42350, '07'], ['Academia', 'Saúde', 11990, '08'], ['Internet', 'Moradia', 9990, '10'], ['Restaurante', 'Alimentação', 8740, '12'], ['Combustível', 'Transporte', 23000, '14'], ['Farmácia', 'Saúde', 6420, '18'], ['Cinema', 'Lazer', 5600, '20']];
  for (const [description, category, amount, dd] of spend) { const d = month + dd; if (d <= today) add('transactions', { date: d, description, category, amount, type: 'out' }); }
  add('transactions', { date: today, description: 'Café', category: 'Alimentação', amount: 1250, type: 'out' });
  add('goals', { title: 'Ler 12 livros no ano', current: 9, target: 12, unit: 'livros', deadline: today.slice(0, 4) + '-12-31', area: 'Pessoal', done_at: null });
  add('goals', { title: 'Reserva de emergência', current: 7800, target: 15000, unit: 'R$', deadline: null, area: 'Finanças', done_at: null });
  add('goals', { title: 'Correr 100 km no mês', current: 42, target: 100, unit: 'km', deadline: addDays(today, 20), area: 'Fitness', done_at: null });
  for (const t of ['routine', 'tasks', 'habits', 'events', 'notes', 'workouts', 'transactions', 'goals'])
    for (const r of T[t]) for (const c of ['text', 'name', 'title', 'body', 'description', 'category', 'kind', 'place', 'project', 'unit', 'area']) if (r[c]) r[c] = tr(r[c]);
  for (const r of T.routine_log.concat(T.habit_log, T.days, T.focus_sessions)) { delete r.id; delete r.created_at; }
  return T;
}

const L = { VERSION, MOODS, DEFAULT_SETTINGS, TABLES, COLS, ENTITIES, AppError, bad, notFound, pad, dateKey, nowStamp, parseKey, addDays, weekday, isDateKey, newId,
  text, time, int, date, weekdays, optDate, optTime, optText, bool, num, oneOf, password, email, cleanSettings, settingsFromRows,
  buildEntity, patchEntity, taskOut, sortTasks, existsOn, habitStreaks, habitView, routineForDay, computeStats, normalizeBackup, sampleData };
if (typeof module !== 'undefined' && module.exports) module.exports = L; else root.L = L;
})(typeof window !== 'undefined' ? window : globalThis);
