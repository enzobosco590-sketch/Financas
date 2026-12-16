/* Horário Marcado — agenda online para salões e barbearias.
   Sem config.js preenchido (ou com ?demo no endereço) roda em modo demonstração, com os dados no aparelho.
   Com config.js preenchido usa o banco na nuvem (Supabase, ver supabase.sql): cliente e dono veem a mesma agenda. */
'use strict';

// ---------- utilidades ----------
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => (Math.random() * 16 | 0).toString(16)));
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
const toMin = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const toHM = m => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const money = v => (Number(v) || 0).toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'});
const today = () => ymd(new Date());
const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const WD = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const fmtDay = s => { const d = parseYmd(s); return `${WD[d.getDay()]}, ${d.getDate()} de ${MES[d.getMonth()]}`; };
const digits = s => String(s || '').replace(/\D/g, '');
const waLink = (phone, text) => { let p = digits(phone); if (p && p.length <= 11) p = '55' + p; return `https://wa.me/${p}?text=${encodeURIComponent(text)}`; };
const fmtPhone = s => { const p = digits(s); return p.length === 11 ? `(${p.slice(0, 2)}) ${p.slice(2, 7)}-${p.slice(7)}` : p.length === 10 ? `(${p.slice(0, 2)}) ${p.slice(2, 6)}-${p.slice(6)}` : s; };
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 2200); }
function slugify(s) { return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'salao'; }

// ---------- dados (modo demonstração: tudo no aparelho) ----------
const KEY = 'horario-marcado-v1';
let DB;
function seed() {
  const t = today();
  const pros = [
    {id: 'p1', name: 'Zé', days: [2, 3, 4, 5, 6], start: '09:00', end: '19:00', lunchStart: '12:00', lunchEnd: '13:00'},
    {id: 'p2', name: 'Lucas', days: [1, 2, 3, 4, 5, 6], start: '10:00', end: '20:00', lunchStart: '13:00', lunchEnd: '14:00'}
  ];
  const services = [
    {id: 's1', name: 'Corte masculino', price: 40, dur: 30},
    {id: 's2', name: 'Barba', price: 30, dur: 30},
    {id: 's3', name: 'Corte + barba', price: 60, dur: 60},
    {id: 's4', name: 'Sobrancelha', price: 15, dur: 15},
    {id: 's5', name: 'Pigmentação', price: 50, dur: 45}
  ];
  const people = [['Carlos Souza', '18991234567'], ['Rafael Lima', '18997654321'], ['Pedro Alves', '18996543210'], ['João Mendes', '18995432109'], ['Bruno Costa', '18994321098'], ['Marcos Dias', '18993210987'], ['Thiago Rocha', '18992109876']];
  const appts = [];
  const mk = (date, time, s, p, c, status) => {
    const sv = services.find(x => x.id === s);
    appts.push({id: uid(), date, time, dur: sv.dur, serviceId: s, proId: p, client: people[c][0], phone: people[c][1], price: sv.price, status, origin: 'online', created: Date.now()});
  };
  // histórico dos últimos 60 dias para o relatório
  for (let i = 60; i >= 1; i--) {
    const d = addDays(t, -i), wd = parseYmd(d).getDay();
    if (wd === 0) continue;
    const n = 2 + (i % 4);
    for (let k = 0; k < n; k++) {
      const c = (i * 3 + k) % people.length;
      if (c === 6 && i < 40) continue; // Thiago "sumiu" há mais de 40 dias
      const st = (i + k) % 11 === 0 ? 'faltou' : 'concluido';
      mk(d, toHM(toMin('10:00') + k * 60 + (wd === 1 ? 60 : 0)), ['s1', 's3', 's2', 's1', 's4'][(i + k) % 5], (wd === 1 || k % 2) ? 'p2' : 'p1', c, st);
    }
  }
  // hoje e amanhã
  const wdT = parseYmd(t).getDay();
  const pT = wdT === 1 ? 'p2' : 'p1';
  mk(t, '10:00', 's1', 'p2', 0, 'confirmado');
  mk(t, '14:00', 's3', pT, 1, 'confirmado');
  mk(t, '16:30', 's2', 'p2', 2, 'confirmado');
  const tm = addDays(t, 1);
  mk(tm, '11:00', 's1', 'p2', 3, 'confirmado');
  mk(tm, '15:00', 's3', 'p2', 4, 'confirmado');
  return {
    salons: [{
      id: 'demo', slug: 'barbearia-modelo', name: 'Barbearia Modelo', city: 'Birigui - SP', address: 'Rua Exemplo, 123 - Centro',
      whatsapp: '18990000000', step: 30, minNotice: 60, maxDays: 21, active: true, plan: 79, paidUntil: addDays(t, 20),
      services, pros, appts, blocks: []
    }]
  };
}
// Barbearia Dom Gabriel (Birigui): piloto. Na demonstração entra com alguns agendamentos de exemplo.
function domGabriel() {
  const sv = [['Barba', 'Barba', 30, 53], ['Barba', 'Pigmentação barba', 10, 25], ['Cabelo', 'Acabamento', 10, 25], ['Cabelo', 'Botox', 10, 100], ['Cabelo', 'Cabelo', 30, 55],
    ['Combo', 'Cabelo + barba', 60, 86], ['Combo', 'Cabelo + barba + sobrancelha', 60, 100], ['Combo', 'Cabelo + sobrancelha', 30, 68], ['Combo', 'Barba + pigmentação', 30, 65], ['Combo', 'Depilação nariz + orelha', 10, 35],
    ['Combo', '4 cabelos', 30, 170], ['Combo', '4 barbas', 30, 160], ['Combo', '2 cabelos + 4 barbas', 30, 230], ['Depilação', 'Depilação nariz', 5, 20], ['Depilação', 'Depilação orelha', 5, 20], ['Sobrancelha', 'Sobrancelha', 5, 22]]
    .map(([cat, name, dur, price], i) => ({id: 'dg-s' + i, cat, name, dur, price, active: true}));
  const pros = [{id: 'dg-p1', name: 'Gabriel', days: [2, 3, 4, 5, 6], start: '09:00', end: '19:00', lunchStart: '12:00', lunchEnd: '13:00', active: true},
    {id: 'dg-p2', name: 'Ítalo', days: [2, 3, 4, 5, 6], start: '09:00', end: '19:00', lunchStart: '12:00', lunchEnd: '13:00', active: true}];
  const appts = [], t = today();
  const ppl = [['Lucas Martins', '18991110001'], ['Felipe Araújo', '18991110002'], ['Gustavo Reis', '18991110003'], ['Vinícius Prado', '18991110004'], ['Matheus Lopes', '18991110005']];
  const mk = (date, time, si, pi, c, status) => appts.push({id: uid(), date, time, dur: sv[si].dur, serviceId: sv[si].id, proId: pros[pi].id, client: ppl[c][0], phone: ppl[c][1], price: sv[si].price, status, origin: 'online', created: Date.now()});
  for (let i = 30; i >= 1; i--) { const d = addDays(t, -i), wd = parseYmd(d).getDay(); if (wd < 2) continue; mk(d, '10:00', [4, 5, 0][i % 3], i % 2, i % 5, i % 9 === 0 ? 'faltou' : 'concluido'); mk(d, '15:00', [5, 4, 6][i % 3], (i + 1) % 2, (i + 2) % 5, 'concluido'); }
  for (let k = 0; k < 4; k++) { let d = addDays(t, k); if (parseYmd(d).getDay() < 2) continue; mk(d, '14:00', 4, 0, k % 5, 'confirmado'); mk(d, '16:00', 5, 1, (k + 1) % 5, 'confirmado'); }
  return {id: 'dom-gabriel', slug: 'dom-gabriel', name: 'Barbearia Dom Gabriel', city: 'Birigui - SP', address: 'Rua Nilo Peçanha, 410 - Centro', logo: 'saloes/dom-gabriel-logo.jpg',
    whatsapp: '18996482162', step: 30, minNotice: 60, maxDays: 21, active: true, plan: 79, paidUntil: addDays(t, 30), services: sv, pros, appts, blocks: []};
}
function load() {
  try { DB = JSON.parse(localStorage.getItem(KEY)); } catch (e) { DB = null; }
  if (!DB || !DB.salons) { DB = seed(); }
  if (!DB.salons.some(s => s.slug === 'dom-gabriel')) { DB.salons.unshift(domGabriel()); localStorage.setItem(KEY + ':cur', 'dom-gabriel'); }
  save();
}
function save() { localStorage.setItem(KEY, JSON.stringify(DB)); }
const curSalonId = () => localStorage.getItem(KEY + ':cur') || DB.salons[0]?.id;
const salon = (id = curSalonId()) => DB.salons.find(s => s.id === id) || DB.salons[0];
const bySlug = slug => DB.salons.find(s => s.slug === slug);

// ---------- nuvem (Supabase). Ativa quando config.js tem url e anonKey ----------
const CF = window.HM_CONFIG || {};
const CLOUD = !!(CF.url && CF.anonKey) && !/[?&]demo\b/.test(location.search);
const sess = {
  get() { try { return JSON.parse(localStorage.getItem('hm:sess')); } catch (e) { return null; } },
  set(s) { s ? localStorage.setItem('hm:sess', JSON.stringify(s)) : localStorage.removeItem('hm:sess'); }
};
function keepSession(j) { sess.set({access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Math.floor(Date.now() / 1000) + (j.expires_in || 3600), email: j.user?.email || sess.get()?.email}); }
async function authCall(path, body, token) {
  const r = await fetch(CF.url + '/auth/v1/' + path, {method: path === 'user' ? 'PUT' : 'POST', headers: {apikey: CF.anonKey, 'Content-Type': 'application/json', ...(token ? {Authorization: 'Bearer ' + token} : {})}, body: JSON.stringify(body)});
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error_description || j.msg || j.message || 'Erro ' + r.status);
  return j;
}
async function token() {
  const s = sess.get(); if (!s) return null;
  if (Date.now() / 1000 > s.expires_at - 60) {
    try { keepSession(await authCall('token?grant_type=refresh_token', {refresh_token: s.refresh_token})); }
    catch (e) { sess.set(null); return null; }
  }
  return sess.get().access_token;
}
async function rest(path, {method = 'GET', body, prefer} = {}) {
  const tok = await token();
  const r = await fetch(CF.url + '/rest/v1/' + path, {method, headers: {apikey: CF.anonKey, Authorization: 'Bearer ' + (tok || CF.anonKey), 'Content-Type': 'application/json', ...(prefer ? {Prefer: prefer} : {})}, body: body === undefined ? undefined : JSON.stringify(body)});
  if (!r.ok) { const j = await r.json().catch(() => ({})); const e = new Error(j.message || 'Erro ' + r.status); e.status = r.status; throw e; }
  const t = await r.text(); return t ? JSON.parse(t) : null;
}
const rpc = (fn, args = {}) => rest('rpc/' + fn, {method: 'POST', body: args});
const hm = t => (t || '').slice(0, 5);
const fromSalon = r => ({id: r.id, slug: r.slug, name: r.name, city: r.city || '', address: r.address || '', whatsapp: r.whatsapp || '', logo: r.logo || '', ownerEmail: r.owner_email || '',
  step: r.step, minNotice: r.min_notice, maxDays: r.max_days, active: r.active, plan: +r.plan || 0, paidUntil: r.paid_until,
  services: (r.services || []).map(s => ({id: s.id, name: s.name, price: +s.price, dur: s.dur, cat: s.category || '', active: s.active !== false})).sort((a, b) => (a.cat + a.name).localeCompare(b.cat + b.name)),
  pros: (r.pros || []).map(p => ({id: p.id, name: p.name, days: p.days, start: hm(p.start_t), end: hm(p.end_t), lunchStart: hm(p.lunch_start), lunchEnd: hm(p.lunch_end), active: p.active !== false})).sort((a, b) => a.name.localeCompare(b.name)),
  blocks: (r.blocks || []).map(b => ({id: b.id, proId: b.pro_id, date: b.day, start: hm(b.start_t), end: hm(b.end_t), note: b.note || ''})),
  appts: []});
const fromAppt = a => ({id: a.id, date: a.day, time: hm(a.start_t), dur: a.dur, serviceId: a.service_id, proId: a.pro_id, client: a.client, phone: a.phone, price: +a.price, status: a.status, origin: a.origin, cancelBy: a.cancel_by});
const toPro = (p, sid) => ({id: p.id, salon_id: sid, name: p.name, days: p.days, start_t: p.start, end_t: p.end, lunch_start: p.lunchStart || null, lunch_end: p.lunchEnd || null, active: p.active !== false});
const toSvc = (s, sid) => ({id: s.id, salon_id: sid, name: s.name, price: s.price, dur: s.dur, category: s.cat || '', active: s.active !== false});
async function loadPublic(slug) {
  const j = await rpc('public_salon', {p_slug: slug});
  if (!j) { DB = {salons: []}; return; }
  const S = fromSalon({...j.salon, services: j.services, pros: j.pros});
  // horários ocupados viram "agendamentos" sem nome, só para calcular o que está livre
  S.appts = (j.busy || []).map(b => ({id: '', proId: b.pro_id, date: b.day, time: hm(b.start_t), dur: toMin(hm(b.end_t)) - toMin(hm(b.start_t)), status: 'confirmado'}));
  DB = {salons: [S]};
}
async function loadOwner() {
  const rows = await rest('salons?select=*,services(*),pros(*),blocks(*)&order=name');
  DB = {salons: rows.map(fromSalon)};
  const S = salon(); if (!S) return;
  const ap = await rest(`appointments?salon_id=eq.${S.id}&day=gte.${addDays(today(), -186)}&order=day,start_t`);
  S.appts = ap.map(fromAppt);
}
// Grava uma mudança: na nuvem vai para o banco; na demonstração fica no aparelho.
const api = {
  async svc(S, s) { if (CLOUD) await rest('services', {method: 'POST', body: toSvc(s, S.id), prefer: 'resolution=merge-duplicates'}); else save(); },
  async pro(S, p) { if (CLOUD) await rest('pros', {method: 'POST', body: toPro(p, S.id), prefer: 'resolution=merge-duplicates'}); else save(); },
  async appt(S, a) { if (CLOUD) await rest('appointments', {method: 'POST', body: {id: a.id, salon_id: S.id, service_id: a.serviceId, pro_id: a.proId, day: a.date, start_t: a.time, dur: a.dur, client: a.client, phone: a.phone, price: a.price, status: a.status, origin: a.origin}}); else save(); },
  async status(S, a) { if (CLOUD) await rest(`appointments?id=eq.${a.id}`, {method: 'PATCH', body: {status: a.status, cancel_by: a.cancelBy || null}}); else save(); },
  async block(S, b) { if (CLOUD) await rest('blocks', {method: 'POST', body: {id: b.id, salon_id: S.id, pro_id: b.proId, day: b.date, start_t: b.start, end_t: b.end, note: b.note}}); else save(); },
  async unblock(S, id) { if (CLOUD) await rest(`blocks?id=eq.${id}`, {method: 'DELETE'}); else save(); },
  async salon(S, fields) { if (CLOUD) await rest(`salons?id=eq.${S.id}`, {method: 'PATCH', body: fields}); else save(); },
  async newSalon(S) {
    if (!CLOUD) return save();
    await rest('salons', {method: 'POST', body: {id: S.id, slug: S.slug, name: S.name, city: S.city, whatsapp: S.whatsapp, plan: S.plan, paid_until: S.paidUntil, owner_email: S.ownerEmail || null, active: true}});
    for (const s of S.services) await this.svc(S, s);
    for (const p of S.pros) await this.pro(S, p);
  }
};
// roda uma ação que grava; se falhar, avisa e recarrega do banco
async function act(fn) {
  try { await fn(); } catch (e) { toast(e.message.includes('no_overlap') ? 'Esse horário já está ocupado' : 'Não salvou: ' + e.message); if (CLOUD) route(); }
}

// ---------- regra dos horários livres ----------
function busy(S, proId, date) {
  const list = S.appts.filter(a => a.proId === proId && a.date === date && a.status !== 'cancelado').map(a => [toMin(a.time), toMin(a.time) + a.dur]);
  S.blocks.filter(b => b.proId === proId && b.date === date).forEach(b => list.push([toMin(b.start), toMin(b.end)]));
  return list;
}
function proFree(S, pro, date, start, dur) {
  const wd = parseYmd(date).getDay();
  if (!pro.days.includes(wd)) return false;
  const end = start + dur;
  if (start < toMin(pro.start) || end > toMin(pro.end)) return false;
  if (pro.lunchStart && pro.lunchEnd && start < toMin(pro.lunchEnd) && end > toMin(pro.lunchStart)) return false;
  return !busy(S, pro.id, date).some(([a, b]) => start < b && end > a);
}
// devolve [{time, proId}] para um serviço, dia e profissional (ou qualquer um)
function freeSlots(S, date, dur, proId) {
  const pros = S.pros.filter(p => p.active !== false && (!proId || p.id === proId));
  const out = new Map();
  const limit = date === today() ? nowMin() + (S.minNotice || 0) : -1;
  for (const p of pros) {
    for (let m = toMin(p.start); m + dur <= toMin(p.end); m += S.step) {
      if (m < limit || out.has(m)) continue;
      if (proFree(S, p, date, m, dur)) out.set(m, p.id);
    }
  }
  return [...out.entries()].sort((a, b) => a[0] - b[0]).map(([m, pid]) => ({time: toHM(m), proId: pid}));
}

// ---------- roteamento ----------
// #/s/<slug>  página de agendamento do cliente
// #/painel    painel do dono (na nuvem pede login)
// #/admin     seu painel (dono do sistema)
let ROUTE_N = 0;
async function route() {
  const n = ++ROUTE_N;
  const h = location.hash.replace(/^#\/?/, '');
  // link de "esqueci a senha" do Supabase volta com o token no endereço
  if (CLOUD && /access_token=/.test(h)) {
    const q = new URLSearchParams(h.replace(/^.*?(access_token=)/, '$1'));
    keepSession({access_token: q.get('access_token'), refresh_token: q.get('refresh_token'), expires_in: +q.get('expires_in') || 3600});
    history.replaceState(null, '', location.pathname + location.search + '#/painel');
    if (q.get('type') === 'recovery') return NewPassword();
  }
  const [a, b] = h.split('/');
  if (!CLOUD) {
    load();
    if (a === 's' && b) { C = {slug: b, step: 1}; return Client(b); }
    if (a === 'painel') return Owner();
    if (a === 'admin') return Admin();
    return Home();
  }
  try {
    if (a === 's' && b) { C = {slug: b, step: 1}; render(loading()); await loadPublic(b); if (n === ROUTE_N) Client(b); return; }
    if (a === 'painel' || a === 'admin') {
      if (!sess.get()) return Login(a);
      render(loading());
      await loadOwner();
      if (n !== ROUTE_N) return;
      if (a === 'admin') {
        if (await rpc('is_admin')) { DB.counts = {}; (await rest(`appointments?select=salon_id&day=gte.${today().slice(0, 7)}-01&status=neq.cancelado`)).forEach(r => { DB.counts[r.salon_id] = (DB.counts[r.salon_id] || 0) + 1; }); return Admin(); }
        if (n !== ROUTE_N) return; return render(head('Administrador') + `<div class="wrap"><div class="card">Este login não é de administrador.</div><button class="btn ghost full" data-act="logout">Sair</button></div>`);
      }
      if (!DB.salons.length) return render(head('Horário Marcado') + `<div class="wrap"><div class="card">Nenhum salão está ligado a <b>${esc(sess.get()?.email)}</b>. Fale com quem te vendeu o sistema.</div><button class="btn ghost full" data-act="logout">Sair</button></div>`);
      return Owner();
    }
    return Home();
  } catch (e) {
    if (e.status === 401 && (a === 'painel' || a === 'admin')) { sess.set(null); return Login(a); }
    render(head('Horário Marcado') + `<div class="wrap"><div class="card">Não deu para carregar. Confira a internet e tente de novo.<div class="mut">${esc(e.message)}</div></div><button class="btn full" data-act="retry">Tentar de novo</button></div>`);
  }
}
addEventListener('hashchange', route);
addEventListener('load', route);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
// o painel se atualiza sozinho a cada 30 s (agendamentos novos aparecem sem recarregar)
setInterval(async () => {
  if (!CLOUD || !/^#\/painel/.test(location.hash) || document.hidden || document.querySelector('.modal') || !sess.get() || !DB?.salons?.length) return;
  const S = salon(); if (!S) return;
  try {
    const ap = (await rest(`appointments?salon_id=eq.${S.id}&day=gte.${addDays(today(), -186)}&order=day,start_t`)).map(fromAppt);
    if (JSON.stringify(ap) !== JSON.stringify(S.appts)) {
      const novos = ap.filter(x => !S.appts.some(y => y.id === x.id) && x.origin === 'online').length;
      S.appts = ap; Owner(true);
      if (novos) toast(novos > 1 ? `${novos} agendamentos novos` : 'Agendamento novo');
    }
  } catch (e) {}
}, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && CLOUD && /^#\/painel/.test(location.hash) && !document.querySelector('.modal')) route(); });

function render(html, keep) { const y = scrollY; $('#app').innerHTML = html; window.scrollTo(0, keep ? y : 0); }
const loading = () => `<div class="wrap" style="text-align:center;padding-top:30vh" class="mut">Carregando…</div>`;
function head(title, sub, right = '') { return `<header class="top"><div class="in"><h1>${esc(title)}${sub ? `<small>${esc(sub)}</small>` : ''}</h1>${right}</div></header>`; }
const demoNote = CLOUD ? '' : `<div class="demo">Modo demonstração: os dados ficam só neste aparelho.</div>`;

function Login(next) {
  render(head('Horário Marcado', next === 'admin' ? 'Administrador' : 'Painel do dono') + `<div class="wrap"><div class="hero"><div class="logo">✂︎</div><h2>Entrar</h2></div>
    <div class="card"><label>E-mail</label><input id="lEmail" type="email" autocomplete="username" value="${esc(localStorage.getItem('hm:email') || '')}">
    <label>Senha</label><input id="lPass" type="password" autocomplete="current-password">
    <div style="height:14px"></div><button class="btn full" data-act="login" data-next="${esc(next)}">Entrar</button>
    <div style="height:8px"></div><button class="btn ghost full" data-act="forgot">Esqueci a senha</button></div></div>`);
}
function NewPassword() {
  render(head('Horário Marcado', 'Nova senha') + `<div class="wrap"><div class="card"><label>Nova senha (mínimo 6 caracteres)</label><input id="nPass" type="password" autocomplete="new-password">
    <div style="height:14px"></div><button class="btn full" data-act="setPass">Salvar senha</button></div></div>`);
}
const authActs = {
  login: async e => {
    const email = $('#lEmail').value.trim().toLowerCase(), password = $('#lPass').value;
    if (!email || !password) return toast('Preencha e-mail e senha');
    try { keepSession(await authCall('token?grant_type=password', {email, password})); localStorage.setItem('hm:email', email); route(); }
    catch (err) { toast(/invalid/i.test(err.message) ? 'E-mail ou senha errados' : err.message); }
  },
  forgot: async () => {
    const email = $('#lEmail').value.trim().toLowerCase(); if (!email) return toast('Digite seu e-mail primeiro');
    try { await authCall('recover', {email}); toast('Enviamos um link para ' + email); } catch (err) { toast(err.message); }
  },
  setPass: async () => {
    const p = $('#nPass').value; if (p.length < 6) return toast('Use pelo menos 6 caracteres');
    try { await authCall('user', {password: p}, await token()); toast('Senha salva'); route(); } catch (err) { toast(err.message); }
  },
  logout: () => { sess.set(null); DB = null; O = {tab: 'agenda'}; route(); },
  retry: () => route()
};

// ---------- tela inicial ----------
function Home() {
  if (CLOUD) return render(head('Horário Marcado', 'Agenda online para salões e barbearias') + `<div class="wrap">
    <div class="hero"><div class="logo">✂︎</div><h2>Horário Marcado</h2><p class="mut">Para agendar um horário, use o link que o seu salão divulga no Instagram ou no WhatsApp.</p></div>
    <div class="card"><h3>Sou dono de salão</h3><p class="mut">Entre para ver sua agenda.</p><a class="btn full" style="display:block;text-align:center;text-decoration:none" href="#/painel">Entrar no painel</a></div></div>`);
  const S = salon();
  render(head('Horário Marcado', 'Agenda online para salões e barbearias') + `<div class="wrap">
    ${demoNote}
    <div class="card"><h3>Sou cliente</h3><p class="mut">Página que o salão divulga no Instagram e no WhatsApp.</p>
      <a class="btn full" style="display:block;text-align:center;text-decoration:none" href="#/s/${esc(S.slug)}">Agendar na ${esc(S.name)}</a></div>
    <div class="card"><h3>Sou o dono do salão</h3><p class="mut">Agenda do dia, serviços, equipe, clientes e faturamento.</p>
      <a class="btn sec full" style="display:block;text-align:center;text-decoration:none" href="#/painel">Abrir o painel</a></div>
    <div class="card"><h3>Administrador do sistema</h3><p class="mut">Onde você cria os salões clientes e controla quem pagou.</p>
      <a class="btn ghost full" style="display:block;text-align:center;text-decoration:none" href="#/admin">Abrir o administrador</a></div>
  </div>`);
}

// ---------- página do cliente ----------
let C = {};
function Client(slug) {
  const S = bySlug(slug);
  if (!S) return render(head('Horário Marcado') + `<div class="wrap"><div class="card">Salão não encontrado. Confira o link.</div></div>`);
  if (!S.active) return render(head(S.name, S.city) + `<div class="wrap"><div class="card">A agenda online deste salão está indisponível no momento. Chame no WhatsApp: <a href="${waLink(S.whatsapp, 'Olá! Quero agendar um horário.')}">${fmtPhone(S.whatsapp)}</a></div></div>`);
  if (C.slug !== slug) C = {slug, step: 1};
  const sv = S.services.find(x => x.id === C.serviceId);
  const pro = S.pros.find(x => x.id === C.proId);
  const steps = `<div class="steps">${[1, 2, 3, 4].map(i => `<i class="${i <= C.step ? 'on' : ''}"></i>`).join('')}</div>`;
  const back = C.step > 1 && C.step < 5 ? `<button class="btn ghost sm" data-act="cBack">Voltar</button>` : '';
  let body = '';
  if (C.step === 1) {
    body = `<div class="hero">${S.logo ? `<img src="${esc(S.logo)}" alt="" style="width:104px;height:104px;border-radius:50%;display:block;margin:0 auto 8px;object-fit:cover;box-shadow:0 2px 10px #0002">` : '<div class="logo">✂︎</div>'}<h2 style="margin:4px 0">${esc(S.name)}</h2><div class="mut">${esc([S.address, S.city].filter(Boolean).join(' · '))}</div></div>
      <h2>Escolha o serviço</h2>` + groupByCat(S.services.filter(x => x.active !== false)).map(([cat, list]) => (cat ? `<div class="mut" style="font-weight:700;text-transform:uppercase;font-size:12px;letter-spacing:.06em;margin:16px 0 8px">${esc(cat)}</div>` : '') +
        list.map(s => `<button class="opt" data-act="cSvc" data-id="${s.id}"><div class="grow"><b>${esc(s.name)}</b><span class="mut">${fmtDur(s.dur)}</span></div><b>${money(s.price)}</b></button>`).join('')).join('') +
      `<p style="text-align:center"><button class="btn ghost sm" data-act="cMine">Já agendei: ver ou desmarcar</button></p>`;
  } else if (C.step === 2) {
    body = `<h2>Com quem?</h2><button class="opt" data-act="cPro" data-id=""><div class="grow"><b>Qualquer profissional</b><span class="mut">Mostra mais horários</span></div></button>` +
      S.pros.filter(x => x.active !== false).map(p => `<button class="opt" data-act="cPro" data-id="${p.id}"><div class="logo" style="width:40px;height:40px;border-radius:50%;background:var(--acc2);color:var(--acc);display:flex;align-items:center;justify-content:center;font-weight:700">${esc(p.name[0])}</div><div class="grow"><b>${esc(p.name)}</b></div></button>`).join('');
  } else if (C.step === 3) {
    const days = [];
    for (let i = 0; i < (S.maxDays || 21); i++) { const d = addDays(today(), i); days.push(d); }
    if (!C.date) C.date = days.find(d => freeSlots(S, d, sv.dur, C.proId).length) || days[0];
    const slots = freeSlots(S, C.date, sv.dur, C.proId);
    body = `<h2>Escolha o dia e o horário</h2><div class="days">` + days.map(d => {
      const n = freeSlots(S, d, sv.dur, C.proId).length, dt = parseYmd(d);
      return `<button class="day ${d === C.date ? 'on' : ''} ${n ? '' : 'off'}" data-act="cDay" data-d="${d}"><small>${WD[dt.getDay()]}</small><b>${dt.getDate()}</b><small>${MES[dt.getMonth()]}</small></button>`;
    }).join('') + `</div><div class="mut" style="margin-bottom:8px">${fmtDay(C.date)} · ${esc(sv.name)}${pro ? ' com ' + esc(pro.name) : ''}</div>` +
      (slots.length ? `<div class="slots">${slots.map(s => `<button class="slot" data-act="cTime" data-t="${s.time}" data-p="${s.proId}">${s.time}</button>`).join('')}</div>` : `<div class="card mut">Sem horários livres neste dia.</div>`);
  } else if (C.step === 4) {
    const p = S.pros.find(x => x.id === C.slotPro);
    body = `<h2>Seus dados</h2><div class="card"><b>${esc(sv.name)}</b> · ${money(sv.price)}<div class="mut">${fmtDay(C.date)} às ${C.time} com ${esc(p.name)}</div></div>
      <label>Seu nome</label><input id="cName" autocomplete="name" value="${esc(C.name || localStorage.getItem('hm:name') || '')}">
      <label>WhatsApp com DDD</label><input id="cPhone" inputmode="tel" autocomplete="tel" placeholder="(18) 99999-9999" value="${esc(C.phone || localStorage.getItem('hm:phone') || '')}">
      <p class="mut">Você recebe a confirmação e o lembrete por WhatsApp.</p>
      <button class="btn full" data-act="cBook">Confirmar agendamento</button>`;
  } else if (C.step === 5) {
    const a = S.appts.find(x => x.id === C.doneId), p = S.pros.find(x => x.id === a.proId), s = S.services.find(x => x.id === a.serviceId);
    const msg = `Olá! Agendei pelo link: ${s.name} em ${fmtDay(a.date)} às ${a.time} com ${p.name}. Nome: ${a.client}.`;
    const gcal = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(s.name + ' - ' + S.name)}&dates=${a.date.replace(/-/g, '')}T${a.time.replace(':', '')}00/${a.date.replace(/-/g, '')}T${toHM(toMin(a.time) + a.dur).replace(':', '')}00&location=${encodeURIComponent(S.address + ', ' + S.city)}`;
    body = `<div class="hero"><div class="logo" style="background:var(--ok)">✓</div><h2>Horário marcado!</h2></div>
      <div class="card"><b>${esc(s.name)}</b> · ${money(a.price)}<div>${fmtDay(a.date)} às <b>${a.time}</b></div><div class="mut">com ${esc(p.name)}${S.address ? ' · ' + esc(S.address) : ''}</div></div>
      <a class="btn wa full" style="display:block;text-align:center;text-decoration:none;margin-bottom:10px" target="_blank" href="${waLink(S.whatsapp, msg)}">Avisar o salão no WhatsApp</a>
      <a class="btn sec full" style="display:block;text-align:center;text-decoration:none;margin-bottom:10px" target="_blank" href="${gcal}">Pôr na minha agenda</a>
      <button class="btn ghost full" data-act="cRestart">Agendar outro serviço</button>`;
  } else if (C.step === 9) {
    const ph = digits(C.phone || localStorage.getItem('hm:phone'));
    let mine = C.mine;
    if (!CLOUD) mine = ph ? S.appts.filter(a => digits(a.phone) === ph && a.status === 'confirmado' && a.date >= today()).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
      .map(a => ({id: a.id, date: a.date, time: a.time, service: S.services.find(x => x.id === a.serviceId)?.name, pro: S.pros.find(x => x.id === a.proId)?.name})) : null;
    body = `<h2>Meus agendamentos</h2><label>Seu WhatsApp</label><div class="row"><input id="cLook" inputmode="tel" value="${esc(ph ? fmtPhone(ph) : '')}"><button class="btn" data-act="cLook">Buscar</button></div><div style="height:12px"></div>` +
      (mine ? (mine.length ? mine.map(a => `<div class="card"><b>${esc(a.service)}</b><div>${fmtDay(a.date)} às ${a.time} com ${esc(a.pro)}</div><div class="acts"><button class="btn red sm" data-act="cCancel" data-id="${a.id}">Desmarcar</button></div></div>`).join('') : `<div class="card mut">Nenhum horário futuro neste número.</div>`) : '') +
      `<button class="btn ghost full" data-act="cRestart">Voltar</button>`;
  }
  render(head(S.name, 'Agendamento online', back) + `<div class="wrap">${C.step <= 4 ? steps : ''}${body}</div>`);
}
const clientActs = {
  cSvc: e => { C.serviceId = e.dataset.id; C.step = 2; C.date = null; Client(C.slug); },
  cPro: e => { C.proId = e.dataset.id || null; C.step = 3; C.date = null; Client(C.slug); },
  cDay: e => { C.date = e.dataset.d; Client(C.slug); },
  cTime: e => { C.time = e.dataset.t; C.slotPro = e.dataset.p; C.step = 4; Client(C.slug); },
  cBack: () => { C.step = C.step === 9 ? 1 : C.step - 1; Client(C.slug); },
  cRestart: () => { C = {slug: C.slug, step: 1}; Client(C.slug); },
  cMine: () => { C.step = 9; C.mine = null; Client(C.slug); if (CLOUD && localStorage.getItem('hm:phone')) clientActs.cLook(); },
  cLook: async () => {
    const el = $('#cLook'); C.phone = digits(el ? el.value : localStorage.getItem('hm:phone')); if (C.phone.length < 10) return toast('Digite o WhatsApp com DDD');
    localStorage.setItem('hm:phone', C.phone);
    if (CLOUD) { try { C.mine = (await rpc('my_appointments', {p_slug: C.slug, p_phone: C.phone})).map(a => ({id: a.id, date: a.day, time: hm(a.start_t), service: a.service, pro: a.pro})); } catch (e) { return toast('Sem internet? Tente de novo'); } }
    Client(C.slug);
  },
  cCancel: async e => {
    if (!confirm('Desmarcar este horário?')) return;
    if (CLOUD) {
      try { await rpc('cancel_appointment', {p_id: e.dataset.id, p_phone: C.phone}); } catch (err) { return toast('Não deu para desmarcar. Tente de novo'); }
      await loadPublic(C.slug); toast('Horário desmarcado'); return clientActs.cLook();
    }
    const S = bySlug(C.slug), a = S.appts.find(x => x.id === e.dataset.id); a.status = 'cancelado'; a.cancelBy = 'cliente'; save(); toast('Horário desmarcado'); Client(C.slug);
  },
  cBook: async e => {
    const S = bySlug(C.slug), name = $('#cName').value.trim(), phone = digits($('#cPhone').value);
    if (name.length < 2) return toast('Digite seu nome');
    if (phone.length < 10) return toast('Digite o WhatsApp com DDD');
    const sv = S.services.find(x => x.id === C.serviceId), pro = S.pros.find(x => x.id === C.slotPro);
    if (!proFree(S, pro, C.date, toMin(C.time), sv.dur)) { toast('Esse horário acabou de ser ocupado. Escolha outro.'); C.step = 3; return Client(C.slug); }
    const a = {id: uid(), date: C.date, time: C.time, dur: sv.dur, serviceId: sv.id, proId: pro.id, client: name, phone, price: sv.price, status: 'confirmado', origin: 'online', created: Date.now()};
    if (CLOUD) {
      e.disabled = true; e.textContent = 'Marcando…';
      try { a.id = await rpc('book', {p_slug: C.slug, p_service: sv.id, p_pro: pro.id, p_day: C.date, p_time: C.time, p_client: name, p_phone: phone}); }
      catch (err) {
        await loadPublic(C.slug).catch(() => {});
        if (/ocupado|bloqueado|almoco|expediente|no_overlap/.test(err.message)) { toast('Esse horário acabou de ser ocupado. Escolha outro.'); C.step = 3; return Client(C.slug); }
        e.disabled = false; e.textContent = 'Confirmar agendamento'; return toast(/indisponivel/.test(err.message) ? 'Agenda indisponível no momento' : 'Não deu para marcar. Confira a internet e tente de novo');
      }
    }
    S.appts.push(a); if (!CLOUD) save();
    localStorage.setItem('hm:name', name); localStorage.setItem('hm:phone', phone);
    C.name = name; C.phone = phone; C.doneId = a.id; C.step = 5; Client(C.slug);
  }
};

// ---------- painel do dono ----------
let O = {tab: 'agenda', date: null, pro: ''};
function Owner(keep) {
  const S = salon();
  if (!O.date) O.date = today();
  const tabs = [['agenda', '📅', 'Agenda'], ['clientes', '👥', 'Clientes'], ['relatorio', '📊', 'Relatório'], ['servicos', '✂︎', 'Serviços'], ['config', '⚙︎', 'Ajustes']];
  const nav = `<nav class="tabs">${tabs.map(([k, i, l]) => `<button class="${O.tab === k ? 'on' : ''}" data-act="oTab" data-k="${k}"><span>${i}</span>${l}</button>`).join('')}</nav>`;
  const pick = DB.salons.length > 1 ? `<select style="width:auto;padding:6px;background:#fff2;color:#fff;border:0" data-chg="oSalon">${DB.salons.map(s => `<option value="${s.id}" ${s.id === S.id ? 'selected' : ''} style="color:#000">${esc(s.name)}</option>`).join('')}</select>` : '';
  const body = {agenda: oAgenda, clientes: oClients, relatorio: oReport, servicos: oServices, config: oConfig}[O.tab](S);
  const out = CLOUD ? `<button class="btn ghost sm" data-act="logout">Sair</button>` : '';
  render(head(S.name, 'Painel do dono', pick + out) + `<div class="wrap">${body}</div>${nav}`, keep);
}
function apptCard(S, a) {
  const s = S.services.find(x => x.id === a.serviceId), p = S.pros.find(x => x.id === a.proId);
  const pill = {confirmado: ['p-acc', 'Confirmado'], concluido: ['p-ok', 'Atendido'], faltou: ['p-bad', 'Faltou'], cancelado: ['p-mut', 'Cancelado']}[a.status];
  const remind = `Olá, ${a.client.split(' ')[0]}! Lembrete da ${S.name}: ${s?.name} ${a.date === today() ? 'hoje' : fmtDay(a.date)} às ${a.time} com ${p?.name}. Responda SIM para confirmar ou me avise se precisar remarcar.`;
  return `<div class="card appt st-${a.status}"><div class="t">${a.time}<div class="mut">${toHM(toMin(a.time) + a.dur)}</div></div><div class="grow">
    <div class="row"><b class="grow">${esc(a.client)}</b><span class="pill ${pill[0]}">${pill[1]}</span></div>
    <div class="mut">${esc(s?.name || 'Serviço')} · ${money(a.price)} · ${esc(p?.name)}${a.origin === 'balcao' ? ' · encaixe' : ''}${a.cancelBy === 'cliente' ? ' · desmarcado pelo cliente' : ''}</div>
    ${a.status === 'confirmado' ? `<div class="acts"><a class="btn wa sm" target="_blank" href="${waLink(a.phone, remind)}">Lembrete</a><button class="btn sec sm" data-act="oSt" data-id="${a.id}" data-s="concluido">Atendido</button><button class="btn ghost sm" data-act="oSt" data-id="${a.id}" data-s="faltou">Faltou</button><button class="btn ghost sm" data-act="oSt" data-id="${a.id}" data-s="cancelado">Cancelar</button></div>`
    : `<div class="acts"><button class="btn ghost sm" data-act="oSt" data-id="${a.id}" data-s="confirmado">Desfazer</button></div>`}
  </div></div>`;
}
function oAgenda(S) {
  const list = S.appts.filter(a => a.date === O.date && (!O.pro || a.proId === O.pro)).sort((a, b) => a.time.localeCompare(b.time));
  const blocks = S.blocks.filter(b => b.date === O.date && (!O.pro || b.proId === O.pro));
  const valid = list.filter(a => a.status !== 'cancelado');
  const total = valid.reduce((t, a) => t + a.price, 0);
  const items = [...list.map(a => ({t: a.time, h: apptCard(S, a)})), ...blocks.map(b => ({t: b.start, h: `<div class="card appt st-bloqueio"><div class="t">${b.start}<div class="mut">${b.end}</div></div><div class="grow"><b>Bloqueado</b><div class="mut">${esc(b.note || '')} · ${esc(S.pros.find(p => p.id === b.proId)?.name)}</div><div class="acts"><button class="btn ghost sm" data-act="oUnblock" data-id="${b.id}">Liberar</button></div></div></div>`}))].sort((a, b) => a.t.localeCompare(b.t));
  const tomorrow = S.appts.filter(a => a.date === addDays(today(), 1) && a.status === 'confirmado').length;
  return `<div class="row" style="margin-bottom:10px"><button class="btn ghost sm" data-act="oDay" data-n="-1">‹</button>
      <div class="grow" style="text-align:center"><b>${O.date === today() ? 'Hoje' : fmtDay(O.date)}</b><div class="mut">${O.date === today() ? fmtDay(O.date) : ''}</div></div>
      <button class="btn ghost sm" data-act="oDay" data-n="1">›</button></div>
    <div class="row" style="margin-bottom:12px"><select data-chg="oPro"><option value="">Todos os profissionais</option>${S.pros.filter(x => x.active !== false).map(p => `<option value="${p.id}" ${O.pro === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>${O.date !== today() ? `<button class="btn sec sm" data-act="oToday">Hoje</button>` : ''}</div>
    <div class="kpis" style="margin-bottom:12px"><div class="kpi"><span class="mut">Atendimentos</span><b>${valid.length}</b></div><div class="kpi"><span class="mut">Previsto no dia</span><b>${money(total)}</b></div></div>
    ${O.date === today() && tomorrow ? `<div class="card row"><div class="grow"><b>${tomorrow} cliente${tomorrow > 1 ? 's' : ''} amanhã</b><div class="mut">Mande o lembrete para reduzir faltas</div></div><button class="btn sec sm" data-act="oDay" data-n="1">Ver</button></div>` : ''}
    ${items.length ? items.map(i => i.h).join('') : `<div class="card mut" style="text-align:center">Nenhum horário marcado.</div>`}
    <div class="row" style="margin-top:6px"><button class="btn grow" data-act="oNew">+ Encaixe</button><button class="btn ghost grow" data-act="oBlock">Bloquear horário</button></div>`;
}
function clientsOf(S) {
  const m = new Map();
  for (const a of S.appts) {
    const k = digits(a.phone); if (!k) continue;
    const c = m.get(k) || {name: a.client, phone: a.phone, visits: 0, missed: 0, spent: 0, last: '', next: ''};
    if (a.status === 'concluido') { c.visits++; c.spent += a.price; if (a.date > c.last) c.last = a.date; }
    if (a.status === 'faltou') c.missed++;
    if (a.status === 'confirmado' && a.date >= today() && (!c.next || a.date < c.next)) c.next = a.date;
    c.name = a.client; m.set(k, c);
  }
  return [...m.values()];
}
function oClients(S) {
  const all = clientsOf(S), lim = addDays(today(), -30);
  const gone = all.filter(c => c.last && c.last < lim && !c.next).sort((a, b) => a.last.localeCompare(b.last));
  const q = (O.q || '').toLowerCase();
  const list = all.filter(c => !q || c.name.toLowerCase().includes(q) || digits(c.phone).includes(digits(q) || '#')).sort((a, b) => b.visits - a.visits);
  return `<h2>Sumiram há mais de 30 dias</h2>` + (gone.length ? gone.map(c => `<div class="card row"><div class="grow"><b>${esc(c.name)}</b><div class="mut">Última vez: ${fmtDay(c.last)} · ${c.visits} visitas</div></div><a class="btn wa sm" target="_blank" href="${waLink(c.phone, `Oi, ${c.name.split(' ')[0]}! Faz tempo que você não aparece na ${S.name}. Bora marcar? É só escolher o horário aqui: ${publicLink(S)}`)}">Chamar</a></div>`).join('') : `<div class="card mut">Ninguém sumido. Ótimo sinal!</div>`) +
    `<h2>Todos os clientes (${all.length})</h2><input placeholder="Buscar nome ou telefone" value="${esc(O.q || '')}" data-chg="oQ"><div style="height:10px"></div>` +
    list.map(c => `<div class="card row"><div class="grow"><b>${esc(c.name)}</b><div class="mut">${fmtPhone(c.phone)} · ${c.visits} visitas · ${money(c.spent)}${c.missed ? ` · <span style="color:var(--bad)">${c.missed} falta${c.missed > 1 ? 's' : ''}</span>` : ''}</div></div><a class="btn ghost sm" target="_blank" href="${waLink(c.phone, `Oi, ${c.name.split(' ')[0]}!`)}">WhatsApp</a></div>`).join('');
}
function oReport(S) {
  const t = today(), ym = (O.month || t.slice(0, 7));
  const ap = S.appts.filter(a => a.date.startsWith(ym));
  const done = ap.filter(a => a.status === 'concluido'), miss = ap.filter(a => a.status === 'faltou'), canc = ap.filter(a => a.status === 'cancelado');
  const rev = done.reduce((s, a) => s + a.price, 0);
  const svc = {}; done.forEach(a => { svc[a.serviceId] = (svc[a.serviceId] || 0) + a.price; });
  const pro = {}; done.forEach(a => { pro[a.proId] = (pro[a.proId] || 0) + a.price; });
  const maxS = Math.max(1, ...Object.values(svc)), maxP = Math.max(1, ...Object.values(pro));
  const [y, m] = ym.split('-').map(Number);
  const prev = `${m === 1 ? y - 1 : y}-${pad(m === 1 ? 12 : m - 1)}`, next = `${m === 12 ? y + 1 : y}-${pad(m === 12 ? 1 : m + 1)}`;
  const online = ap.filter(a => a.origin === 'online' && a.status !== 'cancelado').length;
  return `<div class="row" style="margin-bottom:12px"><button class="btn ghost sm" data-act="oMonth" data-m="${prev}">‹</button><b class="grow" style="text-align:center">${MES[m - 1]} de ${y}</b><button class="btn ghost sm" data-act="oMonth" data-m="${next}">›</button></div>
    <div class="kpis"><div class="kpi"><span class="mut">Faturado</span><b>${money(rev)}</b></div><div class="kpi"><span class="mut">Atendimentos</span><b>${done.length}</b></div>
    <div class="kpi"><span class="mut">Ticket médio</span><b>${money(done.length ? rev / done.length : 0)}</b></div><div class="kpi"><span class="mut">Faltas</span><b style="color:var(--bad)">${miss.length}</b><span class="mut">${money(miss.reduce((s, a) => s + a.price, 0))} perdidos</span></div>
    <div class="kpi"><span class="mut">Agendados pelo link</span><b>${online}</b></div><div class="kpi"><span class="mut">Cancelados</span><b>${canc.length}</b></div></div>
    <h2>Por serviço</h2><div class="card">${Object.entries(svc).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div style="margin:6px 0"><div class="row"><span class="grow">${esc(S.services.find(s => s.id === k)?.name || '—')}</span><b>${money(v)}</b></div><div class="bar"><i style="width:${v / maxS * 100}%"></i></div></div>`).join('') || '<span class="mut">Sem dados</span>'}</div>
    <h2>Por profissional</h2><div class="card">${Object.entries(pro).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div style="margin:6px 0"><div class="row"><span class="grow">${esc(S.pros.find(s => s.id === k)?.name || '—')}</span><b>${money(v)}</b></div><div class="bar"><i style="width:${v / maxP * 100}%"></i></div></div>`).join('') || '<span class="mut">Sem dados</span>'}</div>`;
}
function oServices(S) {
  return `<h2>Serviços</h2>` + groupByCat(S.services.filter(x => x.active !== false)).map(([cat, list]) => (cat ? `<div class="mut" style="font-weight:700;margin:12px 0 6px">${esc(cat)}</div>` : '') + list.map(s => `<div class="card row"><div class="grow"><b>${esc(s.name)}</b><div class="mut">${fmtDur(s.dur)} · ${money(s.price)}</div></div><button class="btn ghost sm" data-act="oSvcEdit" data-id="${s.id}">Editar</button></div>`).join('')).join('') +
    `<button class="btn full" data-act="oSvcEdit" data-id="">+ Novo serviço</button>
    <h2>Equipe e horários</h2>` + S.pros.filter(x => x.active !== false).map(p => `<div class="card row"><div class="grow"><b>${esc(p.name)}</b><div class="mut">${p.days.map(d => WD[d]).join(', ')} · ${p.start} às ${p.end}${p.lunchStart ? ` · almoço ${p.lunchStart}–${p.lunchEnd}` : ''}</div></div><button class="btn ghost sm" data-act="oProEdit" data-id="${p.id}">Editar</button></div>`).join('') +
    `<button class="btn full" data-act="oProEdit" data-id="">+ Novo profissional</button>`;
}
function groupByCat(list) { const m = new Map(); list.forEach(s => { const k = s.cat || ''; if (!m.has(k)) m.set(k, []); m.get(k).push(s); }); return [...m.entries()]; }
const fmtDur = m => m < 60 ? m + ' min' : Math.floor(m / 60) + 'h' + (m % 60 ? pad(m % 60) : '');
const publicLink = S => location.href.split('#')[0] + '#/s/' + S.slug;
function oConfig(S) {
  return `<h2>Link de agendamento</h2><div class="card"><div class="linkbox">${esc(publicLink(S))}</div><div class="acts"><button class="btn sm" data-act="oCopy">Copiar link</button><a class="btn sec sm" href="#/s/${esc(S.slug)}">Abrir</a><a class="btn wa sm" target="_blank" href="https://wa.me/?text=${encodeURIComponent('Agende seu horário na ' + S.name + ' pelo link: ' + publicLink(S))}">Enviar</a></div>
    <p class="mut">Coloque na bio do Instagram e na mensagem automática do WhatsApp Business.</p></div>
    <h2>Dados do salão</h2><div class="card">
    <label>Nome</label><input id="fName" value="${esc(S.name)}">
    <label>Endereço</label><input id="fAddr" value="${esc(S.address)}">
    <label>Cidade</label><input id="fCity" value="${esc(S.city)}">
    <label>WhatsApp do salão</label><input id="fWa" inputmode="tel" value="${esc(fmtPhone(S.whatsapp))}">
    <div class="row"><div class="grow"><label>Intervalo da agenda</label><select id="fStep">${[15, 20, 30, 60].map(n => `<option ${S.step === n ? 'selected' : ''} value="${n}">${n} min</option>`).join('')}</select></div>
    <div class="grow"><label>Antecedência mínima</label><select id="fMin">${[0, 30, 60, 120, 240].map(n => `<option ${S.minNotice === n ? 'selected' : ''} value="${n}">${n ? n / 60 >= 1 ? n / 60 + ' h' : n + ' min' : 'nenhuma'}</option>`).join('')}</select></div></div>
    <label>Abre a agenda para quantos dias à frente</label><select id="fMax">${[7, 14, 21, 30, 60].map(n => `<option ${S.maxDays === n ? 'selected' : ''} value="${n}">${n} dias</option>`).join('')}</select>
    <div style="height:12px"></div><button class="btn full" data-act="oSaveCfg">Salvar</button></div>
    <h2>Instalar no celular</h2><div class="card mut">No iPhone: abra este painel no Safari, toque em Compartilhar e depois em "Adicionar à Tela de Início". No Android: menu ⋮ e "Instalar app".</div>
    <h2>Logo</h2><div class="card row">${S.logo ? `<img src="${esc(S.logo)}" alt="" style="width:64px;height:64px;border-radius:50%;object-fit:cover">` : ''}<div class="grow mut">Aparece no topo da página de agendamento.</div><button class="btn sec sm" data-act="oLogo">${S.logo ? 'Trocar' : 'Enviar'} logo</button></div>
    ${CLOUD ? `<h2>Conta</h2><div class="card row"><div class="grow mut">Entrou como ${esc(sess.get()?.email)}</div><button class="btn ghost sm" data-act="logout">Sair</button></div>` : `<h2>Demonstração</h2><div class="card"><button class="btn red full" data-act="oReset">Apagar tudo e recomeçar a demonstração</button></div>`}`;
}
function modal(html) { const m = document.createElement('div'); m.className = 'modal'; m.innerHTML = `<div class="sheet">${html}</div>`; m.addEventListener('click', e => { if (e.target === m) m.remove(); }); document.body.appendChild(m); return m; }
const closeModal = () => document.querySelector('.modal')?.remove();
const ownerActs = {
  oTab: e => { O.tab = e.dataset.k; Owner(); },
  oDay: e => { O.date = addDays(O.date, +e.dataset.n); Owner(); },
  oToday: () => { O.date = today(); Owner(); },
  oMonth: e => { O.month = e.dataset.m; Owner(); },
  oSt: e => act(async () => { const S = salon(), a = S.appts.find(x => x.id === e.dataset.id); a.status = e.dataset.s; if (a.status === 'confirmado') delete a.cancelBy; Owner(true); await api.status(S, a); }),
  oUnblock: e => act(async () => { const S = salon(); S.blocks = S.blocks.filter(b => b.id !== e.dataset.id); Owner(true); await api.unblock(S, e.dataset.id); }),
  oNew: () => {
    const S = salon();
    modal(`<h2 style="margin-top:0">Encaixe / agendamento manual</h2>
      <label>Cliente</label><input id="nName"><label>WhatsApp</label><input id="nPhone" inputmode="tel">
      <label>Serviço</label><select id="nSvc">${S.services.filter(x => x.active !== false).map(s => `<option value="${s.id}">${esc(s.name)} · ${s.dur} min</option>`).join('')}</select>
      <label>Profissional</label><select id="nPro">${S.pros.filter(x => x.active !== false).map(p => `<option value="${p.id}" ${O.pro === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>
      <div class="row"><div class="grow"><label>Dia</label><input id="nDate" type="date" value="${O.date}"></div><div class="grow"><label>Hora</label><input id="nTime" type="time" step="300" value="${toHM(Math.min(Math.ceil(nowMin() / 30) * 30, 19 * 60))}"></div></div>
      <div style="height:14px"></div><button class="btn full" data-act="oNewSave">Salvar</button>`);
  },
  oNewSave: () => {
    const S = salon(), sv = S.services.find(s => s.id === $('#nSvc').value), name = $('#nName').value.trim();
    if (!name) return toast('Digite o nome do cliente');
    const a = {id: uid(), date: $('#nDate').value, time: $('#nTime').value, dur: sv.dur, serviceId: sv.id, proId: $('#nPro').value, client: name, phone: digits($('#nPhone').value), price: sv.price, status: 'confirmado', origin: 'balcao', created: Date.now()};
    if (!a.date || !a.time) return toast('Escolha dia e hora');
    const clash = busy(S, a.proId, a.date).some(([x, y]) => toMin(a.time) < y && toMin(a.time) + a.dur > x);
    if (clash && !confirm('Já tem alguém nesse horário. Encaixar mesmo assim?')) return;
    act(async () => { await api.appt(S, a); S.appts.push(a); if (!CLOUD) save(); closeModal(); O.date = a.date; Owner(); toast('Agendado'); });
  },
  oBlock: () => {
    const S = salon();
    modal(`<h2 style="margin-top:0">Bloquear horário</h2><p class="mut">Folga, compromisso ou almoço diferente. O horário some da página do cliente.</p>
      <label>Profissional</label><select id="bPro">${S.pros.filter(x => x.active !== false).map(p => `<option value="${p.id}" ${O.pro === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>
      <label>Dia</label><input id="bDate" type="date" value="${O.date}">
      <div class="row"><div class="grow"><label>De</label><input id="bS" type="time" value="09:00"></div><div class="grow"><label>Até</label><input id="bE" type="time" value="20:00"></div></div>
      <label>Motivo (opcional)</label><input id="bNote" placeholder="Ex.: folga">
      <div style="height:14px"></div><button class="btn full" data-act="oBlockSave">Bloquear</button>`);
  },
  oBlockSave: () => {
    const S = salon(), b = {id: uid(), proId: $('#bPro').value, date: $('#bDate').value, start: $('#bS').value, end: $('#bE').value, note: $('#bNote').value.trim()};
    if (!b.date || toMin(b.end) <= toMin(b.start)) return toast('Confira o horário');
    act(async () => { S.blocks.push(b); await api.block(S, b); closeModal(); O.date = b.date; Owner(); toast('Horário bloqueado'); });
  },
  oSvcEdit: e => {
    const S = salon(), s = S.services.find(x => x.id === e.dataset.id) || {id: '', name: '', price: '', dur: 30, cat: ''};
    modal(`<h2 style="margin-top:0">${s.id ? 'Editar' : 'Novo'} serviço</h2><input type="hidden" id="sId" value="${s.id}">
      <label>Nome</label><input id="sName" value="${esc(s.name)}">
      <label>Categoria (opcional)</label><input id="sCat" list="cats" value="${esc(s.cat || '')}" placeholder="Ex.: Cabelo, Barba, Combo"><datalist id="cats">${[...new Set(S.services.map(x => x.cat).filter(Boolean))].map(c => `<option value="${esc(c)}">`).join('')}</datalist>
      <div class="row"><div class="grow"><label>Preço (R$)</label><input id="sPrice" inputmode="decimal" value="${s.price}"></div><div class="grow"><label>Duração</label><select id="sDur">${[5, 10, 15, 20, 30, 40, 45, 60, 75, 90, 120, 150, 180].map(n => `<option ${s.dur === n ? 'selected' : ''} value="${n}">${fmtDur(n)}</option>`).join('')}</select></div></div>
      <div style="height:14px"></div><button class="btn full" data-act="oSvcSave">Salvar</button>${s.id ? `<div style="height:8px"></div><button class="btn red full" data-act="oSvcDel" data-id="${s.id}">Excluir serviço</button>` : ''}`);
  },
  oSvcSave: () => {
    const S = salon(), id = $('#sId').value, v = {name: $('#sName').value.trim(), price: Number(String($('#sPrice').value).replace(',', '.')) || 0, dur: +$('#sDur').value, cat: $('#sCat').value.trim()};
    if (!v.name) return toast('Digite o nome');
    let sv = S.services.find(x => x.id === id);
    if (sv) Object.assign(sv, v); else S.services.push(sv = {id: uid(), active: true, ...v});
    act(async () => { await api.svc(S, sv); closeModal(); Owner(); });
  },
  oSvcDel: e => { if (!confirm('Excluir este serviço?')) return; const S = salon(), sv = S.services.find(x => x.id === e.dataset.id); sv.active = false; act(async () => { await api.svc(S, sv); closeModal(); Owner(); }); },
  oProEdit: e => {
    const S = salon(), p = S.pros.find(x => x.id === e.dataset.id) || {id: '', name: '', days: [2, 3, 4, 5, 6], start: '09:00', end: '19:00', lunchStart: '12:00', lunchEnd: '13:00'};
    modal(`<h2 style="margin-top:0">${p.id ? 'Editar' : 'Novo'} profissional</h2><input type="hidden" id="pId" value="${p.id}">
      <label>Nome</label><input id="pName" value="${esc(p.name)}">
      <label>Dias de trabalho</label><div class="chk">${WD.map((d, i) => `<label><input type="checkbox" class="pDay" value="${i}" ${p.days.includes(i) ? 'checked' : ''}>${d}</label>`).join('')}</div>
      <div class="row"><div class="grow"><label>Entrada</label><input id="pS" type="time" value="${p.start}"></div><div class="grow"><label>Saída</label><input id="pE" type="time" value="${p.end}"></div></div>
      <div class="row"><div class="grow"><label>Almoço de</label><input id="pLS" type="time" value="${p.lunchStart || ''}"></div><div class="grow"><label>até</label><input id="pLE" type="time" value="${p.lunchEnd || ''}"></div></div>
      <div style="height:14px"></div><button class="btn full" data-act="oProSave">Salvar</button>${p.id ? `<div style="height:8px"></div><button class="btn red full" data-act="oProDel" data-id="${p.id}">Remover profissional</button>` : ''}`);
  },
  oProSave: () => {
    const S = salon(), id = $('#pId').value;
    const v = {name: $('#pName').value.trim(), days: [...document.querySelectorAll('.pDay:checked')].map(x => +x.value), start: $('#pS').value, end: $('#pE').value, lunchStart: $('#pLS').value, lunchEnd: $('#pLE').value};
    if (!v.name) return toast('Digite o nome');
    if (!v.start || !v.end || toMin(v.end) <= toMin(v.start)) return toast('Confira entrada e saída');
    let p = S.pros.find(x => x.id === id);
    if (p) Object.assign(p, v); else S.pros.push(p = {id: uid(), active: true, ...v});
    act(async () => { await api.pro(S, p); closeModal(); Owner(); });
  },
  oProDel: e => { if (!confirm('Remover este profissional? Os horários dele continuam no histórico.')) return; const S = salon(), p = S.pros.find(x => x.id === e.dataset.id); p.active = false; act(async () => { await api.pro(S, p); closeModal(); Owner(); }); },
  oCopy: () => { const S = salon(); navigator.clipboard?.writeText(publicLink(S)).then(() => toast('Link copiado'), () => toast('Não deu para copiar')); },
  oSaveCfg: () => {
    const S = salon();
    Object.assign(S, {name: $('#fName').value.trim() || S.name, address: $('#fAddr').value.trim(), city: $('#fCity').value.trim(), whatsapp: digits($('#fWa').value), step: +$('#fStep').value, minNotice: +$('#fMin').value, maxDays: +$('#fMax').value});
    act(async () => { await api.salon(S, {name: S.name, address: S.address, city: S.city, whatsapp: S.whatsapp, step: S.step, min_notice: S.minNotice, max_days: S.maxDays}); Owner(); toast('Salvo'); });
  },
  oLogo: () => {
    const f = document.createElement('input'); f.type = 'file'; f.accept = 'image/*';
    f.onchange = () => {
      const file = f.files[0]; if (!file) return;
      const img = new Image(); img.onload = () => {
        const n = 256, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d');
        const m = Math.min(img.width, img.height); x.fillStyle = '#fff'; x.fillRect(0, 0, n, n);
        x.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, n, n);
        const S = salon(); S.logo = c.toDataURL('image/jpeg', 0.82);
        act(async () => { await api.salon(S, {logo: S.logo}); Owner(); toast('Logo salva'); });
      }; img.src = URL.createObjectURL(file);
    };
    f.click();
  },
  oReset: () => { if (!confirm('Apagar todos os dados desta demonstração?')) return; localStorage.removeItem(KEY); localStorage.removeItem(KEY + ':cur'); O = {tab: 'agenda'}; route(); toast('Demonstração reiniciada'); }
};
const changeActs = {
  oPro: e => { O.pro = e.value; Owner(); },
  oQ: e => { O.q = e.value; Owner(); },
  oSalon: e => { localStorage.setItem(KEY + ':cur', e.value); O = {tab: O.tab}; CLOUD ? route() : Owner(); }
};

// ---------- seu painel de administrador ----------
function Admin() {
  const t = today();
  const rows = DB.salons.map(S => {
    const late = S.paidUntil < t;
    const month = CLOUD ? (DB.counts?.[S.id] || 0) : S.appts.filter(a => a.date.startsWith(t.slice(0, 7)) && a.status !== 'cancelado').length;
    return `<div class="card"><div class="row"><b class="grow">${esc(S.name)}</b><span class="pill ${!S.active ? 'p-bad' : late ? 'p-warn' : 'p-ok'}">${!S.active ? 'Bloqueado' : late ? 'Pagamento atrasado' : 'Ativo'}</span></div>
      <div class="mut">${esc(S.city)} · ${money(S.plan)}/mês · pago até ${fmtDay(S.paidUntil)} · ${month} agendamentos no mês</div>${CLOUD ? `<div class="mut">Login do dono: ${S.ownerEmail ? esc(S.ownerEmail) : '<b style="color:var(--bad)">sem e-mail</b>'}</div>` : ''}
      <div class="acts"><button class="btn sec sm" data-act="aPaid" data-id="${S.id}">Recebi +1 mês</button><button class="btn ghost sm" data-act="aToggle" data-id="${S.id}">${S.active ? 'Bloquear' : 'Reativar'}</button><button class="btn ghost sm" data-act="aOpen" data-id="${S.id}">Abrir painel</button><a class="btn ghost sm" href="#/s/${esc(S.slug)}">Página</a>${CLOUD ? `<button class="btn ghost sm" data-act="aOwner" data-id="${S.id}">E-mail do dono</button>` : ''}</div></div>`;
  }).join('');
  const active = DB.salons.filter(s => s.active);
  const mrr = active.reduce((s, x) => s + (+x.plan || 0), 0);
  render(head('Administrador', 'Seus clientes (salões)', CLOUD ? `<button class="btn ghost sm" data-act="logout">Sair</button>` : `<a href="#/" style="color:#fff">Início</a>`) + `<div class="wrap">${demoNote}
    <div class="kpis" style="margin-bottom:12px"><div class="kpi"><span class="mut">Salões ativos</span><b>${active.length}</b></div><div class="kpi"><span class="mut">Receita mensal</span><b>${money(mrr)}</b></div></div>
    ${rows}
    <h2>Novo salão cliente</h2><div class="card">
      <label>Nome do salão</label><input id="aName" placeholder="Ex.: Studio Bela">
      <label>Cidade</label><input id="aCity" value="Birigui - SP">
      <label>WhatsApp do salão</label><input id="aWa" inputmode="tel">
      <label>Mensalidade (R$)</label><input id="aPlan" inputmode="decimal" value="79">
      ${CLOUD ? `<label>E-mail do dono (login do painel)</label><input id="aEmail" type="email" placeholder="dono@gmail.com">` : ''}
      <div style="height:12px"></div><button class="btn full" data-act="aNew">Criar salão</button></div></div>`);
}
const adminActs = {
  aPaid: e => act(async () => { const S = salon(e.dataset.id), base = S.paidUntil > today() ? S.paidUntil : today(); const d = parseYmd(base); d.setMonth(d.getMonth() + 1); S.paidUntil = ymd(d); S.active = true; await api.salon(S, {paid_until: S.paidUntil, active: true}); Admin(); toast('Pagamento registrado'); }),
  aToggle: e => act(async () => { const S = salon(e.dataset.id); S.active = !S.active; await api.salon(S, {active: S.active}); Admin(); }),
  aOpen: e => { localStorage.setItem(KEY + ':cur', e.dataset.id); O = {tab: 'agenda'}; location.hash = '#/painel'; },
  aOwner: e => {
    const S = salon(e.dataset.id), v = prompt('E-mail que o dono usa para entrar no painel:', S.ownerEmail || ''); if (v === null) return;
    act(async () => { S.ownerEmail = v.trim().toLowerCase(); await api.salon(S, {owner_email: S.ownerEmail || null}); Admin(); toast('Salvo'); });
  },
  aNew: () => {
    const name = $('#aName').value.trim(); if (!name) return toast('Digite o nome do salão');
    let slug = slugify(name), i = 2; while (bySlug(slug)) slug = slugify(name) + '-' + i++;
    const d = new Date(); d.setDate(d.getDate() + 14);
    const S = {id: uid(), slug, name, city: $('#aCity').value.trim(), address: '', logo: '', whatsapp: digits($('#aWa').value), ownerEmail: ($('#aEmail')?.value || '').trim().toLowerCase(), step: 30, minNotice: 60, maxDays: 21, active: true, plan: Number($('#aPlan').value.replace(',', '.')) || 0, paidUntil: ymd(d),
      services: [{id: uid(), name: 'Corte', price: 40, dur: 30, active: true}], pros: [{id: uid(), name: 'Profissional 1', days: [2, 3, 4, 5, 6], start: '09:00', end: '19:00', lunchStart: '12:00', lunchEnd: '13:00', active: true}], appts: [], blocks: []};
    act(async () => { DB.salons.push(S); await api.newSalon(S); Admin(); toast('Salão criado com 14 dias de teste'); });
  }
};

// ---------- cliques ----------
const ACTS = {...clientActs, ...ownerActs, ...adminActs, ...authActs};
document.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (!el) return; e.preventDefault(); ACTS[el.dataset.act]?.(el); });
document.addEventListener('change', e => { const el = e.target.closest('[data-chg]'); if (el) changeActs[el.dataset.chg]?.(el); });
