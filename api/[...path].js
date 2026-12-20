// Proxies /api/* to the AwardSpace PHP API.
// AwardSpace's certificate does not match hatidfile.atwebpages.com, so certificate
// checking is turned off for this one host only. Demo use only.
import https from 'node:https';

const HOST = 'hatidfile.atwebpages.com';
const BASE_PATH = '/hatidfile/';
const agent = new https.Agent({
  rejectUnauthorized: false,
  checkServerIdentity: () => undefined,
});

function forward(method, path, headers, body) {
  return new Promise((resolve, reject) => {
    const r = https.request(
      { host: HOST, servername: HOST, path, method, headers: { ...headers, host: HOST }, agent, timeout: 15000 },
      (resp) => {
        const chunks = [];
        resp.on('data', (c) => chunks.push(c));
        resp.on('end', () =>
          resolve({ status: resp.statusCode, headers: resp.headers, body: Buffer.concat(chunks) })
        );
      }
    );
    r.on('timeout', () => r.destroy(new Error('timeout')));
    r.on('error', reject);
    if (body) r.write(body);
    r.end();
  });
}

export default async function handler(req, res) {
  const rest = (req.url || '').replace(/^\/api\//, '');
  const path = BASE_PATH + rest;

  const headers = {};
  if (req.headers['content-type']) headers['content-type'] = req.headers['content-type'];
  if (req.headers.cookie) headers.cookie = req.headers.cookie;

  let body;
  if (!['GET', 'HEAD'].includes(req.method)) {
    body =
      typeof req.body === 'string' || Buffer.isBuffer(req.body)
        ? Buffer.from(req.body)
        : Buffer.from(JSON.stringify(req.body ?? {}));
    headers['content-length'] = String(body.length);
  }

  let upstream;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      upstream = await forward(req.method, path, headers, body);
      break;
    } catch (err) {
      if (attempt === 2) {
        res.setHeader('x-proxy-version', 'v2-nocert');
        res.status(502).json({ error: 'Cannot reach the API server: ' + (err.code || err.message) });
        return;
      }
      await new Promise((r) => setTimeout(r, 500));
    }
  }

  res.setHeader('x-proxy-version', 'v2-nocert');
  res.status(upstream.status);
  const type = upstream.headers['content-type'];
  if (type) res.setHeader('content-type', type);
  const cookies = upstream.headers['set-cookie'];
  if (cookies) res.setHeader('set-cookie', cookies);
  res.setHeader('cache-control', 'no-store');
  res.send(upstream.body);
}