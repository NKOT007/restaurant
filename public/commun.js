'use strict';
const $ = (s, el = document) => el.querySelector(s);
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v == null) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v);
  }
  el.append(...kids.flat().filter(x => x != null && x !== false));
  return el;
}
const ICONS = {
  home: 'M3 11l9-8 9 8v10h-6v-6H9v6H3z', cart: 'M3 4h2l2.5 11h10l2.5-8H6.5M10 20h.01M17 20h.01', edit: 'M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3', photo: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01',
  menu: 'M4 6h16M4 12h16M4 18h16', bag: 'M5 8h14l-1 12H6zM9 8V6a3 3 0 016 0v2', list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  phone: 'M5 4h4l2 5-3 2a12 12 0 006 6l2-3 5 2v4c0 1-1 2-2 2C10 21 3 14 3 6c0-1 1-2 2-2z', heart: 'M12 20s-8-5-8-11a4.5 4.5 0 018-2.8A4.5 4.5 0 0120 9c0 6-8 11-8 11z',
  chat: 'M4 5h16v11H9l-5 4z', plus: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6L6 18', bell: 'M6 16V10a6 6 0 0112 0v6l2 2H4zM10 21h4', search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM16 16l5 5',
  users: 'M9 11a4 4 0 100-8 4 4 0 000 8zM2 21c0-4 3-7 7-7s7 3 7 7M17 11a3 3 0 100-6M18 14c3 0 4 3 4 6', gear: 'M12 9a3 3 0 100 6 3 3 0 000-6zM12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1'
};
function icon(name) {
  const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', ICONS[name]); s.append(p); return s;
}
const fcfa = n => new Intl.NumberFormat('fr-FR').format(n) + ' FCFA';
const quand = d => new Date(d).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const STATUS = { recue: 'Reçue', preparation: 'En préparation', prete: 'Prête', route: 'En route', livree: 'Terminée', annulee: 'Annulée' };
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } }
};
// Vraies photos de Wikimedia Commons (libres, auteurs cités dans Contact). Une photo ajoutée par le restaurant passe toujours avant.
const PHOTOS = [
  ['ndole', 'Le ndolè, plat mythique camerounais..jpg', 'Vickyndende'],
  ['poulet', 'Poulet DG.JPG', 'Affirebecca'],
  ['poisson', 'Poisson braisé à la façon du Cameroun, Kribi.JPG', ''],
  ['eru', 'Les plats du Cameroun-2.jpg', 'Max MBAKOP'],
  ['brochette', 'Brochettes de bœuf, accompagnées de Sauce crudités.jpg', ''],
  ['gingembre', 'Fresh ginger beer.jpg', ''],
  ['folere', 'Zobo (hibiscus drink or hibiscus tea).jpg', 'Bembety'],
  ['beignet', 'Beignets haricot bouillie.jpg', 'Minette Lontsie']];
const DESSINS = { brochette: 'brochettes', beignet: 'beignets' }, repli = {};
const pageCommons = f => 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(f.replaceAll(' ', '_'));
function imageDe(d) {
  if (d.photo_v) return `/api/photo/${d.id}?v=${d.photo_v}`;
  const t = d.name.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  const p = PHOTOS.find(([m]) => new RegExp('\\b' + m).test(t));
  if (!p) return '/plats/plat.svg';
  const url = `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(p[1])}?width=960`;
  repli[url] = `/plats/${DESSINS[p[0]] || p[0]}.svg`;
  return url;
}
// Photo introuvable ou pas de connexion : on affiche le dessin.
addEventListener('error', e => { const r = e.target.tagName === 'IMG' && repli[e.target.getAttribute('src')]; if (r) e.target.src = r; }, true);
function depuis(date) {
  const m = Math.max(0, Math.round((Date.now() - new Date(date)) / 60000));
  if (m < 1) return 'à l’instant'; if (m < 60) return m + ' min'; if (m < 1440) return Math.floor(m / 60) + ' h'; return m < 10080 ? Math.floor(m / 1440) + ' j' : quand(date).slice(0, 5);
}
const calme = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const anime = (el, frames, opts) => calme() || !el.animate ? null : el.animate(frames, opts);
const uid = () => crypto.randomUUID ? crypto.randomUUID() : [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
async function api(path, body) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 25000);
  try {
    const r = await fetch('/api/' + path, { signal: ctl.signal, ...(body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(d.error || 'Service occupé. Réessaie.'), { status: r.status });
    return d;
  } catch (e) {
    if (e.status) throw e;
    throw Object.assign(new Error('Pas de connexion. Vérifie ton internet.'), { status: 0 });
  } finally { clearTimeout(t); }
}
function toast(msg) {
  const t = h('div', { class: 'toast', role: 'status' }, msg);
  (document.querySelector('dialog[open]') || document.body).append(t); setTimeout(() => t.remove(), 3500);
}
function sheet(title, ...content) {
  const d = h('dialog', { class: 'sheet' }, h('header', {}, h('h2', {}, title), h('button', { class: 'ronde', 'aria-label': 'Fermer', onclick: () => d.close() }, icon('x'))), h('div', { class: 'corps' }, ...content));
  d.addEventListener('close', () => d.remove()); document.body.append(d); d.showModal(); return d;
}
async function subscribePush(send) {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) throw new Error('Ce téléphone ne permet pas les alertes. Sur iPhone, installe d’abord l’application.');
  if (await Notification.requestPermission() !== 'granted') throw new Error('Alertes refusées dans le navigateur.');
  const reg = await navigator.serviceWorker.ready, { key } = await api('push/key');
  const raw = atob(key.replace(/-/g, '+').replace(/_/g, '/'));
  const sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(raw, c => c.charCodeAt(0)) });
  await send(sub.toJSON());
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => { });
