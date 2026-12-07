// Solana Mainnet JSON-RPC telemetry, SPL mint/account verification & wallet connect helpers

const DEFAULT_RPC_URL = import.meta.env.VITE_SOLANA_RPC_URL || 'https://solana-rpc.publicnode.com';
const TOKEN_PROGRAM_ID = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const TOKEN_2022_PROGRAM_ID = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';

async function rpcCall(method, params = [], rpcUrl = DEFAULT_RPC_URL) {
  const res = await fetch(rpcUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })
  });
  if (!res.ok) {
    throw new Error(`Solana RPC HTTP ${res.status}`);
  }
  const json = await res.json();
  if (json.error) {
    throw new Error(json.error.message || 'Solana RPC error');
  }
  return json.result;
}

export async function fetchSolanaNetworkStats(rpcUrl = DEFAULT_RPC_URL) {
  const [epochInfo, perfSamples] = await Promise.all([
    rpcCall('getEpochInfo', [], rpcUrl),
    rpcCall('getRecentPerformanceSamples', [4], rpcUrl)
  ]);

  const samples = Array.isArray(perfSamples) ? perfSamples : [];
  const totalTx = samples.reduce((s, x) => s + (Number(x.numNonVoteTransactions ?? x.numTransactions) || 0), 0);
  const totalSecs = samples.reduce((s, x) => s + (Number(x.samplePeriodSecs) || 0), 0);
  const tps = totalSecs > 0 ? Math.round(totalTx / totalSecs) : 0;

  const epochProgressPct = epochInfo?.slotsInEpoch
    ? (epochInfo.slotIndex / epochInfo.slotsInEpoch) * 100
    : 0;

  return {
    epoch: epochInfo?.epoch || 0,
    slot: epochInfo?.absoluteSlot || 0,
    blockHeight: epochInfo?.blockHeight || 0,
    epochProgressPct,
    tps,
    rpcEndpoint: rpcUrl
  };
}

export async function verifySolanaAddress(address, rpcUrl = DEFAULT_RPC_URL) {
  const trimmed = String(address || '').trim();
  if (!trimmed || trimmed.length < 32 || trimmed.length > 44) {
    throw new Error('Enter a valid Solana wallet, pool, or token mint address (32-44 base58 chars).');
  }

  const [balRes, infoRes] = await Promise.all([
    rpcCall('getBalance', [trimmed], rpcUrl),
    rpcCall('getAccountInfo', [trimmed, { encoding: 'jsonParsed' }], rpcUrl)
  ]);

  const lamports = Number(balRes?.value) || 0;
  const val = infoRes?.value || null;
  const owner = val?.owner || 'System / Uninitialized';
  const executable = Boolean(val?.executable);
  const parsedType = val?.data?.parsed?.type || null;
  const parsedInfo = val?.data?.parsed?.info || null;

  let role = 'Solana Wallet / Account';
  if (owner === TOKEN_PROGRAM_ID || owner === TOKEN_2022_PROGRAM_ID) {
    role = parsedType === 'mint'
      ? `SPL Token Mint (${owner === TOKEN_2022_PROGRAM_ID ? 'Token-2022' : 'SPL Token'})`
      : `SPL Token Account (${parsedType || 'Account'})`;
  } else if (val && !parsedType && val.data) {
    role = `Program / DEX Pool Account (${owner.slice(0, 6)}...${owner.slice(-4)})`;
  }

  return {
    address: trimmed,
    slot: balRes?.context?.slot || infoRes?.context?.slot || 0,
    exists: Boolean(val) || lamports > 0,
    solBalance: lamports / 1e9,
    owner,
    role,
    executable,
    decimals: parsedInfo?.decimals ?? null,
    supplyRaw: parsedInfo?.supply ?? null,
    mintAuthority: parsedInfo?.mintAuthority ?? null,
    freezeAuthority: parsedInfo?.freezeAuthority ?? null
  };
}

export async function connectBrowserWallet() {
  const provider = window?.phantom?.solana || window?.solflare || window?.solana;
  if (!provider) {
    throw new Error('No Phantom or Solflare extension detected — paste any public Solana wallet or mint address below instead.');
  }
  const resp = await provider.connect();
  const pubkey = resp?.publicKey?.toString?.() || provider?.publicKey?.toString?.();
  if (!pubkey) {
    throw new Error('Wallet connection cancelled.');
  }
  return pubkey;
}
