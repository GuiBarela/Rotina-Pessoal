'use strict';
/* Testa a camada js/db.js de ponta a ponta contra o Supabase falso (em memória). */
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const L = require('../public/js/logic.js');
const Fake = require('./fake-supabase.js');

const today = L.dateKey();
let DB, fake;
const call = (m, u, b) => DB.request(m, u, b);
const fails = async (p, re) => { const e = await p.then(() => null, x => x); assert.ok(e, 'deveria falhar'); if (re) assert.match(e.message, re); return e; };

before(() => {
  fake = Fake.create();
  const window = { PAINEL_CONFIG: { supabaseUrl: 'https://x.supabase.co', supabaseAnonKey: 'k' }, supabase: fake, L };
  const ctx = vm.createContext({ window, L, URL, location: { origin: 'http://localhost', pathname: '/' }, console });
  vm.runInContext(`(function(window){${fs.readFileSync(path.join(__dirname, '../public/js/db.js'), 'utf8')}})(window)`, ctx);
  DB = window.DB;
});

test('conta: criar, sair, entrar, senha errada', async () => {
  assert.equal((await call('GET', '/api/auth/status')).user, null);
  await fails(call('GET', '/api/tasks'), /Entre na sua conta/);
  await fails(call('POST', '/api/auth/setup', { name: 'Gui', email: 'gui@exemplo.com', password: '123' }), /6 caracteres/);
  const r = await call('POST', '/api/auth/setup', { name: 'Gui', email: 'gui@exemplo.com', password: 'segredo1' });
  assert.equal(r.user.name, 'Gui');
  await call('POST', '/api/auth/logout', {});
  await fails(call('POST', '/api/auth/login', { email: 'gui@exemplo.com', password: 'errada' }), /incorretos/);
  const ok = await call('POST', '/api/auth/login', { email: 'GUI@exemplo.com', password: 'segredo1' });
  assert.equal(ok.user.name, 'Gui');
  await fails(call('PATCH', '/api/auth/account', { name: 'Gui', currentPassword: 'x', newPassword: 'novasenha' }), /Senha atual/);
});

test('rotina: criar, marcar, editar, apagar e desfazer', async () => {
  const r = await call('POST', '/api/routine', { time: '07:00', text: 'Correr', days: '0123456' });
  await call('PUT', `/api/routine/${r.id}/done/${today}`, { done: true });
  await call('PUT', `/api/routine/${r.id}/done/${today}`, { done: true }); // repetir não duplica
  let day = await call('GET', '/api/day/' + today);
  assert.equal(day.routine.find(x => x.id === r.id).done, true);
  assert.equal((await call('PATCH', '/api/routine/' + r.id, { text: 'Correr 5 km' })).text, 'Correr 5 km');
  await call('DELETE', '/api/routine/' + r.id);
  day = await call('GET', '/api/day/' + today);
  assert.equal(day.routine.some(x => x.id === r.id), false);
  await call('POST', `/api/routine/${r.id}/restore`, {});
  day = await call('GET', '/api/day/' + today);
  assert.equal(day.routine.some(x => x.id === r.id), true);
  await fails(call('POST', '/api/routine', { time: '25:00', text: 'x' }), /Horário/);
});

test('tarefas, equipe e desfazer remoção', async () => {
  const m = await call('POST', '/api/members', { name: 'Ana' });
  const t = await call('POST', '/api/tasks', { text: 'Delegada', due: today, member_id: m.id, project: 'Site', priority: true });
  assert.equal(t.member_id, m.id);
  await fails(call('POST', '/api/tasks', { text: 'Y', member_id: 'nao-existe' }), /Responsável/);
  assert.equal((await call('PATCH', '/api/tasks/' + t.id, { done: true })).done, true);
  assert.equal((await call('GET', '/api/tasks')).find(x => x.id === t.id).done, true);
  await call('DELETE', '/api/tasks/' + t.id);
  assert.equal((await call('GET', '/api/tasks')).some(x => x.id === t.id), false);
  await call('POST', `/api/tasks/${t.id}/restore`, {});
  assert.equal((await call('GET', '/api/tasks')).some(x => x.id === t.id), true);
  const { ids } = await call('POST', '/api/tasks/clear-done', {});
  assert.deepEqual(ids, [t.id]);
  await call('POST', '/api/tasks/restore', { ids });
});

test('hábitos: marcar dias e sequência', async () => {
  const h = await call('POST', '/api/habits', { name: 'Meditar', date: today });
  for (const n of [1, 2, 5]) await call('PUT', `/api/habits/${h.id}/done/${L.addDays(today, -n)}`, { done: true, view: today });
  const r = await call('PUT', `/api/habits/${h.id}/done/${today}`, { done: true, view: today });
  assert.equal(r.streak, 3);
  const off = await call('PUT', `/api/habits/${h.id}/done/${today}`, { done: false, view: today });
  assert.equal(off.streak, 2);
  const day = await call('GET', '/api/day/' + today);
  assert.equal(day.habits.find(x => x.id === h.id).week.filter(w => w.done).length, 3);
});

test('dia, foco, estatísticas e tela Hoje', async () => {
  await call('PATCH', '/api/day/' + today, { water: 6, mood: 'Bem' });
  await call('PATCH', '/api/day/' + today, { note: 'Dia bom' });
  await fails(call('PATCH', '/api/day/' + today, { mood: 'Raiva' }), /Humor/);
  const f = await call('POST', '/api/focus', { date: today, minutes: 25, kind: 'focus' });
  await call('POST', '/api/focus', { date: today, minutes: 5, kind: 'break' });
  assert.equal(f.minutes, 25);
  const day = await call('GET', '/api/day/' + today);
  assert.deepEqual({ ...day.day }, { water: 6, mood: 'Bem', note: 'Dia bom' });
  assert.equal(day.focus.minutes, 25);
  const s = await call('GET', '/api/stats?days=7');
  assert.equal(s.days.at(-1).water, 6);
  assert.ok(s.days.at(-1).score > 0);
  await call('POST', '/api/events', { title: 'Reunião', date: today, time: '10:00' });
  await call('POST', '/api/workouts', { title: 'Academia', date: today, time: '14:00', duration: 30 });
  await call('POST', '/api/transactions', { description: 'Café', amount: 1250, date: today });
  await call('POST', '/api/goals', { title: 'Ler', current: 1, target: 5 });
  const o = await call('GET', '/api/overview?date=' + today);
  assert.equal(o.name, 'Gui');
  assert.equal(o.events[0].title, 'Reunião');
  assert.equal(o.workouts[0].title, 'Academia');
  assert.equal(o.spending.total, 1250);
  assert.equal(o.goals[0].title, 'Ler');
  assert.ok(o.tasks.some(t => t.text === 'Delegada') === false); // concluída não aparece
});

test('cadastros simples: editar, filtrar por data, apagar e desfazer', async () => {
  const n = await call('POST', '/api/notes', { title: 'Ideia', body: 'texto' });
  assert.equal(n.pinned, false);
  assert.equal((await call('PATCH', '/api/notes/' + n.id, { pinned: true })).pinned, true);
  const g = (await call('GET', '/api/goals'))[0];
  assert.ok((await call('PATCH', '/api/goals/' + g.id, { current: 5 })).done_at);
  assert.equal((await call('GET', `/api/events?from=${L.addDays(today, 1)}&to=${L.addDays(today, 7)}`)).length, 0);
  const ev = (await call('GET', `/api/events?from=${today}&to=${today}`))[0];
  await call('DELETE', '/api/events/' + ev.id);
  assert.equal((await call('GET', `/api/events?from=${today}&to=${today}`)).length, 0);
  await call('POST', `/api/events/${ev.id}/restore`, {});
  assert.equal((await call('GET', `/api/events?from=${today}&to=${today}`)).length, 1);
  await fails(call('POST', '/api/transactions', { description: 'X', amount: 0, date: today }), /Valor/);
});

test('ajustes salvam e validam', async () => {
  const s = await call('PATCH', '/api/settings', { waterGoal: 10, focusMin: 30 });
  assert.equal(s.waterGoal, 10);
  assert.equal((await call('GET', '/api/settings')).focusMin, 30);
  await fails(call('PATCH', '/api/settings', { waterGoal: 99 }), /Meta de água/);
});

test('exportar e importar devolvem os mesmos dados; backup do SQLite importa', async () => {
  const exp = await call('GET', '/api/export');
  assert.ok(exp.tables.routine.length >= 1);
  assert.ok(exp.tables.tasks.every(t => !('user_id' in t)));
  await call('POST', '/api/reset', { sample: false });
  assert.equal((await call('GET', '/api/tasks')).length, 0);
  assert.equal((await call('GET', '/api/settings')).waterGoal, 10); // ajustes ficam ao zerar
  await call('POST', '/api/import', exp);
  const again = await call('GET', '/api/export');
  for (const t of L.TABLES) assert.equal(again.tables[t].length, exp.tables[t].length, t);
  // backup do painel antigo (com 0/1 no lugar de true/false)
  const old = { app: 'painel-rotina', version: '1.0.0', tables: { tasks: [{ id: 'velha', text: 'Do SQLite', done: 1, priority: 0, due: null, project: '', member_id: null, created_at: today + ' 08:00:00', done_at: today + ' 09:00:00', deleted_at: null }], users: [{ id: 'u' }] } };
  await call('POST', '/api/import', old);
  const ts = await call('GET', '/api/tasks');
  assert.equal(ts.length, 1);
  assert.equal(ts[0].done, true);
  await fails(call('POST', '/api/import', { app: 'outro' }), /backup/);
});

test('exemplos carregam e outro usuário não vê seus dados', async () => {
  await call('POST', '/api/reset', { sample: true });
  assert.ok((await call('GET', '/api/day/' + today)).routine.length > 0);
  await call('POST', '/api/auth/logout', {});
  await call('POST', '/api/auth/setup', { name: 'Outra', email: 'outra@exemplo.com', password: 'segredo2' });
  assert.equal((await call('GET', '/api/tasks')).length, 0);
  assert.equal((await call('GET', '/api/day/' + today)).routine.length, 0);
  assert.equal((await call('GET', '/api/overview')).name, 'Outra');
});

test('o arquivo convertido do painel antigo é aceito', () => {
  const dir = path.join(__dirname, '..', 'data');
  const f = fs.existsSync(dir) && fs.readdirSync(dir).find(x => x.startsWith('backup-para-supabase'));
  if (!f) return; // só existe no computador onde o painel antigo rodou
  const t = L.normalizeBackup(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
  assert.ok(t.routine.length > 0);
});
