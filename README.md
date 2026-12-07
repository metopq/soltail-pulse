# SolTail Pulse

**Solana Launchpad Survival, Narrative Rotation, Corporate Treasury Risk & Shareable Research Brief Studio** powered by CoinGecko API and live Solana Mainnet JSON-RPC.

- **Live App:** https://metopq.github.io/soltail-pulse/
- **Demo Video (<= 3 min):** https://youtu.be/ALRP1ebH7x8

![Launchpad Survival Overview](screenshots/survival_overview.png)
![Narrative Rotation & Treasury Risk](screenshots/rotation_treasury.png)
![Editorial Brief & X Thread Studio](screenshots/media_studio.png)

## What Problem It Solves
Instead of dumping raw token price lists, **SolTail Pulse** turns Solana market data into actionable research stories people read, verify, and share:
1. **Launchpad & DEX Survival Radar:** Tracks new, trending, and top Solana DEX pools across PumpSwap, Raydium, Meteora, and Orca — scoring **Organic Survival Rate** (`>= $25K` depth & `>= $10K` 24h flow), **Vol/TVL churn ratios**, and flagging thin-book wash anomalies.
2. **Narrative & Sector Rotation:** Aggregates `solana-ecosystem` assets into DeFi, AI & Agents, Infra/DePIN, Meme & Culture, L1/LST, and Stablecoins/RWA cohorts to surface 7D cap-weighted momentum shifts and top movers.
3. **Public Corporate SOL Treasury Risk Watch:** Analyzes public companies holding SOL on balance sheet (holdings, implied entry cost basis, supply share, unrealized PnL) with an interactive **-50% to +100% SOL price stress-test**.
4. **Writer & Creator Media Studio:** Auto-generates a downloadable `.md` newsletter issue, a ready-to-post 4-tweet X data thread, downloadable high-res SVG charts, and borderless live `<iframe>` embeds (`?embed=survival|rotation|treasury`).

## How CoinGecko API is Used
- **GeckoTerminal / CoinGecko Onchain API (`v2`):**
  - `/networks/solana/new_pools?include=base_token,dex` — measures freshly created launchpad cohorts.
  - `/networks/solana/trending_pools?include=base_token,dex` & `/networks/solana/pools` — ranks sticky depth, 24h volume, and churn anomalies across DEX venues.
- **CoinGecko Market & Institutional API (`v3`):**
  - `/coins/markets?vs_currency=usd&category=solana-ecosystem&price_change_percentage=24h,7d` — powers cap-weighted Solana narrative rotation & top 7D breakout/laggard analysis.
  - `/companies/public_treasury/solana` — powers corporate SOL balance sheet exposure, cost-basis breakevens, and interactive stress-testing.
- **Zero Bundled API Keys:** Supports **Keyless Public API**, **Off-Device Proxy** (`backend/node-proxy/server.mjs` or `backend/cloudflare-worker/worker.js`), and **Runtime Demo/Pro Key** in browser `localStorage`.

## How Solana is Used
- **Live Cluster Telemetry (`getEpochInfo` & `getRecentPerformanceSamples`):** Displays live Solana Mainnet epoch, slot height, and real-time non-vote TPS in the research header.
- **On-Chain Mint & Wallet Verifier (`getBalance` & `getAccountInfo`):** Lets analysts and writers verify any SPL Token / Token-2022 mint (decimals, freeze authority) or DEX/wallet account directly against Solana Mainnet-Beta JSON-RPC before publishing.
- **Browser Wallet Connect:** Connects Phantom or Solflare to verify wallet balances directly in-app.

## Setup & Local Run
```bash
git clone https://github.com/metopq/soltail-pulse.git
cd soltail-pulse
cp .env.example .env
npm install
npm test
npm run dev
```

To build static GitHub Pages output (`docs/`):
```bash
npm run build
```

All market, DEX pool, and treasury data powered by [CoinGecko API](https://www.coingecko.com/en/api).
