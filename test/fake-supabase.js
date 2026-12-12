'use strict';
/*
 * Supabase falso, em memória, só para testes. Imita o que o painel usa do supabase-js:
 * from(tabela) com select/insert/upsert/update/delete, filtros eq/neq/gte/lte/is/in/not/or,
 * order/range/limit/maybeSingle/single, e auth (signUp, signInWithPassword, signOut, updateUser...).
 * Também imita o RLS: cada usuário só enxerga as próprias linhas.
 */
(function (root) {
const PK = { settings: ['user_id', 'key'], routine_log: ['date', 'routine_id'], habit_log: ['habit_id', 'date'], days: ['user_id', 'date'] };
const DEFAULTS = {
  routine: { days: '0123456', deleted_at: null }, tasks: { done: false, priority: 0, due: null, project: '', member_id: null, done_at: null, deleted_at: null },
  habits: { position: 0, deleted_at: null }, days: { water: 0, mood: '', note: '', updated_at: null }, focus_sessions: { kind: 'focus' },
  events: { time: null, duration: 60, place: '', updated_at: null, deleted_at: null }, notes: { title: '', body: '', pinned: false, updated_at: null, deleted_at: null },
  workouts: { time: null, duration: 30, kind: '', done: false, updated_at: null, deleted_at: null }, transactions: { category: '', type: 'out', updated_at: null, deleted_at: null },
  goals: { current: 0, target: 1, unit: '', deadline: null, area: '', updated_at: null, done_at: null, deleted_at: null }, members: { role: '', contact: '', updated_at: null, deleted_at: null },
};
function create() {
  const db = {}, users = [];
  let session = null, seq = 1;
  const uid = () => session && session.user.id;
  const clone = o => JSON.parse(JSON.stringify(o));
  const keyOf = (t, r) => (PK[t] || ['id']).map(c => r[c]).join('|');
  class Q {
    constructor(t) { this.t = t; this.op = 'select'; this.filters = []; this.orders = []; this.rng = null; this.sg = null; this.ret = false; this.cols = '*'; }
    select(cols = '*') { if (this.op === 'select') this.cols = cols; else this.ret = true; return this; }
    insert(rows) { this.op = 'insert'; this.rows = [].concat(rows); return this; }
    upsert(rows, opt = {}) { this.op = 'upsert'; this.rows = [].concat(rows); this.opt = opt; return this; }
    update(v) { this.op = 'update'; this.val = v; return this; }
    delete() { this.op = 'delete'; return this; }
    eq(c, v) { this.filters.push(r => r[c] === v); return this; }
    neq(c, v) { this.filters.push(r => r[c] !== v); return this; }
    gte(c, v) { this.filters.push(r => r[c] != null && r[c] >= v); return this; }
    lte(c, v) { this.filters.push(r => r[c] != null && r[c] <= v); return this; }
    is(c, v) { this.filters.push(r => (r[c] ?? null) === v); return this; }
    in(c, vs) { this.filters.push(r => vs.includes(r[c])); return this; }
    not(c, op, v) { if (op !== 'is') throw new Error('not() só com is'); this.filters.push(r => (r[c] ?? null) !== v); return this; }
    or(expr) {
      const parts = expr.split(',').map(p => { const [c, op, ...rest] = p.split('.'); const v = rest.join('.'); return r => op === 'eq' ? String(r[c]) === v : op === 'gte' ? r[c] != null && String(r[c]) >= v : false; });
      this.filters.push(r => parts.some(f => f(r))); return this;
    }
    order(c, o = {}) { this.orders.push([c, o.ascending !== false]); return this; }
    range(a, b) { this.rng = [a, b]; return this; }
    limit(n) { this.rng = [0, n - 1]; return this; }
    maybeSingle() { this.sg = 'maybe'; return this; }
    single() { this.sg = 'one'; return this; }
    then(res, rej) { return Promise.resolve().then(() => this.exec()).then(res, rej); }
    pick(r) { if (this.cols === '*') { return clone(r); } const o = {}; for (const c of this.cols.split(',')) o[c.trim()] = r[c.trim()] ?? null; return o; }
    exec() {
      const T = db[this.t] ||= [];
      const me = uid();
      const match = r => r.user_id === me && this.filters.every(f => f(r));
      let data = null;
      const err = message => ({ data: null, error: { message } });
      const add = row => {
        const r = { ...(DEFAULTS[this.t] || {}), user_id: row.user_id ?? me, ...clone(row) };
        if (!me || r.user_id !== me) return 'new row violates row-level security policy';
        if (this.t === 'focus_sessions' && r.id == null) r.id = seq++;
        if (T.some(x => keyOf(this.t, x) === keyOf(this.t, r))) return 'duplicate key value violates unique constraint';
        T.push(r); return r;
      };
      if (this.op === 'select') data = T.filter(match);
      else if (this.op === 'insert') { data = []; for (const row of this.rows) { const r = add(row); if (typeof r === 'string') return err(r); data.push(r); } }
      else if (this.op === 'upsert') {
        data = [];
        for (const row of this.rows) {
          const cols = (this.opt.onConflict || 'id').split(','), full = { user_id: me, ...row };
          const ex = T.find(x => x.user_id === me && cols.every(c => x[c] === full[c]));
          if (ex) { if (!this.opt.ignoreDuplicates) Object.assign(ex, clone(row)); data.push(ex); }
          else { const r = add(row); if (typeof r === 'string') return err(r); data.push(r); }
        }
      } else if (this.op === 'update') { data = T.filter(match); for (const r of data) Object.assign(r, clone(this.val)); }
      else if (this.op === 'delete') { data = T.filter(match); db[this.t] = T.filter(r => !data.includes(r)); }
      if (this.op !== 'select' && !this.ret) return { data: null, error: null };
      data = data.slice();
      if (this.orders.length) data.sort((a, b) => { for (const [c, asc] of this.orders) { const x = a[c], y = b[c]; if (x === y) continue; const s = x == null ? 1 : y == null ? -1 : x < y ? -1 : 1; return asc ? s : -s; } return 0; });
      if (this.rng) data = data.slice(this.rng[0], this.rng[1] + 1);
      data = data.map(r => this.pick(r));
      if (this.sg === 'maybe') { if (data.length > 1) return err('multiple rows'); data = data[0] || null; }
      if (this.sg === 'one') { if (data.length !== 1) return err('JSON object requested, multiple (or no) rows returned'); data = data[0]; }
      return { data, error: null };
    }
  }
  const auth = {
    getSession: async () => ({ data: { session } }),
    signUp: async ({ email, password, options }) => {
      if (users.some(u => u.email === email)) return { data: {}, error: { message: 'User already registered' } };
      const u = { id: (root.crypto || require('node:crypto')).randomUUID(), email, password, user_metadata: { ...(options && options.data) } };
      users.push(u); session = { user: u };
      return { data: { session, user: u }, error: null };
    },
    signInWithPassword: async ({ email, password }) => {
      const u = users.find(x => x.email === email && x.password === password);
      if (!u) return { data: {}, error: { message: 'Invalid login credentials' } };
      session = { user: u }; return { data: { user: u, session }, error: null };
    },
    signOut: async () => { session = null; return { error: null }; },
    updateUser: async p => { if (!session) return { error: { message: 'Auth session missing!' } }; if (p.password) session.user.password = p.password; if (p.data) Object.assign(session.user.user_metadata, p.data); return { data: { user: session.user }, error: null }; },
    resetPasswordForEmail: async () => ({ error: null }),
    onAuthStateChange() { return { data: { subscription: { unsubscribe() {} } } }; },
  };
  return { createClient: () => ({ from: t => new Q(t), auth }), _db: db, _users: users };
}
const api = { create };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FakeSupabase = api;
})(typeof window !== 'undefined' ? window : globalThis);
