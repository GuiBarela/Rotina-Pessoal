'use strict';
/* Núcleo: utilidades, API, login, menu, formulários, avisos e o timer de foco. */
window.P = (() => {
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const dkey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (k, n) => { const d = parseKey(k); d.setDate(d.getDate() + n); return dkey(d); };
const ddmm = k => { const [, m, d] = k.split('-'); return `${d}/${m}`; };
const fmtDay = (k, o = { weekday: 'long', day: 'numeric', month: 'long' }) => { const s = parseKey(k).toLocaleDateString('pt-BR', o).replace(/\./g, ''); return s.charAt(0).toUpperCase() + s.slice(1); };
const relDay = k => { const t = dkey(); return k === t ? 'Hoje' : k === addDays(t, -1) ? 'Ontem' : k === addDays(t, 1) ? 'Amanhã' : fmtDay(k, { weekday: 'short', day: 'numeric', month: 'short' }); };
const brl = c => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const parseMoney = s => { let t = String(s ?? '').replace(/[^\d,.-]/g, ''); if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.'); const n = Math.round(parseFloat(t) * 100); return Number.isFinite(n) ? n : NaN; };
const num = n => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const mins = m => m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ' ' + pad(m % 60) : ''}` : `${m} min`;
const ICON = {
  chk: '<svg viewBox="0 0 16 16"><path d="M3 8.5l3.2 3L13 4.5"/></svg>',
  edit: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4"/></svg>',
  del: '<svg viewBox="0 0 24 24"><path d="M5 7h14M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  arrow: '<svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  left: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  right: '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
  pin: '<svg viewBox="0 0 24 24"><path d="M12 17v5M8 3h8l-1 6 3 4H6l3-4z"/></svg>',
};
const chk = (on, label) => `<button class="chk ${on ? 'on' : ''}" data-a="toggle" aria-pressed="${!!on}" aria-label="${esc(label)}">${ICON.chk}</button>`;
const acts = () => `<span class="acts"><button class="ic" data-a="edit" aria-label="Editar">${ICON.edit}</button><button class="ic del" data-a="del" aria-label="Remover">${ICON.del}</button></span>`;
const more = (href, label = 'Ver tudo') => `<a class="more" href="#${href}">${label} ${ICON.arrow}</a>`;
const stagger = el => $$('.card,.wday', el).forEach((c, i) => c.style.setProperty('--i', i));
const avatarColor = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return `hsl(${h} 45% 48%)`; };
const initials = s => String(s).trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase();

/* ---------------- API ---------------- */
const P = { settings: { waterGoal: 8, cupMl: 250, focusMin: 25, longFocusMin: 50, breakMin: 5 }, user: null, views: {} };
let retryT = 0;
async function api(method, url, body) {
  // Os dados vêm do Supabase pela camada js/db.js, que atende as mesmas rotas de antes.
  try {
    const r = await DB.request(method, url, body === undefined ? undefined : JSON.parse(JSON.stringify(body)));
    $('#offline').hidden = true;
    return r;
  } catch (e) {
    if (e.offline) { $('#offline').hidden = false; clearTimeout(retryT); retryT = setTimeout(() => P.user && render(), 5000); }
    if (e.status === 401 && !url.startsWith('/api/auth/')) { P.user = null; showAuth(); }
    throw e;
  }
}
// Muda a tela na hora; se o servidor recusar, avisa e redesenha a tela com o estado real.
async function act(req, onOk) {
  try { const r = await req(); onOk && onOk(r); return r; }
  catch (e) { toast(e.message); if (P.user) render(); }
}
// Remove com "Desfazer"
function removeWithUndo(entity, id, label, after) {
  return act(() => api('DELETE', `/api/${entity}/${id}`), () => { after && after(); toast(label, () => act(() => api('POST', `/api/${entity}/${id}/restore`), render)); });
}

/* ---------------- avisos ---------------- */
let undoFn = null, toastT = 0;
function toast(msg, fn) {
  $('#toastTx').textContent = msg; undoFn = fn || null; $('#undo').hidden = !fn;
  $('#toast').classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => $('#toast').classList.remove('show'), fn ? 6000 : 3500);
}
$('#undo').onclick = () => { const f = undoFn; undoFn = null; $('#toast').classList.remove('show'); f && f(); };

/* ---------------- formulário em janela ---------------- */
function fieldHtml(f) {
  const id = 'f_' + f.name, v = f.value ?? '';
  const common = `id="${id}" name="${f.name}" ${f.required ? 'required' : ''} ${f.placeholder ? `placeholder="${esc(f.placeholder)}"` : ''}`;
  let input;
  if (f.type === 'textarea') input = `<textarea ${common} maxlength="${f.max || 50000}">${esc(v)}</textarea>`;
  else if (f.type === 'select') input = `<select ${common}>${f.options.map(([ov, ol]) => `<option value="${esc(ov)}" ${String(ov) === String(v) ? 'selected' : ''}>${esc(ol)}</option>`).join('')}</select>`;
  else if (f.type === 'checkbox') return `<div class="fld ${f.half ? 'half' : ''}"><label class="check"><input type="checkbox" ${common} ${v ? 'checked' : ''}> ${esc(f.label)}</label></div>`;
  else {
    const type = f.type === 'money' ? 'text' : f.type || 'text';
    const extra = f.type === 'money' ? 'inputmode="decimal"' : f.type === 'number' ? `inputmode="decimal" step="${f.step ?? 'any'}" ${f.min != null ? `min="${f.min}"` : ''} ${f.max != null ? `max="${f.max}"` : ''}` : f.max ? `maxlength="${f.max}"` : '';
    const list = f.list ? `<datalist id="${id}_l">${f.list.map(o => `<option value="${esc(o)}">`).join('')}</datalist>` : '';
    input = `<input type="${type}" ${common} ${extra} ${f.list ? `list="${id}_l"` : ''} value="${esc(v)}">${list}`;
  }
  return `<label class="fld ${f.half ? 'half' : ''}" for="${id}">${esc(f.label)}${input}</label>`;
}
function form({ title, fields, submit = 'Salvar', onSubmit, danger }) {
  const dlg = $('#formDlg');
  dlg.innerHTML = `<form method="dialog" class="mform" novalidate>
    <div class="mhead"><h2>${esc(title)}</h2><button class="ic" value="cancel" formnovalidate aria-label="Fechar">${ICON.x}</button></div>
    <div class="mgrid">${fields.map(fieldHtml).join('')}</div>
    <p class="merr" hidden></p>
    <div class="mfoot">${danger ? `<button type="button" class="btn danger" data-danger>${esc(danger.label)}</button>` : ''}<span></span>
      <button class="btn" value="cancel" formnovalidate>Cancelar</button><button class="btn pri" value="ok">${esc(submit)}</button></div>
  </form>`;
  const f = $('form', dlg), err = $('.merr', dlg);
  f.addEventListener('submit', async e => {
    if (e.submitter?.value !== 'ok') return;
    e.preventDefault();
    if (!f.checkValidity()) { f.reportValidity(); return; }
    const data = {};
    for (const fd of fields) {
      const el = f.elements[fd.name];
      data[fd.name] = fd.type === 'checkbox' ? el.checked : fd.type === 'number' ? (el.value === '' ? null : Number(el.value)) : fd.type === 'money' ? parseMoney(el.value) : el.value;
      if (fd.type === 'money' && !(data[fd.name] > 0)) { err.textContent = `${fd.label}: digite um valor maior que zero`; err.hidden = false; return; }
    }
    e.submitter.disabled = true;
    try { await onSubmit(data); dlg.close(); }
    catch (x) { err.textContent = x.message; err.hidden = false; f.classList.remove('shake'); void f.offsetWidth; f.classList.add('shake'); }
    finally { e.submitter.disabled = false; }
  });
  if (danger) $('[data-danger]', dlg).onclick = async () => { dlg.close(); await danger.onClick(); };
  dlg.showModal();
  setTimeout(() => $('input:not([type=checkbox]),textarea,select', f)?.focus(), 30);
}
function ask(title, text, okLabel = 'Confirmar') {
  return new Promise(res => {
    const dlg = $('#formDlg');
    dlg.innerHTML = `<form method="dialog" class="mform"><div class="mhead"><h2>${esc(title)}</h2></div><p>${esc(text)}</p>
      <div class="mfoot"><span></span><button class="btn" value="no">Cancelar</button><button class="btn pri" value="yes">${esc(okLabel)}</button></div></form>`;
    dlg.onclose = () => { dlg.onclose = null; res(dlg.returnValue === 'yes'); };
    dlg.returnValue = ''; dlg.showModal();
  });
}

/* ---------------- menu e rotas ---------------- */
const NAV = [['hoje', 'Hoje'], ['trabalho', 'Trabalho'], ['agenda', 'Agenda'], ['notas', 'Notas'], ['autocuidado', 'Autocuidado'], ['fitness', 'Fitness'], ['financas', 'Finanças'], ['metas', 'Metas'], ['equipe', 'Equipe']];
$('#links').insertAdjacentHTML('beforeend', NAV.map(([k, l]) => `<a href="#${k}" data-k="${k}">${l}</a>`).join(''));
let current = null;
function moveInd() {
  const a = $(`#links a.on`), ind = $('#ind');
  if (!a) { ind.style.width = 0; return; }
  ind.style.left = a.offsetLeft + 'px'; ind.style.width = a.offsetWidth + 'px';
}
function render() {
  const name = location.hash.slice(1);
  const k = P.views[name] ? name : 'hoje';
  if (current && current !== k) P.views[current].leave?.();
  current = k;
  $$('#links a').forEach(a => a.classList.toggle('on', a.dataset.k === k));
  moveInd();
  $('#links a.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  const label = NAV.find(n => n[0] === k)[1];
  document.title = `${label} · Painel`;
  const el = $('#view'); el.onclick = null; el.oninput = null;
  P.views[k].render(el);
}
addEventListener('hashchange', () => { if (P.user) { render(); scrollTo({ top: 0 }); } });
addEventListener('resize', moveInd);
// Reflexo de luz no vidro: segue o ponteiro (só muda variáveis CSS, um quadro por vez).
let glowEl = null, glowEv = null;
document.addEventListener('pointermove', e => {
  glowEv = e;
  if (glowEl) return;
  glowEl = requestAnimationFrame(() => {
    glowEl = null;
    const g = glowEv.target.closest?.('.card,.nav,.wday,.auth-card'); if (!g) return;
    const r = g.getBoundingClientRect();
    g.style.setProperty('--x', (glowEv.clientX - r.left) + 'px'); g.style.setProperty('--y', (glowEv.clientY - r.top) + 'px');
  });
}, { passive: true });

/* ---------------- login (Supabase Auth: e-mail e senha) ---------------- */
function authCard(html) {
  $('#app').hidden = true; $('#auth').hidden = false; $('#formDlg').open && $('#formDlg').close();
  $('#authBody').innerHTML = html;
}
function authFail(f, msg) {
  const err = $('.merr', f); err.textContent = msg; err.hidden = false;
  const c = $('.auth-card'); c.classList.remove('shake'); void c.offsetWidth; c.classList.add('shake');
}
function showSetupNeeded() {
  authCard(`<h1>Configurar o Supabase</h1><p>Falta ligar o painel ao seu projeto do Supabase.</p>
    <ol style="text-align:left;color:var(--mute);padding-left:20px;margin:0">
      <li>No Supabase, abra <b>SQL Editor</b> e rode o arquivo <code>supabase/schema.sql</code>.</li>
      <li>Em <b>Project Settings → API</b>, copie a <b>Project URL</b> e a <b>anon key</b>.</li>
      <li>Cole as duas em <code>public/js/config.js</code> e recarregue esta página.</li></ol>`);
}
function showAuth(mode = 'login', note = '') {
  if (!DB.configured) return showSetupNeeded();
  const forms = {
    login: `<h1>Entrar</h1><p>${note ? esc(note) : 'Use o e-mail e a senha da sua conta.'}</p>
      <form id="authForm"><input type="email" name="email" placeholder="E-mail" autocomplete="email" required aria-label="E-mail">
      <input type="password" name="password" placeholder="Senha" autocomplete="current-password" required aria-label="Senha">
      <p class="merr" hidden></p><button class="btn pri">Entrar</button></form>
      <p class="authlinks"><button class="navbtn" data-go="signup">Criar conta</button><button class="navbtn" data-go="forgot">Esqueci a senha</button></p>`,
    signup: `<h1>Criar conta</h1><p>Seus dados ficam no seu projeto do Supabase.</p>
      <form id="authForm"><input type="text" name="name" placeholder="Seu nome" maxlength="40" required aria-label="Seu nome" autocomplete="given-name">
      <input type="email" name="email" placeholder="E-mail" autocomplete="email" required aria-label="E-mail">
      <input type="password" name="password" placeholder="Senha (mín. 6 caracteres)" minlength="6" autocomplete="new-password" required aria-label="Senha">
      <input type="password" name="confirm" placeholder="Repita a senha" autocomplete="new-password" required aria-label="Repita a senha">
      <p class="merr" hidden></p><button class="btn pri">Criar conta</button></form>
      <p class="authlinks"><button class="navbtn" data-go="login">Já tenho conta</button></p>`,
    forgot: `<h1>Recuperar senha</h1><p>Enviamos um link para você criar uma senha nova.</p>
      <form id="authForm"><input type="email" name="email" placeholder="E-mail" autocomplete="email" required aria-label="E-mail">
      <p class="merr" hidden></p><button class="btn pri">Enviar link</button></form>
      <p class="authlinks"><button class="navbtn" data-go="login">Voltar</button></p>`,
    recover: `<h1>Nova senha</h1><p>Escolha a senha nova da sua conta.</p>
      <form id="authForm"><input type="password" name="password" placeholder="Nova senha (mín. 6)" minlength="6" autocomplete="new-password" required aria-label="Nova senha">
      <p class="merr" hidden></p><button class="btn pri">Salvar senha</button></form>`,
  };
  authCard(forms[mode]);
  $$('#authBody [data-go]').forEach(b => b.onclick = () => showAuth(b.dataset.go));
  const f = $('#authForm');
  setTimeout(() => $('input', f).focus(), 50);
  f.onsubmit = async e => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(f)), btn = $('button', f);
    btn.disabled = true;
    try {
      if (mode === 'signup') {
        if (d.password !== d.confirm) throw new Error('As senhas não são iguais');
        const r = await api('POST', '/api/auth/setup', { name: d.name, email: d.email, password: d.password });
        if (r.confirm) return showAuth('login', `Conta criada! Abra o link que enviamos para ${r.email} e depois entre aqui.`);
        P.user = r.user; return startApp();
      }
      if (mode === 'forgot') { await api('POST', '/api/auth/forgot', { email: d.email }); return showAuth('login', 'Se o e-mail tiver conta, o link para nova senha chega em instantes.'); }
      if (mode === 'recover') { await api('POST', '/api/auth/new-password', { password: d.password }); toast('Senha alterada'); history.replaceState(null, '', location.pathname); return boot(); }
      const r = await api('POST', '/api/auth/login', { email: d.email, password: d.password });
      P.user = r.user; startApp();
    } catch (x) { authFail(f, x.message); }
    finally { btn.disabled = false; }
  };
}
async function startApp() {
  $('#auth').hidden = true; $('#app').hidden = false;
  try { P.settings = await api('GET', '/api/settings'); } catch {}
  timer.init();
  render();
}
$('#logout').onclick = async () => {
  if (!await ask('Sair', 'Fechar a sessão neste navegador?', 'Sair')) return;
  try { await api('POST', '/api/auth/logout'); } catch {}
  P.user = null; showAuth('login');
};

/* ---------------- ajustes ---------------- */
$('#settingsBtn').onclick = () => {
  const s = P.settings;
  form({
    title: 'Ajustes', submit: 'Salvar',
    fields: [
      { name: 'name', label: 'Seu nome', value: P.user?.name, required: true, max: 40 },
      { name: 'waterGoal', label: 'Meta de água (copos)', type: 'number', value: s.waterGoal, min: 1, max: 20, step: 1, half: true },
      { name: 'cupMl', label: 'Tamanho do copo (ml)', type: 'number', value: s.cupMl, min: 50, max: 1000, step: 10, half: true },
      { name: 'focusMin', label: 'Foco (min)', type: 'number', value: s.focusMin, min: 1, max: 180, step: 1, half: true },
      { name: 'longFocusMin', label: 'Foco longo (min)', type: 'number', value: s.longFocusMin, min: 1, max: 240, step: 1, half: true },
      { name: 'breakMin', label: 'Pausa (min)', type: 'number', value: s.breakMin, min: 1, max: 60, step: 1, half: true },
      { name: 'currentPassword', label: 'Senha atual (só para trocar)', type: 'password', half: true },
      { name: 'newPassword', label: 'Nova senha', type: 'password', half: true },
    ],
    danger: { label: 'Backup e dados…', onClick: dataDialog },
    onSubmit: async d => {
      const u = await api('PATCH', '/api/auth/account', { name: d.name, currentPassword: d.currentPassword, newPassword: d.newPassword || undefined });
      P.user = { ...P.user, name: u.name };
      P.settings = await api('PATCH', '/api/settings', { waterGoal: d.waterGoal, cupMl: d.cupMl, focusMin: d.focusMin, longFocusMin: d.longFocusMin, breakMin: d.breakMin });
      if (!timer.T.run) timer.reset();
      toast('Ajustes salvos'); render();
    },
  });
};
function download(name, obj) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 1)], { type: 'application/json' }));
  const link = document.createElement('a'); link.href = url; link.download = name; document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
async function backupFile(prefix = 'painel') { const data = await api('GET', '/api/export'); download(`${prefix}-${dkey()}.json`, data); return data; }
function dataDialog() {
  const dlg = $('#formDlg');
  dlg.innerHTML = `<form method="dialog" class="mform"><div class="mhead"><h2>Backup e dados</h2><button class="ic" value="x" aria-label="Fechar">${ICON.x}</button></div>
    <p class="sub">Seus dados ficam no Supabase. Exporte um arquivo de vez em quando para ter uma cópia sua. O arquivo também serve para trazer os dados do painel antigo.</p>
    <div class="quick"><button type="button" class="btn" id="expBtn">Exportar (.json)</button><label class="btn">Importar…<input type="file" id="impFile" accept=".json,application/json" hidden></label></div>
    <h3 style="margin:22px 0 6px;font-size:16px">Recomeçar</h3>
    <div class="quick"><button type="button" class="btn" id="rsSample">Carregar exemplos</button><button type="button" class="btn danger" id="rsAll">Apagar tudo</button></div></form>`;
  dlg.showModal();
  $('#expBtn').onclick = () => act(() => backupFile(), () => toast('Backup baixado'));
  $('#impFile').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    let data; try { data = JSON.parse(await f.text()); } catch { return toast('Arquivo inválido'); }
    dlg.close();
    if (!await ask('Importar backup', 'Isso substitui todos os dados atuais da sua conta. Antes, baixamos uma cópia do que existe hoje.', 'Importar')) return;
    toast('Importando…');
    act(async () => { await backupFile('painel-antes-de-importar'); return api('POST', '/api/import', data); }, async () => { P.settings = await api('GET', '/api/settings'); toast('Backup importado'); render(); });
  };
  const reset = sample => async () => {
    dlg.close();
    if (!await ask(sample ? 'Carregar exemplos' : 'Apagar tudo', 'Todos os dados da sua conta serão substituídos. Antes, baixamos uma cópia do que existe hoje.', sample ? 'Carregar' : 'Apagar')) return;
    act(async () => { await backupFile('painel-antes-de-zerar'); return api('POST', '/api/reset', { sample }); }, () => { toast(sample ? 'Exemplos carregados' : 'Tudo apagado'); render(); });
  };
  $('#rsSample').onclick = reset(true); $('#rsAll').onclick = reset(false);
}

/* ---------------- timer de foco (continua entre telas e recarregamentos) ---------------- */
const timer = (() => {
  const K = 'painel:timer', T = { mode: 'focus', run: false, end: 0, left: 0, total: 0 }, subs = new Set();
  let iv = 0, audio = null, inited = false;
  const modeMin = m => m === 'focus' ? P.settings.focusMin : m === 'long' ? P.settings.longFocusMin : P.settings.breakMin;
  const save = () => { try { localStorage.setItem(K, JSON.stringify(T)); } catch {} };
  const emit = () => { subs.forEach(f => f(T)); chip(); };
  const text = () => { const s = Math.max(0, Math.ceil(T.left)); return pad(Math.floor(s / 60)) + ':' + pad(s % 60); };
  function chip() {
    const c = $('#timerChip'); c.hidden = !T.run; if (T.run) c.textContent = text();
    document.title = T.run ? `${text()} · Painel` : document.title.replace(/^\d\d:\d\d · /, '');
  }
  function loop() { clearInterval(iv); iv = setInterval(() => { T.left = (T.end - Date.now()) / 1000; if (T.left <= 0) finish(); emit(); }, 250); }
  function reset(mode = T.mode) { clearInterval(iv); Object.assign(T, { mode, run: false, end: 0, total: modeMin(mode), left: modeMin(mode) * 60 }); save(); emit(); }
  function finish() {
    const { mode, total, end } = T, day = dkey(new Date(end || Date.now()));
    reset(mode);
    if (mode !== 'break') act(() => api('POST', '/api/focus', { date: day, minutes: total, kind: mode }), () => emit());
    const msg = mode === 'break' ? 'Pausa encerrada. Bora voltar!' : `Sessão concluída: +${total} min de foco`;
    toast(msg);
    try { if (audio) { const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = 880; g.gain.setValueAtTime(.2, audio.currentTime); g.gain.exponentialRampToValueAtTime(.001, audio.currentTime + 1.2); o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + 1.2); } } catch {}
    try { if ('Notification' in window && Notification.permission === 'granted') new Notification('Painel', { body: msg }); } catch {}
  }
  function toggle() {
    try { audio ||= new AudioContext(); } catch {}
    try { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission(); } catch {}
    if (T.run) { clearInterval(iv); T.run = false; T.left = (T.end - Date.now()) / 1000; }
    else { if (!T.total) T.total = modeMin(T.mode); T.run = true; T.end = Date.now() + T.left * 1000; loop(); }
    save(); emit();
  }
  function init() {
    if (inited) return; inited = true;
    try { Object.assign(T, JSON.parse(localStorage.getItem(K)) || {}); } catch {}
    if (!T.total) T.total = modeMin(T.mode);
    if (T.run) { T.left = (T.end - Date.now()) / 1000; if (T.left <= 0) finish(); else loop(); }
    else if (!T.left || T.left === T.total * 60) reset(T.mode);
    emit();
  }
  return { T, text, toggle, reset, init, modeMin, on: f => (subs.add(f), () => subs.delete(f)) };
})();
$('#timerChip').onclick = () => { location.hash = 'trabalho'; };

async function boot() {
  if (!DB.configured) return showSetupNeeded();
  if (/type=recovery/.test(location.hash)) return; // o Supabase avisa pelo evento PASSWORD_RECOVERY
  try {
    const s = await api('GET', '/api/auth/status');
    if (s.user) { P.user = s.user; startApp(); } else showAuth('login');
  } catch (e) { authCard(`<h1>Painel</h1><p>${esc(e.message)}</p>`); setTimeout(boot, 5000); }
}
DB.onAuth(ev => {
  if (ev === 'PASSWORD_RECOVERY') showAuth('recover');
  if (ev === 'SIGNED_OUT' && P.user) { P.user = null; showAuth('login'); }
});

Object.assign(P, { $, $$, esc, pad, dkey, parseKey, addDays, ddmm, fmtDay, relDay, brl, parseMoney, num, mins, ICON, chk, acts, more, stagger, avatarColor, initials, api, act, removeWithUndo, toast, form, ask, render, timer, boot, NAV });
return P;
})();
