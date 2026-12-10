'use strict';
/* Telas: Fitness, Finanças, Metas e Equipe */
(() => {
const { $, $$, esc, dkey, parseKey, addDays, ddmm, fmtDay, relDay, brl, num, mins, ICON, chk, acts, stagger, api, act, removeWithUndo, toast, form, avatarColor, initials } = P;

/* ================= FITNESS ================= */
P.views.fitness = {
  async render(el) {
    const today = dkey(), from = addDays(today, -55), to = addDays(today, 21);
    el.innerHTML = `<div class="phead"><div><h1>Fitness</h1><p id="fsum">&nbsp;</p></div><div class="acts"><button class="btn pri" id="newW">${ICON.plus} Novo treino</button></div></div>
      <div class="cols"><section class="card"><div class="chead"><h2>Treinos</h2><span class="sub">7 dias atrás até 3 semanas à frente</span></div><div id="wlist"></div></section>
      <div class="stack"><section class="card"><div class="chead"><h2>Esta semana</h2></div><div class="figs" id="ffig"></div></section>
      <section class="card"><div class="chead"><h2>Minutos por semana</h2></div><div class="hrows" id="fweeks"></div></section></div></div>`;
    stagger(el);
    let ws = [];
    const reload = () => this.render(el);
    const edit = (w = {}) => form({
      title: w.id ? 'Editar treino' : 'Novo treino', submit: w.id ? 'Salvar' : 'Adicionar',
      fields: [
        { name: 'title', label: 'Treino', value: w.title, required: true, max: 80, list: [...new Set(ws.map(x => x.title))] },
        { name: 'date', label: 'Data', type: 'date', value: w.date || today, required: true, half: true },
        { name: 'time', label: 'Horário', type: 'time', value: w.time || '', half: true },
        { name: 'duration', label: 'Duração (min)', type: 'number', value: w.duration ?? 30, min: 1, max: 600, step: 5, half: true },
        { name: 'kind', label: 'Tipo', value: w.kind || '', list: [...new Set(['Academia', 'Cardio', 'Funcional', 'Yoga', 'Esporte', ...ws.map(x => x.kind).filter(Boolean)])], half: true, max: 40 },
        ...(w.id ? [{ name: 'done', label: 'Feito', type: 'checkbox', value: w.done }] : [{ name: 'repeat', label: 'Repetir toda semana', type: 'select', value: '1', options: [['1', 'Não repetir'], ['4', 'Por 4 semanas'], ['8', 'Por 8 semanas'], ['12', 'Por 12 semanas']] }]),
      ],
      danger: w.id ? { label: 'Remover', onClick: () => removeWithUndo('workouts', w.id, 'Treino removido', reload) } : null,
      onSubmit: async d => {
        const body = { title: d.title, date: d.date, time: d.time || null, duration: d.duration, kind: d.kind };
        if (w.id) await api('PATCH', '/api/workouts/' + w.id, { ...body, done: d.done });
        else for (let i = 0; i < Number(d.repeat || 1); i++) await api('POST', '/api/workouts', { ...body, date: addDays(d.date, 7 * i) });
        reload();
      },
    });
    $('#newW', el).onclick = () => edit();
    try { ws = await api('GET', `/api/workouts?from=${from}&to=${to}`); } catch (e) { toast(e.message); return; }
    // lista agrupada por dia
    const shown = ws.filter(w => w.date >= addDays(today, -7));
    const days = [...new Set(shown.map(w => w.date))];
    $('#wlist', el).innerHTML = days.length ? days.map(d => `<div class="day-group"><p class="dgh ${d === today ? 'today' : ''}"><span>${relDay(d)}</span><span>${mins(shown.filter(w => w.date === d).reduce((a, w) => a + w.duration, 0))}</span></p><ul class="list">${shown.filter(w => w.date === d).map(w => `
      <li class="li ${w.done ? 'done' : ''}" data-id="${esc(w.id)}">${chk(w.done, 'Concluir ' + w.title)}<div class="main"><span class="t">${esc(w.title)}${w.date < today && !w.done ? '<span class="tag hot">não feito</span>' : ''}</span><span class="m">${[w.time, mins(w.duration), w.kind && esc(w.kind)].filter(Boolean).join(' · ')}</span></div>${acts()}</li>`).join('')}</ul></div>`).join('')
      : '<p class="empty">Nenhum treino planejado. Crie um e repita toda semana.</p>';
    // números da semana
    const mon = addDays(today, -((parseKey(today).getDay() + 6) % 7));
    const draw = () => {
      const wk = ws.filter(w => w.date >= mon && w.date <= addDays(mon, 6));
      const done = wk.filter(w => w.done);
      $('#fsum', el).textContent = `${done.length} de ${wk.length} treinos feitos nesta semana`;
      $('#ffig', el).innerHTML = [[`${done.length}/${wk.length}`, 'treinos feitos'], [mins(done.reduce((a, w) => a + w.duration, 0)), 'de treino'], [wk.length ? Math.round(done.length / wk.length * 100) + '%' : '—', 'de constância']].map(([b, l]) => `<div class="fig"><b>${esc(b)}</b><span>${l}</span></div>`).join('');
      const weeks = Array.from({ length: 8 }, (_, i) => addDays(mon, -7 * (7 - i)));
      const vals = weeks.map(s => ws.filter(w => w.done && w.date >= s && w.date <= addDays(s, 6)).reduce((a, w) => a + w.duration, 0));
      const max = Math.max(60, ...vals);
      $('#fweeks', el).innerHTML = weeks.map((s, i) => `<div class="hbar"><span class="sub">${s === mon ? 'Esta semana' : 'Sem. de ' + ddmm(s)}</span><div class="prog ${s === mon ? 'ok' : ''}"><i style="width:${(vals[i] / max * 100).toFixed(1)}%"></i></div><span class="amt">${mins(vals[i])}</span></div>`).join('');
    };
    draw();
    $('#wlist', el).onclick = e => {
      const b = e.target.closest('[data-a]'), li = e.target.closest('.li'); if (!b || !li) return;
      const w = ws.find(x => x.id === li.dataset.id); if (!w) return;
      if (b.dataset.a === 'toggle') { w.done = !w.done; li.classList.toggle('done', w.done); b.classList.toggle('on', w.done); b.setAttribute('aria-pressed', w.done); draw(); act(() => api('PATCH', '/api/workouts/' + w.id, { done: w.done })); }
      if (b.dataset.a === 'edit') edit(w);
      if (b.dataset.a === 'del') removeWithUndo('workouts', w.id, 'Treino removido', reload);
    };
  },
};

/* ================= FINANÇAS ================= */
let month = null;
const CATS = ['Alimentação', 'Moradia', 'Transporte', 'Saúde', 'Lazer', 'Educação', 'Compras', 'Contas', 'Renda', 'Outros'];
P.views.financas = {
  async render(el) {
    month ||= dkey().slice(0, 7);
    const [y, m] = month.split('-').map(Number);
    const from = month + '-01', to = P.dkey(new Date(y, m, 0)), today = dkey();
    const mname = new Date(y, m - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
    el.innerHTML = `<div class="phead"><div><h1>Finanças</h1><p>${mname.charAt(0).toUpperCase() + mname.slice(1)}</p></div>
      <div class="acts"><div class="daynav"><button class="ic" id="mp" aria-label="Mês anterior">${ICON.left}</button><button class="lbl" id="mt">${month === today.slice(0, 7) ? 'Este mês' : mname}</button><button class="ic" id="mn" aria-label="Próximo mês">${ICON.right}</button></div>
      <button class="btn pri" id="newTx">${ICON.plus} Novo lançamento</button></div></div>
      <section class="card" style="margin-bottom:20px"><div class="figs" id="xfig"></div></section>
      <div class="cols"><section class="card"><div class="chead"><h2>Lançamentos</h2><span class="sub" id="xcount"></span></div><div id="xlist"></div></section>
      <section class="card"><div class="chead"><h2>Gastos por categoria</h2></div><div class="hrows" id="xcat"></div></section></div>`;
    stagger(el);
    const shift = n => { const d = new Date(y, m - 1 + n, 1); month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; this.render(el); };
    $('#mp', el).onclick = () => shift(-1); $('#mn', el).onclick = () => shift(1);
    $('#mt', el).onclick = () => { month = today.slice(0, 7); this.render(el); };
    const reload = () => this.render(el);
    let txs = [];
    const edit = (t = {}) => form({
      title: t.id ? 'Editar lançamento' : 'Novo lançamento', submit: t.id ? 'Salvar' : 'Adicionar',
      fields: [
        { name: 'type', label: 'Tipo', type: 'select', value: t.type || 'out', options: [['out', 'Saída (gasto)'], ['in', 'Entrada']], half: true },
        { name: 'amount', label: 'Valor (R$)', type: 'money', value: t.amount ? (t.amount / 100).toFixed(2).replace('.', ',') : '', required: true, half: true, placeholder: '0,00' },
        { name: 'description', label: 'Descrição', value: t.description, required: true, max: 120 },
        { name: 'category', label: 'Categoria', value: t.category || '', list: [...new Set([...CATS, ...txs.map(x => x.category).filter(Boolean)])], half: true, max: 40 },
        { name: 'date', label: 'Data', type: 'date', value: t.date || (month === today.slice(0, 7) ? today : from), required: true, half: true },
      ],
      danger: t.id ? { label: 'Remover', onClick: () => removeWithUndo('transactions', t.id, 'Lançamento removido', reload) } : null,
      onSubmit: async d => { await (t.id ? api('PATCH', '/api/transactions/' + t.id, d) : api('POST', '/api/transactions', d)); reload(); },
    });
    $('#newTx', el).onclick = () => edit();
    try { txs = await api('GET', `/api/transactions?from=${from}&to=${to}`); } catch (e) { toast(e.message); return; }
    const inn = txs.filter(t => t.type === 'in').reduce((a, t) => a + t.amount, 0), out = txs.filter(t => t.type === 'out').reduce((a, t) => a + t.amount, 0);
    const daysSoFar = month === today.slice(0, 7) ? parseKey(today).getDate() : month < today.slice(0, 7) ? Number(to.slice(8)) : 0;
    $('#xfig', el).innerHTML = [[brl(inn), 'entradas', 'in'], [brl(out), 'saídas', 'out'], [brl(inn - out), 'saldo do mês', ''], [daysSoFar ? brl(Math.round(out / daysSoFar)) : '—', 'gasto médio por dia', '']]
      .map(([b, l, c]) => `<div class="fig"><b class="${c}">${esc(b)}</b><span>${l}</span></div>`).join('');
    $('#xcount', el).textContent = `${txs.length} ${txs.length === 1 ? 'lançamento' : 'lançamentos'}`;
    const days = [...new Set(txs.map(t => t.date))];
    $('#xlist', el).innerHTML = days.length ? days.map(d => {
      const list = txs.filter(t => t.date === d), dayOut = list.filter(t => t.type === 'out').reduce((a, t) => a + t.amount, 0);
      return `<div class="day-group"><p class="dgh ${d === today ? 'today' : ''}"><span>${relDay(d)}</span><span>${dayOut ? '−' + brl(dayOut) : ''}</span></p><ul class="list">${list.map(t => `
        <li class="li" data-id="${esc(t.id)}"><div class="main"><span class="t">${esc(t.description)}</span>${t.category ? `<span class="m">${esc(t.category)}</span>` : ''}</div><span class="amt ${t.type}">${t.type === 'in' ? '+' : '−'}${brl(t.amount)}</span>${acts()}</li>`).join('')}</ul></div>`;
    }).join('') : '<p class="empty">Nenhum lançamento neste mês.</p>';
    const cats = {};
    for (const t of txs) if (t.type === 'out') cats[t.category || 'Sem categoria'] = (cats[t.category || 'Sem categoria'] || 0) + t.amount;
    const sorted = Object.entries(cats).sort((a, b) => b[1] - a[1]), max = sorted[0]?.[1] || 1;
    $('#xcat', el).innerHTML = sorted.length ? sorted.map(([c, v]) => `<div class="hbar"><span>${esc(c)}</span><div class="prog"><i style="width:${(v / max * 100).toFixed(1)}%"></i></div><span class="amt">${brl(v)}</span></div><div class="sub" style="margin:-8px 0 0">${Math.round(v / out * 100)}% dos gastos</div>`).join('') : '<p class="empty">Sem gastos neste mês.</p>';
    $('#xlist', el).onclick = e => {
      const b = e.target.closest('[data-a]'), li = e.target.closest('.li'); if (!b || !li) return;
      const t = txs.find(x => x.id === li.dataset.id);
      if (b.dataset.a === 'edit') edit(t);
      if (b.dataset.a === 'del') removeWithUndo('transactions', t.id, 'Lançamento removido', reload);
    };
  },
};

/* ================= METAS ================= */
P.views.metas = {
  async render(el) {
    el.innerHTML = `<div class="phead"><div><h1>Metas</h1><p id="gsum">&nbsp;</p></div><div class="acts"><button class="btn pri" id="newG">${ICON.plus} Nova meta</button></div></div><div class="cards" id="gl"></div><div id="gdone"></div>`;
    let goals = [];
    const reload = () => this.render(el);
    const edit = (g = {}) => form({
      title: g.id ? 'Editar meta' : 'Nova meta', submit: g.id ? 'Salvar' : 'Criar meta',
      fields: [
        { name: 'title', label: 'Meta', value: g.title, required: true, max: 120, placeholder: 'Ex.: Ler 12 livros no ano' },
        { name: 'current', label: 'Valor atual', type: 'number', value: g.current ?? 0, required: true, half: true },
        { name: 'target', label: 'Alvo', type: 'number', value: g.target ?? '', required: true, half: true, min: 0 },
        { name: 'unit', label: 'Unidade', value: g.unit || '', half: true, max: 20, list: ['livros', 'km', 'R$', 'kg', 'horas', 'vezes', '%'] },
        { name: 'deadline', label: 'Prazo', type: 'date', value: g.deadline || '', half: true },
        { name: 'area', label: 'Área', value: g.area || '', max: 40, list: ['Pessoal', 'Trabalho', 'Finanças', 'Fitness', 'Saúde', 'Estudos'] },
      ],
      danger: g.id ? { label: 'Remover', onClick: () => removeWithUndo('goals', g.id, 'Meta removida', reload) } : null,
      onSubmit: async d => { const body = { ...d, deadline: d.deadline || null }; await (g.id ? api('PATCH', '/api/goals/' + g.id, body) : api('POST', '/api/goals', body)); reload(); },
    });
    $('#newG', el).onclick = () => edit();
    try { goals = await api('GET', '/api/goals'); } catch (e) { toast(e.message); return; }
    const open = goals.filter(g => !g.done_at), done = goals.filter(g => g.done_at), today = dkey();
    $('#gsum', el).textContent = `${open.length} em andamento · ${done.length} ${done.length === 1 ? 'concluída' : 'concluídas'}`;
    const step = g => g.target >= 1000 ? Math.pow(10, Math.floor(Math.log10(g.target)) - 1) : 1;
    const gcard = g => {
      const p = Math.max(0, Math.min(1, g.current / g.target));
      let dl = '';
      if (g.deadline && !g.done_at) { const n = Math.round((parseKey(g.deadline) - parseKey(today)) / 864e5); dl = n < 0 ? `<span class="tag hot">prazo passou</span>` : `<span class="tag">${n === 0 ? 'vence hoje' : `faltam ${n} ${n === 1 ? 'dia' : 'dias'}`}</span>`; }
      return `<section class="card hov" data-id="${esc(g.id)}"><div class="chead"><span class="sub">${esc(g.area || 'Meta')}${g.done_at ? ' <span class="tag ok">concluída</span>' : ''}</span>${dl}</div>
        <h2 style="margin:0 0 14px;font-size:19px;font-weight:600">${esc(g.title)}</h2>
        <div class="row1" style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px"><span class="big-money" style="font-size:34px">${Math.round(p * 100)}%</span><span class="sub">${num(g.current)} de ${num(g.target)} ${esc(g.unit)}</span></div>
        <div class="prog ${g.done_at ? 'ok' : ''}"><i style="width:${(p * 100).toFixed(1)}%"></i></div>
        <div class="quick" style="margin-top:16px"><span class="stepper"><button class="btn sm" data-a="dec" aria-label="Diminuir">−${num(step(g))}</button><button class="btn sm" data-a="inc" aria-label="Aumentar">+${num(step(g))}</button></span><span style="flex:1"></span><button class="ic" data-a="edit" aria-label="Editar">${ICON.edit}</button></div></section>`;
    };
    $('#gl', el).innerHTML = open.length ? open.map(gcard).join('') : '<p class="empty">Nenhuma meta em aberto. Crie uma para acompanhar o progresso.</p>';
    $('#gdone', el).innerHTML = done.length ? `<h2 style="margin:34px 0 16px;font-size:20px;font-weight:600">Concluídas</h2><div class="cards">${done.map(gcard).join('')}</div>` : '';
    stagger(el);
    el.onclick = e => {
      const b = e.target.closest('[data-a]'), c = e.target.closest('[data-id]'); if (!b || !c) return;
      const g = goals.find(x => x.id === c.dataset.id); if (!g) return;
      if (b.dataset.a === 'edit') return edit(g);
      const v = Math.round((g.current + (b.dataset.a === 'inc' ? 1 : -1) * step(g)) * 100) / 100;
      act(() => api('PATCH', '/api/goals/' + g.id, { current: v }), r => {
        if (!!r.done_at !== !!g.done_at) { if (r.done_at) toast('Meta concluída!'); reload(); return; }
        Object.assign(g, r);
        const p = Math.max(0, Math.min(1, g.current / g.target));
        $('.prog i', c).style.width = (p * 100).toFixed(1) + '%';
        $('.big-money', c).textContent = Math.round(p * 100) + '%';
        $('.row1 .sub', c).textContent = `${num(g.current)} de ${num(g.target)} ${g.unit}`;
      });
    };
  },
};

/* ================= EQUIPE ================= */
P.views.equipe = {
  async render(el) {
    el.innerHTML = `<div class="phead"><div><h1>Equipe</h1><p id="msum">&nbsp;</p></div><div class="acts"><button class="btn pri" id="newM">${ICON.plus} Novo membro</button></div></div><div class="cards" id="ml"></div>`;
    let members = [], tasks = [];
    const reload = () => this.render(el);
    const edit = (m = {}) => form({
      title: m.id ? 'Editar membro' : 'Novo membro', submit: m.id ? 'Salvar' : 'Adicionar',
      fields: [{ name: 'name', label: 'Nome', value: m.name, required: true, max: 60 }, { name: 'role', label: 'Função', value: m.role || '', half: true, max: 60 }, { name: 'contact', label: 'Contato (e-mail ou telefone)', value: m.contact || '', half: true, max: 120 }],
      danger: m.id ? { label: 'Remover', onClick: () => removeWithUndo('members', m.id, 'Membro removido', reload) } : null,
      onSubmit: async d => { await (m.id ? api('PATCH', '/api/members/' + m.id, d) : api('POST', '/api/members', d)); reload(); },
    });
    $('#newM', el).onclick = () => edit();
    try { [members, tasks] = await Promise.all([api('GET', '/api/members'), api('GET', '/api/tasks')]); } catch (e) { toast(e.message); return; }
    $('#msum', el).textContent = `${members.length} ${members.length === 1 ? 'pessoa' : 'pessoas'} · ${tasks.filter(t => !t.done && t.member_id).length} tarefas delegadas em aberto`;
    const projects = [...new Set(tasks.map(t => t.project).filter(Boolean))];
    $('#ml', el).innerHTML = members.length ? members.map(m => {
      const mine = tasks.filter(t => t.member_id === m.id && !t.done);
      return `<section class="card hov" data-id="${esc(m.id)}"><div class="member"><span class="avatar" style="background:${avatarColor(m.name)}">${esc(P.initials(m.name))}</span>
        <div style="flex:1"><h3>${esc(m.name)}</h3><div class="role">${esc(m.role || 'Sem função definida')}</div>${m.contact ? `<div class="sub">${esc(m.contact)}</div>` : ''}</div><button class="ic" data-a="edit" aria-label="Editar">${ICON.edit}</button></div>
        <p class="dgh" style="margin:18px 0 4px"><span>Tarefas em aberto</span><span>${mine.length}</span></p>
        <ul class="list">${mine.slice(0, 5).map(t => `<li class="li" data-t="${esc(t.id)}">${chk(false, 'Concluir ' + t.text)}<div class="main"><span class="t">${esc(t.text)}</span><span class="m">${[t.project && esc(t.project), t.due && 'até ' + ddmm(t.due)].filter(Boolean).join(' · ')}</span></div></li>`).join('') || '<li class="empty" style="font-size:15px">Nada pendente.</li>'}</ul>
        <div class="quick"><button class="btn sm" data-a="task">${ICON.plus} Tarefa para ${esc(m.name.split(' ')[0])}</button></div></section>`;
    }).join('') : '<p class="empty">Ninguém por aqui ainda. Adicione as pessoas com quem você trabalha para delegar tarefas.</p>';
    stagger(el);
    $('#ml', el).onclick = e => {
      const b = e.target.closest('[data-a]'), c = e.target.closest('[data-id]'); if (!b || !c) return;
      const m = members.find(x => x.id === c.dataset.id);
      if (b.dataset.a === 'edit') edit(m);
      if (b.dataset.a === 'task') P.forms.task({ member_id: m.id }, members, projects, reload);
      if (b.dataset.a === 'toggle') {
        const li = b.closest('.li'); li.classList.add('done'); b.classList.add('on');
        act(() => api('PATCH', '/api/tasks/' + li.dataset.t, { done: true }), () => { toast('Tarefa concluída'); setTimeout(reload, 700); });
      }
    };
  },
};
})();
