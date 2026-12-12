'use strict';
/*
 * Painel de rotina — servidor local opcional.
 * Os dados e o login agora ficam no Supabase; este arquivo só entrega a pasta public/
 * para você abrir o painel em http://localhost:3210 sem precisar hospedar em lugar nenhum.
 * Sem dependências: só módulos do Node.
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');

const PUBLIC_DIR = path.join(__dirname, 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);
const HEADERS = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY' };

function createServer({ host }) {
  const strictHost = LOOPBACK.has(host);
  return http.createServer((req, res) => {
    // Protege contra DNS rebinding quando o servidor aceita só este computador.
    const hostName = (req.headers.host || '').replace(/:\d+$/, '').toLowerCase();
    if (strictHost && !LOOPBACK.has(hostName)) { res.writeHead(403); return res.end('Host não permitido'); }
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
    let p;
    try { p = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); } catch { res.writeHead(400); return res.end(); }
    if (p === '/') p = '/index.html';
    // Só para testes: PAINEL_FAKE=1 troca o Supabase de verdade por um falso, em memória.
    if (process.env.PAINEL_FAKE === '1' && p === '/js/config.js') {
      res.writeHead(200, { 'Content-Type': MIME['.js'], 'Cache-Control': 'no-store', ...HEADERS });
      return res.end(fs.readFileSync(path.join(__dirname, 'test', 'fake-supabase.js'), 'utf8') + "\nwindow.supabase = FakeSupabase.create();\nwindow.PAINEL_CONFIG = { supabaseUrl: 'https://teste.supabase.co', supabaseAnonKey: 'teste' };\n");
    }
    const file = path.normalize(path.join(PUBLIC_DIR, p));
    if (!file.startsWith(PUBLIC_DIR + path.sep)) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (err, buf) => {
      if (err) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', ...HEADERS }); return res.end('Não encontrado'); }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache', ...HEADERS });
      res.end(req.method === 'HEAD' ? undefined : buf);
    });
  });
}

function start({ port = Number(process.env.PORT) || 3210, host = process.env.HOST || '127.0.0.1', open = false } = {}) {
  const server = createServer({ host });
  server.on('error', e => {
    if (e.code === 'EADDRINUSE') console.error(`A porta ${port} já está em uso. Feche o outro processo ou use outra porta.`);
    else console.error(e);
    process.exit(1);
  });
  server.listen(port, host, () => {
    const url = `http://${LOOPBACK.has(host) || host === '0.0.0.0' ? 'localhost' : host}:${server.address().port}`;
    if (process.env.QUIET !== '1') console.log(`\n  Painel de rotina em ${url}\n  Dados e login: no seu projeto do Supabase\n  Para parar: Ctrl+C\n`);
    if (open) {
      const cmd = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
      execFile(cmd[0], cmd[1], () => {});
    }
  });
  server.stop = () => server.close();
  return server;
}

module.exports = { start };

if (require.main === module) {
  const server = start({ open: process.argv.includes('--open') });
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { server.stop(); process.exit(0); });
}
