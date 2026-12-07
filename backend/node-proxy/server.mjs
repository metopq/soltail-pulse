// Zero-dependency Node proxy keeping COINGECKO_API_KEY strictly server-side
import http from 'node:http';

const PORT = Number(process.env.PORT || 8787);
const CG_KEY = process.env.COINGECKO_API_KEY || '';
const CG_TIER = process.env.COINGECKO_TIER || 'demo';

const server = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  const url = req.url || '/';
  let target = '';
  const headers = { Accept: 'application/json' };

  if (url.startsWith('/gt/')) {
    target = `https://api.geckoterminal.com/api/v2${url.slice(3)}`;
  } else if (url.startsWith('/cg/')) {
    const base = CG_TIER === 'pro' ? 'https://pro-api.coingecko.com/api/v3' : 'https://api.coingecko.com/api/v3';
    target = `${base}${url.slice(3)}`;
    if (CG_KEY) {
      headers[CG_TIER === 'pro' ? 'x-cg-pro-api-key' : 'x-cg-demo-api-key'] = CG_KEY;
    }
  } else {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ error: 'Use /gt/... or /cg/...' }));
  }

  try {
    const upstream = await fetch(target, { headers });
    const body = await upstream.text();
    res.writeHead(upstream.status, { 'Content-Type': 'application/json' });
    return res.end(body);
  } catch (err) {
    res.writeHead(502, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ error: err.message }));
  }
});

server.listen(PORT, () => {
  console.log(`SolTail Pulse CoinGecko proxy running at http://localhost:${PORT}`);
});
