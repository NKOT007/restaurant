// Serveur local pour les essais (sur Vercel, seul api/ et public/ sont utilisés)
const http = require('http'), fs = require('fs'), path = require('path');
const api = require('./lib/app');
const root = path.join(__dirname, 'public');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const headers = require('./vercel.json').headers[0].headers;
http.createServer((req, res) => {
  headers.forEach(h => res.setHeader(h.key, h.value));
  if (req.url.startsWith('/api/')) return api(req, res);
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/index.html'; if (p === '/admin') p = '/admin.html'; if (p === '/facture') p = '/facture.html';
  const f = path.join(root, path.normalize(p));
  if (!f.startsWith(root + path.sep) || !fs.existsSync(f)) { res.statusCode = 404; return res.end('404'); }
  res.setHeader('Content-Type', types[path.extname(f)] || 'application/octet-stream');
  fs.createReadStream(f).pipe(res);
}).listen(process.env.PORT || 3000, undefined, 4096);
