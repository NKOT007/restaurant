'use strict';
let visitor = store.get('v'); if (!visitor) store.set('v', visitor = uid());
let data = store.get('menu'), cart = store.get('cart', {}), tab = 'menu', cat = 'Tout', search = '', sort = '';

const dishById = id => data?.dishes.find(d => d.id === Number(id));
const count = () => Object.values(cart).reduce((a, b) => a + b, 0);
function setQty(id, q) { if (q > 0) cart[id] = Math.min(q, 50); else delete cart[id]; store.set('cart', cart); nav(); }

const photo = d => d.photo_v ? h('img', { class: 'photo', src: `/api/photo/${d.id}?v=${d.photo_v}`, alt: d.name, loading: 'lazy' })
  : h('div', { class: 'photo sans c' + (d.id % 4), 'aria-hidden': 'true' }, d.name[0]);

function card(d) {
  const like = h('button', { class: 'act' + (d.liked ? ' aime' : ''), 'aria-pressed': String(d.liked), 'aria-label': 'J’aime ' + d.name, onclick: async () => {
    like.disabled = true;
    try { const r = await api('like', { v: visitor, dish: d.id }); d.liked = r.liked; d.likes = r.likes; like.classList.toggle('aime', r.liked); like.setAttribute('aria-pressed', r.liked); like.lastChild.textContent = r.likes; }
    catch (e) { toast(e.message); }
    like.disabled = false;
  } }, icon('heart'), h('span', {}, d.likes));
  return h('article', { class: 'plat' + (d.available ? '' : ' epuise') }, photo(d), d.featured && h('span', { class: 'badge' }, 'Spécial'),
    h('div', { class: 'info' }, h('small', {}, d.category), h('h3', {}, d.name), h('p', {}, d.description), h('b', { class: 'prix' }, fcfa(d.price)),
      h('div', { class: 'actions' }, like, h('button', { class: 'act', 'aria-label': 'Commentaires sur ' + d.name, onclick: () => comments(d) }, icon('chat'), h('span', {}, d.comments)),
        h('button', { class: 'btn', disabled: !d.available, onclick: () => { setQty(d.id, (cart[d.id] || 0) + 1); toast(d.name + ' ajouté au panier'); } }, d.available ? 'Ajouter' : 'Épuisé'))));
}

function grid() {
  let list = data.dishes.filter(d => (cat === 'Tout' || d.category === cat) && (d.name + ' ' + d.description + ' ' + d.category).toLowerCase().includes(search.toLowerCase()));
  if (sort) list = [...list].sort((a, b) => sort === 'up' ? a.price - b.price : sort === 'down' ? b.price - a.price : b.likes - a.likes);
  return list.length ? list.map(card) : [h('p', { class: 'vide' }, 'Aucun plat trouvé.')];
}
function viewMenu() {
  const g = h('div', { class: 'grille' }, grid()), redo = () => g.replaceChildren(...grid());
  const cats = ['Tout', ...new Set(data.dishes.map(d => d.category))]; if (!cats.includes(cat)) cat = 'Tout';
  const chips = h('div', { class: 'puces' }, cats.map(c => h('button', { class: 'puce' + (c === cat ? ' on' : ''), onclick: e => {
    cat = c; chips.querySelectorAll('.puce').forEach(x => x.classList.toggle('on', x === e.currentTarget)); redo(); } }, c)));
  const tri = h('select', { 'aria-label': 'Trier', onchange: e => { sort = e.target.value; redo(); } },
    [['', 'Trier'], ['up', 'Prix croissant'], ['down', 'Prix décroissant'], ['like', 'Les plus aimés']].map(([v, t]) => h('option', { value: v }, t)));
  tri.value = sort;
  return [h('div', { class: 'outils' }, h('input', { type: 'search', placeholder: 'Chercher un plat', value: search, 'aria-label': 'Chercher un plat', oninput: e => { search = e.target.value; redo(); } }), tri), chips, g];
}

async function comments(d) {
  const list = h('div', { class: 'coms' }, h('p', { class: 'vide' }, 'Chargement…'));
  const name = h('input', { placeholder: 'Ton nom', maxLength: 40, required: true, value: store.get('client', {}).name || '' });
  const text = h('textarea', { placeholder: 'Ton commentaire', maxLength: 400, required: true, rows: 2 });
  const load = async () => {
    try {
      const { comments } = await api('comments?dish=' + d.id);
      list.replaceChildren(...(comments.length ? comments.map(c => h('div', { class: 'com' + (c.is_owner ? ' patronne' : '') }, h('b', {}, c.author), h('small', {}, quand(c.created_at)), h('p', {}, c.body),
        c.reply && h('p', { class: 'reponse' }, h('b', {}, data.resto.name + ' : '), c.reply))) : [h('p', { class: 'vide' }, 'Sois le premier à commenter.')]));
    } catch (e) { list.replaceChildren(h('p', { class: 'vide' }, e.message)); }
  };
  const form = h('form', { onsubmit: async e => {
    e.preventDefault(); const b = form.querySelector('button'); b.disabled = true;
    try { await api('comment', { v: visitor, dish: d.id, author: name.value, body: text.value }); text.value = ''; d.comments++; await load(); render(); }
    catch (x) { toast(x.message); }
    b.disabled = false;
  } }, name, text, h('button', { class: 'btn' }, 'Publier'));
  sheet(d.name, list, form); load();
}

function viewCart() {
  for (const id of Object.keys(cart)) { const d = dishById(id); if (!d || !d.available) delete cart[id]; }
  store.set('cart', cart); nav();
  if (!count()) return [h('p', { class: 'vide' }, 'Ton panier est vide.'), h('button', { class: 'btn large', onclick: () => go('menu') }, 'Voir le menu')];
  const me = store.get('client', {});
  const lines = Object.entries(cart).map(([id, q]) => { const d = dishById(id); return h('div', { class: 'ligne' }, h('div', {}, h('b', {}, d.name), h('small', {}, fcfa(d.price * q))),
    h('div', { class: 'qte' }, h('button', { class: 'ronde', 'aria-label': 'Retirer un', onclick: () => { setQty(id, q - 1); render(); } }, '−'), h('span', {}, q),
      h('button', { class: 'ronde', 'aria-label': 'Ajouter un', onclick: () => { setQty(id, q + 1); render(); } }, '+'))); });
  const sub = Object.entries(cart).reduce((a, [id, q]) => a + dishById(id).price * q, 0);
  let mode = me.mode || 'livraison';
  const name = h('input', { required: true, maxLength: 60, value: me.name || '', autocomplete: 'name' });
  const phone = h('input', { required: true, type: 'tel', maxLength: 20, value: me.phone || '', placeholder: '6XX XX XX XX', autocomplete: 'tel' });
  const place = h('input', { maxLength: 200, value: me.place || '', placeholder: 'Quartier, rue, repère' });
  const note = h('textarea', { maxLength: 300, rows: 2, placeholder: 'Exemple : sans piment' });
  const placeBox = h('label', {}, 'Lieu de livraison', place), total = h('div', { class: 'total' });
  const refresh = () => {
    const fee = mode === 'livraison' ? data.resto.fee : 0;
    placeBox.hidden = mode !== 'livraison'; place.required = mode === 'livraison';
    total.replaceChildren(h('p', {}, 'Plats', h('span', {}, fcfa(sub))), h('p', {}, 'Livraison', h('span', {}, fee ? fcfa(fee) : 'Gratuit')), h('p', { class: 'somme' }, 'Total', h('span', {}, fcfa(sub + fee))));
  };
  const choice = h('div', { class: 'choix' }, [['livraison', 'Me livrer'], ['retrait', 'Je viens récupérer']].map(([v, t]) =>
    h('label', {}, h('input', { type: 'radio', name: 'mode', value: v, checked: v === mode, onchange: () => { mode = v; refresh(); } }), h('span', {}, t))));
  const btn = h('button', { class: 'btn large', disabled: !data.resto.open }, data.resto.open ? 'Commander' : 'Restaurant fermé');
  const form = h('form', { onsubmit: async e => {
    e.preventDefault(); btn.disabled = true; btn.textContent = 'Envoi…';
    const client = { name: name.value, phone: phone.value, place: place.value, mode }; store.set('client', client);
    // La même clé est réutilisée en cas de nouvel essai : pas de commande en double.
    const items = Object.entries(cart).map(([id, q]) => ({ id: Number(id), q }));
    const sig = JSON.stringify([items, mode]); let pend = store.get('pend');
    if (!pend || pend.sig !== sig) store.set('pend', pend = { sig, idem: uid() });
    const payload = { v: visitor, idem: pend.idem, ...client, note: note.value, items };
    try {
      let res;
      for (let i = 0; ; i++) {
        try { res = await api('order', payload); break; }
        catch (x) { if (i >= 2 || !(x.status === 0 || x.status >= 500)) throw x; await new Promise(r => setTimeout(r, 1500 * (i + 1))); }
      }
      cart = {}; store.set('cart', cart); store.set('pend', null);
      store.set('mine', [res.order.ref, ...store.get('mine', [])].slice(0, 30));
      go('commandes'); confirmation(res.order);
    } catch (x) { toast(x.message); btn.disabled = false; btn.textContent = 'Commander'; }
  } }, choice, h('label', {}, 'Ton nom', name), h('label', {}, 'Ton numéro', phone), placeBox, h('label', {}, 'Une précision ?', note), total,
    h('p', { class: 'note' }, 'Paiement à la livraison ou au retrait.'), btn);
  refresh();
  return [h('h2', {}, 'Mon panier'), ...lines, form];
}

function whatsapp(o) {
  const lines = o.items.map(i => `• ${i.q} x ${i.name} : ${fcfa(i.price * i.q)}`);
  const msg = [`Bonjour ${data.resto.name}, voici ma commande n° ${o.numero}`, '', ...lines, '', `Total : ${fcfa(o.total)} (paiement à la réception)`,
    o.mode === 'livraison' ? 'Livraison à : ' + o.place : 'Je viens récupérer', `Nom : ${o.name} - ${o.phone}`, o.note ? 'Note : ' + o.note : null, '', `Facture : ${location.origin}/facture?ref=${o.ref}`].filter(x => typeof x === 'string').join('\n');
  return `https://wa.me/${data.resto.whatsapp}?text=${encodeURIComponent(msg)}`;
}
function confirmation(o) {
  sheet('Commande n° ' + o.numero + ' envoyée', h('p', {}, 'Le restaurant l’a reçue. Total : ', h('b', {}, fcfa(o.total))),
    h('a', { class: 'btn large vert', href: whatsapp(o), target: '_blank', rel: 'noopener' }, 'Envoyer aussi sur WhatsApp'),
    h('a', { class: 'btn large clair', href: '/facture?ref=' + o.ref }, 'Voir ma facture'),
    h('button', { class: 'btn large or', onclick: async e => { const b = e.currentTarget; try { await subscribePush(sub => api('push/client', { v: visitor, sub })); toast('Tu seras prévenu.'); b.remove(); } catch (x) { toast(x.message); } } }, icon('bell'), 'Me prévenir quand c’est prêt'));
}
function viewOrders() {
  const refs = store.get('mine', []);
  if (!refs.length) return [h('p', { class: 'vide' }, 'Tu n’as pas encore commandé.')];
  return [h('h2', {}, 'Mes commandes'), ...refs.slice(0, 10).map(ref => {
    const box = h('div', { class: 'carte' }, 'Chargement…');
    api('order?ref=' + encodeURIComponent(ref)).then(({ order: o }) => box.replaceChildren(
      h('div', { class: 'rang' }, h('b', {}, 'n° ' + o.numero + ' · ' + quand(o.date)), h('span', { class: 'statut ' + o.status }, STATUS[o.status])),
      h('p', {}, o.items.map(i => i.q + ' x ' + i.name).join(', ')), h('div', { class: 'rang' }, h('b', { class: 'prix' }, fcfa(o.total)), h('a', { href: '/facture?ref=' + o.ref }, 'Facture')),
      h('a', { class: 'btn vert', href: whatsapp(o), target: '_blank', rel: 'noopener' }, 'WhatsApp')))
      .catch(e => box.replaceChildren(e.message));
    return box;
  })];
}
function viewContact() {
  const r = data.resto;
  return [h('h2', {}, 'Contact'), h('div', { class: 'carte' }, h('img', { src: '/logo.svg', alt: '', width: 90, height: 90 }), h('h3', {}, r.name),
    h('p', {}, h('b', {}, 'Adresse : '), r.address), h('p', {}, h('b', {}, 'Horaires : '), r.hours), h('p', {}, h('b', {}, 'Frais de livraison : '), r.fee ? fcfa(r.fee) : 'Gratuit'),
    h('a', { class: 'btn large vert', href: 'https://wa.me/' + r.whatsapp, target: '_blank', rel: 'noopener' }, 'Écrire sur WhatsApp'),
    h('a', { class: 'btn large clair', href: 'tel:+' + r.whatsapp }, 'Appeler')), h('p', { class: 'note' }, h('a', { href: '/admin' }, 'Espace du restaurant'))];
}
const TABS = [['menu', 'Menu', 'menu', viewMenu], ['panier', 'Panier', 'bag', viewCart], ['commandes', 'Commandes', 'list', viewOrders], ['contact', 'Contact', 'phone', viewContact]];
function nav() {
  $('#nav').replaceChildren(...TABS.map(([id, label, ic]) => h('button', { class: id === tab ? 'on' : '', 'aria-current': id === tab ? 'page' : false, onclick: () => go(id) },
    icon(ic), h('span', {}, label), id === 'panier' && count() > 0 && h('i', {}, count()))));
}
function render() {
  if (!data) return;
  $('#nom').textContent = data.resto.name; $('#slogan').textContent = data.resto.slogan; $('#ferme').hidden = data.resto.open;
  $('#vue').replaceChildren(...TABS.find(t => t[0] === tab)[3]()); nav();
}
function go(t) { tab = t; render(); scrollTo(0, 0); }

async function load() {
  try { data = await api('menu?v=' + visitor); store.set('menu', data); if (tab === 'menu' || !$('#vue form')) { const f = document.activeElement?.type === 'search'; if (!f) render(); } }
  catch (e) { if (data) toast(e.message); else $('#vue').replaceChildren(h('p', { class: 'vide' }, e.message), h('button', { class: 'btn large', onclick: load }, 'Réessayer')); }
}
render(); load(); api('visit', { v: visitor }).catch(() => { });
setInterval(() => { if (!document.hidden && !document.querySelector('dialog[open]') && tab !== 'panier') load(); }, 45000);
addEventListener('beforeinstallprompt', e => { e.preventDefault(); const b = $('#installer'); b.hidden = false; b.onclick = () => { e.prompt(); b.hidden = true; }; });
