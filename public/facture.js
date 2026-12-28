'use strict';
api('order?ref=' + encodeURIComponent(new URLSearchParams(location.search).get('ref') || '')).then(({ order: o, resto: r }) => {
  document.title = 'Facture n° ' + o.numero;
  $('#f').replaceChildren(h('div', { class: 'facture' },
    h('header', {}, h('img', { src: '/logo.svg', alt: '', width: 64, height: 64 }), h('div', {}, h('h1', {}, r.name), h('p', {}, r.address))),
    h('div', { class: 'bande' }, h('b', {}, 'Facture n° ' + o.numero), h('span', {}, quand(o.date))),
    h('div', { class: 'dedans' }, h('p', {}, h('b', {}, 'Client : '), o.name + ' · ' + o.phone), h('p', {}, h('b', {}, o.mode === 'livraison' ? 'Livraison à : ' : 'Retrait au restaurant'), o.place),
      o.note && h('p', {}, h('b', {}, 'Note : '), o.note),
      h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Plat'), h('th', {}, 'Qté'), h('th', {}, 'Montant'))),
        h('tbody', {}, o.items.map(i => h('tr', {}, h('td', {}, i.name), h('td', {}, i.q), h('td', {}, fcfa(i.price * i.q))))),
        h('tfoot', {}, h('tr', {}, h('td', { colSpan: 2 }, 'Livraison'), h('td', {}, o.fee ? fcfa(o.fee) : 'Gratuit')), h('tr', { class: 'somme' }, h('td', { colSpan: 2 }, 'Total à payer'), h('td', {}, fcfa(o.total))))),
      h('p', { class: 'statut ' + o.status }, STATUS[o.status]), h('p', { class: 'note' }, 'Paiement à la réception. Merci !'))),
    h('button', { class: 'btn large', onclick: () => print() }, 'Imprimer ou enregistrer en PDF'), h('a', { class: 'btn large clair', href: '/' }, 'Retour au menu'));
}).catch(e => $('#f').replaceChildren(h('p', { class: 'vide' }, e.message), h('a', { class: 'btn large', href: '/' }, 'Retour au menu')));
