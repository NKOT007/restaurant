'use strict';
let tab = 'commandes', feed = null, last = null, timer, audio, unseen = 0;
function beep() {
  try { audio ||= new AudioContext(); audio.resume();
    [0, .25, .5].forEach(t => { const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = 880; g.gain.setValueAtTime(.3, audio.currentTime + t); g.gain.exponentialRampToValueAtTime(.001, audio.currentTime + t + .2); o.connect(g).connect(audio.destination); o.start(audio.currentTime + t); o.stop(audio.currentTime + t + .2); });
  } catch { }
  navigator.vibrate?.([300, 100, 300]);
}
addEventListener('pointerdown', () => { try { audio ||= new AudioContext(); audio.resume(); } catch { } }, { once: true });

async function call(path, body) {
  try { return await api('admin/' + path, body); }
  catch (e) { if (e.status === 401 && path !== 'login') login(); throw e; }
}
function login() {
  clearTimeout(timer); feed = null; $('#nav').replaceChildren(); $('#alertes').hidden = true;
  const pass = h('input', { type: 'password', required: true, autocomplete: 'current-password' });
  $('#vue').replaceChildren(h('form', { class: 'carte', onsubmit: async e => { e.preventDefault();
    try { await api('admin/login', { password: pass.value }); start(); } catch (x) { toast(x.message); } } },
    h('h2', {}, 'Connexion'), h('label', {}, 'Mot de passe', pass), h('button', { class: 'btn large' }, 'Entrer')));
}
async function poll() {
  clearTimeout(timer);
  try {
    feed = await call('feed'); const top = feed.stats.last;
    if (last !== null && top > last) { beep(); toast('Nouvelle commande !'); unseen += feed.orders.filter(o => o.numero > last).length; }
    last = top; document.title = (unseen ? `(${unseen}) ` : '') + 'Espace restaurant';
    $('#nom').textContent = feed.resto.name + (feed.resto.open ? ' · ouvert' : ' · fermé');
    if (tab === 'commandes' && !document.querySelector('dialog[open]')) show();
  } catch (e) { if (e.status === 401) return; toast(e.message); }
  timer = setTimeout(poll, 8000);
}
function orderCard(o) {
  const next = { recue: ['preparation', 'Préparer'], preparation: ['prete', 'Marquer prête'], prete: o.mode === 'livraison' ? ['route', 'En route'] : ['livree', 'Remise au client'], route: ['livree', 'Livrée'] }[o.status];
  const set = async (s, b) => { b.disabled = true; try { await call('status', { ref: o.ref, status: s }); await poll(); } catch (e) { toast(e.message); b.disabled = false; } };
  const tel = o.phone.replace(/\D/g, '');
  return h('div', { class: 'carte cmd ' + o.status }, h('div', { class: 'rang' }, h('b', {}, 'n° ' + o.numero + ' · ' + quand(o.date)), h('span', { class: 'statut ' + o.status }, STATUS[o.status])),
    h('p', {}, h('b', {}, o.name), ' · ', h('a', { href: 'tel:' + tel }, o.phone)),
    h('p', {}, o.mode === 'livraison' ? 'Livraison : ' + o.place : 'Vient récupérer'), h('ul', {}, o.items.map(i => h('li', {}, i.q + ' x ' + i.name))),
    o.note && h('p', { class: 'reponse' }, o.note), h('b', { class: 'prix' }, fcfa(o.total)),
    h('div', { class: 'actions' }, next && h('button', { class: 'btn', onclick: e => set(next[0], e.currentTarget) }, next[1]),
      h('a', { class: 'btn vert', href: 'https://wa.me/' + (tel.length === 9 ? '237' + tel : tel), target: '_blank', rel: 'noopener' }, 'WhatsApp'),
      next && h('button', { class: 'btn clair', onclick: e => { if (confirm('Annuler cette commande ?')) set('annulee', e.currentTarget); } }, 'Annuler')));
}
function viewOrders() {
  if (!feed) return [h('p', { class: 'vide' }, 'Chargement…')];
  const s = feed.stats, open = feed.orders.filter(o => !['livree', 'annulee'].includes(o.status)), done = feed.orders.filter(o => ['livree', 'annulee'].includes(o.status));
  return [h('div', { class: 'stats' }, [[s.orders, 'commandes (24 h)'], [fcfa(s.money), 'montant (24 h)'], [s.today, 'visiteurs (24 h)'], [s.online, 'en ce moment']].map(([n, t]) => h('div', {}, h('b', {}, n), h('span', {}, t)))),
    h('h2', {}, 'En cours (' + open.length + ')'), ...(open.length ? open.map(orderCard) : [h('p', { class: 'vide' }, 'Aucune commande en attente.')]),
    done.length ? h('details', {}, h('summary', {}, 'Terminées et annulées (' + done.length + ')'), done.map(orderCard)) : null];
}
async function shrink(file) {
  const img = await createImageBitmap(file), k = Math.min(1, 900 / Math.max(img.width, img.height));
  const c = h('canvas', { width: Math.round(img.width * k), height: Math.round(img.height * k) }), x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
  let q = .82, url; do { url = c.toDataURL('image/jpeg', q); q -= .1; } while (url.length > 500000 && q > .3);
  return url;
}
function editDish(d, cats) {
  const name = h('input', { required: true, maxLength: 60, value: d.name || '' }), desc = h('textarea', { maxLength: 300, rows: 3, value: d.description || '' });
  const price = h('input', { required: true, type: 'number', min: 0, step: 50, value: d.price ?? '' });
  const cat = h('input', { required: true, maxLength: 30, value: d.category || '', list: 'cats', placeholder: 'Plats, Boissons…' });
  const avail = h('input', { type: 'checkbox', checked: d.available ?? true }), feat = h('input', { type: 'checkbox', checked: !!d.featured });
  const file = h('input', { type: 'file', accept: 'image/*' });
  const dlg = sheet(d.id ? 'Modifier le plat' : 'Publier un plat', h('form', { onsubmit: async e => {
    e.preventDefault(); const b = e.submitter; b.disabled = true;
    try { await call('dish', { id: d.id, name: name.value, description: desc.value, price: Number(price.value), category: cat.value, available: avail.checked, featured: feat.checked, photo: file.files[0] ? await shrink(file.files[0]) : null }); dlg.close(); toast('Enregistré'); show(); }
    catch (x) { toast(x.message); b.disabled = false; }
  } }, h('label', {}, 'Nom du plat', name), h('label', {}, 'Description', desc), h('label', {}, 'Prix (FCFA)', price), h('label', {}, 'Catégorie', cat),
    h('datalist', { id: 'cats' }, cats.map(c => h('option', { value: c }))), h('label', {}, 'Photo', file),
    h('label', { class: 'coche' }, avail, 'Disponible'), h('label', { class: 'coche' }, feat, 'Mettre en avant (Spécial)'), h('button', { class: 'btn large' }, 'Enregistrer')));
}
async function viewMenu() {
  const { dishes } = await api('menu?v=');
  const cats = [...new Set(dishes.map(d => d.category))];
  return [h('div', { class: 'carte composer' }, h('img', { class: 'avatar', src: '/logo.svg', alt: '' }), h('button', { class: 'faux', onclick: () => editDish({}, cats) }, 'Quoi de bon aujourd’hui ?'), h('button', { class: 'btn', onclick: () => editDish({}, cats) }, icon('photo'), 'Publier')),
    ...dishes.map(d => h('div', { class: 'carte rangee' }, h('img', { class: 'mini', src: imageDe(d), alt: '' }),
      h('div', { class: 'grow' }, h('b', {}, d.name), h('small', {}, `${d.category} · ${fcfa(d.price)}${d.available ? '' : ' · épuisé'}`), h('small', {}, `${d.likes} j’aime · ${d.comments} commentaire${d.comments > 1 ? 's' : ''}`),
        h('div', { class: 'actions' }, h('button', { class: 'btn clair', onclick: () => editDish(d, cats) }, 'Modifier'),
          h('button', { class: 'btn clair', onclick: async () => { const t = prompt('Ton commentaire sous « ' + d.name + ' »'); if (!t) return; try { await call('comment', { dish: d.id, body: t }); show(); } catch (e) { toast(e.message); } } }, 'Commenter'),
          h('button', { class: 'btn clair', onclick: async () => { if (!confirm('Supprimer « ' + d.name + ' » ?')) return; try { await call('dish/delete', { id: d.id }); show(); } catch (e) { toast(e.message); } } }, 'Supprimer')))))];
}
async function viewComments() {
  const { comments } = await call('comments');
  if (!comments.length) return [h('p', { class: 'vide' }, 'Pas encore de commentaire.')];
  return comments.map(c => h('div', { class: 'carte' + (c.hidden ? ' cache' : '') }, h('small', {}, c.dish + ' · ' + quand(c.created_at)), h('p', {}, h('b', {}, c.author + ' : '), c.body),
    c.reply && h('p', { class: 'reponse' }, 'Ta réponse : ' + c.reply),
    h('div', { class: 'actions' }, !c.is_owner && h('button', { class: 'btn', onclick: async () => { const t = prompt('Répondre à ' + c.author, c.reply || ''); if (t === null) return; try { await call('reply', { id: c.id, reply: t }); show(); } catch (e) { toast(e.message); } } }, 'Répondre'),
      h('button', { class: 'btn clair', onclick: async () => { try { await call('hide', { id: c.id, hidden: !c.hidden }); show(); } catch (e) { toast(e.message); } } }, c.hidden ? 'Réafficher' : 'Masquer'))));
}
async function viewVisitors() {
  const { visitors } = await call('visitors');
  return [h('p', { class: 'note' }, 'Un visiteur reste anonyme tant qu’il n’a pas commandé.'),
    ...visitors.map(v => h('div', { class: 'carte' }, h('div', { class: 'rang' }, h('b', {}, v.name || 'Visiteur anonyme'), h('small', {}, quand(v.last_seen))),
      h('small', {}, `${v.visits} visite(s) · ${v.orders} commande(s)` + (v.phone ? ' · ' + v.phone : ''))))];
}
function viewSettings() {
  if (!feed) return [h('p', { class: 'vide' }, 'Chargement…')];
  const r = feed.resto, f = (label, value, extra = {}) => { const i = h('input', { value, ...extra }); return [h('label', {}, label, i), i]; };
  const [ln, name] = f('Nom du restaurant', r.name, { required: true }), [ls, slogan] = f('Phrase d’accroche', r.slogan), [lw, wa] = f('Numéro WhatsApp', r.whatsapp, { required: true, type: 'tel' }),
    [la, address] = f('Adresse', r.address), [lh, hours] = f('Horaires', r.hours), [lf, fee] = f('Frais de livraison (FCFA)', r.fee, { type: 'number', min: 0 });
  const open = h('input', { type: 'checkbox', checked: r.open }), pass = h('input', { type: 'password', minLength: 10, required: true, autocomplete: 'new-password' });
  return [h('form', { class: 'carte', onsubmit: async e => { e.preventDefault(); try { await call('settings', { name: name.value, slogan: slogan.value, whatsapp: wa.value, address: address.value, hours: hours.value, fee: Number(fee.value), open: open.checked }); toast('Enregistré'); await poll(); } catch (x) { toast(x.message); } } },
      h('h2', {}, 'Mon restaurant'), h('label', { class: 'coche' }, open, 'Ouvert (les clients peuvent commander)'), ln, ls, lw, la, lh, lf, h('button', { class: 'btn large' }, 'Enregistrer')),
    h('form', { class: 'carte', onsubmit: async e => { e.preventDefault(); try { await call('password', { password: pass.value }); pass.value = ''; toast('Mot de passe changé'); } catch (x) { toast(x.message); } } },
      h('h2', {}, 'Changer le mot de passe'), h('label', {}, 'Nouveau mot de passe (10 caractères au moins)', pass), h('button', { class: 'btn large' }, 'Changer')),
    h('button', { class: 'btn large clair', onclick: async () => { const reg = await navigator.serviceWorker?.getRegistration(), sub = await reg?.pushManager?.getSubscription(); try { await call('logout', { endpoint: sub?.endpoint }); login(); } catch (e) { toast(e.message); } } }, 'Se déconnecter')];
}
const TABS = [['commandes', 'Commandes', 'bag', viewOrders], ['menus', 'Mes plats', 'menu', viewMenu], ['avis', 'Avis', 'chat', viewComments], ['visiteurs', 'Visiteurs', 'users', viewVisitors], ['reglages', 'Réglages', 'gear', viewSettings]];
let turn = 0;
async function show() {
  const me = ++turn;
  if (tab === 'commandes') { unseen = 0; document.title = 'Espace restaurant'; }
  $('#nav').replaceChildren(...TABS.map(([id, label, ic]) => h('button', { class: id === tab ? 'on' : '', onclick: () => { tab = id; $('#vue').replaceChildren(h('p', { class: 'vide' }, 'Chargement…')); show(); scrollTo(0, 0); } }, icon(ic), h('span', {}, label))));
  try { const nodes = await TABS.find(t => t[0] === tab)[3](); if (me === turn) { const open = $('#vue details')?.open; $('#vue').replaceChildren(...nodes.filter(Boolean)); if (open && $('#vue details')) $('#vue details').open = true; } }
  catch (e) { if (e.status !== 401 && me === turn) $('#vue').replaceChildren(h('p', { class: 'vide' }, e.message)); }
}
function start() {
  const b = $('#alertes'); b.hidden = 'Notification' in window && Notification.permission === 'granted';
  b.onclick = async () => { try { await subscribePush(sub => call('push', { sub })); beep(); toast('Alertes activées'); b.hidden = true; } catch (e) { toast(e.message); } };
  if (b.hidden) subscribePush(sub => call('push', { sub })).catch(() => { });
  last = null; show(); poll();
}
call('feed').then(start).catch(e => { if (e.status !== 401) { toast(e.message); login(); } });
