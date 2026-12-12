'use strict';
/*
 * Converte o banco do painel antigo (data/painel.db, SQLite) num arquivo de backup .json
 * que o painel novo importa em Ajustes > Backup e dados > Importar.
 * Uso: node scripts/exportar-sqlite.js [caminho/do/painel.db] [saida.json]
 * Precisa do Node 22.5+ (módulo node:sqlite). A conta e a senha antigas não são exportadas.
 */
const fs = require('node:fs');
const path = require('node:path');
const L = require('../public/js/logic.js');

let DatabaseSync;
try { ({ DatabaseSync } = require('node:sqlite')); }
catch { console.error('Precisa do Node.js 22.5 ou mais novo para ler o banco antigo.'); process.exit(1); }

const src = path.resolve(process.argv[2] || path.join(__dirname, '..', 'data', 'painel.db'));
const out = path.resolve(process.argv[3] || path.join(path.dirname(src), `backup-para-supabase-${L.dateKey()}.json`));
if (!fs.existsSync(src)) { console.error('Banco não encontrado: ' + src); process.exit(1); }

const db = new DatabaseSync(src, { readOnly: true });
const have = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map(r => r.name));
const tables = {};
for (const t of L.TABLES) tables[t] = have.has(t) ? db.prepare(`SELECT * FROM ${t}`).all().map(r => ({ ...r })) : [];
db.close();

const backup = { app: 'painel-rotina', version: L.VERSION, exported_at: L.nowStamp(), source: 'sqlite', tables };
L.normalizeBackup(backup); // confere se o formato está certo antes de salvar
fs.writeFileSync(out, JSON.stringify(backup, null, 1));
console.log('Backup gerado: ' + out);
for (const t of L.TABLES) if (tables[t].length) console.log(`  ${t}: ${tables[t].length}`);
