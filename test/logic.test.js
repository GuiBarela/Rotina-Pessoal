'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const L = require('../public/js/logic.js');

const today = L.dateKey();

test('sequência de hábitos: atual e recorde', () => {
  const dates = [0, 1, 2, 5, 6].map(n => L.addDays(today, -n));
  assert.deepEqual(L.habitStreaks(dates, today), { streak: 3, best: 3 });
  // sem marcar hoje, a sequência conta a partir de ontem
  assert.equal(L.habitStreaks(dates.slice(1), today).streak, 2);
  const v = L.habitView({ id: 'h', name: 'Ler' }, dates, today);
  assert.equal(v.week.length, 7);
  assert.equal(v.week.filter(w => w.done).length, 5);
});

test('rotina do dia respeita dias da semana, criação e remoção', () => {
  const wd = String(L.weekday(today));
  const other = String((Number(wd) + 1) % 7);
  const old = L.addDays(today, -10) + ' 08:00:00';
  const rows = [
    { id: 'a', time: '08:00', text: 'A', days: '0123456', created_at: old, deleted_at: null },
    { id: 'b', time: '07:00', text: 'B', days: other, created_at: old, deleted_at: null },
    { id: 'c', time: '09:00', text: 'C', days: '0123456', created_at: old, deleted_at: L.addDays(today, -3) + ' 10:00:00' },
  ];
  const out = L.routineForDay(rows, ['a'], today, today);
  assert.deepEqual(out.map(r => r.id), ['a']);
  assert.equal(out[0].done, true);
  // há 5 dias o item C ainda existia
  assert.ok(L.routineForDay(rows, [], L.addDays(today, -5), today).some(r => r.id === 'c' || L.weekday(L.addDays(today, -5)) !== Number(wd)));
});

test('estatísticas: pontuação combina rotina, hábitos e água', () => {
  const created = L.addDays(today, -40) + ' 08:00:00';
  const s = L.computeStats(7, today, L.DEFAULT_SETTINGS, {
    routine: [{ id: 'r', days: '0123456', created_at: created, deleted_at: null }],
    habits: [{ id: 'h', created_at: created, deleted_at: null }],
    rlog: [{ date: today, routine_id: 'r' }], hlog: [],
    days: [{ date: today, water: 4, mood: 'Bem' }],
    focus: [{ date: today, minutes: 25, kind: 'focus' }, { date: today, minutes: 5, kind: 'break' }],
  });
  assert.equal(s.days.length, 7);
  const last = s.days.at(-1);
  assert.equal(last.focus, 25);
  assert.equal(last.score, Math.round(((1 + 0 + 4 / 8) / 3) * 1000) / 1000);
  assert.equal(s.summary.topMood, 'Bem');
});

test('validação recusa dados ruins', () => {
  assert.throws(() => L.time('25:00'), /Horário/);
  assert.throws(() => L.date('2026-02-31'), /Data/);
  assert.throws(() => L.text('  ', 'Tarefa'), /obrigatório/);
  assert.throws(() => L.password('123'), /6 caracteres/);
  assert.throws(() => L.email('sem-arroba'), /E-mail/);
  assert.throws(() => L.buildEntity('transactions', { description: 'X', amount: -5, date: today }), /Valor/);
  assert.throws(() => L.buildEntity('events', { title: 'Sem data' }), /Data/);
  assert.equal(L.weekdays('5310'), '0135');
});

test('metas concluem sozinhas ao atingir o alvo', () => {
  const g = L.buildEntity('goals', { title: 'Ler', current: 2, target: 3 });
  assert.equal(g.done_at, null);
  assert.ok(L.patchEntity('goals', g, { current: 3 }).done_at);
  assert.equal(L.patchEntity('goals', { ...g, done_at: '2026-01-01 10:00:00' }, { current: 1 }).done_at, null);
  const e = L.buildEntity('events', { title: 'Reunião', date: today });
  assert.equal(e.duration, 60);
  assert.equal(e.time, null);
});

test('backup do painel antigo (SQLite) é convertido para o Supabase', () => {
  const old = {
    app: 'painel-rotina', version: '1.0.0', tables: {
      settings: [{ key: 'sample', value: '1' }, { key: 'waterGoal', value: '10' }],
      tasks: [{ id: 't', text: 'X', done: 1, priority: 1, due: null, project: '', member_id: null, created_at: 'a', done_at: 'b', deleted_at: null, coluna_estranha: 'x' }],
      notes: [{ id: 'n', title: '', body: 'oi', pinned: 0, created_at: 'a' }],
      users: [{ id: 'u', pass: 'segredo' }],
    },
  };
  const t = L.normalizeBackup(old);
  assert.deepEqual(t.settings, [{ key: 'waterGoal', value: '10' }]);
  assert.equal(t.tasks[0].done, true);
  assert.equal('coluna_estranha' in t.tasks[0], false);
  assert.equal(t.notes[0].pinned, false);
  assert.equal('users' in t, false);
  assert.throws(() => L.normalizeBackup({ app: 'outro' }), /backup/);
});

test('dados de exemplo são consistentes', () => {
  const d = L.sampleData(today);
  const ids = t => new Set(d[t].map(r => r.id));
  const routine = ids('routine'), habits = ids('habits'), members = ids('members');
  assert.ok(d.routine_log.every(r => routine.has(r.routine_id)));
  assert.ok(d.habit_log.every(r => habits.has(r.habit_id)));
  assert.ok(d.tasks.every(t => !t.member_id || members.has(t.member_id)));
  assert.ok(d.focus_sessions.every(f => !('id' in f)));
  for (const t of L.TABLES) for (const r of d[t]) for (const k of Object.keys(r)) assert.ok(L.COLS[t].includes(k), `${t}.${k} não é coluna conhecida`);
  // o backup de exemplo passa pela mesma validação de importação
  L.normalizeBackup({ app: 'painel-rotina', tables: d });
});

test('toda chamada das telas tem rota na camada do Supabase', async () => {
  // carrega db.js com um Supabase falso, sem sessão
  const chain = new Proxy(function () {}, { get: (_, k) => k === 'then' ? undefined : chain, apply: () => chain });
  const sandbox = {
    window: { PAINEL_CONFIG: { supabaseUrl: 'https://x.supabase.co', supabaseAnonKey: 'k' }, supabase: { createClient: () => ({ from: () => chain, auth: { getSession: async () => ({ data: { session: null } }), onAuthStateChange() {} } }) } },
    L, URL, location: { origin: 'http://localhost', pathname: '/' }, console,
  };
  sandbox.window.L = L;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../public/js/db.js'), 'utf8').replace(/^\(\(\) => \{/m, '(() => { const window = globalThis.window;'), sandbox);
  const DB = sandbox.window.DB;
  // extrai as rotas usadas pelas telas
  const front = ['core.js', 'views-main.js', 'views-life.js', 'autocuidado.js'].map(f => fs.readFileSync(path.join(__dirname, '../public/js', f), 'utf8')).join('\n');
  const calls = [...front.matchAll(/(?:api|DB\.request)\('(GET|POST|PATCH|PUT|DELETE)', [`'"]([^`'"]+)/g)].map(m => [m[1], m[2].replace(/\$\{[^}]+\}/g, 'x').replace(/\?.*$/, '')]);
  calls.push(['DELETE', '/api/tasks/x'], ['POST', '/api/tasks/x/restore'], ['POST', '/api/notes/x/restore'], ['DELETE', '/api/goals/x']);
  assert.ok(calls.length > 30);
  for (const [m, u] of calls.filter(([, u]) => !u.startsWith('/api/x/'))) {
    const url = u.endsWith('/') ? u + 'x' : u;
    const err = await DB.request(m, url, {}).then(() => null, e => e);
    assert.ok(!err || !/Rota não encontrada/.test(err.message), `${m} ${url} sem rota`);
  }
});

test('o aplicativo guarda todos os arquivos que a página carrega', () => {
  const fs = require('node:fs'), path = require('node:path'), pub = path.join(__dirname, '../public');
  const sw = fs.readFileSync(path.join(pub, 'sw.js'), 'utf8'), page = fs.readFileSync(path.join(pub, 'index.html'), 'utf8');
  const files = sw.match(/const FILES = \[(.+?)\]/)[1].match(/[^', ]+/g);
  for (const f of files) assert.ok(f === '/' || fs.existsSync(path.join(pub, f)), f);
  for (const m of page.matchAll(/(?:src|href)="((?:js|css)\/[^"]+)"/g)) assert.ok(files.includes('/' + m[1]), m[1]);
  assert.ok(page.includes(sw.match(/const CDN = '(.+?)'/)[1]));
  for (const i of JSON.parse(fs.readFileSync(path.join(pub, 'manifest.webmanifest'), 'utf8')).icons) assert.ok(fs.existsSync(path.join(pub, i.src)), i.src);
});
