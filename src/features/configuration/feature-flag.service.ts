/**
 * FeatureFlag servisi — FAZ-0 dark-launch altyapısı.
 *
 * Master plan kuralı: her yeni özellik kendi `*_ENABLED` flag'iyle kapalı
 * doğar; review'dan geçmiş özelliği sonradan açmak App Store 2.3.1 ihlali
 * değildir. Rollout deterministik: hash(userId + key) % 100 < rolloutPercent
 * → aynı kullanıcı her zaman aynı sonucu görür (flap yok).
 *
 * Cache: Redis 60s (tüm flag seti tek anahtar) — flag okuma sıcak yolda
 * (her istemci açılışı) DB'ye inmez. Redis yoksa/patlarsa DB fallback.
 */

import { createHash } from 'crypto';
import prisma from '../../core/config/db';
import redisClient from '../../core/config/redis';
import logger from '../../core/config/logger';
import { HttpError } from '../../core/types/error';
import { ensurePermission } from '../../core/services/permission.service';

const CACHE_KEY = 'feature-flags:all';
const CACHE_TTL_SECONDS = 60;

export interface FlagRow {
  key: string;
  enabled: boolean;
  rolloutPercent: number;
  payload: unknown;
}

/** FAZ-1..5 flag'leri — migrate sonrası seed (hepsi kapalı doğar). */
export const PHASE_FLAG_SEED: ReadonlyArray<{ key: string; description: string }> = [
  // ── SK (2.0) ─────────────────────────────────────────────────────────────
  // `SK_` öneki 2.0'a ayrıldı ve `tests/sk/sk-bayrak-kapisi.test.ts` Y3 bu
  // önekli her bayrağın açıklamasında "kapalı doğar" demesini ŞART koşar.
  // ⚠ Ad UYDURULMADI: bugün gerçekten okunan tek bayrak budur (`/sk`
  //   yüzeyinin kapısı). Sonraki bayraklar kendi modülleriyle doğar.
  {
    key: 'SK_BOOTSTRAP_ENABLED',
    description:
      "Satoshi's Keyboard sunucu yüzeyi (/sk/bootstrap · /sk/time) — KAPALI DOĞAR. " +
      'Kapalıyken uçlar 404 döner: kapalı bir 2.0 yüzeyi dışarıdan VAR OLMAMALIDIR.',
  },
  // M1-C · S1 (2026-09-24): uyanışın iki kimlikli modülü. İkisi de
  // `SK_BOOTSTRAP_ENABLED` ŞEMSİYESİNİN ALTINDADIR (o kapalıysa bunlar
  // okunmaz bile) ve kullanıcı-bazlı değerlendirilir: testçi `allowUserIds`.
  {
    key: 'SK_WALLET_ENABLED',
    description:
      "SK cüzdan sheet'i (/sk/wallet · Apple/Google bağlama · Not now) — KAPALI DOĞAR. " +
      'Kapalıyken 404. h.34: ilk bağlanmada 10.000 sanal $ başlangıç paketi bir kez verilir.',
  },
  {
    key: 'SK_ONBOARDING_ENABLED',
    description:
      'SK uyanış ilerlemesi (/sk/onboarding · 13 beat · tamamlandı) — KAPALI DOĞAR. Kapalıyken 404.',
  },
  // M1-C · C5d (2026-09-26): uyanışın arcade turu. `SK_ONBOARDING_ENABLED`
  // şemsiyesinin ALTINDA, kendi bayrağıyla; kullanıcı-bazlı (`allowUserIds`).
  {
    key: 'SK_ARCADE_ENABLED',
    description:
      'SK Arcade (/sk/arcade/pools · round · entry · entries · results · board; takma ad kökü /sk/onboarding/arcade) — KAPALI DOĞAR. ' +
      'Kapalıyken 404. 22 havuz config\'ten (SIM listelenmez), havuz yalnız gerçek girişlerden; kilit/kapanış canlı tik, ölçülemezse VOID + iade; ' +
      'kazanan tarafta giriş yoksa ve beraberlikte stake iade, gold kalır (M3 D1).',
  },
  // M1-D (2026-09-27): CryptoTerminal — `/sk/terminal` uçları. Kullanıcı-bazlı
  // ⚠ Metinde eğik çizgi + yıldız YAZILMAZ: içerik nöbetlerinin yorum ayıklayıcısı
  // onu blok yorum başı sanar ve sonraki bayrakları yutar (S1-b.2'de ölçüldü).
  // (`allowUserIds`). Gözcü açık SK_1 pozisyonlarını bayraktan BAĞIMSIZ işler.
  {
    key: 'SK_TERMINAL_ENABLED',
    description:
      'SK CryptoTerminal (/sk/terminal: markets · quote · positions · trades · flow · board · lanes · signing-key) — KAPALI DOĞAR. ' +
      'Kapalıyken 404. Fiyat yalnız canlı (tik ≤ 5 sn), yoksa PRICE_OFFLINE; ücret 10 bps her dolumda.',
  },
  // S2-b' (2026-10-01): terminal ↔ kuşanılmış klavye. `SK_TERMINAL_ENABLED`in ALTINDA,
  // kullanıcı-bazlı. Kapalıyken terminal varsayılan yuvada (Standard +0, 1,0×) açar.
  // KARAR 127 (Blok 419): Sefer'in sıralama girdisi (Slot 2 + SIRALAMA çarpanı). Ödemeyi
  // artırır → kapalı doğar, açılış ölçümle (`scripts/sefer-siralama-gosterge.ts`).
  {
    key: 'SK_SEFER_SIRALAMA_ENABLED',
    description:
      "Sefer sıralama girdisi (en iyi kapanmış günlük lfaSira → Slot 2 + SIRALAMA ×1,10–×3,00) — KAPALI DOĞAR. " +
      'Kapalıyken enIyiSiralama null: tek yuva, SIRALAMA ×1,00 (bugünkü davranış).',
  },
  {
    key: 'SK_TERMINAL_KLAVYE_ENABLED',
    description:
      'SK terminal kaldıracı kuşanılmış klavyeden (leverageOf; batarya max(1, floor(kaldıraç)) gold; klavye başına tek açık) ' +
      've kuşanma uçları (/sk/keyboard/equipped · equip) — KAPALI DOĞAR. Kapalıyken 404 ve terminal Standard +0, 1,0×.',
  },
  // M3-B · S3-B (2026-09-28): efsane · konsey · oy · hall tek modül, tek
  // bayrak; `SK_BOOTSTRAP_ENABLED` şemsiyesinin ALTINDA, kullanıcı-bazlı.
  {
    key: 'SK_LEGEND_ENABLED',
    description:
      'SK efsane · konsey · oy · hall (/sk/legend · /sk/council · /sk/vote · /sk/hall) — KAPALI DOĞAR. ' +
      'Kapalıyken 404 ve üç cron boşa döner. Bekçi yoksa boş taht; PAL sahibi yoksa 21 boş koltuk; öneri yoksa boş hafta.',
  },
  // M3-S4-B (2026-09-28): events parimutuel. Şemsiyenin ALTINDA, kendi
  // bayrağıyla; kullanıcı-bazlı (`allowUserIds`). CH `EVENTS_ENABLED` ayrı kalır.
  {
    key: 'SK_EVENTS_ENABLED',
    description:
      'SK olay piyasaları (/sk/events · :id · :id/position · positions · results) — KAPALI DOĞAR. ' +
      'Kapalıyken 404 ve günlük piyasa kurulmaz. Yalnız crypto-line, havuz yalnız gerçek stake; fiyat ölçülemezse VOID + iade.',
  },
  // M3-C · sk-piyasa (2026-09-28): gerçek oyuncu token piyasası. Şemsiyenin
  // ALTINDA, kullanıcı-bazlı (`allowUserIds`). Kurgusal piyasa yapıcı yok.
  {
    key: 'SK_LAUNCH_ENABLED',
    description:
      'SK launchpad (/sk/launch · feed · :id · trade · claim-fees) — KAPALI DOĞAR. Kapalıyken 404. ' +
      'Gerçek oyuncu lansmanları, Studio bonding-curve matematiği sanal $ ile; kalabalık yok, boş feed dürüst boş.',
  },
  {
    key: 'SK_MANIP_ENABLED',
    description:
      'SK manipulation (/sk/manip · instruments · book · order · position · tape · whales · board) — KAPALI DOĞAR. ' +
      'Kapalıyken 404. Enstrüman = gerçek lansmanlar; defter yalnız gerçek limit emirleri; short yok (SHORT_NOT_AVAILABLE).',
  },
  // M3-A (2026-09-28, `M3-MIMARI-NOTU.md` §4.1 sk-kesim): günlük kesim +
  // kulvar board'ları. Şemsiyenin ALTINDA, kullanıcı-bazlı (`allowUserIds`).
  // Runner (`sk.cutoff.tick`) bayraktan BAĞIMSIZ koşar; bayrak okuma yüzeyidir.
  {
    key: 'SK_CUTOFF_ENABLED',
    description:
      'SK günlük kesim ve board\'lar (/sk/boards · /sk/boards/me · /sk/cutoff/next · history · :windowStart) — KAPALI DOĞAR. ' +
      'Kapalıyken 404. Kaynağı kurulmamış kulvar listelenmez; kesim penceresi bir kez öder, imzalı kayıt bırakır.',
  },
  // KASA (DERSLER KARAR 27 (a), 2026-09-29): coin rayının resmi giriş/çıkışı —
  // pazar yeri altında (`/marketplace/coins/vault`), kullanıcı-bazlı (`allowUserIds`).
  {
    key: 'SK_COIN_KASA_ENABLED',
    description:
      'SK COINS Kasa (Vault) takası (/marketplace/coins/vault: trade · history) — KAPALI DOĞAR. ' +
      'Kapalıyken 404. Sistem canlı Binance tikiyle alır/satar, emir defterine girmez; tik yoksa PRICE_OFFLINE; ücret 10 bps yok edilir.',
  },
  // KAYNAK İZİ (DERSLER KARAR 13, 2026-09-25): kimlik ÖNCESİ içerik ucu.
  // Şemsiyenin ALTINDA; oturum olmadığı için GLOBAL okunur.
  {
    key: 'SK_KAYNAK_IZI_ENABLED',
    description:
      'SK KAYNAK İZİ (/sk/kaynak-izi · /sk/kaynak-izi/:kod/canli) — KAPALI DOĞAR. ' +
      'Kapalıyken 404. Canlı ölçüm dış uca gider; ölçülemezse 503 OFFLINE, değer uydurulmaz.',
  },
  // M3-E (2026-09-28, dal `sk-m3-buyume`): davet + hediye. Şemsiyenin ALTINDA,
  // kullanıcı-bazlı (`allowUserIds`). M3-MIMARI-NOTU §4.1 · §9 D10.
  {
    key: 'SK_INVITES_ENABLED',
    description:
      'SK davet (/sk/invite · /sk/invite/accept) — KAPALI DOĞAR. Kapalıyken 404. ' +
      'Ödül 100/100 gold YALNIZ davetli gerçek ilk oyununu oynayınca; ödeme şartı yok.',
  },
  {
    key: 'SK_GIFTS_ENABLED',
    description:
      'SK hediye (/sk/gift · /sk/gift/claim · /sk/gifts) — KAPALI DOĞAR. Kapalıyken 404. ' +
      'Yalnız eşya, yalnız arkadaşa; 7 gün alınmazsa gönderene döner.',
  },
  // M3-S4-D (2026-09-28): perps akışı + şeffaflık. Şemsiyenin ALTINDA, kendi
  // bayraklarıyla; kullanıcı-bazlı (`allowUserIds`). Günlük defter cron'u
  // bayraktan BAĞIMSIZ yazar (defter ekran açılmadan da tutulur).
  {
    key: 'SK_FLOW_ENABLED',
    description:
      'SK perps akışı (/sk/flow · /sk/flow/totals · /sk/flow/liquidations) — KAPALI DOĞAR. ' +
      'Kapalıyken 404. Yalnız gerçek SK_1 pozisyonları, kimliksiz, boyut bandı; eşik EPMAMFDP (≥ 1.000 $).',
  },
  {
    key: 'SK_TRANSPARENCY_ENABLED',
    description:
      'SK şeffaflık (/sk/transparency · /sk/transparency/day/:day) — KAPALI DOĞAR. ' +
      'Kapalıyken 404. Oyun içi defterin günlük toplamları (EconomyMutation); buyback/rezerv/adres Faz 3, çizilmez.',
  },
  // M4 · S5-0 (2026-09-29, dal `sk-m4`): dört oyun, dört bayrak. Şemsiyenin
  // ALTINDA, kullanıcı-bazlı (`allowUserIds`). M4-MIMARI-NOTU §3.4.
  // `sk.config.ts` › `MODULE_FLAG` modülü bu bayraklara bağlar.
  {
    key: 'SK_LFK_ENABLED',
    description:
      'SK LFK (/sk/lfk: LASER koşusu · LSA odak seansı · eşyalar) — KAPALI DOĞAR. Kapalıyken 404. ' +
      'LASER skoru sunucu tohumundan yeniden oynanır (tutmazsa VOID, ödül yok); odak seansında yatırılan tutar 1.000 $.',
  },
  {
    key: 'SK_MERGE_FALL_ENABLED',
    description:
      'SK Merge Fall (/sk/merge-fall: start · finish) — KAPALI DOĞAR. Kapalıyken 404. ' +
      'Tahta tohum + hamlelerle sunucuda tam replay; düşüş hızı sunucunun canlı BTC oynaklığı, yoksa MARKET_OFFLINE.',
  },
  {
    key: 'SK_ARENA_ENABLED',
    description:
      'SK Arena (/sk/arena: kuyruk · düello · royale) — KAPALI DOĞAR. Kapalıyken 404. ' +
      'Yalnız gerçek hesaplar, bot yok; royale başlangıcında < 2 koltuk → iptal + iade.',
  },
  {
    key: 'SK_BTC_FALL_ENABLED',
    description:
      'SK BTC Fall v2 (/photon/mergefall/v2: start · finish) — KAPALI DOĞAR. Kapalıyken 404. ' +
      'Tohum sunucudan, olay defteri tutarlılık denetiminden geçer, skor sunucuda sayılır; eski 1.3 uçları aynen.',
  },
  // M2 (2026-09-28, `M2-MIMARI-NOTU.md` §3.6): yedi modül bayrağı TEK commit'te
  // doğar, hepsi `SK_BOOTSTRAP_ENABLED` şemsiyesinin ALTINDA ve kullanıcı-bazlı
  // (`allowUserIds`). Uçlarını kendi dilimleri bağlar (S2-b…e); bayrak önce doğar
  // ki kapalı yüzey ilk günden VAR OLMASIN.
  {
    key: 'SK_FORGE_ENABLED',
    description:
      'SK Quantum Reforge klavye motoru (/sk/forge: items · preview · strike · log · seeds · client-seed · kit) — KAPALI DOĞAR. ' +
      'Kapalıyken 404. Zar commit-reveal (SkSeed/SkRoll); başarısızlıkta eşya yanmaz.',
  },
  {
    key: 'SK_PACKS_ENABLED',
    description:
      'SK açık oranlı paketler (/sk/packs · open · sell-back · openings) — KAPALI DOĞAR. Kapalıyken 404. ' +
      'Yalnız oyun içi para (gold/H2O); geri alım yalnız son açılışta, süre içinde %85.',
  },
  {
    key: 'SK_TRIAL_ENABLED',
    description:
      'SK trial klavyeleri (30 dk · günde bir 5 dk replay · bitince EMBER) — KAPALI DOĞAR. Kapalıyken 404. Saat sunucunun.',
  },
  {
    key: 'SK_STREAK_ENABLED',
    description:
      'SK seri gold claim ve 7/30/100 taşları (/sk/streak) — KAPALI DOĞAR. Kapalıyken 404. ' +
      'Seri sayacı CH\'nin tek sayacıdır (UserMissionProgress.currentStreak); CH serisi bayraksız sürer.',
  },
  {
    key: 'SK_IAP_H2O_ENABLED',
    description:
      'SK H2O satın alma (TOPUP h2o_tier_1/2/3, centi H2O, köken PURCHASE) — KAPALI DOĞAR. Kapalıyken H2O ürünü satılmaz.',
  },
  {
    key: 'SK_ADS_ENABLED',
    description:
      'SK ödüllü reklam yerleşimi (sk_h2o_daily → H2O) — KAPALI DOĞAR. ADS_ENABLED de açık olmalı; kapalıyken yüzey çizilmez.',
  },
  {
    key: 'SK_GUIDE_ENABLED',
    description:
      'SK tek rehber (/sk/path: en çok 3 görünür adım + tutorials) — KAPALI DOĞAR. Kapalıyken 404.',
  },
  // M6 · S-web-4 (2026-09-28): web ikizi (`/fun` · `/ranked` · `/game`),
  // kimlik ÖNCESİ, GLOBAL okunur. Şemsiyenin ALTINDA. WEB misafiri de bu
  // bayrağa bağlıdır (guest.service: GUEST_ENABLED tek başına web'i açmaz).
  {
    key: 'SK_WEB_ENABLED',
    description:
      'SK web ikizi (/fun · /ranked · /game statik) ve WEB misafir girişi — KAPALI DOĞAR. ' +
      'Kapalıyken 404; açık ama build yoksa 503; hiçbir hâlde 401 değil.',
  },
  // M5 · S6-c (2026-10-01, `M5-MIMARI-NOTU.md` §3 · §8 D2): presenter. Şemsiyenin
  // ALTINDA, kullanıcı-bazlı (`allowUserIds`) VE ADMIN rolüyle birlikte okunur.
  {
    key: 'SK_PRESENTER_ENABLED',
    description:
      'SK presenter (/sk/sunum: durum · saat · zorla) — KAPALI DOĞAR. Kapalıyken ya da ADMIN rolü yokken 404. ' +
      'Saat ofseti ve sonuç zorlama yalnız üretim dışı sunucuda ve yalnız kum havuzu hesabıyla; presenter para yazmaz.',
  },
  // S6 · sk-ajan (2026-10-01): SK·AI izleme/koşul uyarıları + üç an bildirimi.
  // Şemsiyenin ALTINDA, kullanıcı-bazlı (`allowUserIds`); worker da kullanıcı
  // başına bu bayrağa bakar — kapalıyken mesaj yazmaz, push atmaz.
  {
    key: 'SK_AJAN_ENABLED',
    description:
      'SK·AI uyarıları (/sk/agent: watch · conditions · feed · notices · notify) — KAPALI DOĞAR. Kapalıyken 404, worker yazmaz. ' +
      'Koşul işlem AÇMAZ, yalnız önerir; push yalnız "three moments only" açıkken (kapalı doğar).',
  },
  // TRAIN · TS-0 (2026-10-02, dal `sk-train`, TRAIN-MIMARI-NOTU §3.1 · §9 D1):
  // dersler oyunda yaşanır. Şemsiyenin ALTINDA, kullanıcı-bazlı (`allowUserIds`).
  // `sk.config.ts` › `MODULE_FLAG.train` modülü bu bayrağa bağlar.
  {
    key: 'SK_TRAIN_ENABLED',
    description:
      'SK Train (/sk/train: dersler · sefer · tur · yollar · ilerleme) — KAPALI DOĞAR. Kapalıyken 404. ' +
      'Ders canlı veride oynanır, sonuç kapanmış gerçek mumdan; ders bakiyesi cüzdana dokunmaz; satın alınamaz.',
  },
  // Blok 517 A2 (2026-10-27, KARAR-NOTU-517 §1): Binance forceOrder dinleyicisi
  // (`sk-zorunlu-akis.worker.ts`). Kapalıyken işçi Binance'e bağlanmaz.
  {
    key: 'SK_LIQ_STREAM_ENABLED',
    description:
      'SK Train tasfiye akışı (Binance forceOrder BTC/ETH/SOL → Redis sk:liq, kapsam aralıklarıyla) — KAPALI DOĞAR. ' +
      'Kapalıyken soket açılmaz; toplamlar alt sınırdır, kopuş deliği kısmi sayılır.',
  },
  // S-P09-4 (2026-11-02, P09-EXPIRE-TASLAK d1 · P09-PLAN :422): yarım kalan P09 turu — 7. gün tek dönüş zili,
  // 14. gün SURESI_DOLDU. Yalnız yeni ham değeri (SURESI_DOLDU) tanıyan iOS build App Store'dayken açılır (d1 Z2 ·
  // P09 kapanış denetimi KUYRUK K2; TestFlight'ta olması yetmez — mağazadaki eski build değeri çözemez).
  {
    key: 'SK_TRAIN_SURE_TAVANI',
    description:
      'SK Train yarım tur süre tavanı (P09: son kilitten 7 gün tek dönüş zili, 14 gün SURESI_DOLDU, ödülsüz) — KAPALI DOĞAR. ' +
      'Kapalıyken worker tarama yapmaz, yeni durum değeri üretilmez.',
  },
  { key: 'OFFERS_ENABLED', description: 'FAZ-1 Onboarding & Caravan 2.0 offers rail' },
  { key: 'DAILY_ENABLED', description: 'FAZ-2 Daily return (login track + quests)' },
  { key: 'ADS_ENABLED', description: 'FAZ-2 Rewarded ads placements' },
  { key: 'SEASON_ENABLED', description: 'FAZ-3 Highway Pass season' },
  { key: 'EVENTS_ENABLED', description: 'FAZ-4 LiveOps events & tournaments' },
  { key: 'VIP_ENABLED', description: 'FAZ-5 VIP depth' },
  { key: 'ORDERS_ENABLED', description: 'Community — Doctrine Orders (belonging + weekly Convergence)' },
  { key: 'REFORGE_TRIAL_ENABLED', description: 'Reforge Trial — geçici yüksek-tier Keyboard/RefineMaster tadı (payload: tierLevel/usesTotal/windowHours)' },
  { key: 'TME_ENABLED', description: 'TRUE MIND (TME) — plan/borç/mind league; hiçbir para birimi vermez' },
  {
    key: 'TME_STAND_ENABLED',
    description:
      'THE STANDING — duruş defteri (ardışık sonuçsuz denemeler). ÇİFT KARANLIK: ' +
      'TME_ENABLED açık olsa bile bu kapalıysa hiçbir TmeStandAttempt satırı doğmaz. ' +
      'Ayrı bayrak, çünkü defter tutmaya başlamak geri alınamaz bir olgudur.',
  },
  // Bot oyuncular. Bu bayrak KULLANICI-BAZLI değil GLOBAL okunur
  // (`bot.runner.botsEnabled`) — döngünün sahibi bir kullanıcı değil sistemdir.
  // MİSAFİR S3 — kayıtsız giriş; kapalı doğar (kapılar S2'de zaten canlı).
  { key: 'GUEST_ENABLED', description: 'Misafir girişi — anonim oturum + sunucu kod adı; para/ödül S2 kapılarıyla kilitli' },
  // MİSAFİR S4 — isim töreni; kapalı doğar. Kill-switch sırası: önce GUEST, sonra bu.
  { key: 'IDENTITY_CLAIM_ENABLED', description: 'İsim töreni — ilk isim kazanılmış+bedava (Omegatsu/manuel kapanış tanığı), sonrakiler Gold bedelli' },
  { key: 'BOTS_ENABLED', description: 'Bot oyuncular — dünyayı canlı gösterir; ödül dağıtımlarında elenir' },
  // 🔴 FIGHTARENA_ENABLED bu listede YOKTU ve sonucu ölçüldü (2026-08-27):
  // tam, test edilmiş, iOS'u bağlı bir dikey dilim — `FeatureFlag` satırı hiç
  // doğmadığı için EVRENSEL OLARAK karanlık. Satırın yokluğu bir KARAR değil
  // bir UNUTMAYDI (özellik bu liste yazıldıktan sonra eklendi). Satır `false`
  // doğuyor ⇒ davranış DEĞİŞMEZ, yalnız bayrak GÖRÜNÜR olur ve açılışı
  // sıradan bir işlem hâline gelir.
  { key: 'FIGHTARENA_ENABLED', description: 'Faz A DŌJŌ — tek kişilik ritim/timing oyunu (kata merdiveni)' },
  // Clash (M4) — rekabetçi kart maçı. Bu deponun kuralı: açılmamış sistem
  // yüzey olamaz. Kapalı doğar; uçlar mount olsa da bayraksız kullanılamaz.
  { key: 'CLASH_ENABLED', description: 'Clash — rekabetçi kart maçı (6 tur · 3 alan · bahis sıralama puanı)' },
  // 🔴 PHOTON — VE BU SATIR BİR EŞLEŞTİRME KUSURUNU ÇÖZÜYOR (2026-08-27).
  //
  // `/photon` (mini-oyunlar: minerift · fightarena · mergefall) ile
  // `/offers` + `/trades` + `/v3/exchange` (P2P, GERÇEK-KRİPTO `ONCHAIN_IN`)
  // TEK anahtara bağlıydı: `LFA_ONLY_LAUNCH`. Yani Reader mini-oyunları
  // açmak istese **gerçek-kripto yolunu da açmak zorundaydı** — iki tamamen
  // farklı risk, tek düğme. `LFA_ONLY_LAUNCH`ın kendi yorumu o düğmenin
  // varlık sebebini P2P ban riski diye yazıyor; mini-oyun o riskin parçası
  // DEĞİL. Ayırmak gevşetme değil DARALTMADIR.
  //
  // ⚠ DAVRANIŞ DEĞİŞMİYOR: bayrak `false` doğar, uçlar 404 döner — bugünkü
  // hâlin aynısı. Değişen tek şey, açılışın artık P2P'yi beraberinde
  // GETİRMEMESİ ve istemcinin geliştirme sırasında bayrağı açabilmesi
  // (Clash'in inşa edilme yolu birebir buydu).
  { key: 'PHOTON_ENABLED', description: 'Photon mini-oyunlar (MineRift rift · DŌJŌ · MergeFall) — P2P/ONCHAIN yolundan AYRI kapı' },
  // 🔴 QUESTS_ENABLED BU LİSTEDE YOKTU — ve TERS YÖNDEN bulundu (2026-08-27).
  //
  // FIGHTARENA aynı kusurun düz yönüydü: seed'de var, prod'da yok. Bu onun
  // AYNASI: **prod'da CANLI** (`enabled:true`, questler görünüyor) ama seed
  // listesinde yok ⇒ yeni bir ortam kurulsa quest sistemi KARANLIK doğar ve
  // kimse sebebini bulamaz.
  //
  // ⚠ Ve kendi türetme yöntemim onu KAÇIRDI: `'QUESTS_ENABLED'` tırnaklı
  // dizesini arayan bir tarama `flags.QUESTS_ENABLED?.enabled` property
  // erişimini görmez ([[feedback_yokluk_iddiasi]] — "YOK" demek KAPSAM +
  // YÖNTEM kanıtı ister). Nöbet iki biçimi de tarar.
  { key: 'QUESTS_ENABLED', description: 'FAZ-2 Quest board — günlük/haftalık görevler' },
  // THE ROAD (F04 §5.6, 2026-09-10) — streak merdiveni; İŞARET + KAYIT, HİÇBİR para
  // birimi vermez. Çifte karanlık: bu bayrak + `StreakMilestoneDef.active` (false doğar).
  { key: 'STREAK_MILESTONES_ENABLED', description: 'THE ROAD — streak merdiveni; işaret+kayıt, HİÇBİR para birimi vermez' },
  // KARAR 128 (Blok 421): Sefer kalibrasyonu (P1X sink + LFA zincir sayacı → taban oran + Slot 3).
  // Ödemeyi hem azaltır (sink) hem artırır (oran) → kapalı doğar, açılış göstergeyle.
  {
    key: 'SK_SEFER_KALIBRASYON_ENABLED',
    description:
      'Sefer kalibrasyonu (POST /sefer/kalibrasyon; sayaç ALL_TIME LFA playCount) — KAPALI DOĞAR. ' +
      'Kapalıyken basamak 0, taban 250.000 P1X/sa, Slot 3 kapalı, uç 404 (bugünkü davranış).',
  },
];

async function loadAllFlags(): Promise<FlagRow[]> {
  // Redis cache dene — hatada sessizce DB'ye düş (cache asla hard-dependency değil).
  try {
    const cached = await redisClient.get(CACHE_KEY);
    if (cached) return JSON.parse(cached) as FlagRow[];
  } catch (err) {
    logger.warn('featureFlag.cache.read_failed', { err: String(err) });
  }

  const rows = await prisma.featureFlag.findMany({
    select: { key: true, enabled: true, rolloutPercent: true, payload: true },
  });

  try {
    await redisClient.set(CACHE_KEY, JSON.stringify(rows), { EX: CACHE_TTL_SECONDS });
  } catch (err) {
    logger.warn('featureFlag.cache.write_failed', { err: String(err) });
  }
  return rows;
}

async function invalidateCache(): Promise<void> {
  try {
    await redisClient.del(CACHE_KEY);
  } catch (err) {
    logger.warn('featureFlag.cache.invalidate_failed', { err: String(err) });
  }
}

/** Deterministik yüzde-dilim: hash(userId+key) % 100. */
export function rolloutBucket(userId: string, key: string): number {
  const digest = createHash('sha256').update(`${userId}:${key}`).digest();
  return digest.readUInt32BE(0) % 100;
}

/**
 * payload.allowUserIds — dark-launch canlı-test allowlist'i: flag DÜNYA
 * için kapalıyken (enabled:false) listedeki hesaplar feature'ı görür.
 * Rollout yüzdesinden bağımsız, deterministik, kişiye-özel.
 */
function isAllowlisted(userId: string, payload: unknown): boolean {
  if (typeof payload !== 'object' || payload === null) return false;
  const ids = (payload as { allowUserIds?: unknown }).allowUserIds;
  return Array.isArray(ids) && ids.includes(userId);
}

/**
 * allowUserIds SUNUCU SIRRIDIR — istemciye giden payload'dan çıkarılır
 * (denetim bulgusu: /config/flags cevabında Firebase UID listesi sızıyordu).
 */
function sanitizePayload(payload: unknown): unknown {
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) return payload;
  const { allowUserIds: _allowUserIds, ...rest } = payload as Record<string, unknown>;
  return Object.keys(rest).length > 0 ? rest : undefined;
}

/** Kullanıcı için evaluate edilmiş flag seti (istemcinin tek okuma ucu). */
export async function evaluateFlagsForUser(
  userId: string,
): Promise<Record<string, { enabled: boolean; payload?: unknown }>> {
  const rows = await loadAllFlags();
  const out: Record<string, { enabled: boolean; payload?: unknown }> = {};
  for (const row of rows) {
    const on =
      (row.enabled &&
        (row.rolloutPercent >= 100 || rolloutBucket(userId, row.key) < row.rolloutPercent)) ||
      isAllowlisted(userId, row.payload);
    out[row.key] = { enabled: on, payload: on ? sanitizePayload(row.payload) : undefined };
  }
  return out;
}

// ── Admin CRUD ──────────────────────────────────────────────────────────────

export async function upsertFlag(cmd: {
  key: string;
  enabled?: boolean;
  rolloutPercent?: number;
  payload?: unknown;
  description?: string;
}) {
  ensurePermission('featureFlag/WRITE', { allowRoles: ['ADMIN'] });
  if (
    cmd.rolloutPercent !== undefined &&
    (cmd.rolloutPercent < 0 || cmd.rolloutPercent > 100)
  ) {
    throw new HttpError(400, 'rolloutPercent must be within 0-100');
  }
  const flag = await prisma.featureFlag.upsert({
    where: { key: cmd.key },
    update: {
      enabled: cmd.enabled,
      rolloutPercent: cmd.rolloutPercent,
      payload: cmd.payload as never,
      description: cmd.description,
    },
    create: {
      key: cmd.key,
      enabled: cmd.enabled ?? false,
      rolloutPercent: cmd.rolloutPercent ?? 100,
      payload: cmd.payload as never,
      description: cmd.description,
    },
  });
  await invalidateCache();
  logger.info('featureFlag.upserted', {
    key: flag.key,
    enabled: flag.enabled,
    rolloutPercent: flag.rolloutPercent,
  });
  return flag;
}

export async function listFlags() {
  ensurePermission('featureFlag/READ', { allowRoles: ['ADMIN'] });
  return prisma.featureFlag.findMany({ orderBy: { key: 'asc' } });
}

/** Idempotent faz-flag seed'i — her açılışta `acilistaBayraklariTohumla` çağırır; elle: `scripts/seed-faz0-flags.ts`. */
export async function seedPhaseFlags(): Promise<number> {
  let created = 0;
  for (const seed of PHASE_FLAG_SEED) {
    const existing = await prisma.featureFlag.findUnique({ where: { key: seed.key } });
    if (existing) continue;
    await prisma.featureFlag.create({
      data: { key: seed.key, enabled: false, rolloutPercent: 100, description: seed.description },
    });
    created++;
  }
  if (created > 0) await invalidateCache();
  return created;
}

/**
 * AÇILIŞ TETİĞİ — `seedPhaseFlags` her sunucu açılışında bir kez (2026-09-28).
 *
 * ÖLÇÜLEN (DENETIM-M1D-E2E-2026-09-28 §B4): tohumun tek çağıranı elle koşan
 * `scripts/seed-faz0-flags.ts` idi; yeni bir DB'de (kopya, test, üretim ilk
 * kurulum) `SK_TERMINAL_ENABLED` satırı hiç doğmadı ve kapıyı açmak için
 * önce "satır neden yok" sorusu çözülmek zorunda kaldı. Fonksiyon vardı,
 * onu çağıran tetik yoktu (KARAR: AI Automation L290 — `DURUM.md` 09-28 B4).
 *
 * DAVRANIŞ DEĞİŞMEZ: yalnız EKSİK satırı `enabled: false` yaratır; var olan
 * satıra (açık ya da kapalı, `payload.allowUserIds` dâhil) DOKUNMAZ. Satırın
 * yokluğu her okuyucuda zaten "kapalı" (evaluateFlagsForUser anahtarı hiç
 * üretmez; doğrudan okuyanlar `?.enabled === true`).
 * ASLA FIRLATMAZ: DB yoksa açılış durmaz, tek `error` log'u düşer (sessiz değil).
 */
export async function acilistaBayraklariTohumla(): Promise<number | null> {
  try {
    const created = await seedPhaseFlags();
    logger.info('featureFlag.seed.boot', { created, total: PHASE_FLAG_SEED.length });
    return created;
  } catch (err) {
    logger.error('featureFlag.seed.boot_failed', { err: String((err as Error)?.message ?? err) });
    return null;
  }
}
