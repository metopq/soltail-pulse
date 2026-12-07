import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyLaunchpadCohort,
  computeLaunchpadSurvival,
  classifyEcosystemSectors,
  analyzeTreasuryRisk,
  buildEditorialBrief
} from '../src/lib/analytics.js';

test('computeLaunchpadSurvival groups DEX cohorts and flags durable vs wash pools', () => {
  const now = Date.parse('2026-12-07T12:00:00Z');
  const pools = [
    {
      address: 'pool1',
      name: 'WIF / SOL',
      dexId: 'raydium',
      dexName: 'Raydium',
      reserveUsd: 1200000,
      volume24h: 3500000,
      txns24h: 4100,
      createdAt: '2026-12-06T12:00:00Z'
    },
    {
      address: 'pool2',
      name: 'SHINY / SOL',
      dexId: 'pumpswap',
      dexName: 'PumpSwap',
      reserveUsd: 4500,
      volume24h: 180000,
      txns24h: 1200,
      createdAt: '2026-12-07T06:00:00Z'
    },
    {
      address: 'pool3',
      name: 'JUP / SOL',
      dexId: 'meteora',
      dexName: 'Meteora',
      reserveUsd: 800000,
      volume24h: 950000,
      txns24h: 900,
      createdAt: '2026-12-05T12:00:00Z'
    }
  ];

  assert.equal(classifyLaunchpadCohort(pools[1]), 'PumpSwap / Pump.fun');
  const res = computeLaunchpadSurvival(pools, now);
  assert.equal(res.totals.totalPools, 3);
  assert.equal(res.totals.totalSurvived, 2);
  assert.equal(res.totals.totalSuspectWash, 1);
  assert.equal(res.cohorts.length, 3);
});

test('classifyEcosystemSectors separates stablecoins and ranks 7D sector momentum', () => {
  const coins = [
    { id: 'usd-coin', symbol: 'usdc', name: 'USD Coin', market_cap: 10e9, total_volume: 4e9, price_change_percentage_24h: 0, price_change_percentage_7d_in_currency: 0.01 },
    { id: 'jupiter-exchange-solana', symbol: 'jup', name: 'Jupiter', market_cap: 1.2e9, total_volume: 120e6, price_change_percentage_24h: 4.5, price_change_percentage_7d_in_currency: 14.2 },
    { id: 'bonk', symbol: 'bonk', name: 'Bonk', market_cap: 1.5e9, total_volume: 200e6, price_change_percentage_24h: -2.1, price_change_percentage_7d_in_currency: -6.4 }
  ];

  const out = classifyEcosystemSectors(coins);
  assert.equal(out.topMovers7d[0].symbol, 'JUP');
  const defi = out.sectors.find((s) => s.sector === 'DeFi & DEXs');
  assert.ok(defi);
  assert.equal(Math.round(defi.weightedChange7d * 10) / 10, 14.2);
});

test('analyzeTreasuryRisk computes cost basis and SOL shock stress values accurately', () => {
  const payload = {
    total_holdings: 1000000,
    total_value_usd: 100000000,
    market_cap_dominance: 0.5,
    companies: [
      {
        name: 'Upexi',
        symbol: 'UPXI.US',
        country: 'US',
        total_holdings: 1000000,
        total_entry_value_usd: 150000000,
        percentage_of_total_supply: 0.5
      }
    ]
  };

  const risk = analyzeTreasuryRisk(payload, 100, -20);
  assert.equal(risk.impliedSolPrice, 100);
  assert.equal(risk.stressedSolPrice, 80);
  assert.equal(risk.companies[0].costBasisPerSol, 150);
  assert.equal(risk.companies[0].unrealizedPnlUsd, -50000000);
  assert.equal(risk.companies[0].stressedValueUsd, 80000000);
  assert.equal(risk.stressCurve.length, 7);

  const brief = buildEditorialBrief({
    survival: computeLaunchpadSurvival([]),
    sectors: classifyEcosystemSectors([]),
    treasury: risk,
    networkStats: { epoch: 1107, tps: 1200 }
  });
  assert.ok(brief.markdown.includes('Upexi'));
  assert.ok(brief.thread.includes('1/ Solana Onchain Pulse'));
});
