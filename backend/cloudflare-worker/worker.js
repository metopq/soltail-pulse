export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET,OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type'
        }
      });
    }

    const reqUrl = new URL(request.url);
    const path = reqUrl.pathname + reqUrl.search;
    const headers = { Accept: 'application/json' };
    let target = '';

    if (path.startsWith('/gt/')) {
      target = `https://api.geckoterminal.com/api/v2${path.slice(3)}`;
    } else if (path.startsWith('/cg/')) {
      const base = env.COINGECKO_TIER === 'pro' ? 'https://pro-api.coingecko.com/api/v3' : 'https://api.coingecko.com/api/v3';
      target = `${base}${path.slice(3)}`;
      if (env.COINGECKO_API_KEY) {
        headers[env.COINGECKO_TIER === 'pro' ? 'x-cg-pro-api-key' : 'x-cg-demo-api-key'] = env.COINGECKO_API_KEY;
      }
    } else {
      return new Response(JSON.stringify({ error: 'Unknown route' }), { status: 404 });
    }

    const upstream = await fetch(target, { headers });
    const text = await upstream.text();
    return new Response(text, {
      status: upstream.status,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
      }
    });
  }
};
