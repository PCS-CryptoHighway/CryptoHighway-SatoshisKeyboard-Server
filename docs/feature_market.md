# Feature Market (Real-Time Price Feed)

## Overview
Market modülü, uygulamanın (ve oyunun) kalbi olan canlı kripto fiyatlarını sağlar.
Daha önceden CoinGecko (REST API) üzerinden periyodik (30 saniyede bir) çalışan fiyat çekme sistemi iptal edilmiş ve yerine **Binance WebSocket** (Saniyelik / Milisaniyelik) gerçek zamanlı veri akışı entegre edilmiştir. Bu sayede iOS tarafındaki "milimetrik" fiyat değişiklikleri ve PnL (Kar/Zarar) güncellemeleri anlık olarak yansıtılır.

## Configuration
- `BINANCE_WS_ENABLED` (`.env`): `true` olduğunda Binance WebSocket dinleyicisi başlatılır ve CoinGecko Cron Job iptal edilir.
- `GRID_POLL_INTERVAL_MS` (`.env`): ActiveMission worker'ın Redis'ten PnL hesaplama sıklığı. Anlık hissiyat için `1000` (1 saniye) önerilir.

## Endpoints
Bu modül doğrudan bir HTTP endpoint sunmaktan çok, iç servisler ve WebSocket (Socket.io / ws) akışları için veri üretir.

## Async Architecture (Crucial) ⚡
Fiyat akışı tamamen asenkrondur.

- **WebSocket (Producer):** `src/features/market/binance.service.ts`
  - Binance stream'e bağlanır (`wss://stream.binance.com:9443/ws/btcusdt@trade...`)
  - Gelen ticari (trade) işlemlerin fiyatlarını bellekte (buffer) toplar.
  - Her 500ms'de bir buffer'ı boşaltarak Redis'e toplu yazım (pipeline) yapar.
- **Queue Name / Redis Keys:**
  - `proxy:price:{bitcoin|ethereum|solana}`: O anki güncel fiyat (String). Zero-latency GridFeed buradan okur.
  - `market:ticks:{BTC|ETH|SOL}:{1s|1m|1h}`: Grafikler ve geçmiş için tutulan fiyat tikleri (Sorted Set).
- **Consumer:** `src/workers/activeMission.worker.ts`
  - Redis `proxy:price:X`'ten güncel fiyatları okur.
  - Değişen fiyatları kullanıcıların açık pozisyonlarıyla çarparak PnL güncellemelerini hesaplar.
  - Değişim varsa `pcs:update` kanalından yayınlar ve `wssOnline.ts` üzerinden direkt iOS istemciye saniyesinde iter.
