'use strict';
/*
 * Faz o painel abrir como aplicativo, mesmo com internet ruim.
 * Guarda só os arquivos do site (telas, estilo, ícones). Os dados da pessoa vêm do
 * Supabase e nunca passam por este cache.
 */
const CACHE = 'painel-v1';
const CDN = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.min.js';
const FILES = ['/', '/css/style.css', '/js/config.js', '/js/i18n.js', '/js/logic.js', '/js/db.js', '/js/core.js', '/js/views-main.js', '/js/views-life.js', '/js/autocuidado.js', '/js/app.js', '/manifest.webmanifest', '/icon.svg', '/icons/icon-192.png'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })));
    await c.add(new Request(CDN, { mode: 'cors' }));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', e => {
  const { request: r } = e, u = new URL(r.url);
  if (r.method !== 'GET') return;
  // A biblioteca tem versão fixa no endereço: pode vir direto do cache.
  if (r.url === CDN) return e.respondWith(caches.match(CDN).then(m => m || fetch(r)));
  const key = r.mode === 'navigate' ? '/' : u.pathname;
  if (u.origin !== location.origin || !FILES.includes(key)) return;
  // Internet primeiro, para a versão nova aparecer logo; o cache só entra se a internet falhar.
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try {
      const res = await fetch(r);
      if (res.ok && !res.redirected) e.waitUntil(c.put(key, res.clone()));
      return res;
    } catch (err) {
      const m = await c.match(key);
      if (m) return m;
      throw err;
    }
  })());
});
