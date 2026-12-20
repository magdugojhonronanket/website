// Proxies /api/* to the AwardSpace PHP API (replaces the vercel.json rewrite).
const TARGET = 'https://hatidfile.atwebpages.com/hatidfile/';

export default async function handler(req, res) {
  const rest = (req.url || '').replace(/^\/api\//, '');
  const url = TARGET + rest;

  const headers = {};
  if (req.headers['content-type']) headers['content-type'] = req.headers['content-type'];
  if (req.headers.cookie) headers.cookie = req.headers.cookie;

  let body;
  if (!['GET', 'HEAD'].includes(req.method)) {
    body = typeof req.body === 'string' || Buffer.isBuffer(req.body)
      ? req.body
      : JSON.stringify(req.body ?? {});
  }

  let upstream;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      upstream = await fetch(url, { method: req.method, headers, body, redirect: 'manual' });
      break;
    } catch (err) {
      if (attempt === 2) {
        res.status(502).json({ error: 'Cannot reach the API server: ' + (err.cause?.code || err.message) });
        return;
      }
      await new Promise((r) => setTimeout(r, 500));
    }
  }

  res.status(upstream.status);
  const type = upstream.headers.get('content-type');
  if (type) res.setHeader('content-type', type);
  const cookies = upstream.headers.getSetCookie?.() || [];
  if (cookies.length) res.setHeader('set-cookie', cookies);
  res.setHeader('cache-control', 'no-store');
  res.send(Buffer.from(await upstream.arrayBuffer()));
}