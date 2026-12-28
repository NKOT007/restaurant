'use strict';
let visitor = store.get('v'); if (!visitor) store.set('v', visitor = uid());
let data = store.get('menu'), cart = store.get('cart', {}), tab = 'menu', cat = 'Tout', search = '', sort = '';

const dishById = id => data?.dishes.find(d => d.id === Number(id));
const count = () => Object.values(cart).reduce((a, b) => a + b, 0);
function setQty(id, q) { if (q > 0) cart[id] = Math.min(q, 50); else delete cart[id]; store.set('cart', cart); nav(); }

const logo = () => h('img', { class: 'avatar', src: '/logo.svg', alt: '', width: 40, height: 40 });
const vus = new Set();
const reveal = 'IntersectionObserver' in window && new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return; reveal.unobserve(e.target);
  anime(e.target, [{ opacity: 0, transform: 'translateY(28px)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)' });
}), { threshold: .05 });

function vole(from) {
  const a = from.getBoundingClientRect(), b = $('#panier').getBoundingClientRect(), p = h('span', { class: 'vol' });
  p.style.left = a.left + a.width / 2 + 'px'; p.style.top = a.top + 'px'; document.body.append(p);
  const dx = b.left + b.width / 2 - a.left - a.width / 2, dy = b.top + b.height / 2 - a.top;
  const fin = () => { p.remove(); anime($('#panier'), [{ transform: 'scale(1)' }, { transform: 'scale(1.35)' }, { transform: 'scale(1)' }], 320); };
  const an = anime(p, [{ transform: 'translate(0,0)' }, { transform: `translate(${dx / 2}px,${Math.min(dy, 0) - 70}px) scale(1.4)` }, { transform: `translate(${dx}px,${dy}px) scale(.5)` }], { duration: 650, easing: 'ease-in-out' });
  if (an) an.onfinish = fin; else fin();
}
function ajouter(d, from) { if (!d.available) return; setQty(d.id, (cart[d.id] || 0) + 1); vole(from); toast(d.name + ' ajouté au panier'); }

function post(d) {
  const compteJ = h('span', {}), compteC = h('button', { class: 'lien', onclick: () => comments(d, maj) });
  const like = h('button', { class: 'act', 'aria-label': 'J’aime ' + d.name, onclick: () => aimer(!d.liked) }, icon('heart'), h('span', {}, 'J’aime'));
  const apercu = h('div', { class: 'apercu' });
  const maj = () => {
    like.classList.toggle('aime', d.liked); like.setAttribute('aria-pressed', d.liked);
    compteJ.replaceChildren(d.likes ? h('em', {}, icon('heart')) : '', d.likes ? String(d.likes) : 'Sois le premier à aimer');
    compteC.textContent = d.comments + (d.comments > 1 ? ' commentaires' : ' commentaire');
    apercu.replaceChildren(d.last ? h('button', { class: 'bulle', onclick: () => comments(d, maj) }, h('b', {}, d.last.author), h('span', {}, d.last.body)) : '');
  };
  let busy = false;
  async function aimer(veut) {
    if (veut) anime(like.firstChild, [{ transform: 'scale(1)' }, { transform: 'scale(1.6) rotate(-15deg)' }, { transform: 'scale(1)' }], 380);
    if (busy || veut === d.liked) return;
    busy = true; d.liked = veut; d.likes += veut ? 1 : -1; maj();
    try { const r = await api('like', { v: visitor, dish: d.id }); d.liked = r.liked; d.likes = r.likes; }
    catch (e) { d.liked = !veut; d.likes += veut ? -1 : 1; toast(e.message); }
    busy = false; maj();
  }
  let dernier = 0;
  const coeur = h('span', { class: 'gros' }, icon('heart'));
  const image = h('div', { class: 'media', onclick: () => {
    if (Date.now() - dernier < 350) { aimer(true); anime(coeur, [{ opacity: 0, transform: 'scale(.3)' }, { opacity: 1, transform: 'scale(1.2)', offset: .35 }, { opacity: 1, transform: 'scale(1)', offset: .7 }, { opacity: 0, transform: 'scale(1.1)' }], 900); }
    dernier = Date.now();
  } }, h('img', { src: imageDe(d), alt: d.name, loading: 'lazy' }), coeur, h('b', { class: 'etiquette' }, fcfa(d.price)));
  const el = h('article', { class: 'post' + (d.available ? '' : ' epuise') },
    h('header', {}, logo(), h('div', {}, h('b', {}, data.resto.name), h('small', {}, (d.created_at ? depuis(d.created_at) + ' · ' : '') + d.category)), d.featured && h('span', { class: 'badge' }, 'Spécial du jour')),
    h('div', { class: 'texte' }, h('h3', {}, d.name), h('p', {}, d.description)), image,
    h('div', { class: 'compte' }, compteJ, compteC),
    h('div', { class: 'barre' }, like, h('button', { class: 'act', onclick: () => comments(d, maj) }, icon('chat'), h('span', {}, 'Commenter')),
      h('button', { class: 'act plus', disabled: !d.available, onclick: e => ajouter(d, e.currentTarget) }, icon(d.available ? 'plus' : 'x'), h('span', {}, d.available ? 'Ajouter' : 'Épuisé'))),
    apercu, h('button', { class: 'ecrire', onclick: () => comments(d, maj) }, 'Écris un commentaire…'));
  maj();
  if (reveal && !vus.has(d.id)) { vus.add(d.id); reveal.observe(el); }
  return el;
}

function story(list, i) {
  const img = h('img', { alt: '' }), titre = h('b', {}), prix = h('p', {}), fill = h('i'), bars = h('div', { class: 'barres' }, list.map(() => h('span', {})));
  const btn = h('button', { class: 'btn large', onclick: e => { ajouter(list[i], e.currentTarget); dlg.close(); } }, 'Ajouter au panier');
  const dlg = h('dialog', { class: 'story' }, bars, h('header', {}, logo(), h('div', {}, titre, prix), h('button', { class: 'rond', 'aria-label': 'Fermer', onclick: () => dlg.close() }, icon('x'))),
    h('div', { class: 'scene' }, img, h('button', { class: 'zone g', 'aria-label': 'Précédent', onclick: () => montre(i - 1) }), h('button', { class: 'zone d', 'aria-label': 'Suivant', onclick: () => montre(i + 1) })), btn);
  let timer;
  function montre(n) {
    clearTimeout(timer); if (n >= list.length) return dlg.close(); i = Math.max(0, n); const d = list[i];
    img.src = imageDe(d); titre.textContent = d.name; prix.textContent = fcfa(d.price); btn.disabled = !d.available;
    [...bars.children].forEach((b, k) => { b.className = k < i ? 'fait' : ''; b.replaceChildren(k === i ? fill : ''); });
    anime(fill, [{ width: '0%' }, { width: '100%' }], { duration: 5000, fill: 'forwards' });
    anime(img, [{ opacity: 0, transform: 'scale(1.08)' }, { opacity: 1, transform: 'scale(1)' }], 450);
    timer = setTimeout(() => montre(i + 1), 5000);
  }
  dlg.addEventListener('close', () => { clearTimeout(timer); dlg.remove(); }); document.body.append(dlg); dlg.showModal(); montre(i);
}
function stories() {
  const list = [...data.dishes].filter(d => d.available).sort((a, b) => b.featured - a.featured).slice(0, 10);
  return h('div', { class: 'stories' }, list.map((d, i) => h('button', { onclick: () => story(list, i) }, h('span', {}, h('img', { src: imageDe(d), alt: '' })), h('small', {}, d.name))));
}

function posts() {
  const q = search.trim().toLowerCase();
  let list = data.dishes.filter(d => (cat === 'Tout' || cat === ECO || cat === TOP || d.category === cat) && (cat !== ECO || d.price <= 1000) && (d.name + ' ' + d.description + ' ' + d.category).toLowerCase().includes(q));
  list.sort(cat === TOP ? (a, b) => b.likes - a.likes : (a, b) => b.featured - a.featured || new Date(b.created_at) - new Date(a.created_at) || b.id - a.id);
  return list.length ? list.map(post) : [h('p', { class: 'vide carte' }, 'Aucun plat trouvé.')];
}
const ECO = '1 000 F et moins', TOP = 'Les plus aimés';
function viewMenu() {
  const fil = h('div', { class: 'fil' }, posts()), redo = () => fil.replaceChildren(...posts());
  const cats = ['Tout', ECO, TOP, ...new Set(data.dishes.map(d => d.category))]; if (!cats.includes(cat)) cat = 'Tout';
  const chips = h('div', { class: 'puces' }, cats.map(c => h('button', { class: 'puce' + (c === cat ? ' on' : ''), onclick: e => {
    cat = c; chips.querySelectorAll('.puce').forEach(x => x.classList.toggle('on', x === e.currentTarget)); redo(); } }, c)));
  const input = h('input', { type: 'search', id: 'q', placeholder: 'Tu veux manger quoi aujourd’hui ?', value: search, 'aria-label': 'Chercher un plat', oninput: e => { search = e.target.value; redo(); } });
  return [h('div', { class: 'carte composer' }, logo(), input), stories(), chips, fil];
}

async function comments(d, maj) {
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
    try { await api('comment', { v: visitor, dish: d.id, author: name.value, body: text.value }); d.last = { author: name.value.trim(), body: text.value.trim() }; text.value = ''; d.comments++; maj(); await load(); }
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
  const lieux = h('div', { class: 'lieux' }, ['Amphi', 'Cité universitaire', 'Devant le campus', 'Bibliothèque'].map(l => h('button', { type: 'button', class: 'puce', onclick: () => { place.value = l + ', '; place.focus(); } }, l)));
  const placeBox = h('div', {}, h('label', {}, 'Lieu de livraison', place), lieux), total = h('div', { class: 'total' });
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
      go('commandes'); confirmation(res.order); confettis();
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
function confettis() {
  if (calme()) return;
  const box = document.querySelector('dialog[open]') || document.body, teintes = ['#FF5A1F', '#FFC233', '#14213D', '#2BB673'];
  for (let i = 0; i < 60; i++) {
    const c = h('span', { class: 'confetti' }); c.style.left = Math.random() * 100 + 'vw'; c.style.background = teintes[i % 4]; box.append(c);
    const an = anime(c, [{ transform: 'translateY(0) rotate(0)' }, { transform: `translate(${Math.random() * 160 - 80}px,105vh) rotate(${Math.random() * 900}deg)` }], { duration: 1600 + Math.random() * 1400, delay: Math.random() * 300, easing: 'cubic-bezier(.3,.6,.6,1)' });
    if (an) an.onfinish = () => c.remove(); else c.remove();
  }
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
    h('a', { class: 'btn large clair', href: 'tel:+' + r.whatsapp }, 'Appeler')), h('details', { class: 'carte credits' }, h('summary', {}, 'Crédits photos'), h('p', {}, 'Photos de Wikimedia Commons, recadrées. La licence de chacune est indiquée sur sa page.'),
      h('ul', {}, PHOTOS.map(([, f, qui]) => h('li', {}, h('a', { href: pageCommons(f), target: '_blank', rel: 'noopener' }, f.replace(/\.+jpe?g$/i, '')), qui ? ' par ' + qui : '')))),
    h('p', { class: 'note' }, h('a', { href: '/admin' }, 'Espace du restaurant'))];
}
const TABS = [['menu', 'Accueil', 'home', viewMenu], ['panier', 'Panier', 'cart', viewCart], ['commandes', 'Commandes', 'list', viewOrders], ['contact', 'Contact', 'phone', viewContact]];
const badge = () => count() > 0 && h('i', { class: 'nb' }, count());
function nav() {
  $('#nav').replaceChildren(...TABS.map(([id, label, ic]) => h('button', { class: id === tab ? 'on' : '', 'aria-current': id === tab ? 'page' : false, onclick: () => go(id) },
    icon(ic), h('span', {}, label), id === 'panier' && badge())));
  $('#panier').replaceChildren(...[icon('cart'), badge()].filter(Boolean));
}
function render() {
  if (!data) return;
  $('#nom').textContent = data.resto.name; $('#ferme').hidden = data.resto.open;
  $('#vue').replaceChildren(...TABS.find(t => t[0] === tab)[3]()); nav();
}
function go(t) { const change = t !== tab; tab = t; render(); scrollTo(0, 0); if (change) anime($('#vue'), [{ opacity: 0, transform: 'translateX(18px)' }, { opacity: 1, transform: 'none' }], 260); }
$('#chercher').append(icon('search'));
$('#chercher').onclick = () => { if (tab !== 'menu') go('menu'); scrollTo(0, 0); $('#q')?.focus(); };
$('#panier').onclick = () => go('panier');

let empreinte = '';
async function load() {
  try {
    data = await api('menu?v=' + visitor); store.set('menu', data);
    const e = JSON.stringify(data); if (e === empreinte) return; empreinte = e;
    // On ne redessine pas sous les doigts : ni pendant une recherche, ni pendant qu'un formulaire est rempli.
    if (document.activeElement?.type !== 'search' && !$('#vue form')) render(); else nav();
  }
  catch (e) { if (data) toast(e.message); else $('#vue').replaceChildren(h('p', { class: 'vide' }, e.message), h('button', { class: 'btn large', onclick: load }, 'Réessayer')); }
}
nav(); render(); load(); api('visit', { v: visitor }).catch(() => { });
setInterval(() => { if (!document.hidden && !document.querySelector('dialog[open]') && tab === 'menu' && scrollY < 200) load(); }, 45000);
addEventListener('beforeinstallprompt', e => { e.preventDefault(); const b = $('#installer'); b.hidden = false; b.onclick = () => { e.prompt(); b.hidden = true; }; });
