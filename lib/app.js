const crypto = require('crypto');
const webpush = require('web-push');
const { q } = require('./db');

class Err extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const str = (v, max, min = 0, label = 'Champ') => {
  const s = (typeof v === 'string' ? v : '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim();
  if (s.length < min) throw new Err(400, label + ' obligatoire.');
  if (s.length > max) throw new Err(400, label + ' trop long.');
  return s;
};
const int = (v, min, max) => { const n = Number(v); if (!Number.isInteger(n) || n < min || n > max) throw new Err(400, 'Nombre invalide.'); return n; };
const vid = v => { if (typeof v !== 'string' || !/^[a-zA-Z0-9-]{16,64}$/.test(v)) throw new Err(400, 'Visiteur invalide.'); return v; };
const STATUS = { recue: 'reçue', preparation: 'en préparation', prete: 'prête', route: 'en route', livree: 'terminée', annulee: 'annulée' };

let cache = null;
async function settings() {
  if (cache && Date.now() - cache.at < 5000) return cache.v;
  const r = await q('select key,value from settings');
  cache = { at: Date.now(), v: Object.fromEntries(r.rows.map(x => [x.key, x.value])) };
  return cache.v;
}
const publicSettings = s => ({ name: s.name, slogan: s.slogan, whatsapp: s.whatsapp, address: s.address, hours: s.hours, fee: Number(s.fee), open: s.open === '1' });

const ipOf = req => String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
async function limit(key, max, minutes) {
  const r = await q(`with n as (select count(*)::int c from rate where key=$1 and at > now() - make_interval(mins => $2)),
    i as (insert into rate(key) select $1 from n where c < $3 returning 1) select count(*)::int ok from i`, [key, minutes, max]);
  if (!r.rows[0].ok) throw new Err(429, 'Trop d’essais. Patiente un peu puis réessaie.');
  if (Math.random() < 0.005) await q("delete from rate where at < now() - interval '1 day'");
}

/* ---------- Administration ---------- */
const sign = (data, secret) => crypto.createHmac('sha256', secret).update(data).digest('base64url');
const same = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const hash = (p, salt = crypto.randomBytes(16).toString('hex')) => salt + ':' + crypto.scryptSync(p, salt, 32).toString('hex');
async function isAdmin(req) {
  const m = /(?:^|;\s*)adm=([^;]+)/.exec(req.headers.cookie || '');
  if (!m) return false;
  const [exp, sig] = m[1].split('.');
  const s = await settings();
  return Number(exp) > Date.now() && !!sig && same(sig, sign(exp + '|' + (s.pass || ''), s.secret));
}
const cookie = (req, val, age) => `adm=${val}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}` + (req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '');

/* ---------- Notifications ---------- */
const PUSH_HOSTS = /(^|\.)(fcm\.googleapis\.com|push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;
function checkSub(sub) {
  let u; try { u = new URL(sub.endpoint); } catch { throw new Err(400, 'Abonnement invalide.'); }
  if (u.protocol !== 'https:' || !PUSH_HOSTS.test(u.hostname)) throw new Err(400, 'Abonnement invalide.');
  return { endpoint: str(sub.endpoint, 1000, 10), keys: { p256dh: str(sub.keys?.p256dh, 200, 10), auth: str(sub.keys?.auth, 100, 10) } };
}
async function push(where, params, payload) {
  try {
    const s = await settings();
    const subs = (await q('select endpoint,sub from push_subs where ' + where + ' order by created_at desc limit 20', params)).rows;
    const opts = { vapidDetails: { subject: 'mailto:contact@example.com', publicKey: s.vapid_public, privateKey: s.vapid_private }, TTL: 3600, urgency: 'high', timeout: 2500 };
    await Promise.all(subs.map(x => webpush.sendNotification(x.sub, JSON.stringify(payload), opts).catch(async e => {
      if (e.statusCode === 404 || e.statusCode === 410) await q('delete from push_subs where endpoint=$1', [x.endpoint]);
    })));
  } catch (e) { console.error('push', e.message); }
}

/* ---------- Routes ---------- */
const orderView = o => ({ ref: o.ref, numero: o.id, name: o.name, phone: o.phone, mode: o.mode, place: o.place, note: o.note, items: o.items,
  subtotal: o.subtotal, fee: o.fee, total: o.total, status: o.status, date: o.created_at });

const routes = {
  'GET menu': async ({ query }) => {
    const v = typeof query.get('v') === 'string' ? query.get('v') : '';
    const [s, d] = await Promise.all([settings(), q(`select d.id,d.name,d.description,d.price,d.category,d.available,d.featured,d.photo_v,d.created_at,
      (select json_build_object('author',c.author,'body',left(c.body,140)) from comments c where c.dish_id=d.id and not c.hidden order by c.created_at desc limit 1) last,
      (select count(*)::int from likes l where l.dish_id=d.id) likes,
      exists(select 1 from likes l where l.dish_id=d.id and l.visitor=$1) liked,
      (select count(*)::int from comments c where c.dish_id=d.id and not c.hidden) comments
      from dishes d where not deleted order by featured desc, category, id desc`, [v])]);
    return { resto: publicSettings(s), dishes: d.rows };
  },
  'POST visit': async ({ body }) => {
    await q(`insert into visitors(id) values($1) on conflict(id) do update set
      visits = visitors.visits + case when visitors.last_seen < now() - interval '30 minutes' then 1 else 0 end, last_seen = now()`, [vid(body.v)]);
    return {};
  },
  'POST like': async ({ body }) => {
    const v = vid(body.v), id = int(body.dish, 1, 2e9);
    const del = await q('delete from likes where dish_id=$1 and visitor=$2', [id, v]);
    if (!del.rowCount) await q('insert into likes select id,$2 from dishes where id=$1 and not deleted on conflict do nothing', [id, v]);
    const n = await q('select count(*)::int n from likes where dish_id=$1', [id]);
    return { liked: !del.rowCount, likes: n.rows[0].n };
  },
  'GET comments': async ({ query }) => ({ comments: (await q(`select id,author,body,reply,is_owner,created_at from comments
      where dish_id=$1 and not hidden order by created_at desc limit 100`, [int(query.get('dish'), 1, 2e9)])).rows }),
  'POST comment': async ({ body, req }) => {
    const v = vid(body.v), id = int(body.dish, 1, 2e9), author = str(body.author, 40, 2, 'Ton nom'), text = str(body.body, 400, 2, 'Le commentaire');
    await limit('com:' + v, 5, 10); await limit('comip:' + ipOf(req), 60, 10);
    const r = await q('insert into comments(dish_id,visitor,author,body) select id,$2,$3,$4 from dishes where id=$1 and not deleted returning id', [id, v, author, text]);
    if (!r.rowCount) throw new Err(404, 'Plat introuvable.');
    await push("role='admin'", [], { title: 'Nouveau commentaire', body: author + ' : ' + text.slice(0, 80), url: '/admin' });
    return {};
  },
  'POST order': async ({ body, req }) => {
    const v = vid(body.v), idem = vid(body.idem);
    const old = await q('select * from orders where idem=$1 and visitor=$2', [idem, v]);
    if (old.rowCount) return { order: orderView(old.rows[0]) };
    const s = await settings();
    if (s.open !== '1') throw new Err(409, 'Le restaurant est fermé pour le moment.');
    const name = str(body.name, 60, 2, 'Ton nom');
    const phone = str(body.phone, 20, 8, 'Ton numéro');
    if (!/^[+\d][\d\s.-]{7,19}$/.test(phone)) throw new Err(400, 'Numéro de téléphone invalide.');
    const mode = body.mode === 'retrait' ? 'retrait' : body.mode === 'livraison' ? 'livraison' : null;
    if (!mode) throw new Err(400, 'Choisis livraison ou retrait.');
    const place = mode === 'livraison' ? str(body.place, 200, 3, 'Le lieu de livraison') : '';
    const note = str(body.note, 300);
    if (!Array.isArray(body.items) || !body.items.length || body.items.length > 40) throw new Err(400, 'Panier vide ou trop grand.');
    const want = new Map();
    for (const i of body.items) want.set(int(i.id, 1, 2e9), int(i.q, 1, 50));
    const d = await q('select id,name,price from dishes where id=any($1::int[]) and not deleted and available', [[...want.keys()]]);
    if (d.rowCount !== want.size) throw new Err(409, 'Un plat du panier n’est plus disponible. Actualise le menu.');
    const items = d.rows.map(x => ({ id: x.id, name: x.name, price: x.price, q: want.get(x.id) }));
    const subtotal = items.reduce((a, x) => a + x.price * x.q, 0), fee = mode === 'livraison' ? Number(s.fee) : 0;
    await limit('ord:' + v, 6, 10); await limit('ordip:' + ipOf(req), Number(process.env.RATE_IP || 300), 10);
    const ref = crypto.randomBytes(9).toString('base64url');
    const r = await q(`insert into orders(ref,idem,visitor,name,phone,mode,place,note,items,subtotal,fee,total)
      values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) on conflict(idem) do nothing returning *`,
      [ref, idem, v, name, phone, mode, place, note, JSON.stringify(items), subtotal, fee, subtotal + fee]);
    const o = r.rows[0] || (await q('select * from orders where idem=$1 and visitor=$2', [idem, v])).rows[0];
    if (!o) throw new Err(409, 'Commande en double.');
    if (r.rows[0]) await push("role='admin'", [], { title: 'Nouvelle commande n° ' + o.id, body: `${name} · ${o.total} FCFA · ${mode}`, url: '/admin' });
    return { order: orderView(o) };
  },
  'GET order': async ({ query }) => {
    const r = await q('select * from orders where ref=$1', [str(query.get('ref') || '', 20, 8, 'Référence')]);
    if (!r.rowCount) throw new Err(404, 'Commande introuvable.');
    return { order: orderView(r.rows[0]), resto: publicSettings(await settings()) };
  },
  'GET push/key': async () => ({ key: (await settings()).vapid_public }),
  'POST push/client': async ({ body, req }) => {
    const v = vid(body.v), sub = checkSub(body.sub || {});
    await limit('sub:' + ipOf(req), 60, 10);
    await q("insert into push_subs values($1,$2,'client',$3) on conflict(endpoint) do nothing", [sub.endpoint, JSON.stringify(sub), v]);
    return {};
  },

  'POST admin/login': async ({ body, req, res }) => {
    await limit('login:' + ipOf(req), 8, 15);
    const s = await settings(), p = str(body.password, 100, 1, 'Mot de passe');
    let ok = false;
    if (s.pass) ok = same(hash(p, s.pass.split(':')[0]), s.pass);
    else if (process.env.ADMIN_PASSWORD) ok = same(sign(p, 'x'), sign(process.env.ADMIN_PASSWORD, 'x'));
    if (!ok) throw new Err(401, 'Mot de passe incorrect.');
    const exp = String(Date.now() + 30 * 864e5);
    res.setHeader('Set-Cookie', cookie(req, exp + '.' + sign(exp + '|' + (s.pass || ''), s.secret), 30 * 86400));
    return {};
  },
  'POST admin/logout': async ({ req, res, body }) => {
    res.setHeader('Set-Cookie', cookie(req, '', 0));
    if (body.endpoint) await q("delete from push_subs where endpoint=$1 and role='admin'", [str(body.endpoint, 1000)]);
    return {};
  },
  'GET admin/feed': async () => {
    const [o, st, s] = await Promise.all([
      q("select * from orders where status not in ('livree','annulee') or created_at > now() - interval '2 days' order by id desc limit 300"),
      q(`select (select count(*)::int from visitors) visitors,
        (select count(*)::int from visitors where last_seen > now() - interval '24 hours') today,
        (select count(*)::int from visitors where last_seen > now() - interval '5 minutes') online,
        (select count(*)::int from orders where created_at > now() - interval '24 hours' and status<>'annulee') orders,
        (select coalesce(sum(total),0)::int from orders where created_at > now() - interval '24 hours' and status<>'annulee') money,
        (select coalesce(max(id),0)::int from orders) last`), settings()]);
    return { orders: o.rows.map(orderView), stats: st.rows[0], resto: publicSettings(s) };
  },
  'POST admin/status': async ({ body }) => {
    if (!Object.hasOwn(STATUS, body.status)) throw new Err(400, 'Statut inconnu.');
    const r = await q('update orders set status=$2 where ref=$1 returning id,visitor,ref', [str(body.ref, 20, 8), body.status]);
    if (!r.rowCount) throw new Err(404, 'Commande introuvable.');
    const o = r.rows[0];
    await push("role='client' and visitor=$1", [o.visitor], { title: 'Commande n° ' + o.id, body: 'Ta commande est ' + STATUS[body.status] + '.', url: '/facture?ref=' + o.ref });
    return {};
  },
  'GET admin/visitors': async () => ({ visitors: (await q(`select v.first_seen,v.last_seen,v.visits,o.name,o.phone,coalesce(o.n,0)::int orders
      from visitors v left join lateral (select max(name) name, max(phone) phone, count(*) n from orders where visitor=v.id) o on true
      order by v.last_seen desc limit 200`)).rows }),
  'POST admin/dish': async ({ body }) => {
    const data = [str(body.name, 60, 2, 'Le nom'), str(body.description, 300), int(body.price, 0, 1e7), str(body.category, 30, 2, 'La catégorie'), !!body.available, !!body.featured];
    let id = body.id ? int(body.id, 1, 2e9) : null;
    if (id) await q('update dishes set name=$1,description=$2,price=$3,category=$4,available=$5,featured=$6 where id=$7', [...data, id]);
    else id = (await q('insert into dishes(name,description,price,category,available,featured) values($1,$2,$3,$4,$5,$6) returning id', data)).rows[0].id;
    if (body.photo) {
      const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(body.photo);
      const buf = m && Buffer.from(m[1], 'base64');
      if (!buf || buf.length > 400000 || buf[0] !== 0xff || buf[1] !== 0xd8) throw new Err(400, 'Photo invalide ou trop lourde.');
      await q('update dishes set photo=$1, photo_v=photo_v+1 where id=$2', [buf, id]);
    }
    return { id };
  },
  'POST admin/dish/delete': async ({ body }) => { await q('update dishes set deleted=true, photo=null where id=$1', [int(body.id, 1, 2e9)]); return {}; },
  'GET admin/comments': async () => ({ comments: (await q(`select c.id,c.author,c.body,c.reply,c.hidden,c.is_owner,c.created_at,d.name dish from comments c
      join dishes d on d.id=c.dish_id where not d.deleted order by c.created_at desc limit 200`)).rows }),
  'POST admin/comment': async ({ body }) => {
    const s = await settings();
    const r = await q("insert into comments(dish_id,visitor,author,body,is_owner) select id,'owner',$2,$3,true from dishes where id=$1 and not deleted",
      [int(body.dish, 1, 2e9), s.name, str(body.body, 400, 2, 'Le commentaire')]);
    if (!r.rowCount) throw new Err(404, 'Plat introuvable.');
    return {};
  },
  'POST admin/reply': async ({ body }) => { await q('update comments set reply=$2 where id=$1', [int(body.id, 1, 2e9), str(body.reply, 400) || null]); return {}; },
  'POST admin/hide': async ({ body }) => { await q('update comments set hidden=$2 where id=$1', [int(body.id, 1, 2e9), !!body.hidden]); return {}; },
  'POST admin/settings': async ({ body }) => {
    const wa = str(body.whatsapp, 20, 9, 'Le numéro WhatsApp').replace(/\D/g, '');
    const v = { name: str(body.name, 40, 2, 'Le nom'), slogan: str(body.slogan, 90), whatsapp: wa.length === 9 ? '237' + wa : wa,
      address: str(body.address, 120), hours: str(body.hours, 80), fee: String(int(body.fee, 0, 1e6)), open: body.open ? '1' : '0' };
    for (const [k, val] of Object.entries(v)) await q('insert into settings values($1,$2) on conflict(key) do update set value=$2', [k, val]);
    cache = null;
    return {};
  },
  'POST admin/password': async ({ body, req, res }) => {
    const p = str(body.password, 100, 10, 'Un mot de passe d’au moins 10 caractères');
    const h = hash(p);
    await q("insert into settings values('pass',$1) on conflict(key) do update set value=$1", [h]);
    cache = null;
    const s = await settings(), exp = String(Date.now() + 30 * 864e5);
    res.setHeader('Set-Cookie', cookie(req, exp + '.' + sign(exp + '|' + h, s.secret), 30 * 86400));
    return {};
  },
  'POST admin/push': async ({ body }) => {
    const sub = checkSub(body.sub || {});
    await q("insert into push_subs values($1,$2,'admin',null) on conflict(endpoint) do update set role='admin'", [sub.endpoint, JSON.stringify(sub)]);
    return {};
  },
};

function readBody(req) {
  if (req.body !== undefined) return Promise.resolve(typeof req.body === 'object' && req.body ? req.body : {});
  return new Promise((ok, ko) => {
    let size = 0; const parts = [];
    req.on('data', c => { size += c.length; if (size > 700000) { ko(new Err(413, 'Envoi trop lourd.')); req.destroy(); } else parts.push(c); });
    req.on('end', () => { try { ok(parts.length ? JSON.parse(Buffer.concat(parts)) || {} : {}); } catch { ko(new Err(400, 'Données illisibles.')); } });
    req.on('error', ko);
  });
}
const send = (res, status, data) => { res.statusCode = status; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(data)); };

module.exports = async (req, res) => {
  try {
    const u = new URL(req.url, 'http://x');
    const path = (u.searchParams.get('r') || u.pathname.replace(/^\/api\/?/, '')).replace(/\/$/, '');
    const photo = /^photo\/(\d{1,9})$/.exec(path);
    if (photo && req.method === 'GET') {
      const r = await q('select photo from dishes where id=$1 and not deleted', [photo[1]]);
      if (!r.rows[0]?.photo) throw new Err(404, 'Pas de photo.');
      res.setHeader('Content-Type', 'image/jpeg'); res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      return res.end(r.rows[0].photo);
    }
    const key = req.method + ' ' + path;
    if (!Object.hasOwn(routes, key)) throw new Err(404, 'Page inconnue.');
    let body = {};
    if (req.method === 'POST') {
      if (!String(req.headers['content-type']).startsWith('application/json')) throw new Err(415, 'Format refusé.');
      body = await readBody(req);
    }
    if (path.startsWith('admin/') && path !== 'admin/login' && !(await isAdmin(req))) throw new Err(401, 'Connecte-toi.');
    send(res, 200, await routes[key]({ req, res, body, query: u.searchParams }));
  } catch (e) {
    if (e instanceof Err) return send(res, e.status, { error: e.message });
    console.error(e.code || '', e.message);
    send(res, 503, { error: e.code === 'NODB' ? 'La base de données n’est pas encore branchée.' : 'Service occupé. Réessaie dans un instant.' });
  }
};
