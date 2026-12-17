'use strict';
/* Aplicativo instalável: registra o service worker e mostra o convite para instalar. */
(() => {
  const K = 'painel:instalar', bar = document.getElementById('install'), btn = document.getElementById('installBtn'), how = document.getElementById('installHow');
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});

  const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let later = 0, prompt = null;
  try { later = Number(localStorage.getItem(K)) || 0; } catch {}
  const show = () => { if (!installed && Date.now() > later) bar.hidden = false; };
  // "Agora não" some com o convite por 30 dias.
  const dismiss = () => { bar.hidden = true; later = Date.now() + 30 * 864e5; try { localStorage.setItem(K, later); } catch {} };

  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; show(); });
  window.addEventListener('appinstalled', () => { bar.hidden = true; });
  document.getElementById('installNo').onclick = dismiss;
  btn.onclick = async () => {
    if (!prompt) return;
    const p = prompt; prompt = null;
    p.prompt();
    const { outcome } = await p.userChoice;
    if (outcome === 'accepted') bar.hidden = true; else dismiss();
  };
  // O iPhone não tem botão de instalar: só dá para explicar o caminho.
  if (ios) { btn.hidden = true; how.dataset.t = 'Toque em Compartilhar e depois em "Adicionar à Tela de Início".'; how.textContent = I18N.tr(how.dataset.t); show(); }
})();
