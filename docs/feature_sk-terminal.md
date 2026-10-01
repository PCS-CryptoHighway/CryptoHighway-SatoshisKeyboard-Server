# Feature SK Terminal (CryptoTerminal · M1-D)

## Overview
Satoshi's Keyboard'un işlem terminali: dört pazar (BTC · ETH · SOL · JUP), Fun modu,
long/short, TP · SL · trailing stop, likidasyon, imzalı işlem kaydı. Sunucu açar,
sunucu kapatır, sunucu imzalar; istemcinin matematiği yalnız önizlemedir.

Kaynak sözleşme: `M1D-MIMARI-NOTU.md` §3–§4 (proje kökü). Kararlar (K1–K4) ve
sözleşme değişiklikleri: `DURUM.md`.

## Configuration
- **Bayrak `SK_TERMINAL_ENABLED`** (`PHASE_FLAG_SEED`, KAPALI doğar): `/sk/terminal/*`
  uçlarını açar. **Gözcü bayraktan bağımsızdır** — bayrak kapansa da açık pozisyonun
  tetikleri çalışır, pozisyon kapanabilir.
  - **Ortam değişkeni DEĞİLDİR.** Kapı DB'deki `FeatureFlag` satırıdır (`enabled`,
    `rolloutPercent`, `payload.allowUserIds`); `SK_TERMINAL_ENABLED=…` öneki hiçbir şey
    açmaz (kodda `process.env.SK_TERMINAL_ENABLED` okuyan yer yok).
  - **Satır açılışta doğar:** `server.ts` her açılışta `acilistaBayraklariTohumla`
    çağırır → eksik faz bayrakları `enabled: false`; var olan satıra dokunulmaz.
    Log: `featureFlag.seed.boot {created, total}`.
  - **Testçiye açmak** (yalnız kopya/dev DB; üretimde Reader onayı): satırın
    `payload.allowUserIds`ine kullanıcı `id`leri; `enabled` kapalı kalır. Bayraklar
    Redis'te 60 sn önbellekli (`feature-flags:all`) — yazdıktan sonra sil ya da bekle.
- **İmza anahtarı `SK_TRADE_SIGNING_KEY`**: Ed25519, PKCS#8 PEM, `secrets/SK_TRADE_SIGNING_KEY.pem`
  (git dışı; başka yol için `SK_TRADE_SIGNING_KEY_FILE`). Yoksa kapanış YİNE olur,
  imza alanları üçü birlikte null (K4); `GET /signing-key` 503.
- **Canlı fiyat**: `BINANCE_WS_ENABLED=true` → `market:ticks:<SYM>:1s` (500 ms flush).

## Endpoints (`/sk/terminal/*`, Firebase ID token)
| Uç | Not |
|---|---|
| `GET /signing-key` | `{keyId, publicKey, alg}` · 503 `SIGNING_KEY_MISSING` |
| `GET /markets` | dört pazar, 10 bps, `feed{status, ageMs, price}` |
| `POST /quote` | kotasyon = açılışın sayıları · 409 `PRICE_OFFLINE` · 409 `RANKED_NOT_OPEN` |
| `POST /positions` | 201 `PositionDTO` · aynı `clientKey` 200 · 402 `NO_FUNDS` · 409 `NO_BATTERY` / `POSITION_OPEN` / `PRICE_OFFLINE` · 422 `TRIGGER_INVALID` / `MARGIN_TOO_SMALL` |
| `GET /positions` | tek liste (SK_1 + CH_13, `rulesVersion` ile) |
| `PATCH /positions/:id/triggers` | tp/sl/trailPct (null = kaldır); trail ilk kez → çapa = tik |
| `POST /positions/:id/close` | `ClosedTradeDTO`; aynı `clientKey` 200 aynı karne; başka yol kapattıysa 409 `POSITION_STATE_CHANGED {reason}` |
| `GET /trades` · `/flow` · `/board` · `/lanes` | gerçek satırlardan; boşsa boş |
| `GET /token-card/:market` | 503 `SOURCE_OFFLINE` (gerçek kaynak yok) |

Ayrıntı: `terminal.route.ts` (@openapi).

## Veri modeli (tek defter, h.30)
Pozisyon `ActiveMission` satırıdır: `rulesVersion SK_1`, `source SK_TERMINAL`,
`skMode FUN`. Göçler YALNIZ EKLER: `20260927120000_sk_terminal` (kural sütunları)
ve `20260927180000_sk_terminal_close_key` (`closeClientKey`). Satır ↔ kural dönüşümü
tek yerde: `terminal.adapter.ts`. Para tek yerde: `applyMutationTx` (MAIN havuzu),
anahtarlar `sk-pos-open:<id>` / `sk-pos-close:<id>`. Kapanışta `craftedP1x` = net
(ödeme − teminat), 1.3 okuyucuları aynı neti görür.

## Async Architecture — gözcü ⚡
- **Tek makine:** `liquidation.watcher.ts` (API süreci, `instances: 1`) satırları
  `rulesVersion`'a göre dağıtır. CH_13 → bugünkü `decideLiquidation` + `decideTpSl`
  (dokunulmadı). SK_1 → `terminal.gozcu.ts`.
- **Tetikleyici:** Redis PUB/SUB `market:price_update` (500 ms). Olayın `meta.ts`'i
  **> 5 s eski ya da yoksa OFFLINE**: hiçbir tetik değerlendirilmez, çapa yazılmaz.
  Geçişte tek log: `sk-terminal:feed.offline` / `sk-terminal:feed.online`.
- **Canlı tikte sıra:** `nextTrailAnchor` → `checkTriggers` (likidasyon → SL → TP →
  trailing) → tetik varsa `terminal.service › pozisyonuKapat` (manuel uçla AYNI yol:
  koşullu OPEN→CLOSED, ödeme, imza tek transaction).
- **Çapa (trailing):** bellekte her tikte ilerler; DB'ye pozisyon başına **≤ 1 yazma/s**,
  koşullu (long yalnız yukarı, short yalnız aşağı). Yeniden başlatmada çapa DB'den
  gelir: **en fazla ~1 s'lik ratchet kaybı kabul** (bilerek; yazma yükü sınırı).
- **Boot gözlem penceresi** (`LIQUIDATION_OBSERVE_ONLY_MS`, `liquidation.safety`) SK_1'de
  de geçerli: pencere içinde tetik kapatmaz, bir kez `sk-terminal:would_trigger` loglar;
  pencere bitince o anki taze tikle değerlendirilir. Kaçırılan uç uydurulmaz.
- **Değişim olayı:** `activeMissions:change` (mevcut kanal). SK_1 olayında gözcü satırı
  **DB'den yeniden okur** (pub/sub `side` sözlüğüne ve Decimal dizelerine güvenmez).
  Servis yayınları: açılış `CREATED`, tetik `UPDATED`, kapanış `CLOSED` (+`skTrade`
  = `ClosedTradeDTO`).
- **WS:** `wssOnline` CLOSED olayından `positionClosedDetail` üretir; SK_1'de eski
  alanlara ek `rulesVersion, reason, costs, pnlNetUsd, payoutUsd, signature*, trade`.
  Ardından `positionsDirty` (mevcut debounce).
- **Nabız:** `health:heartbeat:skTerminal` = `{ts, feed: live|offline, open}`, TTL 10 s,
  2 s'de bir ve her olayda — fiyat olayı hiç gelmese de OFFLINE görünür.

## 1.3 yollarıyla sınır (üç yol filtresi)
| Yol | SK_1 davranışı |
|---|---|
| `activeMission.worker` (grid-feed yoklama) | SK_1 **atlanır** (boot sorgusu `rulesVersion: CH_13`; pub/sub upsert atlar) |
| `harvestOpenProfits` + önizleme | SK_1 **hasat edilmez** (SK kurallarında harvest yok) |
| `closeAllActiveMissions` ("hepsini kapat") | MARKETPLACE istenince SK_TERMINAL de dahil; SK_1 **SK formülüyle** kapanır (canlı tik; yoksa AÇIK kalır), CH_13 bugünkü toplu yoldan. `processBulkClose` SK_1 satırını ayrıca reddeder (savunma) |
| `closeActiveMission` (Classic tekli, HTTP + WS `manualCloseRequest`) | SK_1 → terminal kapanışı; tik yoksa 503 `PRICE_FEED_UNAVAILABLE`; MANUAL dışı sebep 409 `RULES_VERSION_MISMATCH` |

Fiyat: SK yolunda yalnız `market:ticks:<SYM>:1s` ≤ 5 s. `proxy:price` ve
`FALLBACK_PRICES` (grid-feed) **okunmaz** (FK6JTC1W).

## Classic/Pro açılışı SK_1 (S1-h30, 2026-10-01 — h.30 "Classic aynı makine")
`/processing-queue` (`deployment.service › createOrder`) yeni pozisyonu da SK_1 yazar.
Kural `terminal.klasik.rules.ts` (saf), para yolu `terminal.klasik.ts`.

| | Classic SK_1 açılışı |
|---|---|
| Pazar | Classic sembolü → SK pazarı (`BTCUSDT`/`BTCUSD`/`BTCP1X` → `BTC`); şart: `PRO_COINLER` **ve** `sk.config.MARKETS`. Satırda `symbol` = pazar kimliği (gözcü onu okur) |
| Kural | terminalle aynı motor: %0,1 açılış/kapanış (KARAR 3), etki, kayma, saatlik ödünç; trailing; harvest yok |
| Kaldıraç | girdi: Classic klavyesinin `keyboardLevel + 1`'i (deneme hakkı varsa onunki); motor sorgulamaz |
| Satır | `source MARKETPLACE` · `skMode null` · `keyboardRef null` · `clientKey null` (emir başına tek pozisyon `@@unique(orderId)`) · `orderId` · `keyboardLevel` |
| Para | MAIN'den `applyMutationTx` `sk-pos-open:<id>` (rezerv YOK); yetersizse 409 `INSUFFICIENT_USD` (Classic'in bugünkü kodu) |
| Fiyat | MARKET: canlı tik ≤ 5 s; yoksa 503 `PRICE_FEED_UNAVAILABLE`, emir yazılmaz. Emir `filledPrice` = SK giriş fiyatı (tik × (1 ± kayma)) |
| Trailing | gövde `trailPct` (add-only, (0,100)); satıra yazılır, çapa = giriş. CH_13 pazarında 422 `TRIGGER_INVALID {field:"trailPct"}` |
| Doğarken likit | maliyetler teminatı yiyorsa ya da açılış fiyatında özsermaye bakım eşiğindeyse 422 `MARGIN_TOO_SMALL {leverage, maxLeverage}` — açılmaz, para oynamaz |
| LIMIT | oluşturma bugünkü rezerv yolu (+ `Deployment.trailPct`, göç `20261010150000_sk_h30_klasik_trail`); fiyattan bağımsız kapı oluşturmada. Dolum (`deployment.worker`): karar ve giriş **canlı tikten**; tek transaction'da FILLED + rezerv serbest + SK_1 açılışı; tik yoksa dolmaz |
| Okuma | Classic listesi (`getActiveMissionsWithPnl`): SK_1 satırında `pnlUsd` NET (`markPosition`, canlı tik; yoksa satır olduğu gibi). `liquidationPrice` + `tpSlBand` SK likidasyonundan (`computeTpSlBand({liquidation})`); Classic TP/SL ucu da aynı bandı kullanır |
| Kapanış | gözcü / close-all / Classic tekli → `pozisyonuKapat` (terminalle AYNI yol, imzalı kayıt) |

**Dar istisna (CH_13 kalan açılışlar):** `KLASIK_CH13_ISTISNASI` = SK tablosunda
parametresi olmayan Pro coini — bugün yalnız **PAXG** (nöbet listeyi TAM tutar).
PAXG kaynaklı etki/ödünç/kayma ile tabloya girdiği gün kendiliğinden SK_1 olur.
Sunucu içi **MISSION** emri (sinyal) CH_13 kalır: kapanışı `SIGNAL_CLOSE` ile CH_13
yolunda. Açık CH_13 satırları eski formülle kapanır (expand-contract, M9'a dek).

**Terminal yan etkileri:** "klavye başına tek açık" yalnız `source SK_TERMINAL`
satırlarını sayar (Classic'in çoklu pozisyonu klavyeye bağlı değil, not §3.5);
`/sk/terminal/flow` yalnız `skMode` dolu satırları alır (Classic akışa girmez,
`sk-akis` kuralıyla aynı). `/positions` ve `/trades` tek liste: Classic SK_1 de görünür
(`mode: "classic"`).

Test: `tests/leverage/klasik-sk1-acilis.test.ts` (K1–K11) · mutasyon
`python3 tools/nobet/sk_h30_mutasyon.py` → `tools/nobet/sk-h30-mutasyon-karnesi.txt`.

## İkinci sunucu (worktree) — runbook (2026-09-28, DENETIM-M1D-E2E §B)
Ana `Server/` 3000'de canlı çalışır; ikinci süreç ona, dev DB'ye ve ana Redis'e
dokunmadan kalkar. Port şimi ve `secrets/` symlink'i artık GEREKMEZ (B2 · B3).

1. **Redis: ayrı SÜREÇ, ayrı PORT (B1).** `REDIS_URL=redis://…:6380/2` YETMEZ —
   Redis pub/sub DB numarasından bağımsızdır: `activeMissions:change`,
   `market:price_update`, `notifications:new` ana sunucuyla ortak olur; ana
   sunucunun `liquidation.watcher`ı olay yükünü DB'ye bakmadan belleğe alır ve
   kopyanın SK_1 pozisyonlarını CH_13 kuralıyla izleyip kapatmaya kalkar.
   ```
   /opt/homebrew/bin/redis-server --port 6390 --save "" --appendonly no --daemonize yes --logfile /tmp/redis6390.log
   ```
   Bitişte: `/opt/homebrew/bin/redis-cli -p 6390 shutdown nosave`.
   - `bullmq.ts` `REDIS_HOST` doluysa `REDIS_URL`i yok sayar. Ana `.env`de
     `REDIS_HOST` anahtarı yok (yalnız anahtar adı ölçüldü, 2026-09-28); eklenirse
     önekte `REDIS_HOST=127.0.0.1 REDIS_PORT=6390` (ve `REDIS_PASSWORD=`) da verilir.
2. **DB: dev DB değil.** Kopya (`createdb` + `pg_dump | psql`, ardından
   `prisma migrate deploy` YALNIZ kopya URL'iyle) ya da test DB
   (`cryptohighway_sk_test`, `.env.test`). Silme Reader'ın.
3. **Önek** (dotenv var olan değişkeni EZMEZ — ölçüldü; önek `.env`i yener):
   ```
   PORT=3001 REDIS_URL=redis://127.0.0.1:6390 DATABASE_URL=<kopya-url> \
   SECRETS_DIR=../Server/secrets \
   npx dotenv -e ../Server/.env -- npx ts-node-dev --transpile-only src/server.ts
   ```
   `SECRETS_DIR` altı gizli dosyanın hepsini taşır (Firebase Admin, Apple Root CA,
   Apple AuthKey, Google hizmet hesabı, SK imza anahtarı). Tek dosya başka yerdeyse
   `FIREBASE_ADMIN_KEY_FILE` / `SK_TRADE_SIGNING_KEY_FILE` öncelikli.
   Worktree'de jest de aynı önekle koşar: `SECRETS_DIR=../Server/secrets npx dotenv -e ../Server/.env.test -- …`
   (yoksa Apple süitleri `secrets/` bulamaz — worktree'nin kendi kusuru, kod değil).
   Canlı fiyat gerekiyorsa `BINANCE_WS_ENABLED=true` de öneklenir.
4. **Bayrak (B4):** `SK_TERMINAL_ENABLED` ortam değişkeni DEĞİL. Satır açılışta
   kapalı doğar (log `featureFlag.seed.boot`). Testçiye açmak: kopya DB'de
   `payload.allowUserIds` + `redis-cli -p 6390 del feature-flags:all`.
5. **Doğrula:** log `Server is running on http://127.0.0.1:3001` ·
   `curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3001/sk/time` → `200` ·
   ana 3000'in pid'i değişmedi (`lsof -nP -iTCP:3000 -sTCP:LISTEN`).
6. **Worker** (`src/workers/run-worker.ts`) aynı önekle ayrıca koşar; koşmazsa push
   bildirimi gitmez (terminal kapanışı API sürecindeki gözcüdedir, etkilenmez).

## Tests & nöbet
- `tests/sk/sk-terminal.test.ts` — uçlar (T1–T11)
- `tests/sk/sk-terminal-gozcu.test.ts` — gözcü (G1–G9)
- `tests/leverage/sk-terminal-uc-yol.test.ts` — dağıtım + üç yol (Y1–Y8)
- `tests/sk/sk-terminal-adapter.test.ts` · `tests/sk/sk-terminal-imza.test.ts` · `tests/sk/perps.test.ts`
- Mutasyon: `python3 tools/nobet/sk_terminal_mutasyon.py` → `tools/nobet/sk-terminal-mutasyon-karnesi.txt`

## Açık / ölçülmedi
- Gerçek Binance akışıyla yerel sunucuda uçtan uca deneme (birleşme sonrası orkestra).
- iOS tarafı `positionClosedDetail` SK alanlarını ve `ClosedTradeDTO` null imzayı
  henüz okumuyor (iOS oturumu; sözleşme DURUM'da).
