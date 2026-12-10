'use strict';
/* Telas: Hoje, Trabalho, Agenda e Notas */
(() => {
const { $, $$, esc, pad, dkey, parseKey, addDays, ddmm, fmtDay, relDay, brl, num, mins, ICON, chk, acts, more, stagger, api, act, removeWithUndo, toast, form } = P;

/* ---------- formulários compartilhados ---------- */
const F = P.forms = {};
F.task = (t = {}, members = [], projects = [], done) => form({
  title: t.id ? 'Editar tarefa' : 'Nova tarefa', submit: t.id ? 'Salvar' : 'Adicionar',
  fields: [
    { name: 'text', label: 'Tarefa', value: t.text, required: true, max: 300 },
    { name: 'due', label: 'Prazo', type: 'date', value: t.due || '', half: true },
    { name: 'project', label: 'Projeto', value: t.project || '', list: projects, half: true, max: 40 },
    { name: 'member_id', label: 'Responsável', type: 'select', value: t.member_id || '', options: [['', 'Eu'], ...members.map(m => [m.id, m.name])], half: true },
    { name: 'priority', label: 'Importante', type: 'checkbox', value: !!t.priority, half: true },
  ],
  danger: t.id ? { label: 'Remover', onClick: () => removeWithUndo('tasks', t.id, 'Tarefa removida', done) } : null,
  onSubmit: async d => { const body = { ...d, due: d.due || null, member_id: d.member_id || null }; await (t.id ? api('PATCH', '/api/tasks/' + t.id, body) : api('POST', '/api/tasks', body)); done && done(); },
});
F.event = (e = {}, done) => form({
  title: e.id ? 'Editar compromisso' : 'Novo compromisso', submit: e.id ? 'Salvar' : 'Adicionar',
  fields: [
    { name: 'title', label: 'Título', value: e.title, required: true, max: 120 },
    { name: 'date', label: 'Data', type: 'date', value: e.date || dkey(), required: true, half: true },
    { name: 'time', label: 'Horário', type: 'time', value: e.time || '', half: true },
    { name: 'duration', label: 'Duração (min)', type: 'number', value: e.duration ?? 60, min: 0, max: 1440, step: 5, half: true },
    { name: 'place', label: 'Local ou link', value: e.place || '', half: true, max: 120 },
  ],
  danger: e.id ? { label: 'Remover', onClick: () => removeWithUndo('events', e.id, 'Compromisso removido', done) } : null,
  onSubmit: async d => { const body = { ...d, time: d.time || null, duration: d.duration ?? 0 }; await (e.id ? api('PATCH', '/api/events/' + e.id, body) : api('POST', '/api/events', body)); done && done(); },
});

const taskMeta = (t, members) => {
  const bits = [];
  if (t.project) bits.push(esc(t.project));
  const m = members.find(x => x.id === t.member_id); if (m) bits.push(esc(m.name));
  let due = '';
  if (t.due && !t.done) {
    const today = dkey();
    due = t.due < today ? '<span class="tag hot">atrasada</span>' : t.due === today ? '<span class="tag hot">hoje</span>' : `<span class="tag">${t.due === addDays(today, 1) ? 'amanhã' : 'até ' + ddmm(t.due)}</span>`;
  }
  return { meta: bits.join(' · '), due };
};
const taskLi = (t, members) => {
  const { meta, due } = taskMeta(t, members);
  return `<li class="li ${t.done ? 'done' : ''}" data-id="${esc(t.id)}">${chk(t.done, 'Concluir ' + t.text)}
    <div class="main"><span class="t">${t.priority ? '<span class="dot" title="Importante"></span>' : ''}${esc(t.text)}${due}</span>${meta ? `<span class="m">${meta}</span>` : ''}</div>${acts()}</li>`;
};

/* ================= HOJE ================= */
P.views.hoje = {
  async render(el) {
    const h = new Date().getHours(), g = h < 5 ? 'Boa noite' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
    el.innerHTML = `<div class="hero"><h1>${g}, ${esc(P.user.name)}</h1><p>${fmtDay(dkey())}</p></div><div class="cards" id="hc"></div>`;
    let o; try { o = await api('GET', '/api/overview?date=' + dkey()); } catch (e) { $('#hc', el).innerHTML = `<p class="empty">${esc(e.message)}</p>`; return; }
    const card = (title, link, body) => `<section class="card hov"><div class="chead"><h2>${title}</h2>${more(link)}</div>${body}</section>`;
    const evs = o.events.length ? `<ul class="list">${o.events.map(e => `<li class="li"><span class="when">${esc(e.time || '—')}</span><div class="main"><span class="t">${esc(e.title)}</span><span class="m">${[e.place && esc(e.place), e.duration ? mins(e.duration) : ''].filter(Boolean).join(' · ')}</span></div></li>`).join('')}</ul>` : '<p class="empty">Nenhum compromisso.</p>';
    const tasks = o.tasks.length ? `<ul class="list" data-k="tasks">${o.tasks.map(t => taskLi(t, []).replace(acts(), '')).join('')}</ul>` : '<p class="empty">Nada atrasado nem para hoje.</p>';
    const habits = o.habits.length ? `<ul class="list" data-k="habits">${o.habits.map(x => `<li class="li ${x.done ? 'done' : ''}" data-id="${esc(x.id)}">${chk(x.done, x.name)}<div class="main"><span class="t">${esc(x.name)}</span></div></li>`).join('')}</ul>` : '<p class="empty">Nenhum hábito criado.</p>';
    const wos = o.workouts.length ? `<ul class="list" data-k="workouts">${o.workouts.map(w => `<li class="li ${w.done ? 'done' : ''}" data-id="${esc(w.id)}">${chk(w.done, w.title)}<div class="main"><span class="t">${esc(w.title)}</span><span class="m">${[w.time, mins(w.duration)].filter(Boolean).join(' · ')}</span></div></li>`).join('')}</ul>` : '<p class="empty">Nenhum treino para hoje.</p>';
    const spend = `<div class="big-money" id="spent">${brl(0)}</div>${o.spending.items.length ? `<ul class="list" style="margin-top:10px">${o.spending.items.map(t => `<li class="li"><div class="main"><span class="t">${esc(t.description)}</span>${t.category ? `<span class="m">${esc(t.category)}</span>` : ''}</div><span class="amt">${brl(t.amount)}</span></li>`).join('')}</ul>` : ''}`;
    const goals = o.goals.length ? o.goals.map(x => { const p = Math.max(0, Math.min(1, x.current / x.target)); return `<div class="goal"><div class="row1"><span class="t">${esc(x.title)}</span><span class="v">${num(x.current)} / ${num(x.target)} ${esc(x.unit)}</span></div><div class="prog"><i style="width:${(p * 100).toFixed(1)}%"></i></div></div>`; }).join('') : '<p class="empty">Nenhuma meta em aberto.</p>';
    $('#hc', el).innerHTML = card('Agenda de hoje', 'agenda', evs) + card('Tarefas em foco', 'trabalho', tasks) + card('Hábitos de hoje', 'autocuidado', habits)
      + card('Treinos de hoje', 'fitness', wos) + card('Gastos de hoje', 'financas', spend) + card('Metas em andamento', 'metas', goals);
    stagger(el);
    countUp($('#spent', el), o.spending.total);
    $('#hc', el).onclick = e => {
      const b = e.target.closest('[data-a=toggle]'); if (!b) return;
      const li = b.closest('.li'), k = li.closest('[data-k]').dataset.k, id = li.dataset.id, on = !li.classList.contains('done');
      li.classList.toggle('done', on); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
      const req = k === 'tasks' ? () => api('PATCH', '/api/tasks/' + id, { done: on })
        : k === 'habits' ? () => api('PUT', `/api/habits/${id}/done/${dkey()}`, { done: on })
        : () => api('PATCH', '/api/workouts/' + id, { done: on });
      act(req, () => on && k === 'tasks' && toast('Tarefa concluída'));
    };
  },
};
function countUp(el, cents) {
  if (!el) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !cents) { el.textContent = brl(cents); return; }
  const t0 = performance.now(), dur = 900;
  const step = t => { const p = Math.min(1, (t - t0) / dur), e = 1 - (1 - p) ** 3; el.textContent = brl(Math.round(cents * e)); if (p < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
P.countUp = countUp;

/* ================= TRABALHO ================= */
let wFilter = 'open', wProject = '';
let offTimer = null;
P.views.trabalho = {
  leave() { offTimer && offTimer(); offTimer = null; },
  async render(el) {
    this.leave();
    el.innerHTML = `<div class="phead"><div><h1>Trabalho</h1><p id="wsum">&nbsp;</p></div><div class="acts"><button class="btn pri" id="newTask">${ICON.plus} Nova tarefa</button></div></div>
    <div class="cols">
      <section class="card"><div class="chead"><h2>Tarefas</h2>
        <div class="seg" id="wf">${[['open', 'Abertas'], ['today', 'Hoje'], ['late', 'Atrasadas'], ['done', 'Feitas']].map(([k, l]) => `<button data-f="${k}" aria-pressed="${wFilter === k}">${l}</button>`).join('')}</div></div>
        <div id="wproj" class="quick" style="margin:-4px 0 10px"></div>
        <ul class="list" id="wl"></ul>
        <form class="quick" id="wq"><input type="text" id="wqText" placeholder="Adicionar tarefa rápida e apertar Enter" maxlength="300" aria-label="Nova tarefa"><button class="btn">Adicionar</button></form>
      </section>
      <div class="stack">
        <section class="card"><div class="chead"><h2>Foco</h2><div class="seg" id="tm"><button data-m="focus"></button><button data-m="long"></button><button data-m="break">Pausa</button></div></div>
          <div class="timer"><div class="tring" id="tr"><svg viewBox="0 0 200 200"><circle class="tr" cx="100" cy="100" r="90"/><circle class="pg" id="tpg" cx="100" cy="100" r="90" stroke-dasharray="565.5" stroke-linecap="round"/></svg><div class="in"><b id="tt">25:00</b><small id="ts">pronto</small></div></div>
          <div class="quick" style="justify-content:center;margin:0"><button class="btn pri" id="tgo">Começar</button><button class="btn" id="trs">Zerar</button></div></div>
        </section>
        <section class="card"><div class="chead"><h2>Foco na semana</h2></div><div class="figs" id="wfig"></div></section>
      </div>
    </div>`;
    stagger(el);
    let tasks = [], members = [];
    const draw = () => {
      const today = dkey();
      const projects = [...new Set(tasks.map(t => t.project).filter(Boolean))].sort();
      $('#wproj', el).innerHTML = projects.length ? ['', ...projects].map(p => `<button class="btn sm ${wProject === p ? 'pri' : ''}" data-p="${esc(p)}">${p ? esc(p) : 'Todos os projetos'}</button>`).join('') : '';
      const list = tasks.filter(t => (!wProject || t.project === wProject) && (
        wFilter === 'open' ? !t.done : wFilter === 'done' ? t.done : wFilter === 'today' ? !t.done && t.due === today : !t.done && t.due && t.due < today));
      $('#wl', el).innerHTML = list.length ? list.map(t => taskLi(t, members)).join('') : `<li class="empty">${wFilter === 'done' ? 'Nenhuma tarefa concluída nos últimos 7 dias.' : 'Nada por aqui. Bom trabalho!'}</li>`;
      const open = tasks.filter(t => !t.done), td = open.filter(t => t.due && t.due <= today).length;
      $('#wsum', el).textContent = `${open.length} ${open.length === 1 ? 'tarefa aberta' : 'tarefas abertas'} · ${td} para hoje ou atrasadas`;
      el._projects = projects;
    };
    const load = async () => {
      try { [tasks, members] = await Promise.all([api('GET', '/api/tasks'), api('GET', '/api/members')]); draw(); } catch (e) { $('#wl', el).innerHTML = `<li class="empty">${esc(e.message)}</li>`; }
      try {
        const s = await api('GET', '/api/stats?days=7'), wk = s.days.reduce((a, d) => a + d.focus, 0), td = s.days.at(-1).focus;
        const best = s.days.reduce((a, d) => d.focus > a.focus ? d : a, s.days[0]);
        $('#wfig', el).innerHTML = [[mins(td), 'hoje'], [mins(wk), 'nos últimos 7 dias'], [best.focus ? fmtDay(best.date, { weekday: 'short' }) : '—', 'dia mais focado']].map(([b, l]) => `<div class="fig"><b>${esc(b)}</b><span>${l}</span></div>`).join('');
      } catch {}
    };
    $('#newTask', el).onclick = () => F.task({ project: wProject }, members, el._projects || [], load);
    $('#wf', el).onclick = e => { const b = e.target.closest('button'); if (!b) return; wFilter = b.dataset.f; $$('#wf button', el).forEach(x => x.setAttribute('aria-pressed', x === b)); draw(); };
    $('#wproj', el).onclick = e => { const b = e.target.closest('[data-p]'); if (!b) return; wProject = b.dataset.p; draw(); };
    $('#wl', el).onclick = e => {
      const b = e.target.closest('[data-a]'), li = e.target.closest('.li'); if (!b || !li) return;
      const t = tasks.find(x => x.id === li.dataset.id); if (!t) return;
      if (b.dataset.a === 'toggle') {
        t.done = !t.done; li.classList.toggle('done', t.done); b.classList.toggle('on', t.done); b.setAttribute('aria-pressed', t.done);
        act(() => api('PATCH', '/api/tasks/' + t.id, { done: t.done }), r => { Object.assign(t, r); setTimeout(draw, 650); });
      }
      if (b.dataset.a === 'edit') F.task(t, members, el._projects || [], load);
      if (b.dataset.a === 'del') { tasks = tasks.filter(x => x !== t); draw(); removeWithUndo('tasks', t.id, 'Tarefa removida', null); }
    };
    $('#wq', el).onsubmit = e => {
      e.preventDefault(); const text = $('#wqText', el).value.trim(); if (!text) return;
      act(() => api('POST', '/api/tasks', { text, project: wProject, due: wFilter === 'today' ? dkey() : null }), r => {
        $('#wqText', el).value = ''; tasks.push(r); if (wFilter === 'done' || wFilter === 'late') wFilter = 'open'; draw();
        $(`#wl [data-id="${CSS.escape(r.id)}"]`, el)?.classList.add('fade-in');
      });
    };
    // timer
    const T = P.timer;
    const tdraw = () => {
      const total = (T.T.total || T.modeMin(T.T.mode)) * 60, s = Math.max(0, Math.ceil(T.T.left));
      const tt = $('#tt', el); if (!tt) return;
      tt.textContent = T.text();
      $('#tpg', el).style.strokeDashoffset = 565.5 * (1 - s / total);
      $('#tpg', el).style.stroke = T.T.mode === 'break' ? 'var(--ok)' : 'var(--ink)';
      $('#ts', el).textContent = T.T.run ? (T.T.mode === 'break' ? 'pausa' : 'focando') : s < total ? 'pausado' : 'pronto';
      $('#tr', el).classList.toggle('run', T.T.run);
      $('#tgo', el).textContent = T.T.run ? 'Pausar' : s < total ? 'Continuar' : 'Começar';
      const bs = $$('#tm button', el);
      bs[0].textContent = P.settings.focusMin + ' min'; bs[1].textContent = P.settings.longFocusMin + ' min';
      bs.forEach(b => b.setAttribute('aria-pressed', b.dataset.m === T.T.mode));
    };
    let wasRun = T.T.run;
    offTimer = T.on(() => { tdraw(); if (wasRun && !T.T.run && T.T.left === T.T.total * 60) setTimeout(load, 600); wasRun = T.T.run; });
    $('#tgo', el).onclick = () => T.toggle();
    $('#trs', el).onclick = () => T.reset();
    $('#tm', el).onclick = e => { const b = e.target.closest('button'); if (!b) return; if (T.T.run) return toast('Pause o timer antes de trocar o modo'); T.reset(b.dataset.m); };
    tdraw();
    load();
  },
};

/* ================= AGENDA ================= */
let weekStart = null;
const mondayOf = k => { const d = parseKey(k), wd = (d.getDay() + 6) % 7; return addDays(k, -wd); };
P.views.agenda = {
  async render(el) {
    weekStart ||= mondayOf(dkey());
    const end = addDays(weekStart, 6), today = dkey();
    const label = weekStart === mondayOf(today) ? 'Esta semana' : weekStart === addDays(mondayOf(today), 7) ? 'Próxima semana' : `${ddmm(weekStart)} – ${ddmm(end)}`;
    el.innerHTML = `<div class="phead"><div><h1>Agenda</h1><p>${fmtDay(weekStart, { day: 'numeric', month: 'long' })} a ${fmtDay(end, { day: 'numeric', month: 'long' })}</p></div>
      <div class="acts"><div class="daynav"><button class="ic" id="wp" aria-label="Semana anterior">${ICON.left}</button><button class="lbl" id="wt">${label}</button><button class="ic" id="wn" aria-label="Próxima semana">${ICON.right}</button></div>
      <button class="btn pri" id="newEv">${ICON.plus} Novo compromisso</button></div></div>
      <div class="week" id="wk"></div>`;
    const go = k => { weekStart = k; this.render(el); };
    $('#wp', el).onclick = () => go(addDays(weekStart, -7));
    $('#wn', el).onclick = () => go(addDays(weekStart, 7));
    $('#wt', el).onclick = () => go(mondayOf(today));
    const reload = () => this.render(el);
    $('#newEv', el).onclick = () => F.event({ date: weekStart <= today && today <= end ? today : weekStart }, reload);
    let evs = [];
    try { evs = await api('GET', `/api/events?from=${weekStart}&to=${end}`); } catch (e) { toast(e.message); }
    const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
    $('#wk', el).innerHTML = days.map(d => {
      const list = evs.filter(e => e.date === d);
      return `<section class="wday ${d === today ? 'today' : ''}"><h3>${fmtDay(d, { weekday: 'short' })} <b>${parseKey(d).getDate()}</b></h3>
        ${list.map(e => `<button class="ev" data-id="${esc(e.id)}"><b>${esc(e.time || 'Dia todo')}${e.duration && e.time ? ' · ' + mins(e.duration) : ''}</b><span>${esc(e.title)}</span>${e.place ? `<small>${esc(e.place)}</small>` : ''}</button>`).join('')}
        <button class="addev" data-d="${d}" aria-label="Adicionar em ${ddmm(d)}">+</button></section>`;
    }).join('');
    stagger(el);
    $('#wk', el).onclick = e => {
      const ev = e.target.closest('.ev'), add = e.target.closest('.addev');
      if (ev) F.event(evs.find(x => x.id === ev.dataset.id), reload);
      if (add) F.event({ date: add.dataset.d }, reload);
    };
  },
};

/* ================= NOTAS ================= */
let noteQ = '';
P.views.notas = {
  async render(el) {
    el.innerHTML = `<div class="phead"><div><h1>Notas</h1><p id="nsum">&nbsp;</p></div><div class="acts"><input type="search" class="search" id="nq" placeholder="Buscar nas notas" value="${esc(noteQ)}" aria-label="Buscar nas notas"><button class="btn pri" id="newNote">${ICON.plus} Nova nota</button></div></div><div class="notes" id="nl"></div>`;
    let notes = [];
    const edit = (n = {}) => form({
      title: n.id ? 'Editar nota' : 'Nova nota', submit: 'Salvar',
      fields: [{ name: 'title', label: 'Título', value: n.title, max: 120 }, { name: 'body', label: 'Texto', type: 'textarea', value: n.body }, { name: 'pinned', label: 'Fixar no topo', type: 'checkbox', value: n.pinned }],
      danger: n.id ? { label: 'Remover', onClick: () => removeWithUndo('notes', n.id, 'Nota removida', load) } : null,
      onSubmit: async d => { if (!d.title.trim() && !d.body.trim()) throw new Error('Escreva um título ou um texto'); await (n.id ? api('PATCH', '/api/notes/' + n.id, d) : api('POST', '/api/notes', d)); load(); },
    });
    const draw = () => {
      const q = noteQ.toLowerCase();
      const list = notes.filter(n => !q || (n.title + ' ' + n.body).toLowerCase().includes(q));
      $('#nsum', el).textContent = `${notes.length} ${notes.length === 1 ? 'nota' : 'notas'}${q ? ` · ${list.length} encontradas` : ''}`;
      $('#nl', el).innerHTML = list.length ? list.map(n => `<button class="card hov note" data-id="${esc(n.id)}"><h3><span>${esc(n.title || 'Sem título')}</span>${n.pinned ? ICON.pin : ''}</h3><p>${esc(n.body)}</p><small>${relDay((n.updated_at || n.created_at).slice(0, 10))}</small></button>`).join('')
        : `<p class="empty">${q ? 'Nenhuma nota encontrada.' : 'Nenhuma nota ainda. Crie a primeira.'}</p>`;
      stagger(el);
    };
    const load = async () => { try { notes = await api('GET', '/api/notes'); draw(); } catch (e) { toast(e.message); } };
    $('#newNote', el).onclick = () => edit();
    $('#nq', el).oninput = e => { noteQ = e.target.value; draw(); };
    $('#nl', el).onclick = e => { const b = e.target.closest('.note'); if (b) edit(notes.find(n => n.id === b.dataset.id)); };
    load();
  },
};
})();
