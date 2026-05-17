import {
  createPublicClient, http, fallback,
  decodeEventLog, parseAbiItem, formatUnits, getAddress
} from 'viem';
import { polygon } from 'viem/chains';

const RPCS = [
  'https://polygon-bor-rpc.publicnode.com',
  'https://polygon.drpc.org',
  'https://rpc.ankr.com/polygon',
  'https://1rpc.io/matic',
  'https://polygon.llamarpc.com',
];

const client = createPublicClient({
  chain: polygon,
  transport: fallback(RPCS.map(u => http(u, { retryCount: 2, timeout: 15_000 }))),
});

// === İNCELENECEK ADRESLERİ BURAYA YAZ ===
const PROXY  = getAddress('0xd975a2A160dC182f63D5F9d977Ab8dCFc61a8C73');
const SIGNER = getAddress('0x6056b326b161aC6295BE836E6f04E22b6CdF73ad');
// =========================================

const PUSD  = getAddress('0xC011a7E12a19f7B1f670d46F03B03f3342E82DFB');
const USDCE = getAddress('0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174');

const TXS = {
  // İncelemek istediğin tx hashlerini buraya ekle
  // WITHDRAW: '0x...',
};

const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const transferEvent = parseAbiItem('event Transfer(address indexed from, address indexed to, uint256 value)');

const tokenLabel = a => {
  const x = a.toLowerCase();
  if (x === PUSD.toLowerCase())  return 'pUSD ';
  if (x === USDCE.toLowerCase()) return 'USDCe';
  return a.slice(0,10);
};

console.log('\n=== 1. ADDRESS INTROSPECTION ===');
for (const [name, a] of [['PROXY ', PROXY], ['SIGNER', SIGNER]]) {
  const code = await client.getBytecode({ address: a }).catch(() => null);
  const bal = await client.getBalance({ address: a });
  const nonce = await client.getTransactionCount({ address: a });
  console.log(`\n${name}  ${a}`);
  console.log(`  bytecode : ${code ? `${(code.length-2)/2} bytes` : 'EOA'}`);
  console.log(`  POL bal  : ${formatUnits(bal, 18)}`);
  console.log(`  nonce    : ${nonce}`);
}

console.log('\n\n=== 2. TX TRACE ===');
for (const [label, hash] of Object.entries(TXS)) {
  console.log(`\n--- ${label}  ${hash} ---`);
  try {
    const tx = await client.getTransaction({ hash });
    const rcpt = await client.getTransactionReceipt({ hash });
    const blk = await client.getBlock({ blockNumber: tx.blockNumber });
    console.log(`  block: ${tx.blockNumber}  ts: ${new Date(Number(blk.timestamp)*1000).toISOString()}`);
    console.log(`  from: ${tx.from} -> to: ${tx.to}  status: ${rcpt.status}`);
    for (const log of rcpt.logs) {
      if (log.topics[0] !== TRANSFER_TOPIC) continue;
      try {
        const { args } = decodeEventLog({ abi: [transferEvent], data: log.data, topics: log.topics });
        console.log(`    ${tokenLabel(log.address)}: ${args.from} -> ${args.to}  amount=${formatUnits(args.value, 6)}`);
      } catch {}
    }
  } catch (e) {
    console.log(`  HATA: ${e.shortMessage || e.message}`);
  }
}

console.log('\n\n=== 3. POLYMARKET ACTIVITY ===');
try {
  const r = await fetch(`https://data-api.polymarket.com/activity?user=${PROXY}&limit=200&type=TRADE`);
  const acts = await r.json();
  console.log(`  toplam aktivite: ${acts.length}`);
  const titles = new Map();
  for (const a of acts) {
    if (!a.title) continue;
    titles.set(a.title, (titles.get(a.title)||0) + 1);
  }
  console.log(`  benzersiz market sayısı: ${titles.size}`);
  console.log('  (en çok trade edilen 10 market)');
  [...titles.entries()].sort((a,b)=>b[1]-a[1]).slice(0,10).forEach(([t,c]) =>
    console.log(`    ${String(c).padStart(3)}x  ${t}`));
} catch (e) {
  console.log(`  HATA: ${e.message}`);
}