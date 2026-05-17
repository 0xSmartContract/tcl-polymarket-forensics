import { createPublicClient, http, fallback, parseAbiItem, formatUnits, getAddress } from 'viem';
import { polygon } from 'viem/chains';

const RPCS = [
  'https://polygon-bor-rpc.publicnode.com',
  'https://polygon.drpc.org',
  'https://rpc.ankr.com/polygon',
];
const client = createPublicClient({
  chain: polygon,
  transport: fallback(RPCS.map(u => http(u, { retryCount: 2, timeout: 15_000 }))),
});

// === HEDEF MARKETİ BURAYA YAZ ===
// Ozarox vs Team Phoenix BO3 Series için conditionId Polymarket market sayfasından alınır
// Örnek: https://polymarket.com/event/... → "Inspect" → marketdaki "conditionId"
const CONDITION_ID = '0x...'; // BURAYI DOLDUR
const TARGET_OUTCOME = 'Team Phoenix'; // veya 'Yes', 'No', vb.
const TOP_N = 20;
// =================================

const DATA = 'https://data-api.polymarket.com';
const USDCE = '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174';
const transferEvent = parseAbiItem('event Transfer(address indexed from, address indexed to, uint256 value)');

// --- 1) Marketin top holderları
console.log(`\n=== TOP ${TOP_N} HOLDERS: ${CONDITION_ID} ===`);
const r = await fetch(`${DATA}/holders?market=${CONDITION_ID}&limit=100`);
const allHolders = await r.json();

// Hedef outcome'a sahip olanları filtrele, top N al
const targetHolders = [];
for (const tokenGroup of allHolders) {
  for (const pos of tokenGroup.positions || []) {
    if (pos.outcome === TARGET_OUTCOME) {
      targetHolders.push({
        address: pos.proxyWallet,
        size: Number(pos.size),
        avgPrice: pos.avgPrice,
        cashPnl: pos.cashPnl,
        name: pos.name,
      });
    }
  }
}
targetHolders.sort((a,b) => b.size - a.size);
const top = targetHolders.slice(0, TOP_N);

console.log(`  ${top.length} top holder bulundu (${TARGET_OUTCOME} tarafı)`);
top.forEach((h, i) => console.log(
  `  #${String(i+1).padStart(2)}  ${h.address}  size=${h.size.toFixed(0)}  avg=${h.avgPrice}  pnl=${h.cashPnl?.toFixed(0)}`
));

// --- 2) Her holder'ın aktivite zamanlamasını çıkar (ilk pozisyon açılış zamanı)
console.log(`\n=== POZISYON AÇILIS ZAMANLAMALARI ===`);
const timings = [];
for (const h of top) {
  const ar = await fetch(`${DATA}/activity?user=${h.address}&market=${CONDITION_ID}&type=TRADE&side=BUY&sortDirection=ASC&limit=50`);
  const acts = await ar.json();
  if (!acts.length) continue;
  const first = acts[0];
  const last = acts[acts.length-1];
  timings.push({
    address: h.address,
    firstBuy: new Date(first.timestamp * 1000),
    lastBuy: new Date(last.timestamp * 1000),
    nBuys: acts.length,
    firstPrice: first.price,
  });
}
timings.sort((a,b) => a.firstBuy - b.firstBuy);
timings.forEach(t => console.log(
  `  ${t.firstBuy.toISOString()}  ${t.address}  n_buy=${t.nBuys}  ilk_fiyat=${t.firstPrice}`
));

// --- 3) Aynı saat dilimindeki kümeler (coordination sinyali)
console.log(`\n=== ZAMAN KÜMELERI (1 saatlik bucket) ===`);
const buckets = new Map();
for (const t of timings) {
  const bucket = new Date(t.firstBuy);
  bucket.setMinutes(0, 0, 0);
  const key = bucket.toISOString();
  if (!buckets.has(key)) buckets.set(key, []);
  buckets.get(key).push(t.address);
}
[...buckets.entries()]
  .filter(([,addrs]) => addrs.length >= 3)
  .sort((a,b) => b[1].length - a[1].length)
  .forEach(([bucket, addrs]) => {
    console.log(`  ${bucket}: ${addrs.length} cüzdan aynı saatte ilk alımını yaptı`);
    addrs.forEach(a => console.log(`    ${a}`));
  });

// --- 4) Her cüzdanın funding source'unu bul (USDC.e geliş tx'lerine bak)
console.log(`\n=== FUNDING SOURCES (her cüzdana USDC.e yollayan adresler) ===`);
const latest = await client.getBlockNumber();
const fundingMap = new Map(); // funder -> [funded addresses]
for (const h of top) {
  // Son 200k blokta (yaklaşık 5 gün) USDC.e gelişlerini çek
  try {
    const logs = await client.getLogs({
      address: USDCE,
      event: transferEvent,
      args: { to: getAddress(h.address) },
      fromBlock: latest - 200_000n,
      toBlock: latest,
    });
    const funders = new Set(logs.map(l => l.args.from.toLowerCase()));
    for (const f of funders) {
      if (!fundingMap.has(f)) fundingMap.set(f, []);
      fundingMap.get(f).push(h.address);
    }
  } catch (e) {
    console.log(`  ${h.address}: log fetch hatası ${e.message?.slice(0,50)}`);
  }
}
console.log('\n  Birden fazla top holder\'ı fonlayan adresler (KOORDİNASYON SİNYALİ):');
[...fundingMap.entries()]
  .filter(([,funded]) => funded.length >= 2)
  .sort((a,b) => b[1].length - a[1].length)
  .forEach(([funder, funded]) => {
    console.log(`    ${funder}  →  ${funded.length} cüzdan fonladı:`);
    funded.forEach(a => console.log(`      ${a}`));
  });

console.log('\nNot: Çıktıdaki "birden fazla cüzdanı fonlayan adres" merkezi borsa hot wallet\'i (Binance, OKX vb.) olabilir — bu durumda koordinasyon değildir. Üst düzey CEX adreslerini etiketleyip filtrelemek için manual review gerekir.');