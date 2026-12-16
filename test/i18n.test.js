'use strict';
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const I = require('../public/js/i18n.js');
const L = require('../public/js/logic.js');
const { tr, html } = I;
const read = f => fs.readFileSync(path.join(__dirname, '../public', f), 'utf8');
after(() => I.set('pt'));

test('em português nada muda; em inglês traduz e preenche os valores', () => {
  I.set('pt');
  assert.equal(tr('Tarefas'), 'Tarefas');
  assert.equal(tr('{a} de {b}', { a: 1, b: 2 }), '1 de 2');
  I.set('en');
  assert.equal(tr('Tarefas'), 'Tasks');
  assert.equal(tr('Concluir {x}', { x: 'Hoje {a}' }), 'Complete Hoje {a}');
  assert.equal(tr('Tarefa é obrigatório'), 'Task is required');
  assert.equal(tr('Meta de água deve ser um número inteiro entre 1 e 20'), 'Water goal must be a whole number between 1 and 20');
});

test('html traduz só as partes fixas, nunca o que a pessoa escreveu', () => {
  I.set('en');
  const user = 'Hoje', cls = 'x';
  assert.equal(html`<p class="${cls}" title="Importante"><b>Hoje</b> ${user}</p><i>${user}</i><input placeholder="Novo hábito">`,
    '<p class="x" title="Important"><b>Today</b> Hoje</p><i>Hoje</i><input placeholder="New habit">');
  I.set('pt');
  assert.equal(html`<b>Hoje</b>${user}`, '<b>Hoje</b>Hoje');
});

test('todo texto fixo das telas tem tradução', () => {
  const keys = new Set();
  for (const f of ['js/core.js', 'js/views-main.js', 'js/views-life.js', 'js/autocuidado.js']) {
    const s = read(f);
    for (const m of s.matchAll(/(?:\btr\(|toast\(|label: |title: |submit: |placeholder: |\bask\()'((?:[^'\\]|\\.)+)'/g)) keys.add(m[1]);
    for (const m of s.matchAll(/(?:aria-label|placeholder|title)="([^"$]+)"/g)) keys.add(m[1]);
    for (const m of s.matchAll(/<(?:h1|h2|h3|p|span|button|label|small|b)\b[^<>`]*>([^<>`${}]*\p{L}[^<>`${}]*)<\//gu)) keys.add(m[1].trim());
  }
  for (const m of read('index.html').matchAll(/data-t(?:-label|-title)?="([^"]+)"/g)) keys.add(m[1]);
  const ignore = new Set(['SQL Editor', 'Project Settings → API', 'Project URL', 'anon key', '0,00', 'pt-BR', '&nbsp;']);
  const falta = [...keys].filter(k => !ignore.has(k) && !Object.hasOwn(I.EN, k));
  assert.ok(keys.size > 150);
  assert.deepEqual(falta, []);
  // os {campos} da tradução são os mesmos do original
  const vars = s => (s.match(/\{\w+\}/g) || []).sort().join();
  for (const [k, v] of Object.entries(I.EN)) assert.equal(vars(v), vars(k), k);
});

test('idioma é salvo nos ajustes e os exemplos saem no idioma escolhido', () => {
  assert.equal(L.cleanSettings({ lang: 'en' }, L.DEFAULT_SETTINGS).lang, 'en');
  assert.throws(() => L.cleanSettings({ lang: 'fr' }, L.DEFAULT_SETTINGS), /Idioma/);
  I.set('en'); I.missing.clear();
  const d = L.sampleData(undefined, tr);
  assert.ok(d.tasks.some(t => t.text === 'Pay the electricity bill'));
  assert.ok(d.days.every(x => L.MOODS.includes(x.mood))); // humor continua na chave original
  assert.deepEqual([...I.missing], []);
});
