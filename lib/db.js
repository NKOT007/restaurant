const { Pool } = require('pg');
const crypto = require('crypto');
const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
let pool, ready;
function getPool() {
  if (!url) throw Object.assign(new Error('base absente'), { code: 'NODB' });
  if (!pool) {
    const local = /localhost|127\.0\.0\.1|host=\//.test(url);
    pool = new Pool({ connectionString: url.replace(/[?&](sslmode|channel_binding)=[^&]*/g, ''), ssl: local ? false : { rejectUnauthorized: true },
      max: Number(process.env.PG_MAX || 5), idleTimeoutMillis: 10000, connectionTimeoutMillis: 20000 });
    pool.on('error', e => console.error('pg', e.message));
  }
  return pool;
}
const SCHEMA = `
create table if not exists settings(key text primary key, value text not null);
create table if not exists dishes(id serial primary key, name text not null, description text not null default '', price int not null check(price>=0),
  category text not null, available boolean not null default true, featured boolean not null default false, photo bytea, photo_v int not null default 0,
  deleted boolean not null default false, created_at timestamptz not null default now());
create table if not exists likes(dish_id int not null references dishes(id), visitor text not null, primary key(dish_id,visitor));
create table if not exists comments(id serial primary key, dish_id int not null references dishes(id), visitor text not null, author text not null,
  body text not null, reply text, is_owner boolean not null default false, hidden boolean not null default false, created_at timestamptz not null default now());
create index if not exists comments_dish on comments(dish_id, created_at);
create table if not exists orders(id serial primary key, ref text unique not null, idem text unique not null, visitor text not null, name text not null,
  phone text not null, mode text not null, place text not null default '', note text not null default '', items jsonb not null,
  subtotal int not null, fee int not null, total int not null, status text not null default 'recue', created_at timestamptz not null default now());
create index if not exists orders_date on orders(created_at desc);
create index if not exists orders_visitor on orders(visitor);
create table if not exists visitors(id text primary key, first_seen timestamptz not null default now(), last_seen timestamptz not null default now(), visits int not null default 1);
create table if not exists push_subs(endpoint text primary key, sub jsonb not null, role text not null, visitor text, created_at timestamptz not null default now());
create table if not exists rate(key text not null, at timestamptz not null default now());
create index if not exists rate_key on rate(key, at);
`;
const DEMO = [
  ['Ndolè crevettes', 'Accompagné de plantain mûr ou de miondo.', 3000, 'Plats', true],
  ['Poulet DG', 'Poulet, plantain et légumes sautés.', 4000, 'Plats', true],
  ['Poisson braisé', 'Avec bobolo et piment maison.', 3500, 'Grillades', false],
  ['Eru et water fufu', 'La recette traditionnelle.', 2500, 'Plats', false],
  ['Brochettes de bœuf', 'Trois brochettes et frites de plantain.', 2000, 'Grillades', false],
  ['Jus de gingembre', 'Frais, fait maison. 50 cl.', 500, 'Boissons', false],
  ['Jus de foléré', 'Bien frais. 50 cl.', 500, 'Boissons', false],
  ['Beignets et haricots', 'Le petit déjeuner d’ici.', 800, 'Petit déjeuner', false]];
async function migrate() {
  const c = await getPool().connect();
  try {
    await c.query('begin');
    await c.query('select pg_advisory_xact_lock(774411)');
    await c.query(SCHEMA);
    const done = await c.query("select 1 from settings where key='secret'");
    if (!done.rowCount) {
      const webpush = require('web-push');
      const v = webpush.generateVAPIDKeys();
      const init = { secret: crypto.randomBytes(32).toString('hex'), vapid_public: v.publicKey, vapid_private: v.privateKey,
        name: 'CampusMiam', slogan: 'Le resto des étudiants de l’ESTLC', whatsapp: '237640942912', address: 'Près de l’ESTLC, Ambam',
        hours: 'Tous les jours, 10h à 22h', fee: '500', open: '1' };
      for (const [k, val] of Object.entries(init)) await c.query('insert into settings values($1,$2) on conflict do nothing', [k, val]);
      for (const d of DEMO) await c.query('insert into dishes(name,description,price,category,featured) values($1,$2,$3,$4,$5)', d);
    }
    // Nouvelle identité : ne remplace que les valeurs d'origine, jamais un réglage modifié par le restaurant.
    for (const [k, old, val] of [['name', 'La Marmite', 'CampusMiam'], ['slogan', 'La cuisine du pays, chaude et bien servie', 'Le resto des étudiants de l’ESTLC'], ['address', 'Douala', 'Près de l’ESTLC, Ambam']])
      await c.query('update settings set value=$3 where key=$1 and value=$2', [k, old, val]);
    await c.query('commit');
  } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); }
}
async function q(text, params) {
  if (!ready) ready = migrate().catch(e => { ready = null; throw e; });
  await ready;
  return getPool().query(text, params);
}
module.exports = { q };
