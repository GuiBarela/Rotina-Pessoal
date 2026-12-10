'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'painel-test-'));
process.env.DATA_DIR = dir;
process.env.SEED = '0';
process.env.QUIET = '1';
const { start, dateKey, addDays } = require('../server.js');

let server, base, cookie = '';
const today = dateKey();
async function call(method, url, body, headers = {}) {
  headers = { cookie, ...headers };
  const r = await fetch(base + url, { method, headers: body !== undefined ? { 'Content-Type': 'application/json', ...headers } : headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json().catch(() => null) };
}

before(async () => {
  server = start({ port: 0 });
  await new Promise(r => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
  const r = await fetch(base + '/api/auth/setup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Teste', password: 'segredo' }) });
  cookie = r.headers.get('set-cookie').split(';')[0];
});

test('login: rotas protegidas, senha errada e sessão', async () => {
  assert.equal((await call('GET', '/api/tasks', undefined, { cookie: '' })).status, 401);
  assert.equal((await call('POST', '/api/auth/setup', { name: 'X', password: '12345' })).status, 409);
  assert.equal((await call('POST', '/api/auth/login', { password: 'errada' }, { cookie: '' })).status, 401);
  const ok = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: 'segredo' }) });
  assert.equal(ok.status, 200);
  const c2 = ok.headers.get('set-cookie').split(';')[0];
  assert.equal((await call('GET', '/api/auth/status', undefined, { cookie: c2 })).body.user.name, 'Teste');
  await call('POST', '/api/auth/logout', {}, { cookie: c2 });
  assert.equal((await call('GET', '/api/tasks', undefined, { cookie: c2 })).status, 401);
});
after(() => { server.stop(); fs.rmSync(dir, { recursive: true, force: true }); });

test('saúde e página inicial', async () => {
  assert.equal((await call('GET', '/api/health')).body.ok, true);
  const r = await fetch(base + '/');
  assert.equal(r.status, 200);
  assert.match(await r.text(), /<title>Painel<\/title>/);
  assert.equal((await fetch(base + '/../server.js')).status, 404);
});

test('rotina: criar, marcar, editar, apagar, restaurar', async () => {
  const r = (await call('POST', '/api/routine', { time: '07:00', text: 'Correr', days: '0123456' })).body;
  assert.equal(r.text, 'Correr');
  await call('PUT', `/api/routine/${r.id}/done/${today}`, { done: true });
  let day = (await call('GET', '/api/day/' + today)).body;
  assert.equal(day.routine.find(x => x.id === r.id).done, true);
  assert.equal((await call('PATCH', '/api/routine/' + r.id, { text: 'Correr 5 km' })).body.text, 'Correr 5 km');
  await call('DELETE', '/api/routine/' + r.id);
  day = (await call('GET', '/api/day/' + today)).body;
  assert.equal(day.routine.some(x => x.id === r.id), false);
  await call('POST', `/api/routine/${r.id}/restore`, {});
  day = (await call('GET', '/api/day/' + today)).body;
  assert.equal(day.routine.some(x => x.id === r.id), true);
});

test('validação recusa dados ruins', async () => {
  assert.equal((await call('POST', '/api/routine', { time: '25:00', text: 'x' })).status, 400);
  assert.equal((await call('POST', '/api/tasks', { text: '   ' })).status, 400);
  assert.equal((await call('GET', '/api/day/2026-02-31')).status, 400);
  assert.equal((await call('PATCH', '/api/day/' + today, { mood: 'Raiva' })).status, 400);
  assert.equal((await call('PATCH', '/api/routine/nao-existe', { text: 'a' })).status, 404);
});

test('proteções: JSON obrigatório e host local', async () => {
  const r = await fetch(base + '/api/tasks', { method: 'POST', headers: { 'Content-Type': 'text/plain', cookie }, body: 'text=oi' });
  assert.equal(r.status, 415);
  const http = require('node:http');
  const status = await new Promise(res => http.get({ host: '127.0.0.1', port: server.address().port, path: '/api/health', headers: { Host: 'evil.example' } }, x => res(x.statusCode)));
  assert.equal(status, 403);
});

test('tarefas: concluir e limpar feitas com desfazer', async () => {
  const t = (await call('POST', '/api/tasks', { text: 'Comprar pão', priority: true, due: today })).body;
  assert.equal(t.priority, 1);
  assert.equal((await call('PATCH', '/api/tasks/' + t.id, { done: true })).body.done, true);
  const { ids } = (await call('POST', '/api/tasks/clear-done', {})).body;
  assert.deepEqual(ids, [t.id]);
  assert.equal((await call('GET', '/api/day/' + today)).body.tasks.length, 0);
  await call('POST', '/api/tasks/restore', { ids });
  assert.equal((await call('GET', '/api/day/' + today)).body.tasks.length, 1);
});

test('hábitos: sequência atual e recorde', async () => {
  const h = (await call('POST', '/api/habits', { name: 'Meditar' })).body;
  for (const n of [0, 1, 2, 5, 6]) await call('PUT', `/api/habits/${h.id}/done/${addDays(today, -n)}`, { done: true });
  const r = (await call('PUT', `/api/habits/${h.id}/done/${today}`, { done: true })).body;
  assert.equal(r.streak, 3);
  assert.equal(r.best, 3);
  assert.equal(r.week.filter(w => w.done).length, 5);
});

test('dia, foco e estatísticas', async () => {
  await call('PATCH', '/api/day/' + today, { water: 6, mood: 'Bem', note: 'Dia bom' });
  await call('POST', '/api/focus', { date: today, minutes: 25, kind: 'focus' });
  await call('POST', '/api/focus', { date: today, minutes: 5, kind: 'break' });
  const day = (await call('GET', '/api/day/' + today)).body;
  assert.deepEqual(day.day, { water: 6, mood: 'Bem', note: 'Dia bom' });
  assert.equal(day.focus.minutes, 25);
  const s = (await call('GET', '/api/stats?days=7')).body;
  assert.equal(s.days.length, 7);
  assert.equal(s.days.at(-1).water, 6);
  assert.ok(s.days.at(-1).score > 0);
});

test('exportar e importar devolvem os mesmos dados', async () => {
  const exp = (await call('GET', '/api/export')).body;
  await call('POST', '/api/reset', { sample: false });
  assert.equal((await call('GET', '/api/day/' + today)).body.habits.length, 0);
  assert.equal((await call('POST', '/api/import', exp)).status, 200);
  const again = (await call('GET', '/api/export')).body;
  assert.deepEqual(again.tables, exp.tables);
  assert.equal((await call('POST', '/api/import', { app: 'outro' })).status, 400);
  assert.ok(fs.readdirSync(path.join(dir, 'backups')).some(f => f.startsWith('painel-antes-de-importar')));
});

test('cadastros: agenda, metas, finanças, equipe e visão Hoje', async () => {
  const ev = (await call('POST', '/api/events', { title: 'Reunião', date: today, time: '10:00' })).body;
  assert.equal(ev.duration, 60);
  assert.equal((await call('POST', '/api/events', { title: 'Sem data' })).status, 400);
  const g = (await call('POST', '/api/goals', { title: 'Ler', current: 2, target: 3 })).body;
  assert.equal(g.done_at, null);
  assert.ok((await call('PATCH', '/api/goals/' + g.id, { current: 3 })).body.done_at);
  await call('POST', '/api/transactions', { description: 'Café', amount: 1250, date: today });
  assert.equal((await call('POST', '/api/transactions', { description: 'X', amount: -5, date: today })).status, 400);
  const m = (await call('POST', '/api/members', { name: 'Ana' })).body;
  const t = (await call('POST', '/api/tasks', { text: 'Delegada', due: today, member_id: m.id, project: 'Site' })).body;
  assert.equal(t.member_id, m.id);
  assert.equal((await call('POST', '/api/tasks', { text: 'Y', member_id: 'nao-existe' })).status, 400);
  await call('POST', '/api/workouts', { title: 'Academia', date: today, time: '14:00', duration: 30 });
  const o = (await call('GET', '/api/overview')).body;
  assert.equal(o.name, 'Teste');
  assert.ok(o.events.some(e => e.id === ev.id));
  assert.ok(o.tasks.some(x => x.id === t.id));
  assert.equal(o.workouts[0].title, 'Academia');
  assert.ok(o.spending.total >= 1250);
  await call('DELETE', '/api/events/' + ev.id);
  assert.equal((await call('GET', `/api/events?from=${today}&to=${today}`)).body.length, 0);
  await call('POST', `/api/events/${ev.id}/restore`, {});
  assert.equal((await call('GET', `/api/events?from=${today}&to=${today}`)).body.length, 1);
});
