# TCL-Polymarket On-Chain Forensics

Polymarket cüzdanlarında trade pattern ve coordination analizi için araç seti.

## Kullanım

```bash
git clone <bu-repo>
cd tcl-polymarket-forensics
npm install viem
```

Scriptler:

- `investigate.mjs` — tek cüzdanın derin analizi (introspection, tx trace, trade history)
- `network-analysis.mjs` — bir market'in top alıcılarının ağ analizi

### investigate.mjs

Bir cüzdanın smart contract tipini, son işlemlerini ve Polymarket trade geçmişini çıkarır.

Üst kısımdaki `PROXY` ve `SIGNER` sabitlerini incelemek istediğin adreslerle değiştir, sonra:

```bash
node investigate.mjs
```

### network-analysis.mjs

Bir Polymarket marketinin Yes/No tarafının top N holder'ını çıkarıp aralarındaki ortak funding source, yakın timestamp pozisyon açılışları ve benzer büyüklük desenlerini arar.

Üst kısımdaki `CONDITION_ID` ve `OUTCOME_INDEX` sabitlerini hedef market için değiştir.

```bash
node network-analysis.mjs
```

## Notlar

- Tüm endpoint'ler public, API key gerekmiyor.
- Polygon RPC olarak `polygon-rpc.com` artık çalışmıyor (tenant disabled). Listede çalışan alternatifler var.
- Polymarket data-api: https://docs.polymarket.com (Data API kısmı)
- Sonuçlar trade pattern anomalisi gösterir, "şike" hukuki kanıtı değil. İddia çerçevelemesini buna göre yap.