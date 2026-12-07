import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Building2,
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Flame,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sparkles,
  Wallet
} from 'lucide-react';
import {
  analyzeTreasuryRisk,
  buildEditorialBrief,
  computeLaunchpadSurvival,
  classifyEcosystemSectors
} from './lib/analytics.js';
import { fetchAllPulseData, getApiConfig, saveApiConfig } from './lib/coingecko.js';
import { connectBrowserWallet, fetchSolanaNetworkStats, verifySolanaAddress } from './lib/solana.js';
import {
  downloadSvgElement,
  NarrativeRotationChart,
  SurvivalCohortChart,
  TreasuryStressChart
} from './components/Charts.jsx';

const SAMPLE_ADDRESSES = [
  { label: 'JUP Mint', address: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN' },
  { label: 'BONK Mint', address: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263' },
  { label: 'WSOL Mint', address: 'So11111111111111111111111111111111111111112' }
];

function fmtUsd(n) {
  if (!Number.isFinite(n)) return '$0';
  if (Math.abs(n) >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (Math.abs(n) >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (Math.abs(n) >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
  return `$${n.toFixed(2)}`;
}

function fmtPrice(n) {
  if (!Number.isFinite(n) || n === 0) return '$0.00';
  if (n >= 1) return `$${n.toFixed(2)}`;
  if (n >= 0.01) return `$${n.toFixed(4)}`;
  return `$${n.toFixed(6)}`;
}

function fmtPct(n) {
  if (!Number.isFinite(n)) return '0.0%';
  return `${n >= 0 ? '+' : ''}${n.toFixed(2)}%`;
}

export default function App() {
  const urlParams = useMemo(() => new URLSearchParams(window.location.search), []);
  const embedMode = urlParams.get('embed');

  const [tab, setTab] = useState('survival');
  const [pulseData, setPulseData] = useState(null);
  const [networkStats, setNetworkStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [shockPct, setShockPct] = useState(-20);
  const [verifyInput, setVerifyInput] = useState(SAMPLE_ADDRESSES[0].address);
  const [verifiedInfo, setVerifiedInfo] = useState(null);
  const [verifyError, setVerifyError] = useState('');
  const [verifying, setVerifying] = useState(false);

  const [copiedId, setCopiedId] = useState('');
  const [showApiModal, setShowApiModal] = useState(false);
  const [apiCfg, setApiCfg] = useState(() => getApiConfig());

  async function loadAll(force = false) {
    setLoading(true);
    setError('');
    try {
      const [pulse, net] = await Promise.all([
        fetchAllPulseData(force),
        fetchSolanaNetworkStats().catch(() => null)
      ]);
      setPulseData(pulse);
      if (net) setNetworkStats(net);
    } catch (err) {
      setError(err?.message || 'Failed to load CoinGecko data.');
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyAddress(addrOverride) {
    const target = addrOverride || verifyInput;
    if (!target) return;
    setVerifying(true);
    setVerifyError('');
    try {
      const info = await verifySolanaAddress(target);
      setVerifiedInfo(info);
    } catch (err) {
      setVerifyError(err?.message || 'Solana RPC verification failed.');
    } finally {
      setVerifying(false);
    }
  }

  async function handleConnectWallet() {
    setVerifyError('');
    try {
      const pubkey = await connectBrowserWallet();
      setVerifyInput(pubkey);
      await handleVerifyAddress(pubkey);
    } catch (err) {
      setVerifyError(err?.message || 'Wallet connection failed.');
    }
  }

  useEffect(() => {
    loadAll(false);
    handleVerifyAddress(SAMPLE_ADDRESSES[0].address);
  }, []);

  const survival = useMemo(
    () => computeLaunchpadSurvival(pulseData?.combinedPools || []),
    [pulseData]
  );

  const sectors = useMemo(
    () => classifyEcosystemSectors(pulseData?.ecosystemMarkets || []),
    [pulseData]
  );

  const treasury = useMemo(
    () => analyzeTreasuryRisk(pulseData?.treasuryRaw || {}, pulseData?.solSpotUsd || 0, shockPct),
    [pulseData, shockPct]
  );

  const editorial = useMemo(
    () => buildEditorialBrief({ survival, sectors, treasury, networkStats, shockPct }),
    [survival, sectors, treasury, networkStats, shockPct]
  );

  function handleCopy(text, id) {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(''), 1800);
  }

  function downloadMarkdown() {
    const blob = new Blob([editorial.markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `soltail-pulse-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function buildEmbedIframe(section) {
    const originUrl = `${window.location.origin}${window.location.pathname}?embed=${section}`;
    return `<iframe src="${originUrl}" width="100%" height="310" style="border:1px solid #1e293b;border-radius:12px;" loading="lazy"></iframe>`;
  }

  // Lightweight borderless embed view for writers (?embed=survival|rotation|treasury)
  if (embedMode) {
    return (
      <div style={{ padding: 12, background: '#080c13', minHeight: '100vh' }}>
        {loading ? (
          <div className="card">Loading live CoinGecko chart...</div>
        ) : embedMode === 'rotation' ? (
          <NarrativeRotationChart sectors={sectors.sectors} />
        ) : embedMode === 'treasury' ? (
          <TreasuryStressChart stressCurve={treasury.stressCurve} currentShockPct={shockPct} />
        ) : (
          <SurvivalCohortChart cohorts={survival.cohorts} />
        )}
      </div>
    );
  }

  return (
    <div className="app-shell">
      <header className="top-nav">
        <div className="brand-row">
          <div className="brand-badge">SP</div>
          <div>
            <div className="font-display" style={{ fontSize: 18, fontWeight: 700, letterSpacing: '-0.02em' }}>
              SolTail Pulse
            </div>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>
              Solana Launchpad Survival, Narrative Rotation, Treasury Risk &amp; Media Studio
            </div>
          </div>
        </div>

        <div className="pill-bar">
          {networkStats && (
            <span className="badge badge-emerald font-mono">
              <Activity size={12} /> Epoch {networkStats.epoch} • {networkStats.tps.toLocaleString()} TPS • Slot {networkStats.slot.toLocaleString()}
            </span>
          )}
          <button className="btn" onClick={() => loadAll(true)} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> {loading ? 'Syncing...' : 'Refresh'}
          </button>
          <button className="btn" onClick={() => setShowApiModal(true)}>
            <Settings size={14} /> API Source ({apiCfg.mode})
          </button>
          <button className="btn btn-primary" onClick={handleConnectWallet}>
            <Wallet size={14} /> Connect Wallet
          </button>
        </div>
      </header>

      {error && (
        <div className="card" style={{ borderColor: 'rgba(244,63,94,0.5)', background: 'rgba(244,63,94,0.08)', marginBottom: 16 }}>
          <strong style={{ color: '#fda4af' }}>API Notice:</strong> {error}
        </div>
      )}

      {/* Top Executive KPI Strip */}
      <section className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">
            <span>Pools Tracked (Live + New)</span>
            <Flame size={14} color="#f59e0b" />
          </div>
          <div className="kpi-val">{survival.totals.totalPools}</div>
          <div className="kpi-sub">
            {fmtUsd(survival.totals.totalReserveUsd)} depth • {fmtUsd(survival.totals.totalVolume24h)} 24h flow
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Organic Pool Survival Rate</span>
            <ShieldCheck size={14} color="#10b981" />
          </div>
          <div className="kpi-val" style={{ color: '#6ee7b7' }}>
            {survival.totals.overallSurvivalPct.toFixed(1)}%
          </div>
          <div className="kpi-sub">
            {survival.totals.totalSurvived}/{survival.totals.totalPools} pools hold &gt;=$25K TVL &amp; $10K Vol
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Leading 7D Narrative</span>
            <BarChart3 size={14} color="#06b6d4" />
          </div>
          {(() => {
            const top = [...sectors.sectors]
              .filter((s) => s.sector !== 'Stablecoins & RWA')
              .sort((a, b) => b.weightedChange7d - a.weightedChange7d)[0];
            return (
              <>
                <div className="kpi-val" style={{ fontSize: 19 }}>{top ? top.sector : 'Loading...'}</div>
                <div className="kpi-sub">
                  {top ? `${fmtPct(top.weightedChange7d)} cap-weighted 7D (${top.coinCount} assets)` : 'Fetching sectors'}
                </div>
              </>
            );
          })()}
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Public SOL Treasuries</span>
            <Building2 size={14} color="#8b5cf6" />
          </div>
          <div className="kpi-val">{fmtUsd(treasury.totalCurrentValueUsd)}</div>
          <div className="kpi-sub">
            {(treasury.totalHoldings / 1e6).toFixed(2)}M SOL ({treasury.supplyDominancePct.toFixed(2)}% supply) • SOL {fmtPrice(treasury.impliedSolPrice)}
          </div>
        </div>
      </section>

      {/* Main Navigation Tabs */}
      <div className="pill-bar" style={{ marginBottom: 16 }}>
        <button className={`btn-tab ${tab === 'survival' ? 'active' : ''}`} onClick={() => setTab('survival')}>
          <Flame size={15} /> Launchpad Survival
        </button>
        <button className={`btn-tab ${tab === 'rotation' ? 'active' : ''}`} onClick={() => setTab('rotation')}>
          <BarChart3 size={15} /> Narrative Rotation
        </button>
        <button className={`btn-tab ${tab === 'treasury' ? 'active' : ''}`} onClick={() => setTab('treasury')}>
          <Building2 size={15} /> SOL Corporate Treasuries
        </button>
        <button className={`btn-tab ${tab === 'studio' ? 'active' : ''}`} onClick={() => setTab('studio')}>
          <FileText size={15} /> Research Brief &amp; Embeds Studio
        </button>
      </div>

      {/* TAB 1: Launchpad Survival */}
      {tab === 'survival' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
              <div>
                <h2 className="font-display" style={{ margin: 0, fontSize: 17 }}>
                  DEX &amp; Launchpad Survival Breakdown
                </h2>
                <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--muted)' }}>
                  Separates organic liquidity retention from thin-book wash churn across Solana new &amp; trending launches.
                </p>
              </div>
              <div className="pill-bar">
                <button className="btn" onClick={() => downloadSvgElement('svg-survival-chart', 'soltail-survival-chart.svg')}>
                  <Download size={13} /> Export SVG
                </button>
                <button className="btn btn-cyan" onClick={() => handleCopy(buildEmbedIframe('survival'), 'embed-surv')}>
                  {copiedId === 'embed-surv' ? <Check size={13} /> : <Code2 size={13} />} Copy Embed
                </button>
              </div>
            </div>
            <SurvivalCohortChart cohorts={survival.cohorts} />
          </div>

          <div className="card">
            <h3 className="font-display" style={{ margin: '0 0 12px', fontSize: 15.5 }}>
              Cohort Survival &amp; Capital Churn Scorecard
            </h3>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Cohort / DEX</th>
                    <th>Pools Tracked</th>
                    <th>Durable (&gt;=$25K TVL)</th>
                    <th>Survival Rate</th>
                    <th>Total Depth</th>
                    <th>24h Volume</th>
                    <th>Avg Churn (Vol/TVL)</th>
                    <th>Median Age</th>
                  </tr>
                </thead>
                <tbody>
                  {survival.cohorts.map((c) => (
                    <tr key={c.cohort}>
                      <td style={{ fontWeight: 600 }}>{c.cohort}</td>
                      <td className="font-mono">{c.poolCount}</td>
                      <td className="font-mono">{c.survivedCount}</td>
                      <td>
                        <span className={`badge ${c.survivalRatePct >= 60 ? 'badge-emerald' : c.survivalRatePct >= 30 ? 'badge-amber' : 'badge-rose'}`}>
                          {c.survivalRatePct.toFixed(1)}%
                        </span>
                      </td>
                      <td className="font-mono">{fmtUsd(c.totalReserveUsd)}</td>
                      <td className="font-mono">{fmtUsd(c.totalVolume24h)}</td>
                      <td className="font-mono">{c.avgChurnRatio.toFixed(2)}x</td>
                      <td className="font-mono">{c.medianAgeHours ? `${c.medianAgeHours.toFixed(1)}h` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card">
            <h3 className="font-display" style={{ margin: '0 0 12px', fontSize: 15.5 }}>
              Sampled Live &amp; Newly Launched Solana Pools
            </h3>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Pair</th>
                    <th>Launchpad / DEX</th>
                    <th>Price</th>
                    <th>24h %</th>
                    <th>Reserve Depth</th>
                    <th>24h Volume</th>
                    <th>Churn</th>
                    <th>Verdict</th>
                  </tr>
                </thead>
                <tbody>
                  {survival.taggedPools.slice(0, 14).map((p) => (
                    <tr key={p.address}>
                      <td>
                        <a
                          href={p.gtUrl}
                          target="_blank"
                          rel="noreferrer"
                          style={{ color: '#e2e8f0', textDecoration: 'none', fontWeight: 600 }}
                        >
                          {p.name} <ExternalLink size={11} style={{ opacity: 0.6 }} />
                        </a>
                      </td>
                      <td style={{ color: 'var(--muted)' }}>{p.cohort}</td>
                      <td className="font-mono">{fmtPrice(p.priceUsd)}</td>
                      <td className="font-mono" style={{ color: p.priceChange24h >= 0 ? '#6ee7b7' : '#fda4af' }}>
                        {fmtPct(p.priceChange24h)}
                      </td>
                      <td className="font-mono">{fmtUsd(p.reserveUsd)}</td>
                      <td className="font-mono">{fmtUsd(p.volume24h)}</td>
                      <td className="font-mono">{p.churnRatio.toFixed(1)}x</td>
                      <td>
                        {p.suspectWash ? (
                          <span className="badge badge-rose">Thin-Book Churn</span>
                        ) : p.survived ? (
                          <span className="badge badge-emerald">Durable Liquidity</span>
                        ) : (
                          <span className="badge badge-amber">Early / Shallow</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Narrative Rotation */}
      {tab === 'rotation' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
              <div>
                <h2 className="font-display" style={{ margin: 0, fontSize: 17 }}>
                  Solana Sector &amp; Narrative Rotation (Cap-Weighted 7D)
                </h2>
                <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--muted)' }}>
                  Tracks where capital and 7-day momentum are rotating across DeFi, AI Agents, DePIN, Meme &amp; RWA tokens.
                </p>
              </div>
              <div className="pill-bar">
                <button className="btn" onClick={() => downloadSvgElement('svg-rotation-chart', 'soltail-narrative-rotation.svg')}>
                  <Download size={13} /> Export SVG
                </button>
                <button className="btn btn-cyan" onClick={() => handleCopy(buildEmbedIframe('rotation'), 'embed-rot')}>
                  {copiedId === 'embed-rot' ? <Check size={13} /> : <Code2 size={13} />} Copy Embed
                </button>
              </div>
            </div>
            <NarrativeRotationChart sectors={sectors.sectors} />
          </div>

          <div className="grid-2">
            <div className="card">
              <h3 className="font-display" style={{ margin: '0 0 12px', fontSize: 15.5 }}>
                Sector Share &amp; Velocity Table
              </h3>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Narrative</th>
                      <th>Mcap Share</th>
                      <th>24h %</th>
                      <th>7D %</th>
                      <th>Leader</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sectors.sectors.map((s) => (
                      <tr key={s.sector}>
                        <td style={{ fontWeight: 600 }}>{s.sector}</td>
                        <td className="font-mono">{s.mcapSharePct.toFixed(1)}%</td>
                        <td className="font-mono" style={{ color: s.weightedChange24h >= 0 ? '#6ee7b7' : '#fda4af' }}>
                          {fmtPct(s.weightedChange24h)}
                        </td>
                        <td className="font-mono" style={{ color: s.weightedChange7d >= 0 ? '#6ee7b7' : '#fda4af', fontWeight: 700 }}>
                          {fmtPct(s.weightedChange7d)}
                        </td>
                        <td className="font-mono" style={{ color: '#67e8f9' }}>
                          {s.leaderCoin ? `${s.leaderCoin.symbol} (${fmtPct(s.leaderCoin.change7d)})` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="card">
              <h3 className="font-display" style={{ margin: '0 0 12px', fontSize: 15.5 }}>
                Top 7D Breakout Tokens vs Laggards (Non-Stablecoin)
              </h3>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Asset</th>
                      <th>Narrative</th>
                      <th>Price</th>
                      <th>24h Vol</th>
                      <th>7D Change</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...sectors.topMovers7d.slice(0, 4), ...sectors.bottomMovers7d.slice(0, 3)].map((c) => (
                      <tr key={c.id}>
                        <td style={{ fontWeight: 600 }}>
                          {c.name} <span style={{ color: 'var(--muted)' }}>({c.symbol})</span>
                        </td>
                        <td style={{ color: 'var(--muted)' }}>{c.sector}</td>
                        <td className="font-mono">{fmtPrice(c.price)}</td>
                        <td className="font-mono">{fmtUsd(c.volume24h)}</td>
                        <td className="font-mono" style={{ color: c.change7d >= 0 ? '#6ee7b7' : '#fda4af', fontWeight: 700 }}>
                          {fmtPct(c.change7d)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: SOL Corporate Treasuries */}
      {tab === 'treasury' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
              <div>
                <h2 className="font-display" style={{ margin: 0, fontSize: 17 }}>
                  Public Corporate SOL Treasury Risk &amp; Cost-Basis Stress-Test
                </h2>
                <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--muted)' }}>
                  Aggregates public equities holding SOL on balance sheet and models treasury NAV under SOL price shocks.
                </p>
              </div>
              <div className="pill-bar">
                <button className="btn" onClick={() => downloadSvgElement('svg-treasury-chart', 'soltail-treasury-stress.svg')}>
                  <Download size={13} /> Export SVG
                </button>
                <button className="btn btn-cyan" onClick={() => handleCopy(buildEmbedIframe('treasury'), 'embed-tr')}>
                  {copiedId === 'embed-tr' ? <Check size={13} /> : <Code2 size={13} />} Copy Embed
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap', marginBottom: 14, padding: '10px 14px', background: '#090e17', borderRadius: 10, border: '1px solid var(--border)' }}>
              <div style={{ fontSize: 13, fontWeight: 600 }}>
                Interactive SOL Price Stress Scenario:
                <span className="font-mono" style={{ color: shockPct >= 0 ? '#6ee7b7' : '#fda4af', marginLeft: 8 }}>
                  {shockPct >= 0 ? '+' : ''}{shockPct}% ({fmtPrice(treasury.stressedSolPrice)}/SOL)
                </span>
              </div>
              <input
                type="range"
                min="-50"
                max="100"
                step="5"
                value={shockPct}
                onChange={(e) => setShockPct(Number(e.target.value))}
                style={{ flex: 1, minWidth: 200 }}
              />
              <div className="font-mono" style={{ fontSize: 13 }}>
                Simulated Holdings Value: <strong style={{ color: '#67e8f9' }}>{fmtUsd(treasury.totalStressedValueUsd)}</strong>
              </div>
            </div>

            <TreasuryStressChart stressCurve={treasury.stressCurve} currentShockPct={shockPct} />
          </div>

          <div className="card">
            <h3 className="font-display" style={{ margin: '0 0 12px', fontSize: 15.5 }}>
              Tracked Public Treasury Balance Sheets
            </h3>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Company</th>
                    <th>Ticker</th>
                    <th>Holdings (SOL)</th>
                    <th>Supply %</th>
                    <th>Implied Cost / SOL</th>
                    <th>Current Value</th>
                    <th>Stressed Value ({shockPct >= 0 ? '+' : ''}{shockPct}%)</th>
                    <th>Unrealized PnL</th>
                  </tr>
                </thead>
                <tbody>
                  {treasury.companies.map((c) => (
                    <tr key={`${c.name}-${c.symbol}`}>
                      <td style={{ fontWeight: 600 }}>{c.name}</td>
                      <td className="font-mono">{c.symbol}</td>
                      <td className="font-mono">{c.holdings.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
                      <td className="font-mono">{c.pctTotalSupply.toFixed(3)}%</td>
                      <td className="font-mono">{c.costBasisPerSol ? fmtPrice(c.costBasisPerSol) : 'Disclosed N/A'}</td>
                      <td className="font-mono">{fmtUsd(c.currentValueUsd)}</td>
                      <td className="font-mono" style={{ color: '#67e8f9' }}>{fmtUsd(c.stressedValueUsd)}</td>
                      <td className="font-mono" style={{ color: c.unrealizedPnlUsd == null ? 'var(--muted)' : c.unrealizedPnlUsd >= 0 ? '#6ee7b7' : '#fda4af' }}>
                        {c.unrealizedPnlUsd == null ? 'Cost basis N/A' : fmtUsd(c.unrealizedPnlUsd)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: Editorial Research Brief, X Thread & Embeds Studio + Solana Onchain Verifier */}
      {tab === 'studio' && (
        <div className="grid-2">
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h2 className="font-display" style={{ margin: 0, fontSize: 16.5 }}>
                <Sparkles size={16} color="#10b981" style={{ verticalAlign: 'middle', marginRight: 6 }} />
                Auto-Synthesized Markdown Newsletter Issue
              </h2>
              <div className="pill-bar">
                <button className="btn" onClick={() => handleCopy(editorial.markdown, 'copy-md')}>
                  {copiedId === 'copy-md' ? <Check size={13} /> : <Copy size={13} />} Copy MD
                </button>
                <button className="btn btn-primary" onClick={downloadMarkdown}>
                  <Download size={13} /> .md Issue
                </button>
              </div>
            </div>
            <div className="editorial-box">{editorial.markdown}</div>
          </div>

          <div style={{ display: 'grid', gap: 16 }}>
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <h2 className="font-display" style={{ margin: 0, fontSize: 16.5 }}>
                  Ready-to-Post X Data Story Thread
                </h2>
                <button className="btn btn-cyan" onClick={() => handleCopy(editorial.thread, 'copy-thread')}>
                  {copiedId === 'copy-thread' ? <Check size={13} /> : <Copy size={13} />} Copy Thread
                </button>
              </div>
              <div className="editorial-box" style={{ maxHeight: 220 }}>{editorial.thread}</div>
            </div>

            <div className="card">
              <h3 className="font-display" style={{ margin: '0 0 8px', fontSize: 15.5 }}>
                Solana Mainnet Onchain Verifier &amp; Writer Embeds
              </h3>
              <p style={{ margin: '0 0 10px', fontSize: 12, color: 'var(--muted)' }}>
                Verify any Solana SPL mint, DEX pool, or treasury wallet via Mainnet-Beta JSON-RPC before publishing.
              </p>
              <div className="pill-bar" style={{ marginBottom: 8 }}>
                {SAMPLE_ADDRESSES.map((s) => (
                  <button
                    key={s.address}
                    className="btn"
                    style={{ padding: '5px 10px', fontSize: 12 }}
                    onClick={() => {
                      setVerifyInput(s.address);
                      handleVerifyAddress(s.address);
                    }}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  className="input font-mono"
                  value={verifyInput}
                  onChange={(e) => setVerifyInput(e.target.value)}
                  placeholder="Paste Solana wallet or mint address"
                />
                <button className="btn btn-primary" onClick={() => handleVerifyAddress()} disabled={verifying}>
                  {verifying ? 'Checking...' : 'Verify RPC'}
                </button>
              </div>
              {verifyError && <div style={{ color: '#fda4af', fontSize: 12, marginTop: 8 }}>{verifyError}</div>}
              {verifiedInfo && (
                <div style={{ marginTop: 10, padding: 10, borderRadius: 9, background: '#090e17', border: '1px solid var(--border)', fontSize: 12 }}>
                  <div><strong>Type:</strong> {verifiedInfo.role}</div>
                  <div className="font-mono"><strong>Slot:</strong> {verifiedInfo.slot.toLocaleString()} • <strong>SOL Balance:</strong> {verifiedInfo.solBalance.toFixed(4)} SOL</div>
                  {verifiedInfo.decimals != null && (
                    <div className="font-mono">
                      <strong>Decimals:</strong> {verifiedInfo.decimals} • <strong>Freeze Auth:</strong> {verifiedInfo.freezeAuthority ? 'Set' : 'Renounced'}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Always-visible Solana Verifier Strip when not in Studio tab */}
      {tab !== 'studio' && (
        <section className="card" style={{ marginTop: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <strong className="font-display">Solana Mainnet Account &amp; Mint Verifier (Live JSON-RPC)</strong>
              <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                {verifiedInfo
                  ? `Verified ${verifiedInfo.role} at slot ${verifiedInfo.slot.toLocaleString()} • Balance: ${verifiedInfo.solBalance.toFixed(4)} SOL`
                  : 'Verify any Solana wallet, pool, or SPL mint on-chain.'}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', flex: 1, maxWidth: 520 }}>
              <input
                className="input font-mono"
                value={verifyInput}
                onChange={(e) => setVerifyInput(e.target.value)}
                placeholder="Solana mint or wallet address"
              />
              <button className="btn btn-primary" onClick={() => handleVerifyAddress()} disabled={verifying}>
                {verifying ? 'Checking...' : 'Verify'}
              </button>
            </div>
          </div>
          {verifyError && <div style={{ color: '#fda4af', fontSize: 12, marginTop: 6 }}>{verifyError}</div>}
        </section>
      )}

      {/* CoinGecko Attribution Footer */}
      <footer className="footer-bar">
        <div>
          Market, DEX pool, and public treasury analytics powered by{' '}
          <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">
            CoinGecko API
          </a>{' '}
          &amp; Solana Mainnet JSON-RPC.
        </div>
        <div>
          Embeddable cards available via <code>?embed=survival</code>, <code>?embed=rotation</code>, <code>?embed=treasury</code>
        </div>
      </footer>

      {/* API Source Settings Modal */}
      {showApiModal && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <h3 className="font-display" style={{ margin: '0 0 6px', fontSize: 17 }}>
              CoinGecko API Source (Zero Bundled Keys)
            </h3>
            <p style={{ margin: '0 0 14px', fontSize: 12.5, color: 'var(--muted)' }}>
              No API key is embedded in the app bundle. Run keyless, route via your own off-device proxy, or enter a runtime key locally.
            </p>

            <div style={{ display: 'grid', gap: 10, marginBottom: 14 }}>
              <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13 }}>
                <input
                  type="radio"
                  checked={apiCfg.mode === 'keyless'}
                  onChange={() => setApiCfg({ ...apiCfg, mode: 'keyless' })}
                />
                Keyless Public CoinGecko / GeckoTerminal API (Default)
              </label>

              <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13 }}>
                <input
                  type="radio"
                  checked={apiCfg.mode === 'proxy'}
                  onChange={() => setApiCfg({ ...apiCfg, mode: 'proxy' })}
                />
                Custom Off-Device Proxy Server (keeps API key server-side)
              </label>
              {apiCfg.mode === 'proxy' && (
                <input
                  className="input font-mono"
                  placeholder="https://your-worker.workers.dev"
                  value={apiCfg.proxyUrl}
                  onChange={(e) => setApiCfg({ ...apiCfg, proxyUrl: e.target.value })}
                />
              )}

              <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13 }}>
                <input
                  type="radio"
                  checked={apiCfg.mode === 'byok'}
                  onChange={() => setApiCfg({ ...apiCfg, mode: 'byok' })}
                />
                Runtime Demo / Pro Key (stored in browser localStorage)
              </label>
              {apiCfg.mode === 'byok' && (
                <div style={{ display: 'flex', gap: 8 }}>
                  <select
                    className="input"
                    style={{ width: 110 }}
                    value={apiCfg.keyTier}
                    onChange={(e) => setApiCfg({ ...apiCfg, keyTier: e.target.value })}
                  >
                    <option value="demo">Demo</option>
                    <option value="pro">Pro</option>
                  </select>
                  <input
                    className="input font-mono"
                    type="password"
                    placeholder="CG-..."
                    value={apiCfg.byokKey}
                    onChange={(e) => setApiCfg({ ...apiCfg, byokKey: e.target.value })}
                  />
                </div>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button className="btn" onClick={() => setShowApiModal(false)}>Cancel</button>
              <button
                className="btn btn-primary"
                onClick={() => {
                  saveApiConfig(apiCfg);
                  setShowApiModal(false);
                  loadAll(true);
                }}
              >
                Save &amp; Sync
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
