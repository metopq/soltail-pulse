// Core analytics & research synthesis logic for SolTail Pulse (pure functions, unit-tested)

const STABLES_AND_RWA = new Set([
  'usdt', 'usdc', 'pyusd', 'usdg', 'usds', 'fdusd', 'eurc', 'ondo', 'usdy', 'syrup', 'paxg', 'usde', 'susde', 'xaut'
]);

const L1_AND_LST = new Set([
  'sol', 'jitosol', 'bsol', 'msol', 'inf', 'jupsol', 'bnsol', 'dsol', 'vsol', 'hubsol'
]);

const DEFI_AND_DEX = new Set([
  'jup', 'ray', 'orca', 'drift', 'kmno', 'jto', 'pyth', 'w', 'dbr', 'saros', 'step', 'sbr', 'fida', 'srm', 'mnde', 'hubble', 'tarp'
]);

const AI_AND_AGENTS = new Set([
  'render', 'rndr', 'ai16z', 'fartcoin', 'griffain', 'swarms', 'arc', 'pippin', 'act', 'goat', 'virtual', 'nos', 'alch', 'zerebro', 'ava', 'elixir'
]);

const INFRA_AND_DEPIN = new Set([
  'hnt', 'mobile', 'iot', 'honey', 'shdw', 'io', 'zeus', 'grass', 'iotx', 'link', 'ar', 'lpt', 'dimo', 'up'
]);

const MEME_AND_CULTURE = new Set([
  'trump', 'melania', 'bonk', 'wif', 'popcat', 'mew', 'bome', 'pengu', 'spx', 'giga', 'moodeng', 'pnut', 'chillguy', 'slerf', 'ponke', 'wen', 'myro', 'billy', 'michi', 'retire', 'fwog'
]);

export function classifyLaunchpadCohort(pool) {
  const dex = String(pool?.dexId || pool?.dexName || '').toLowerCase();
  const name = String(pool?.name || '').toLowerCase();

  if (dex.includes('pumpswap') || dex.includes('pump')) {
    return 'PumpSwap / Pump.fun';
  }
  if (dex.includes('raydium')) {
    return 'Raydium (CLMM / LaunchLab)';
  }
  if (dex.includes('meteora')) {
    return 'Meteora (DLMM / DAMM)';
  }
  if (dex.includes('orca')) {
    return 'Orca Whirlpool';
  }
  if (name.includes('launch') || dex.includes('launch')) {
    return 'Launchpad Pools';
  }
  return pool?.dexName ? String(pool.dexName) : 'Other Solana DEX';
}

export function median(values) {
  if (!values || values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function computeLaunchpadSurvival(pools = [], nowMs = Date.now()) {
  const seen = new Set();
  const taggedPools = [];

  for (const p of pools) {
    if (!p || !p.address || seen.has(p.address)) continue;
    seen.add(p.address);

    const reserveUsd = Number(p.reserveUsd) || 0;
    const volume24h = Number(p.volume24h) || 0;
    const txns24h = Number(p.txns24h) || 0;
    const priceChange24h = Number(p.priceChange24h) || 0;
    const createdMs = p.createdAt ? Date.parse(p.createdAt) : NaN;
    const ageHours = Number.isFinite(createdMs) ? Math.max(0.1, (nowMs - createdMs) / 3600000) : null;
    const churnRatio = reserveUsd > 0 ? volume24h / reserveUsd : 0;

    // Survival benchmark: sticky depth >= $25k AND real 24h flow >= $10k
    const survived = reserveUsd >= 25000 && volume24h >= 10000;
    const suspectWash = reserveUsd > 0 && reserveUsd < 10000 && volume24h > 100000;
    const cohort = classifyLaunchpadCohort(p);

    taggedPools.push({
      ...p,
      cohort,
      reserveUsd,
      volume24h,
      txns24h,
      priceChange24h,
      ageHours,
      churnRatio,
      survived,
      suspectWash
    });
  }

  const byCohort = new Map();
  for (const pool of taggedPools) {
    if (!byCohort.has(pool.cohort)) {
      byCohort.set(pool.cohort, []);
    }
    byCohort.get(pool.cohort).push(pool);
  }

  const cohorts = [];
  for (const [cohort, items] of byCohort.entries()) {
    const poolCount = items.length;
    const survivedCount = items.filter((i) => i.survived).length;
    const suspectCount = items.filter((i) => i.suspectWash).length;
    const totalReserveUsd = items.reduce((s, i) => s + i.reserveUsd, 0);
    const totalVolume24h = items.reduce((s, i) => s + i.volume24h, 0);
    const ages = items.map((i) => i.ageHours).filter((v) => Number.isFinite(v));
    const avgChurnRatio = totalReserveUsd > 0 ? totalVolume24h / totalReserveUsd : 0;
    const topPool = [...items].sort((a, b) => b.volume24h - a.volume24h)[0] || null;

    cohorts.push({
      cohort,
      poolCount,
      survivedCount,
      suspectCount,
      survivalRatePct: poolCount > 0 ? (survivedCount / poolCount) * 100 : 0,
      totalReserveUsd,
      totalVolume24h,
      medianAgeHours: ages.length > 0 ? median(ages) : null,
      avgChurnRatio,
      topPool
    });
  }

  cohorts.sort((a, b) => b.totalVolume24h - a.totalVolume24h);

  const totalPools = taggedPools.length;
  const totalSurvived = taggedPools.filter((p) => p.survived).length;
  const totalReserveUsd = taggedPools.reduce((s, p) => s + p.reserveUsd, 0);
  const totalVolume24h = taggedPools.reduce((s, p) => s + p.volume24h, 0);
  const totalSuspectWash = taggedPools.filter((p) => p.suspectWash).length;

  return {
    cohorts,
    taggedPools,
    totals: {
      totalPools,
      totalSurvived,
      overallSurvivalPct: totalPools > 0 ? (totalSurvived / totalPools) * 100 : 0,
      totalReserveUsd,
      totalVolume24h,
      totalSuspectWash,
      overallChurn: totalReserveUsd > 0 ? totalVolume24h / totalReserveUsd : 0
    }
  };
}

export function classifyCoinSector(coin) {
  const sym = String(coin?.symbol || '').toLowerCase();
  const id = String(coin?.id || '').toLowerCase();
  const name = String(coin?.name || '').toLowerCase();

  if (STABLES_AND_RWA.has(sym) || id.includes('usd') || name.includes('treasury')) {
    return 'Stablecoins & RWA';
  }
  if (L1_AND_LST.has(sym) || name.includes('staked sol') || sym.endsWith('sol')) {
    return 'L1, Native & LST';
  }
  if (AI_AND_AGENTS.has(sym) || name.includes('ai ') || id.includes('agent')) {
    return 'AI & Agents';
  }
  if (DEFI_AND_DEX.has(sym) || name.includes('swap') || name.includes('protocol')) {
    return 'DeFi & DEXs';
  }
  if (INFRA_AND_DEPIN.has(sym) || name.includes('network') || name.includes('helium')) {
    return 'Infra & DePIN';
  }
  if (MEME_AND_CULTURE.has(sym)) {
    return 'Meme & Culture';
  }
  return 'Ecosystem Long Tail';
}

export function classifyEcosystemSectors(coins = []) {
  const grouped = new Map();
  let grandMcap = 0;

  const normalized = coins
    .filter((c) => c && (Number(c.market_cap) || 0) > 0)
    .map((c) => {
      const mcap = Number(c.market_cap) || 0;
      const vol = Number(c.total_volume) || 0;
      const chg24 = Number(c.price_change_percentage_24h) || 0;
      const chg7d = Number(c.price_change_percentage_7d_in_currency ?? c.price_change_percentage_7d) || 0;
      const sector = classifyCoinSector(c);
      grandMcap += mcap;
      return {
        id: c.id,
        symbol: String(c.symbol || '').toUpperCase(),
        name: c.name,
        image: c.image || '',
        price: Number(c.current_price) || 0,
        marketCap: mcap,
        volume24h: vol,
        change24h: chg24,
        change7d: chg7d,
        sector
      };
    });

  for (const coin of normalized) {
    if (!grouped.has(coin.sector)) grouped.set(coin.sector, []);
    grouped.get(coin.sector).push(coin);
  }

  const sectors = [];
  for (const [sector, items] of grouped.entries()) {
    const totalMcap = items.reduce((s, x) => s + x.marketCap, 0);
    const totalVolume24h = items.reduce((s, x) => s + x.volume24h, 0);
    const weightedChange24h = totalMcap > 0
      ? items.reduce((s, x) => s + x.change24h * x.marketCap, 0) / totalMcap
      : 0;
    const weightedChange7d = totalMcap > 0
      ? items.reduce((s, x) => s + x.change7d * x.marketCap, 0) / totalMcap
      : 0;
    const sorted7d = [...items].sort((a, b) => b.change7d - a.change7d);

    sectors.push({
      sector,
      coinCount: items.length,
      totalMcap,
      mcapSharePct: grandMcap > 0 ? (totalMcap / grandMcap) * 100 : 0,
      totalVolume24h,
      volToMcapPct: totalMcap > 0 ? (totalVolume24h / totalMcap) * 100 : 0,
      weightedChange24h,
      weightedChange7d,
      leaderCoin: sorted7d[0] || null,
      laggardCoin: sorted7d[sorted7d.length - 1] || null
    });
  }

  sectors.sort((a, b) => b.totalMcap - a.totalMcap);

  const nonStable = normalized.filter((c) => c.sector !== 'Stablecoins & RWA');
  const sortedMovers7d = [...nonStable].sort((a, b) => b.change7d - a.change7d);

  return {
    sectors,
    coins: normalized,
    grandMcap,
    topMovers7d: sortedMovers7d.slice(0, 5),
    bottomMovers7d: [...sortedMovers7d].reverse().slice(0, 5)
  };
}

export function analyzeTreasuryRisk(treasuryData, solSpotUsd = 0, shockPct = 0) {
  const companies = Array.isArray(treasuryData?.companies) ? treasuryData.companies : [];
  const totalHoldings = Number(treasuryData?.total_holdings) || companies.reduce((s, c) => s + (Number(c.total_holdings) || 0), 0);
  const rawTotalValue = Number(treasuryData?.total_current_value_usd ?? treasuryData?.total_value_usd) || 0;
  const impliedSolPrice = solSpotUsd > 0 ? solSpotUsd : (totalHoldings > 0 && rawTotalValue > 0 ? rawTotalValue / totalHoldings : 0);
  const stressedSolPrice = impliedSolPrice * (1 + shockPct / 100);

  const analyzedCompanies = companies.map((c) => {
    const holdings = Number(c.total_holdings) || 0;
    const entryUsd = Number(c.total_entry_value_usd) || 0;
    const hasCostBasis = entryUsd > 0 && holdings > 0;
    const costBasisPerSol = hasCostBasis ? entryUsd / holdings : null;
    const currentValueUsd = impliedSolPrice > 0 ? holdings * impliedSolPrice : (Number(c.total_current_value_usd) || 0);
    const stressedValueUsd = holdings * stressedSolPrice;
    const unrealizedPnlUsd = hasCostBasis ? currentValueUsd - entryUsd : null;
    const stressedPnlUsd = hasCostBasis ? stressedValueUsd - entryUsd : null;
    const bufferToCostPct = costBasisPerSol && impliedSolPrice > 0
      ? ((impliedSolPrice - costBasisPerSol) / impliedSolPrice) * 100
      : null;

    return {
      name: c.name,
      symbol: c.symbol,
      country: c.country || 'Global',
      holdings,
      entryUsd,
      hasCostBasis,
      costBasisPerSol,
      currentValueUsd,
      stressedValueUsd,
      unrealizedPnlUsd,
      stressedPnlUsd,
      bufferToCostPct,
      pctTotalSupply: Number(c.percentage_of_total_supply) || 0
    };
  });

  analyzedCompanies.sort((a, b) => b.holdings - a.holdings);

  const totalCurrentValueUsd = analyzedCompanies.reduce((s, c) => s + c.currentValueUsd, 0);
  const totalStressedValueUsd = analyzedCompanies.reduce((s, c) => s + c.stressedValueUsd, 0);
  const supplyDominancePct = Number(treasuryData?.market_cap_dominance) ||
    analyzedCompanies.reduce((s, c) => s + c.pctTotalSupply, 0);

  // Curve points from -50% to +100% SOL price stress
  const stressCurve = [-50, -30, -15, 0, 25, 50, 100].map((pct) => {
    const price = impliedSolPrice * (1 + pct / 100);
    return {
      shockPct: pct,
      solPrice: price,
      treasuryValueUsd: totalHoldings * price
    };
  });

  return {
    totalHoldings,
    impliedSolPrice,
    stressedSolPrice,
    totalCurrentValueUsd,
    totalStressedValueUsd,
    supplyDominancePct,
    companies: analyzedCompanies,
    stressCurve
  };
}

function fmtUsdShort(n) {
  if (!Number.isFinite(n)) return '$0';
  if (Math.abs(n) >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (Math.abs(n) >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (Math.abs(n) >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
  return `$${n.toFixed(0)}`;
}

export function buildEditorialBrief({ survival, sectors, treasury, networkStats }) {
  const dateStr = new Date().toISOString().slice(0, 10);
  const topCohort = survival?.cohorts?.[0];
  const bestSurvival = [...(survival?.cohorts || [])].sort((a, b) => b.survivalRatePct - a.survivalRatePct)[0];
  const activeSectors = (sectors?.sectors || []).filter((s) => s.sector !== 'Stablecoins & RWA');
  const hottestSector = [...activeSectors].sort((a, b) => b.weightedChange7d - a.weightedChange7d)[0];
  const laggingSector = [...activeSectors].sort((a, b) => a.weightedChange7d - b.weightedChange7d)[0];
  const topMover = sectors?.topMovers7d?.[0];
  const costCompany = treasury?.companies?.find((c) => c.hasCostBasis);

  const tpsText = networkStats?.tps ? `${networkStats.tps.toLocaleString()} non-vote TPS (Epoch ${networkStats.epoch})` : 'Solana Mainnet Live';

  const markdown = `# SolTail Pulse — Solana Ecosystem Research Brief (${dateStr})

> **Network State:** ${tpsText} | **SOL Spot:** $${treasury?.impliedSolPrice ? treasury.impliedSolPrice.toFixed(2) : '—'} | **Data:** CoinGecko API + Solana JSON-RPC

## 1. Launchpad & Pool Survival Takeaways
- Tracked **${survival?.totals?.totalPools || 0} active & newly created Solana pools** totaling **${fmtUsdShort(survival?.totals?.totalReserveUsd || 0)}** in sticky reserves and **${fmtUsdShort(survival?.totals?.totalVolume24h || 0)}** in 24h volume.
- Only **${(survival?.totals?.overallSurvivalPct || 0).toFixed(1)}%** of observed pools meet the organic durability threshold (>= $25K reserve & >= $10K 24h volume).
- **Volume Leader:** **${topCohort ? topCohort.cohort : 'N/A'}** leads with **${fmtUsdShort(topCohort?.totalVolume24h || 0)}** 24h flow (${(topCohort?.avgChurnRatio || 0).toFixed(2)}x Vol/TVL).
- **Highest Pool Survival:** **${bestSurvival ? bestSurvival.cohort : 'N/A'}** holds **${(bestSurvival?.survivalRatePct || 0).toFixed(1)}%** durability across tracked pools.

## 2. Narrative & Sector Rotation (7D Momentum)
- **Leading Narrative:** **${hottestSector ? hottestSector.sector : 'N/A'}** (${hottestSector ? `${hottestSector.weightedChange7d >= 0 ? '+' : ''}${hottestSector.weightedChange7d.toFixed(2)}%` : '0%'} cap-weighted 7D).
- **Lagging Narrative:** **${laggingSector ? laggingSector.sector : 'N/A'}** (${laggingSector ? `${laggingSector.weightedChange7d >= 0 ? '+' : ''}${laggingSector.weightedChange7d.toFixed(2)}%` : '0%'} 7D).
- **Top 7D Mover:** **${topMover ? `${topMover.name} (${topMover.symbol})` : 'N/A'}** at **${topMover ? `${topMover.change7d >= 0 ? '+' : ''}${topMover.change7d.toFixed(1)}%` : '0%'}**.

## 3. Public Corporate SOL Treasury Exposure
- Public companies hold **${(treasury?.totalHoldings || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })} SOL** (**${fmtUsdShort(treasury?.totalCurrentValueUsd || 0)}**, **${(treasury?.supplyDominancePct || 0).toFixed(2)}%** supply share).
${costCompany ? `- **Cost-Basis Benchmark (${costCompany.name} / ${costCompany.symbol}):** Implied entry **$${costCompany.costBasisPerSol.toFixed(2)}/SOL** vs current **$${treasury.impliedSolPrice.toFixed(2)}** (${costCompany.unrealizedPnlUsd >= 0 ? 'Unrealized Gain' : 'Unrealized Drawdown'}: **${fmtUsdShort(costCompany.unrealizedPnlUsd)}**).` : '- Real-time holdings aggregated directly from CoinGecko Public Treasury endpoints.'}

---
*Generated automatically by SolTail Pulse — Powered by CoinGecko API.*`;

  const thread = [
    `1/ Solana Onchain Pulse (${dateStr}) 🧵\nWe scanned ${survival?.totals?.totalPools || 0} live & new Solana DEX pools via @coingecko API + Solana RPC (${tpsText}).\n\nHeadline finding: only ${(survival?.totals?.overallSurvivalPct || 0).toFixed(1)}% of tracked launches hold >= $25K depth & >= $10K daily volume.`,
    `2/ DEX & Launchpad Cohort Breakdown:\n🏆 Flow leader: ${topCohort?.cohort || 'Raydium'} (${fmtUsdShort(topCohort?.totalVolume24h || 0)} / 24h)\n🛡️ Highest survival: ${bestSurvival?.cohort || 'Meteora'} (${(bestSurvival?.survivalRatePct || 0).toFixed(1)}% sticky pools)\n⚠️ High-churn / thin-book flags: ${survival?.totals?.totalSuspectWash || 0} pools`,
    `3/ Solana Narrative Rotation (7D Cap-Weighted):\n📈 Leading: ${hottestSector?.sector || 'DeFi'} (${hottestSector ? `${hottestSector.weightedChange7d >= 0 ? '+' : ''}${hottestSector.weightedChange7d.toFixed(1)}%` : '0%'})\n📉 Lagging: ${laggingSector?.sector || 'Meme'} (${laggingSector ? `${laggingSector.weightedChange7d >= 0 ? '+' : ''}${laggingSector.weightedChange7d.toFixed(1)}%` : '0%'})\n🚀 7D Breakout: ${topMover ? `${topMover.symbol} (${topMover.change7d >= 0 ? '+' : ''}${topMover.change7d.toFixed(1)}%)` : 'SOL'}`,
    `4/ Public SOL Treasuries Watch:\nCorporate treasuries now hold ${((treasury?.totalHoldings || 0) / 1e6).toFixed(2)}M SOL (${fmtUsdShort(treasury?.totalCurrentValueUsd || 0)} at $${(treasury?.impliedSolPrice || 0).toFixed(2)}/SOL).\n${costCompany ? `Example (${costCompany.symbol}): avg entry $${costCompany.costBasisPerSol.toFixed(2)}/SOL.` : ''}\n\nExplore live charts & embeddable cards on SolTail Pulse (Data: CoinGecko).`
  ].join('\n\n---\n\n');

  return { markdown, thread };
}
