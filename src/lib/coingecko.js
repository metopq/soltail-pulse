// CoinGecko & GeckoTerminal Onchain API client (Zero bundled keys; supports Keyless / Proxy / Runtime BYOK)

const DEFAULT_GT_BASE = 'https://api.geckoterminal.com/api/v2';
const DEFAULT_CG_BASE = 'https://api.coingecko.com/api/v3';
const PRO_CG_BASE = 'https://pro-api.coingecko.com/api/v3';
const ENV_PROXY = import.meta.env.VITE_COINGECKO_PROXY_URL || '';

const CACHE_TTL_MS = 90_000;
const memoryCache = new Map();

export function getApiConfig() {
  try {
    const raw = localStorage.getItem('soltail_api_config');
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        mode: parsed.mode || (ENV_PROXY ? 'proxy' : 'keyless'),
        proxyUrl: parsed.proxyUrl || ENV_PROXY || '',
        byokKey: parsed.byokKey || '',
        keyTier: parsed.keyTier || 'demo'
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    mode: ENV_PROXY ? 'proxy' : 'keyless',
    proxyUrl: ENV_PROXY || '',
    byokKey: '',
    keyTier: 'demo'
  };
}

export function saveApiConfig(cfg) {
  try {
    localStorage.setItem('soltail_api_config', JSON.stringify(cfg));
  } catch {
    // ignore
  }
}

async function fetchJsonWithRetry(url, options = {}, retries = 2) {
  const cached = memoryCache.get(url);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.data;
  }

  let attempt = 0;
  while (true) {
    const res = await fetch(url, options);
    if (res.status === 429 && attempt < retries) {
      attempt += 1;
      await new Promise((r) => setTimeout(r, 900 * attempt));
      continue;
    }
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`CoinGecko HTTP ${res.status}: ${text.slice(0, 120) || res.statusText}`);
    }
    const data = await res.json();
    memoryCache.set(url, { ts: Date.now(), data });
    return data;
  }
}

function buildHeaders(cfg, isCgV3) {
  const headers = { Accept: 'application/json' };
  if (isCgV3 && cfg.mode === 'byok' && cfg.byokKey) {
    headers[cfg.keyTier === 'pro' ? 'x-cg-pro-api-key' : 'x-cg-demo-api-key'] = cfg.byokKey.trim();
  }
  return headers;
}

function resolveUrl(source, path, cfg) {
  if (cfg.mode === 'proxy' && cfg.proxyUrl) {
    const base = cfg.proxyUrl.replace(/\/$/, '');
    const prefix = source === 'gt' ? '/gt' : '/cg';
    return `${base}${prefix}${path}`;
  }
  if (source === 'gt') {
    return `${DEFAULT_GT_BASE}${path}`;
  }
  const cgBase = cfg.mode === 'byok' && cfg.keyTier === 'pro' ? PRO_CG_BASE : DEFAULT_CG_BASE;
  return `${cgBase}${path}`;
}

function normalizeGtPools(payload) {
  const list = Array.isArray(payload?.data) ? payload.data : [];
  const included = Array.isArray(payload?.included) ? payload.included : [];
  const byKey = new Map();
  for (const item of included) {
    byKey.set(`${item.type}:${item.id}`, item);
  }

  return list.map((p) => {
    const a = p.attributes || {};
    const dexRel = p.relationships?.dex?.data;
    const baseRel = p.relationships?.base_token?.data;
    const dexObj = dexRel ? byKey.get(`${dexRel.type}:${dexRel.id}`) : null;
    const tokenObj = baseRel ? byKey.get(`${baseRel.type}:${baseRel.id}`) : null;
    const tx = a.transactions?.h24 || {};
    const txns24h = (Number(tx.buys) || 0) + (Number(tx.sells) || 0);

    return {
      address: a.address || p.id.replace('solana_', ''),
      name: a.name || 'Pool',
      dexId: dexRel?.id || '',
      dexName: dexObj?.attributes?.name || dexRel?.id || 'Solana DEX',
      baseSymbol: tokenObj?.attributes?.symbol || String(a.name || '').split('/')[0]?.trim() || 'TOKEN',
      baseName: tokenObj?.attributes?.name || '',
      baseAddress: tokenObj?.attributes?.address || '',
      baseImage: tokenObj?.attributes?.image_url || '',
      priceUsd: Number(a.base_token_price_usd) || 0,
      reserveUsd: Number(a.reserve_in_usd) || 0,
      volume24h: Number(a.volume_usd?.h24) || 0,
      priceChange24h: Number(a.price_change_percentage?.h24) || 0,
      txns24h,
      createdAt: a.pool_created_at || null,
      gtUrl: `https://www.geckoterminal.com/solana/pools/${a.address || ''}`
    };
  });
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

export async function fetchAllPulseData(forceRefresh = false) {
  if (forceRefresh) {
    memoryCache.clear();
  }
  const cfg = getApiConfig();

  const newPoolsRaw = await fetchJsonWithRetry(
    resolveUrl('gt', '/networks/solana/new_pools?include=base_token,dex&page=1', cfg),
    { headers: buildHeaders(cfg, false) }
  );
  await sleep(160);

  const trendingPoolsRaw = await fetchJsonWithRetry(
    resolveUrl('gt', '/networks/solana/trending_pools?include=base_token,dex&page=1', cfg),
    { headers: buildHeaders(cfg, false) }
  );
  await sleep(160);

  const topPoolsRaw = await fetchJsonWithRetry(
    resolveUrl('gt', '/networks/solana/pools?include=base_token,dex&page=1', cfg),
    { headers: buildHeaders(cfg, false) }
  );
  await sleep(160);

  const ecosystemMarkets = await fetchJsonWithRetry(
    resolveUrl(
      'cg',
      '/coins/markets?vs_currency=usd&category=solana-ecosystem&order=market_cap_desc&per_page=50&page=1&price_change_percentage=24h,7d',
      cfg
    ),
    { headers: buildHeaders(cfg, true) }
  );
  await sleep(160);

  const treasuryRaw = await fetchJsonWithRetry(
    resolveUrl('cg', '/companies/public_treasury/solana', cfg),
    { headers: buildHeaders(cfg, true) }
  );

  const newPools = normalizeGtPools(newPoolsRaw);
  const trendingPools = normalizeGtPools(trendingPoolsRaw);
  const topPools = normalizeGtPools(topPoolsRaw);

  const solCoin = Array.isArray(ecosystemMarkets)
    ? ecosystemMarkets.find((c) => c.id === 'solana' || String(c.symbol).toLowerCase() === 'sol')
    : null;

  return {
    newPools,
    trendingPools,
    topPools,
    combinedPools: [...newPools, ...trendingPools, ...topPools],
    ecosystemMarkets: Array.isArray(ecosystemMarkets) ? ecosystemMarkets : [],
    treasuryRaw,
    solSpotUsd: Number(solCoin?.current_price) || 0,
    fetchedAt: new Date().toISOString()
  };
}
