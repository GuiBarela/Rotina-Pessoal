'use strict';
/*
 * Camada de dados: atende as mesmas rotas que o servidor local atendia (/api/...),
 * mas lendo e gravando direto no Supabase. Assim as telas não precisaram mudar.
 * A segurança fica no banco: Row Level Security deixa cada usuário ver só o que é dele.
 */
(() => {
const C = window.PAINEL_CONFIG || {};
const configured = !!(C.supabaseUrl && C.supabaseAnonKey && window.supabase && !/SEU-PROJETO|COLE_AQUI/.test(C.supabaseUrl + C.supabaseAnonKey));
const sb = configured ? window.supabase.createClient(C.supabaseUrl, C.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }) : null;
const T = name => sb.from(name);

/* ---------- erros em português ---------- */
function dbError(e) {
  if (e instanceof L.AppError || e.status) return e;
  const m = (e && (e.message || e.error_description)) || String(e);
  const mk = (msg, status, extra) => Object.assign(new Error(msg), { status }, extra);
  if (/Failed to fetch|NetworkError|Load failed|network/i.test(m)) return mk('Sem conexão com o Supabase. Verifique a internet.', 0, { offline: true });
  if (/Invalid login credentials/i.test(m)) return mk('E-mail ou senha incorretos', 400);
  if (/Email not confirmed/i.test(m)) return mk('Confirme seu e-mail pelo link que enviamos antes de entrar.', 400);
  if (/User already registered/i.test(m)) return mk('Já existe uma conta com esse e-mail. Use "Entrar".', 400);
  if (/Signups not allowed|signup.*disabled/i.test(m)) return mk('Novas contas estão desativadas neste projeto.', 400);
  if (/rate limit|too many/i.test(m)) return mk('Muitas tentativas. Espere um pouco e tente de novo.', 429);
  if (/Password should be/i.test(m)) return mk('Senha fraca: use pelo menos 6 caracteres.', 400);
  if (/JWT|not authenticated|Auth session missing/i.test(m)) return mk('Sua sessão terminou. Entre de novo.', 401);
  if (/does not exist|Could not find the table|schema cache/i.test(m)) return mk('As tabelas não existem no Supabase. Rode o arquivo supabase/schema.sql no SQL Editor do projeto.', 500);
  if (/row-level security|permission denied/i.test(m)) return mk('Sem permissão para gravar. Confira se o supabase/schema.sql foi rodado inteiro.', 403);
  if (/check constraint|violates/i.test(m)) return mk('Valor fora do permitido: ' + m, 400);
  return mk(m, 500);
}
async function q(p) { const { data, error } = await p; if (error) throw dbError(error); return data; }
// Busca tudo, de 1000 em 1000 (limite padrão do Supabase por consulta).
async function all(build) {
  const out = [], step = 1000;
  for (let i = 0; ; i += step) { const rows = await q(build().range(i, i + step - 1)); out.push(...rows); if (rows.length < step) return out; }
}
async function insertMany(table, rows) { for (let i = 0; i < rows.length; i += 500) await q(T(table).insert(rows.slice(i, i + 500))); }

/* ---------- sessão ---------- */
let user = null;
async function requireUser() {
  const { data } = await sb.auth.getSession();
  user = data.session?.user || null;
  if (!user) throw Object.assign(new Error('Entre na sua conta para continuar'), { status: 401 });
  return user;
}
async function getSettings() { return L.settingsFromRows(await q(T('settings').select('key,value'))); }
async function saveSettings(n) {
  await q(T('settings').upsert(Object.keys(L.DEFAULT_SETTINGS).map(k => ({ user_id: user.id, key: k, value: String(n[k]) })), { onConflict: 'user_id,key' }));
  return n;
}
async function displayName() { const s = await getSettings(); return s.name || user.user_metadata?.name || (user.email || '').split('@')[0]; }

/* ---------- rotas ---------- */
const routes = [];
const route = (m, p, h, pub = false) => routes.push({ m, re: new RegExp('^' + p.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), h, pub });
async function request(method, url, body) {
  if (!sb) throw Object.assign(new Error('O Supabase ainda não foi configurado (public/js/config.js).'), { status: 503 });
  const u = new URL(url, location.origin);
  const r = routes.find(x => x.m === method && x.re.test(u.pathname));
  if (!r) throw new Error(`Rota não encontrada: ${method} ${u.pathname}`);
  try {
    if (!r.pub) await requireUser();
    return await r.h({ params: r.re.exec(u.pathname).groups || {}, query: u.searchParams, body: body || {} });
  } catch (e) { throw dbError(e); }
}
const one = async (table, id, what) => { const r = await q(T(table).select('*').eq('id', id).is('deleted_at', null).maybeSingle()); if (!r) throw L.notFound(what); return r; };
const softDelete = async (table, id, what) => { const r = await q(T(table).update({ deleted_at: L.nowStamp() }).eq('id', id).is('deleted_at', null).select('id')); if (!r.length) throw L.notFound(what); return { ok: true }; };
const restore = async (table, id, what) => { const r = await q(T(table).update({ deleted_at: null }).eq('id', id).select('id')); if (!r.length) throw L.notFound(what); return { ok: true }; };

/* conta */
route('GET', '/api/auth/status', async () => {
  const { data } = await sb.auth.getSession();
  user = data.session?.user || null;
  return { hasUser: true, name: '', user: user ? { id: user.id, name: await displayName(), email: user.email } : null };
}, true);
route('POST', '/api/auth/setup', async ({ body }) => {
  const name = L.text(body.name, 'Nome', 40), email = L.email(body.email), password = L.password(body.password);
  const { data, error } = await sb.auth.signUp({ email, password, options: { data: { name }, emailRedirectTo: location.origin + location.pathname } });
  if (error) throw error;
  if (!data.session) return { confirm: true, email };
  user = data.session.user;
  await saveSettings(L.cleanSettings({ name }, L.DEFAULT_SETTINGS));
  return { user: { id: user.id, name, email } };
}, true);
route('POST', '/api/auth/login', async ({ body }) => {
  const { data, error } = await sb.auth.signInWithPassword({ email: L.email(body.email), password: String(body.password || '') });
  if (error) throw error;
  user = data.user;
  return { user: { id: user.id, name: await displayName(), email: user.email } };
}, true);
route('POST', '/api/auth/forgot', async ({ body }) => {
  const { error } = await sb.auth.resetPasswordForEmail(L.email(body.email), { redirectTo: location.origin + location.pathname });
  if (error) throw error;
  return { ok: true };
}, true);
route('POST', '/api/auth/new-password', async ({ body }) => {
  const { error } = await sb.auth.updateUser({ password: L.password(body.password) });
  if (error) throw error;
  return { ok: true };
});
route('POST', '/api/auth/logout', async () => { await sb.auth.signOut(); user = null; return { ok: true }; }, true);
route('PATCH', '/api/auth/account', async ({ body }) => {
  const name = L.text(body.name, 'Nome', 40);
  if (body.newPassword) {
    const pw = L.password(body.newPassword);
    const check = await sb.auth.signInWithPassword({ email: user.email, password: String(body.currentPassword || '') });
    if (check.error) throw L.bad('Senha atual incorreta');
    const { error } = await sb.auth.updateUser({ password: pw });
    if (error) throw error;
  }
  await saveSettings(L.cleanSettings({ name }, await getSettings()));
  await sb.auth.updateUser({ data: { name } });
  return { id: user.id, name };
});

/* ajustes */
route('GET', '/api/settings', () => getSettings());
route('PATCH', '/api/settings', async ({ body }) => saveSettings(L.cleanSettings(body, await getSettings())));

/* tela Hoje */
route('GET', '/api/overview', async ({ query }) => {
  const d = L.date(query.get('date') || L.dateKey());
  const [logs, events, tasks, habits, workouts, spent, goals, name] = await Promise.all([
    q(T('habit_log').select('habit_id').eq('date', d)),
    q(T('events').select('*').is('deleted_at', null).eq('date', d)),
    q(T('tasks').select('*').is('deleted_at', null).eq('done', false).not('due', 'is', null).lte('due', d)),
    q(T('habits').select('id,name,position,created_at').is('deleted_at', null)),
    q(T('workouts').select('*').is('deleted_at', null).eq('date', d)),
    q(T('transactions').select('*').is('deleted_at', null).eq('type', 'out').eq('date', d)),
    q(T('goals').select('*').is('deleted_at', null).is('done_at', null)),
    displayName(),
  ]);
  const logged = new Set(logs.map(r => r.habit_id));
  return {
    date: d, name,
    events: events.sort(L.ENTITIES.events.sort),
    tasks: tasks.map(L.taskOut).sort((a, b) => a.due.localeCompare(b.due) || (b.priority - a.priority) || a.created_at.localeCompare(b.created_at)),
    habits: habits.sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at)).map(h => ({ id: h.id, name: h.name, done: logged.has(h.id) })),
    workouts: workouts.sort(L.ENTITIES.workouts.sort),
    spending: { total: spent.reduce((a, t) => a + t.amount, 0), items: spent.sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 3) },
    goals: goals.sort(L.ENTITIES.goals.sort).slice(0, 4),
  };
});

/* dia (autocuidado) */
async function listTasks() {
  const since = L.addDays(L.dateKey(), -7);
  const rows = await q(T('tasks').select('*').is('deleted_at', null).or(`done.eq.false,done_at.gte.${since}`));
  return L.sortTasks(rows.map(L.taskOut));
}
async function habitsWithLogs(d) {
  const hs = (await q(T('habits').select('*').is('deleted_at', null))).sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at));
  if (!hs.length) return [];
  const logs = await all(() => T('habit_log').select('habit_id,date').in('habit_id', hs.map(h => h.id)).order('date').order('habit_id'));
  return hs.map(h => L.habitView(h, logs.filter(l => l.habit_id === h.id).map(l => l.date), d));
}
route('GET', '/api/day/:date', async ({ params }) => {
  const d = L.date(params.date), today = L.dateKey();
  const [settings, rlog, routine, tasks, habits, day, focus] = await Promise.all([
    getSettings(), q(T('routine_log').select('routine_id').eq('date', d)), all(() => T('routine').select('*').order('id')),
    listTasks(), habitsWithLogs(d), q(T('days').select('water,mood,note').eq('date', d).maybeSingle()),
    q(T('focus_sessions').select('minutes,kind').eq('date', d).neq('kind', 'break')),
  ]);
  return {
    date: d, today, settings, routine: L.routineForDay(routine, rlog.map(r => r.routine_id), d, today), tasks, habits,
    day: day || { water: 0, mood: '', note: '' }, focus: { minutes: focus.reduce((a, f) => a + f.minutes, 0), sessions: focus.length },
  };
});
route('PATCH', '/api/day/:date', async ({ params, body }) => {
  const d = L.date(params.date);
  const cur = (await q(T('days').select('water,mood,note').eq('date', d).maybeSingle())) || { water: 0, mood: '', note: '' };
  if ('water' in body) cur.water = L.int(body.water, 'Água', 0, 40);
  if ('mood' in body) { if (!L.MOODS.includes(body.mood)) throw L.bad('Humor inválido'); cur.mood = body.mood; }
  if ('note' in body) { if (typeof body.note !== 'string' || body.note.length > 20000) throw L.bad('Nota inválida'); cur.note = body.note; }
  await q(T('days').upsert({ user_id: user.id, date: d, ...cur, updated_at: L.nowStamp() }, { onConflict: 'user_id,date' }));
  return cur;
});
route('GET', '/api/stats', async ({ query }) => {
  const n = L.int(query.get('days') || 30, 'Dias', 7, 366), today = L.dateKey(), from = L.addDays(today, -(n - 1));
  const [settings, routine, habits, rlog, hlog, days, focus] = await Promise.all([
    getSettings(),
    all(() => T('routine').select('id,days,created_at,deleted_at').order('id')),
    all(() => T('habits').select('id,created_at,deleted_at').order('id')),
    all(() => T('routine_log').select('date,routine_id').gte('date', from).lte('date', today).order('date').order('routine_id')),
    all(() => T('habit_log').select('date,habit_id').gte('date', from).lte('date', today).order('date').order('habit_id')),
    q(T('days').select('date,water,mood').gte('date', from).lte('date', today)),
    all(() => T('focus_sessions').select('date,minutes,kind').gte('date', from).lte('date', today).order('id')),
  ]);
  return L.computeStats(n, today, settings, { routine, habits, rlog, hlog, days, focus });
});

/* rotina */
route('POST', '/api/routine', async ({ body }) => {
  const r = { id: L.newId(), time: L.time(body.time), text: L.text(body.text, 'Texto'), days: L.weekdays(body.days ?? '0123456'), created_at: L.nowStamp() };
  await q(T('routine').insert(r));
  return { id: r.id, time: r.time, text: r.text, days: r.days, done: false };
});
route('PATCH', '/api/routine/:id', async ({ params, body }) => {
  const r = await one('routine', params.id, 'Passo');
  const up = { time: 'time' in body ? L.time(body.time) : r.time, text: 'text' in body ? L.text(body.text, 'Texto') : r.text, days: 'days' in body ? L.weekdays(body.days) : r.days };
  await q(T('routine').update(up).eq('id', r.id));
  return { id: r.id, ...up };
});
route('DELETE', '/api/routine/:id', ({ params }) => softDelete('routine', params.id, 'Passo'));
route('POST', '/api/routine/:id/restore', ({ params }) => restore('routine', params.id, 'Passo'));
route('PUT', '/api/routine/:id/done/:date', async ({ params, body }) => {
  const d = L.date(params.date);
  if (body.done) await q(T('routine_log').upsert({ user_id: user.id, date: d, routine_id: params.id, done_at: L.nowStamp() }, { onConflict: 'date,routine_id', ignoreDuplicates: true }));
  else await q(T('routine_log').delete().eq('date', d).eq('routine_id', params.id));
  return { done: !!body.done };
});

/* tarefas */
async function memberId(v) {
  if (v == null || v === '') return null;
  if (typeof v !== 'string' || !(await q(T('members').select('id').eq('id', v).is('deleted_at', null).maybeSingle()))) throw L.bad('Responsável não encontrado');
  return v;
}
route('GET', '/api/tasks', () => listTasks());
route('POST', '/api/tasks/clear-done', async () => {
  const rows = await q(T('tasks').update({ deleted_at: L.nowStamp() }).eq('done', true).is('deleted_at', null).select('id'));
  return { ids: rows.map(r => r.id) };
});
route('POST', '/api/tasks/restore', async ({ body }) => {
  if (!Array.isArray(body.ids) || body.ids.some(i => typeof i !== 'string')) throw L.bad('Lista de ids inválida');
  if (body.ids.length) await q(T('tasks').update({ deleted_at: null }).in('id', body.ids));
  return { ok: true };
});
route('POST', '/api/tasks', async ({ body }) => {
  const t = { id: L.newId(), text: L.text(body.text, 'Tarefa', 300), priority: body.priority ? 1 : 0, due: L.optDate(body.due), project: L.optText(40)(body.project), member_id: await memberId(body.member_id), done: false, created_at: L.nowStamp(), done_at: null };
  await q(T('tasks').insert(t));
  return L.taskOut(t);
});
route('PATCH', '/api/tasks/:id', async ({ params, body }) => {
  const t = await one('tasks', params.id, 'Tarefa');
  if ('text' in body) t.text = L.text(body.text, 'Tarefa', 300);
  if ('priority' in body) t.priority = body.priority ? 1 : 0;
  if ('due' in body) t.due = L.optDate(body.due);
  if ('project' in body) t.project = L.optText(40)(body.project);
  if ('member_id' in body) t.member_id = await memberId(body.member_id);
  if ('done' in body && !!body.done !== !!t.done) { t.done = !!body.done; t.done_at = body.done ? L.nowStamp() : null; }
  await q(T('tasks').update({ text: t.text, priority: t.priority, due: t.due, project: t.project, member_id: t.member_id, done: t.done, done_at: t.done_at }).eq('id', t.id));
  return L.taskOut(t);
});
route('DELETE', '/api/tasks/:id', ({ params }) => softDelete('tasks', params.id, 'Tarefa'));
route('POST', '/api/tasks/:id/restore', ({ params }) => restore('tasks', params.id, 'Tarefa'));

/* hábitos */
route('POST', '/api/habits', async ({ body }) => {
  const last = await q(T('habits').select('position').order('position', { ascending: false }).limit(1));
  const h = { id: L.newId(), name: L.text(body.name, 'Nome do hábito', 60), position: (last[0]?.position ?? -1) + 1, created_at: L.nowStamp() };
  await q(T('habits').insert(h));
  return L.habitView(h, [], L.date(body.date ?? L.dateKey()));
});
route('PATCH', '/api/habits/:id', async ({ params, body }) => {
  await one('habits', params.id, 'Hábito');
  const name = L.text(body.name, 'Nome do hábito', 60);
  await q(T('habits').update({ name }).eq('id', params.id));
  return { id: params.id, name };
});
route('DELETE', '/api/habits/:id', ({ params }) => softDelete('habits', params.id, 'Hábito'));
route('POST', '/api/habits/:id/restore', ({ params }) => restore('habits', params.id, 'Hábito'));
route('PUT', '/api/habits/:id/done/:date', async ({ params, body }) => {
  const d = L.date(params.date);
  const h = await q(T('habits').select('*').eq('id', params.id).maybeSingle());
  if (!h) throw L.notFound('Hábito');
  if (body.done) await q(T('habit_log').upsert({ user_id: user.id, habit_id: h.id, date: d }, { onConflict: 'habit_id,date', ignoreDuplicates: true }));
  else await q(T('habit_log').delete().eq('habit_id', h.id).eq('date', d));
  const dates = (await all(() => T('habit_log').select('date').eq('habit_id', h.id).order('date'))).map(r => r.date);
  return L.habitView(h, dates, L.date(body.view ?? d));
});

/* foco */
route('POST', '/api/focus', async ({ body }) => {
  const d = L.date(body.date), minutes = L.int(body.minutes, 'Minutos', 1, 600);
  const kind = ['focus', 'long', 'break'].includes(body.kind) ? body.kind : 'focus';
  await q(T('focus_sessions').insert({ date: d, minutes, kind, ended_at: L.nowStamp() }));
  const rows = await q(T('focus_sessions').select('minutes').eq('date', d).neq('kind', 'break'));
  return { minutes: rows.reduce((a, r) => a + r.minutes, 0), sessions: rows.length };
});

/* cadastros simples */
for (const [name, e] of Object.entries(L.ENTITIES)) {
  route('GET', `/api/${name}`, async ({ query }) => {
    const from = e.range && query.get('from') ? L.date(query.get('from')) : null, to = e.range && query.get('to') ? L.date(query.get('to')) : null;
    const build = () => { let b = T(name).select('*').is('deleted_at', null); if (from) b = b.gte('date', from); if (to) b = b.lte('date', to); return b.order('id'); };
    const rows = await all(build);
    return rows.map(r => { const o = { ...r }; delete o.user_id; delete o.deleted_at; return o; }).sort(e.sort);
  });
  route('POST', `/api/${name}`, async ({ body }) => {
    const row = await q(T(name).insert(L.buildEntity(name, body)).select('*').single());
    delete row.user_id; delete row.deleted_at; return row;
  });
  route('PATCH', `/api/${name}/:id`, async ({ params, body }) => {
    const cur = await one(name, params.id, e.label);
    const row = await q(T(name).update(L.patchEntity(name, cur, body)).eq('id', cur.id).select('*').single());
    delete row.user_id; delete row.deleted_at; return row;
  });
  route('DELETE', `/api/${name}/:id`, ({ params }) => softDelete(name, params.id, e.label));
  route('POST', `/api/${name}/:id/restore`, ({ params }) => restore(name, params.id, e.label));
}

/* backup */
async function exportAll() {
  const tables = {};
  for (const t of L.TABLES) {
    const order = { settings: 'key', routine_log: 'date', habit_log: 'date', days: 'date', focus_sessions: 'id' }[t] || 'id';
    tables[t] = await all(() => T(t).select(L.COLS[t].join(',')).order(order).order(L.COLS[t][0]));
  }
  return { app: 'painel-rotina', version: L.VERSION, exported_at: L.nowStamp(), tables };
}
async function wipe(keepSettings) {
  for (const t of [...L.TABLES].reverse()) { if (keepSettings && t === 'settings') continue; await q(T(t).delete().not('user_id', 'is', null)); }
}
async function load(tables) {
  for (const t of L.TABLES) {
    const rows = (tables[t] || []).map(r => ({ ...r, user_id: user.id }));
    if (t === 'settings') { if (rows.length) await q(T('settings').upsert(rows, { onConflict: 'user_id,key' })); }
    else await insertMany(t, rows);
  }
}
route('GET', '/api/export', exportAll);
route('POST', '/api/import', async ({ body }) => {
  const tables = L.normalizeBackup(body);
  await wipe(false);
  await load(tables);
  return { ok: true };
});
route('POST', '/api/reset', async ({ body }) => {
  await wipe(true);
  if (body.sample) await load(L.sampleData(undefined, window.I18N?.tr));
  return { ok: true };
});

window.DB = { configured, request, onAuth: fn => sb && sb.auth.onAuthStateChange((ev, session) => fn(ev, session)), config: C };
})();
