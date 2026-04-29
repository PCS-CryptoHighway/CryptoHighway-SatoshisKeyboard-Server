# Features Modülü Rehberi

Bu doküman, Crypto Highway uygulamasındaki feature tabanlı yapıyı ve her feature'ın amacını, sunduğu endpointleri ve dosya rollerini açıklar. Yeni başlayanlar, bu sayede mimariyi ve her modülün sorumluluklarını hızlıca kavrayabilir.

## Feature Mimarisi

Her feature kendi klasöründe, aşağıdaki ortak yapı ile organize edilir:

- `*.controller.ts`: HTTP isteklerini karşılayan uç birim mantığı. Doğrulama sonrası servisleri çağırır, `ResponseModelBuilder` ile çıktı üretir.
- `*.routes.ts` veya `*.route.ts`: Express router tanımları; middleware zinciri, endpoint-path ve handler eşleşmeleri.
- `*.schema.ts`: Zod ile istek (request) ve komut (command) şemaları, tip güvenliği ve input doğrulaması.
- `*.service.ts`: İş akışları ve veri erişimi. Validasyon ve hata ele alma ile birlikte kalıcı katman (Prisma) çağrıları.
- `*.types.ts`: `schema`lardan türetilen tipler ve domain tipleri.
- `*.fetchers.ts` (varsa): `ResponseModelBuilder` için `includes` fetcher fonksiyonları.
- `*.rules.ts` (varsa): Domain kuralları; `rulesService` üzerinden kayıt ve yürütme.
- `*.mapper.ts` (varsa): Komut → Entity dönüşümleri, join’li satırlar → API modeli adaptasyonları.

Ortak çekirdek altyapılar için `src/core` modülünü inceleyin; auth, permission, validasyon, logger, swagger vb. burada konumlanır.

---

## Auth

Konum: `src/features/auth`

- Amaç: E-posta doğrulama akışı (kod gönderme ve onaylama).
- Temel Endpointler:
  - POST `/auth/verifications`: doğrulama kodu gönderimi
  - POST `/auth/verifications/confirm`: doğrulama kodu onayı
- Dosyalar:
  - `auth.controller.ts`: Kod üretir, Redis’e yazar, SMTP ile e-posta gönderir; onay işlemini yürütür.
  - `auth.routes.ts`: Endpoint tanımları ve doğrulama zinciri.
  - `auth.schema.ts`: `verifyRequestSchema`, `confirmVerificationSchema` istek şemaları.

## Category

Konum: `src/features/category`

- Amaç: Kategori CRUD ve ilişkili item’ların yönetimi.
- Temel Endpointler: CRUD + GET `/:id/items`
- Dosyalar:
  - `category.controller.ts`: CRUD ve listeleme handler’ları, includes desteği.
  - `category.routes.ts`: Permission ve validator zinciri ile endpointler.
  - `category.schema.ts`: Create/Update/Id şemaları.
  - `category.service.ts`: Prisma ile CRUD, filtreleme/sıralama ve sayfalama.
  - `category.fetchers.ts` (varsa): `ResponseModelBuilder` includes için yardımcılar.
  - `category.types.ts`: Komut ve istek tipleri.

## Game

Konum: `src/features/game`

- Amaç: Oyun CRUD ve oyuna bağlı item’ların yönetimi.
- Temel Endpointler: CRUD + GET `/:id/items`
- Dosyalar:
  - `game.controller.ts`: CRUD, listeleme ve includes ile modelleme.
  - `game.routes.ts`: Permissionlar ve validator.
  - `game.schema.ts`: Create/Update/Id şemaları.
  - `game.service.ts`: CRUD, filtreleme/sıralama/sayfalama.
  - `game.fetchers.ts` (varsa): Includes fetcher’lar.
  - `game.types.ts`: Komut/istek tipleri.

## Item

Konum: `src/features/item`

- Amaç: Ürün/item CRUD ve listeleme.
- Temel Endpointler: CRUD ve query (paged/list)
- Dosyalar:
  - `item.controller.ts`: CRUD ve listeleme handler’ları, includes ile modelleme.
  - `item.routes.ts`: Endpoint ve permission tanımları.
  - `item.schema.ts`: Create/Update/Id şemaları.
  - `item.service.ts`: Prisma ile CRUD, filtreleme ve sayfalama.
  - `item.fetchers.ts` (varsa): Includes fetcher’lar.
  - `item.types.ts`: Komut/istek tipleri.

## Refinement (Reforged)

Konum: `src/features/refinement`

- Amaç: Eşya yükseltme (+ basma) ve Paragon sistemi.
- Temel Endpointler: POST `/refinement/refine`
- Dosyalar:
  - `refinement.controller.ts`: İstek karşılama ve yanıt oluşturma.
  - `refinement.route.ts`: Endpoint tanımları.
  - `refinement.schema.ts`: Payload (`userItemId`, `useCopyItem`) doğrulama.
  - `refinement.service.ts`: Validasyon, malzeme tüketimi, şans hesabı ve transactional veritabanı işlemi.
  - `refinement.config.ts`: Seviyelere göre başarı oranları ve maliyet kuralları.

## Configuration

Konum: `src/features/configuration`

- Amaç: Sistem konfigürasyonlarını CRUD ve sorgulama; bazı anahtarlar için schema kontrollü veri.
- Temel Endpointler: CRUD ve query (paged/list)
- Dosyalar:
  - `configuration.controller.ts`: CRUD ve listeleme handler’ları.
  - `configuration.route.ts`: Endpoint tanımları ve `validateConfigValue` middleware.
  - `configuration.schema.ts`: Anahtar-bazlı konfig şemaları (örn. `caravan.rotation`, `exchange.offer`).
  - `configuration.service.ts`: CRUD, filtreleme/sıralama/sayfalama ve anahtardan okuma.
  - `configuration.middleware.ts`: Body’deki `data`yı anahtara göre doğrulama (varsa).
  - `configuration.types.ts`: Komut/istek tipleri.

## Marketplace

Konum: `src/features/marketplace`

- Amaç: Spot piyasa alım-satım işlemleri (Limit/Market) ve Order Book yönetimi.
- Temel Endpointler:
  - POST `/marketplace/orders` (Async ⚡)
  - GET `/marketplace/orders`
  - GET `/marketplace/snapshot/:id`
- Dosyalar:
  - `market.order.controller.ts`: Emir oluşturma, iptal ve listeleme handler'ları.
  - `market.order.service.ts`: Rezervasyon ve kuyruğa ekleme (`marketOrderQueue`).
  - `market.order.worker.ts`: (Worker dizininde) Async eşleştirme motoru.
  - `matching.engine.ts`: Eşleşme ve trade yürütme mantığı.

## Market (Price Feed) ⚡

Konum: `src/features/market`

- Amaç: Binance WebSocket üzerinden gerçek zamanlı, milisaniyelik kripto fiyatlarını Redis'e pompalamak.
- Temel Özellikler:
  - CoinGecko yerine Binance Stream (`btcusdt@trade`, vb.) kullanır.
  - PnL motorunun saniyesinde güncellenmesini sağlar.
- Detay: `docs/feature_market.md`


## Permission

Konum: `src/features/permission`

- Amaç: Kaynak/aksiyon bazlı izinlerin yönetimi.
- Temel Endpointler: CRUD ve query (paged/list)
- Dosyalar:
  - `permission.controller.ts`: CRUD ve listeleme handler’ları.
  - `permission.routes.ts`: Endpoint tanımları; OpenAPI açıklamaları içerir.
  - `permission.schema.ts`: Create/Update/Id şemaları.
  - `permission.service.ts`: Prisma ile CRUD, filtreleme ve sayfalama.
  - `permission.types.ts`: Komut/istek tipleri.

## Role

Konum: `src/features/role`

- Amaç: Roller ve rollere bağlı permission’ların yönetimi.
- Temel Endpointler: CRUD, list; POST/DELETE `/:id/permissions`
- Dosyalar:
  - `role.controller.ts`: CRUD, listeleme ve role-permission ekleme/silme handler’ları.
  - `role.routes.ts`: Endpoint tanımları; OpenAPI açıklamaları içerir.
  - `role.schema.ts`: Create/Update/Id ve permission ekleme/çıkarma şemaları.
  - `role.service.ts`: Prisma ile CRUD, ekleme/çıkarma, filtreleme/sayfalama.
  - `role.fetchers.ts` (varsa), `role.types.ts`.

## User-Me

Konum: `src/features/user-me`

- Amaç: Kimliği doğrulanmış kullanıcının kendi profil işlemleri.
- Temel Endpointler:
  - POST/GET/PUT/DELETE `/users/me`
  - GET/POST/PUT `/users/me/wallet`
  - GET `/users/me/items`
- Dosyalar:
  - `user-me.controller.ts`: Kimlikten gelen UID ile user lifecycle ve wallet işlemleri.
  - `user-me.routes.ts`: OpenAPI açıklamaları bulunan endpoint tanımları.
  - `user-me.schema.ts`: Create/Update kullanıcı şemaları.
  - `user-me.service.ts`: User CRUD, login güncellemesi, listeleme.
  - `user-me.types.ts`: Komut/istek tipleri.

## Wallet

Konum: `src/features/wallet`

- Amaç: Cüzdan CRUD ve USD bakiye yönetimi. **4-Pool Mimarisini** (Main, Activity, Terminal, Market) barındırır.
- Mimari Detaylar:
  - **Cross Mode**: Tüm havuzlar tek bir global bakiyeyi paylaşır (Varsayılan).
  - **Isolated Mode**: Her havuzun bakiyesi (`WalletPoolBalance`) bağımsızdır.
  - **Distribution**: İzole modda fonların havuzlara nasıl dağıtılacağını belirler (Manual vs Automatic).
- Temel Endpointler:
  - CRUD ve query (paged/list)
  - PATCH `/wallet/mode`: Cross/Isolated mod değişimi
  - PUT `/wallet/distribution`: Otomatik dağıtım yüzdelerini belirleme
  - POST `/wallet/pool-transfer`: İzole modda havuzlar arası transfer
- Detay: `docs/feature_wallet.md` dosyasına bakın.
- Dosyalar:
  - `wallet.controller.ts`: CRUD, mod değişimi, transfer handler’ları.
  - `wallet.routes.ts`: Endpoint ve permission tanımları.
  - `wallet.schema.ts`: Mod değişimi, transfer ve dağıtım için Zod şemaları.
  - `wallet.service.ts`: Çapraz/İzole bakiye çözümlemesi, otomatik dağıtım motoru, core işlem fonksiyonları (`depositFunds`, `withDrawFunds`).

## Leaderboard

Konum: `src/features/leaderboard`

- Amaç: Oyun skorlarının sıralanması ve periyodik ödül dağıtımı.
- Temel Endpointler: GET `/:title`, Config CRUD, POST `/rewards/distribute-manual`
- Dosyalar:
  - `leaderboard.controller.ts`: Public sıralama endpointi.
  - `leaderboard.queue.ts`: Skor giriş kuyruğu (Producer).
  - `leaderboard.reward.*`: Ödül konfigürasyonu ve dağıtım mantığı (Alt modül).
  - `leaderboard.worker.ts`: (Worker dizininde) Skor işleme background job'ı.

## Offer

Konum: `src/features/offer`

- Amaç: P2P takas teklifleri; fonlama durumları ve kabul (trade) akışları.
- Temel Endpointler: POST `/offers`, DELETE `/:id`, GET `/:id`, GET `/`, POST `/:id/accept`
- Dosyalar:
  - `offer.controller.ts`: Teklif oluşturma/iptal/getirme/listeleme ve kabul handler’ları.
  - `offer.route.ts`: Endpoint tanımları ve izinler.
  - `offer.schema.ts`: Create/ChangeStatus/Id şemaları.
  - `offer.service.ts`: Kurallar (`rulesService`) ile oluşturma/iptal, fonlama iade/rezerv, kabulde trade oluşturma; sayfalama.
  - `offer.mapper.ts` (varsa): DB satırı ↔ domain entity adaptasyonu.
  - `offer.rule.ts`: İş kurallarını kayıt eder.
  - `offer.types.ts`: Entity ve komut tipleri.
  - `offer.utils.ts`: Bakiye giriş/çıkış yardımcıları.

## Caravan

Konum: `src/features/caravan`

- Amaç: Haftalık/Günlük rotation ve TopUp ürünlerinin yönetimi.
- Alt modüller: `rotation/`, `topup/`
- Dosyalar:
  - `caravan.route.ts`: `rotations` ve `top-up` alt router’ları mount eder.

### Caravan Rotation

Konum: `src/features/caravan/rotation`

- Amaç: `WEEKLY`/`DAILY` rotation’ların zaman aralıkları ve rotation item’ları.
- Temel Endpointler: `GET /current`, CRUD, list; `POST/DELETE /:id/items`
- Dosyalar:
  - `caravan.rotation.controller.ts`: Rotation CRUD, aktif rotation ve rotation item yönetimi.
  - `caravan.rotation.route.ts`: Endpoint ve izin tanımları.
  - `caravan.rotation.schema.ts`: Create/Update/Id ve item ekleme/çıkarma şemaları.
  - `caravan.rotation.service.ts`: Kurallar ile çakışma kontrolü, CRUD ve listeler, aktif rotation bulma.
  - `caravan.rotation.rules.ts`: Çakışma kuralları (`noOverlap` create/update).
  - `caravan.rotation.mapper.ts`: Komut → entity, join’li satır → API modeli dönüştürmeleri.
  - `caravan.rotation.types.ts`: Domain ve komut tipleri.
  - `caravan.rotation.utils.ts` (varsa): Yardımcı fonksiyonlar.

### Caravan TopUp

Konum: `src/features/caravan/topup`

- Amaç: Mağaza ürünü ile belirli bir para birimine TopUp tanımları.
- Temel Endpointler: CRUD ve list
- Dosyalar:
  - `caravan.topup.controller.ts`: CRUD ve listeleme handler’ları.
  - `caravan.topup.route.ts`: Endpoint ve izin tanımları.
  - `caravan.topup.schema.ts`: Create/Update/Id şemaları (Decimal dönüşümleri ile).
  - `caravan.topup.service.ts`: Prisma ile CRUD, filtreleme/sayfalama.
  - `caravan.topup.types.ts`: Komut/istek tipleri.

---

## Mine Rift (Photon)

Konum: `src/features/photon/minerift`

- Amaç: Photon multiplayer odasında taş kırma ile USD kazanma. Dimension mekaniği ve Speed Master (Controller Item) CPS boost desteği.
- Temel Endpointler:
  - POST `/rooms` (oda oluştur)
  - POST `/rooms/:id/join` (katıl)
  - POST `/rooms/:id/mine` (taş kır – USD hesapla)
  - POST `/rooms/:id/submit-score` (skor gönder)
- Detay: `docs/feature_minerift.md`

---

## LFA Badge

Konum: `src/features/lfa/badge`

- Amaç: Diablo 3 Kanai's Cube mekaniği — belirli item set'i equipped olunca badge otomatik aktifleşir ve pasif güç verir.
- Set: `ITM_104` + `CPS_MASTER` + `MUGETSU_MASTER` → `ULTIMATE_MASTER` badge @ Paragon 1000 (1060x USD)
- Temel Endpointler:
  - GET `/lfa/badge` (badge durumu ve pasifler)
  - GET `/lfa/debug` (tüm kullanıcı LFA verileri)
- Detay: `docs/feature_lfa_badge.md`

---

## LFA Core (Laser Focus Again) ⚡

Konum: `src/features/lfa`

- Amaç: 7/24 Kesintisiz, Limit Tanımaz (BigInt tabanlı) saf Biyolojik Input Okuyucu, Waterfall Drop Üreticisi, P1X Ekonomi Motoru ve Sınırsız Lexicografik Leaderboard sistemi.
- Temel Endpointler: WebSocket (`wss`) → `lfa:action`, `lfa:state_update`, `lfa:omegatsu_result`, `lfa:action_rejected`
- Async Workers: Decay Engine (500ms), Leaderboard Reward Distribution (Daily/Weekly/Monthly)
- Detay: `docs/feature_lfa.md`

---

## Signal (ETS V3)

Konum: `src/features/signal`

- Amaç: Kripto varlık dağıtım sinyalleri, otomatik pozisyon yönetimi, execute gate (cohort kuralları), signalLocked pozisyonlar, streak/XP/level sistemi, leaderboard.
- Temel Endpointler:
  - POST `/signals` (admin sinyal oluştur)
  - PATCH `/signals/current` (admin sinyal güncelle)
  - GET `/signals/current` (aktif sinyal)
  - POST `/signals/execute` (sinyali uygula)
  - GET `/signals/can-execute` (execute edilebilirlik)
  - GET `/signals/progress` (streak/XP/level)
  - POST `/signals/:id/react` (emoji reaksiyon)
  - GET `/signals/leaderboard/streak` (streak sıralaması)
  - GET `/signals/leaderboard/executions` (execute sıralaması)
- Dosyalar:
  - `signal.service.ts`: Ana servis — create, update, execute, react
  - `signal.cycle.service.ts`: Cycle lifecycle, snapshot, session yönetimi
  - `signal.progress.service.ts`: Streak, XP, level hesaplama
  - `signal.leaderboard.service.ts`: Streak ve execute leaderboard
  - `signal.controller.ts`: HTTP handler'lar
  - `signal.route.ts`: Route tanımları
  - `signal.schema.ts`: Zod şemaları
- Detay: `docs/feature_signal.md`

---

## App Disclaimer & Currency Config

Konum: `src/features/app`

- Amaç: App Store uyumluluğu için simülasyon disclaimer metinleri ve para birimi (`$`) konfigürasyonunu sunar.
- Temel Endpointler:
  - GET `/app-disclaimer` (Public, auth gereksiz)
- Dosyalar:
  - `disclaimer.config.ts`: Statik fallback disclaimer metinleri ve `DisclaimerPayload` arayüzü.
  - `disclaimer.controller.ts`: DB override → statik fallback öncelik sırasıyla disclaimer döner.
  - `disclaimer.route.ts`: Public endpoint tanımı ve OpenAPI dökümantasyonu.
- Detay: `docs/feature_disclaimer.md`

---

## Keyboard-Sealed Leverage

Konum: `src/features/leverage/deployment`

- Amaç: Kripto pozisyon açmayı Keyboard item'ına bağlar. Klavye equip edilmeden trade yapılamaz; klavyenin seviyesi kaldıracı belirler (+0 = 1x, +999 = 1000x).
- Etkilenen Endpointler:
  - POST `/processing-queue` → Keyboard gerekli, yoksa `403 KEYBOARD_REQUIRED`
- Slot Kuralları:
  - Slot 1: Sadece LFA items (`403 SLOT_1_LFA_ONLY`)
  - Slot 3: Keyboard equip noktası
- Detay: `docs/feature_keyboard_leverage.md`

---

- Validasyon: Controller girişinde `validator` ile Zod şemaları uygulanır; servis içinde de komut şemaları ile ikinci bariyer sağlanır.
- İzinler: Route seviyesinde `requirePermission(resource/ACTION, allowRoles)` kullanılır. `SUPER_ADMIN` her zaman geçer.
- Dahili Bağlam: `SecurityContext` (core/context) ile istek akışı boyunca kullanıcı, roller ve izinler tutulur.
- Yanıt Modeli: `ResponseModelBuilder` ile includes destekli, tutarlı single/list/page/cursor çıktıları.
- İş Kuralları: `rulesService` ile feature bağımsız kural kaydı ve çalıştırma. Örn. rotation çakışma kontrolü, offer fonlama kuralları.
- Loglama ve Hatalar: `logger` ile anlamlı loglar, `HttpError` ile tutarlı hata yanıtı.

---

## Başlarken (Yeni Feature)

1. `schema.ts` ile istek/komut şemalarını yazın.
2. `service.ts` içinde iş akışını ve DB erişimini uygulayın.
3. `controller.ts` içinde handler’ları yazın; builder ile modeli geri döndürün.
4. `routes.ts` içinde endpoint’leri, validator ve permission’ları tanımlayın.
5. Gerekirse kuralları `rules.ts` içinde kaydedin ve mapper/fetcher ekleyin.

Bu belge güncel feature’ların genel görünümünü verir. Ayrıntılı çekirdek mimari için `docs/core.md` dosyasına bakın.
