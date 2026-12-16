'use strict';
/* Tela Autocuidado: rotina do dia, hábitos da semana, água, humor e diário, histórico de 30 dias. */
(() => {
const { tr, html } = I18N;
const { $, $$, esc, pad, dkey, parseKey, addDays, ddmm, fmtDay, relDay, mins, ICON, chk, acts, stagger, api, act, toast, form } = P;
const WD = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const MOODS = ['Ótimo', 'Bem', 'Ok', 'Cansado', 'Difícil'];
const DAYSETS = { '0123456': 'Todos os dias', '12345': 'Dias úteis', '06': 'Fim de semana', '135': 'Seg, qua e sex', '24': 'Ter e qui' };
const daysLabel = d => tr(DAYSETS[d] || '') || [...d].map(i => tr(WD[i])).join(', ');
const dayOpts = sel => [...Object.entries(DAYSETS), ...(sel && !DAYSETS[sel] ? [[sel, daysLabel(sel)]] : [])];

let vd = null;
let pend = {}, pendDate = null, pendT = 0;
function flush(beacon) {
  clearTimeout(pendT);
  if (!pendDate || !Object.keys(pend).length) return;
  const body = pend, d = pendDate; pend = {}; pendDate = null;
  if (beacon) { DB.request('PATCH', '/api/day/' + d, body).catch(() => {}); return; }
  act(() => api('PATCH', '/api/day/' + d, body), () => { const s = $('#saved'); if (s) { s.textContent = tr('Salvo'); setTimeout(() => { if (s.textContent === tr('Salvo')) s.textContent = ''; }, 1500); } });
}
addEventListener('pagehide', () => flush(true));

P.views.autocuidado = {
  leave() { flush(); },
  async render(el) {
    const today = dkey(); vd ||= today;
    el.innerHTML = html`<div class="phead"><div><h1>Autocuidado</h1><p>${fmtDay(vd)}</p></div>
      <div class="acts"><div class="daynav"><button class="ic" id="dp" aria-label="Dia anterior">${ICON.left}</button><button class="lbl" id="dt">${vd === today ? tr('Hoje') : relDay(vd)}</button><button class="ic" id="dn" aria-label="Próximo dia" ${vd >= addDays(today, 7) ? 'disabled' : ''}>${ICON.right}</button></div></div></div>
      <section class="card" style="margin-bottom:20px"><div class="summ"><div class="ring"><svg viewBox="0 0 200 200"><circle class="tr" cx="100" cy="100" r="86"/><circle class="pg" id="rpg" cx="100" cy="100" r="86" stroke-dasharray="540.35" stroke-dashoffset="540.35"/></svg><div class="in"><b id="rpct">0%</b><span class="sub">do dia</span></div></div><div class="figs" id="afig"></div></div></section>
      <div class="cols even">
        <section class="card"><div class="chead"><h2>Rotina do dia</h2><span class="sub">Marque conforme for fazendo</span></div><ul class="list" id="rl"></ul>
          <form class="quick" id="rq"><input type="time" id="rqT" value="08:00" required aria-label="Horário" style="flex:0 0 7.5em"><input type="text" id="rqX" placeholder="Novo passo da rotina" maxlength="200" aria-label="Novo passo"><button class="btn">Adicionar</button></form></section>
        <section class="card"><div class="chead"><h2>Hábitos</h2><span class="sub">Toque no nome para editar</span></div><div class="hgrid" id="hg"></div>
          <form class="quick" id="hq"><input type="text" id="hqX" placeholder="Novo hábito" maxlength="60" aria-label="Novo hábito"><button class="btn">Adicionar</button></form></section>
        <section class="card"><div class="chead"><h2>Água</h2><span class="sub" id="wt"></span></div><div class="cups" id="cups"></div>
          <div class="quick" style="margin:0"><button class="btn sm" id="wm">− 1 copo</button><button class="btn sm" id="wp">+ 1 copo</button></div></section>
        <section class="card"><div class="chead"><h2>Como foi o dia</h2><span class="sub" id="saved"></span></div><div class="moods" id="moods"></div><textarea id="notes" rows="6" placeholder="Notas, ideias, gratidão…" aria-label="Notas do dia"></textarea></section>
        <section class="card span2" style="grid-column:1/-1"><div class="chead"><h2>Últimos 30 dias</h2><span class="sub">Toque numa barra para abrir o dia</span></div><div class="figs" id="sfig"></div><div class="bars" id="bars"></div><div class="axis" id="axis"></div></section>
      </div>`;
    stagger(el);
    const go = k => { flush(); vd = k; this.render(el); };
    $('#dp', el).onclick = () => go(addDays(vd, -1));
    $('#dn', el).onclick = () => go(addDays(vd, 1));
    $('#dt', el).onclick = () => go(today);
    let D;
    try { D = await api('GET', '/api/day/' + vd); } catch (e) { toast(e.message); return; }
    const S = D.settings; P.settings = S;
    const wd = String(parseKey(vd).getDay());

    const summary = () => {
      const r = D.routine.length, rd = D.routine.filter(x => x.done).length;
      const h = D.habits.length, hd = D.habits.filter(x => x.week[6].done).length, w = D.day.water || 0;
      const parts = [[rd, r], [hd, h], [Math.min(w, S.waterGoal), S.waterGoal]].filter(p => p[1] > 0);
      const p = parts.length ? parts.reduce((a, [d, n]) => a + d / n, 0) / parts.length : 0;
      $('#rpct', el).textContent = Math.round(p * 100) + '%';
      requestAnimationFrame(() => { const c = $('#rpg', el); if (c) c.style.strokeDashoffset = 540.35 * (1 - p); });
      $('#afig', el).innerHTML = [[`${rd}/${r}`, 'passos da rotina'], [`${hd}/${h}`, 'hábitos'], [`${w}/${S.waterGoal}`, 'copos de água'], [mins(D.focus.minutes || 0), 'de foco']].map(([b, l]) => html`<div class="fig"><b>${b}</b><span>${tr(l)}</span></div>`).join('');
    };

    /* rotina */
    const rEdit = x => form({
      title: 'Editar passo', fields: [
        { name: 'text', label: 'Passo', value: x.text, required: true, max: 200 },
        { name: 'time', label: 'Horário', type: 'time', value: x.time, required: true, half: true },
        { name: 'days', label: 'Dias', type: 'select', value: x.days, options: dayOpts(x.days), half: true }],
      danger: { label: 'Remover', onClick: () => rDel(x) },
      onSubmit: async d => { const r = await api('PATCH', '/api/routine/' + x.id, d); Object.assign(x, r); if (!r.days.includes(wd)) D.routine = D.routine.filter(i => i !== x); D.routine.sort((a, b) => a.time.localeCompare(b.time)); rDraw(); summary(); },
    });
    const rDel = x => { D.routine = D.routine.filter(i => i !== x); rDraw(); summary(); P.removeWithUndo('routine', x.id, 'Passo removido da rotina', null); };
    const rDraw = () => {
      const n = new Date(), nm = pad(n.getHours()) + ':' + pad(n.getMinutes());
      const next = vd === today ? (D.routine.find(x => x.time >= nm && !x.done) || {}).id : null;
      $('#rl', el).innerHTML = D.routine.length ? D.routine.map(x => html`<li class="li ${x.done ? 'done' : ''}" data-id="${esc(x.id)}"><span class="when">${esc(x.time)}</span>${chk(x.done, tr('Marcar {x}', { x: x.text }))}
        <div class="main"><span class="t">${esc(x.text)}${x.id === next ? html`<span class="tag ok">próximo</span>` : ''}${x.days !== '0123456' ? html`<span class="tag">${esc(daysLabel(x.days))}</span>` : ''}</span></div>${acts()}</li>`).join('')
        : html`<li class="empty">Nada na rotina deste dia.</li>`;
    };
    $('#rl', el).onclick = e => {
      const b = e.target.closest('[data-a]'), li = e.target.closest('.li'); if (!b || !li) return;
      const x = D.routine.find(r => r.id === li.dataset.id); if (!x) return;
      if (b.dataset.a === 'toggle') { x.done = !x.done; li.classList.toggle('done', x.done); b.classList.toggle('on', x.done); b.setAttribute('aria-pressed', x.done); summary(); act(() => api('PUT', `/api/routine/${x.id}/done/${vd}`, { done: x.done })); }
      if (b.dataset.a === 'edit') rEdit(x);
      if (b.dataset.a === 'del') rDel(x);
    };
    $('#rq', el).onsubmit = e => {
      e.preventDefault(); const text = $('#rqX', el).value.trim(); if (!text) return $('#rqX', el).focus();
      act(() => api('POST', '/api/routine', { time: $('#rqT', el).value, text, days: '0123456' }), r => { $('#rqX', el).value = ''; D.routine.push(r); D.routine.sort((a, b) => a.time.localeCompare(b.time)); rDraw(); summary(); $(`#rl [data-id="${CSS.escape(r.id)}"]`, el)?.classList.add('fade-in'); });
    };

    /* hábitos */
    const hDraw = () => {
      const week = D.habits[0]?.week || [6, 5, 4, 3, 2, 1, 0].map(n => ({ date: addDays(vd, -n) }));
      $('#hg', el).innerHTML = html`<div class="hrow head"><span></span>${week.map(w => html`<span title="${ddmm(w.date)}">${tr(WD[parseKey(w.date).getDay()])}</span>`).join('')}<span style="text-align:right">Seq.</span></div>`
        + (D.habits.length ? D.habits.map(h => html`<div class="hrow" data-id="${esc(h.id)}"><button class="hname" data-a="edit" title="${tr('Recorde: {n} dia(s)', { n: h.best })}">${esc(h.name)}</button>
          ${h.week.map((w, i) => html`<button class="cell ${w.done ? 'on' : ''} ${i === 6 ? 'cur' : ''}" data-a="cell" data-d="${w.date}" aria-pressed="${w.done}" aria-label="${esc(tr('{x} em {d}', { x: h.name, d: ddmm(w.date) }))}" ${w.date > today ? 'disabled' : ''}></button>`).join('')}
          <span class="streak" title="${tr('Sequência atual · recorde {n}', { n: h.best })}">${h.streak} d</span></div>`).join('') : html`<p class="empty">Crie um hábito para acompanhar a semana.</p>`);
    };
    $('#hg', el).onclick = e => {
      const b = e.target.closest('[data-a]'), row = e.target.closest('[data-id]'); if (!b || !row) return;
      const h = D.habits.find(x => x.id === row.dataset.id); if (!h) return;
      if (b.dataset.a === 'cell') {
        const w = h.week.find(x => x.date === b.dataset.d); w.done = !w.done;
        b.classList.toggle('on', w.done); b.setAttribute('aria-pressed', w.done); summary();
        act(() => api('PUT', `/api/habits/${h.id}/done/${w.date}`, { done: w.done, view: vd }), r => { h.streak = r.streak; h.best = r.best; const s = $('.streak', row); if (s) s.textContent = r.streak + ' d'; });
      }
      if (b.dataset.a === 'edit') form({
        title: 'Editar hábito', fields: [{ name: 'name', label: 'Nome', value: h.name, required: true, max: 60 }],
        danger: { label: 'Remover', onClick: () => { D.habits = D.habits.filter(x => x !== h); hDraw(); summary(); P.removeWithUndo('habits', h.id, 'Hábito removido (o histórico fica guardado)', null); } },
        onSubmit: async d => { const r = await api('PATCH', '/api/habits/' + h.id, d); h.name = r.name; hDraw(); },
      });
    };
    $('#hq', el).onsubmit = e => {
      e.preventDefault(); const name = $('#hqX', el).value.trim(); if (!name) return $('#hqX', el).focus();
      act(() => api('POST', '/api/habits', { name, date: vd }), r => { $('#hqX', el).value = ''; D.habits.push(r); hDraw(); summary(); });
    };

    /* água */
    const patch = (f, delay = 400) => { if (pendDate && pendDate !== vd) flush(); pendDate = vd; Object.assign(pend, f); clearTimeout(pendT); pendT = setTimeout(flush, delay); };
    const wText = () => { const w = D.day.water || 0; $('#wt', el).textContent = `${tr('{a} de {b} copos', { a: w, b: S.waterGoal })} · ${(w * S.cupMl / 1000).toLocaleString(I18N.locale, { maximumFractionDigits: 2 })} L`; };
    const wDraw = () => { const w = D.day.water || 0, n = Math.max(S.waterGoal, w); $('#cups', el).innerHTML = Array.from({ length: n }, (_, i) => html`<button class="cup ${i < w ? 'on' : ''} ${i >= S.waterGoal ? 'extra' : ''}" data-i="${i}" aria-label="${tr('Copo {n}', { n: i + 1 })}"><i></i></button>`).join(''); wText(); };
    const setW = w => {
      w = Math.max(0, Math.min(40, w)); const grow = w > S.waterGoal || (D.day.water || 0) > S.waterGoal; D.day.water = w;
      if (grow) wDraw(); else { $$('#cups .cup', el).forEach((c, i) => c.classList.toggle('on', i < w)); wText(); }
      summary(); patch({ water: w });
    };
    $('#cups', el).onclick = e => { const c = e.target.closest('.cup'); if (!c) return; const i = +c.dataset.i; setW(D.day.water === i + 1 ? i : i + 1); };
    $('#wp', el).onclick = () => setW((D.day.water || 0) + 1);
    $('#wm', el).onclick = () => setW((D.day.water || 0) - 1);

    /* humor e notas */
    $('#moods', el).innerHTML = MOODS.map(m => html`<button class="mood" data-m="${m}" aria-pressed="${D.day.mood === m}">${tr(m)}</button>`).join('');
    $('#notes', el).value = D.day.note || '';
    $('#moods', el).onclick = e => { const b = e.target.closest('.mood'); if (!b) return; D.day.mood = D.day.mood === b.dataset.m ? '' : b.dataset.m; $$('.mood', el).forEach(x => x.setAttribute('aria-pressed', D.day.mood === x.dataset.m)); patch({ mood: D.day.mood }, 0); };
    $('#notes', el).oninput = () => { D.day.note = $('#notes', el).value; $('#saved', el).textContent = tr('Digitando…'); patch({ note: D.day.note }, 800); };

    rDraw(); hDraw(); wDraw(); summary();

    /* histórico */
    try {
      const s = await api('GET', '/api/stats?days=30');
      const fm = s.summary.focusTotal;
      $('#sfig', el).innerHTML = [[Math.round(s.summary.avgScore * 100) + '%', 'progresso médio'], [s.summary.goodDays, 'dias acima de 80%'], [mins(fm), 'de foco'], [s.summary.avgWater.toLocaleString(I18N.locale, { maximumFractionDigits: 1 }), 'copos de água por dia'], [s.summary.topMood ? tr(s.summary.topMood) : '—', 'humor mais comum']]
        .map(([b, l]) => html`<div class="fig"><b>${esc(b)}</b><span>${tr(l)}</span></div>`).join('');
      $('#bars', el).innerHTML = s.days.map((d, i) => { const t = `${ddmm(d.date)} · ${Math.round(d.score * 100)}% · ${tr('rotina')} ${d.routineDone}/${d.routineTotal} · ${tr('hábitos')} ${d.habitsDone}/${d.habitsTotal} · ${tr('água')} ${d.water} · ${tr('foco')} ${d.focus} min${d.mood ? ' · ' + tr(d.mood) : ''}`;
        return html`<button class="bar ${d.score >= .8 ? 'good' : ''} ${d.date === vd ? 'sel' : ''}" data-d="${d.date}" title="${esc(t)}" aria-label="${esc(t)}" style="--h:${(d.score * 100).toFixed(1)}%;--i:${i}"><i></i></button>`; }).join('');
      $('#axis', el).innerHTML = html`<span>${ddmm(s.from)}</span><span>${ddmm(s.days[15].date)}</span><span>hoje</span>`;
      $('#bars', el).onclick = e => { const b = e.target.closest('.bar'); if (b) { go(b.dataset.d); scrollTo({ top: 0, behavior: 'smooth' }); } };
    } catch {}
  },
};
})();
