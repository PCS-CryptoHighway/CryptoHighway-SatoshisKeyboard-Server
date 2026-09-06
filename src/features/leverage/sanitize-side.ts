/**
 * SIDE SEMANTICS — TEK GERÇEK KAYNAK (canonical side dictionary).
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * MATEMATİK (değişmez, `src/utils/p1xelScore.ts:5-16` — paranın hesaplandığı
 * tek yer):
 *
 *   ATTACK    → pnl = (deploymentIndex − currentPrice) × size ⇒ fiyat DÜŞERSE
 *               kazanır ⇒ bu bir **SHORT**'tur.
 *   REINFORCE → pnl = (currentPrice − deploymentIndex) × size ⇒ fiyat YÜKSELİRSE
 *               kazanır ⇒ bu bir **LONG**'dur.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * TASARIM — ADDITIVE, KIRIK PENCERE YOK
 *
 * Telde `side` alanı 2026-04-27'den beri MATEMATİĞİN TERSİ kelimeyi taşıyor
 * (ATTACK → "LONG"). Bu kelimeyi tek bir deploy'da düzeltmek imkânsız: girdi
 * kabulü istemciden ÖNCE, çıktı kelimesi istemciden SONRA inmek zorunda —
 * ikisi zıt sıralarda gider. Tek pakette ikisi birden iki kırık pencere
 * üretir (eski iOS + yeni backend ⇒ uPNL işareti ters + close-all ters kovayı
 * kapatır; yeni iOS + eski backend ⇒ close-all 400 ve App Review tam bu
 * kombinasyonu çalıştırır).
 *
 * Bu yüzden:
 *
 *   1. `side` alanı KALICI OLARAK BUGÜNKÜ HÂLİNDE DONDURULDU
 *      (ATTACK → "LONG", REINFORCE → "SHORT"). Hiçbir eski istemci kırılmaz,
 *      hiçbir işaret dönmez, close-all bugünkü sözlüğü kabul etmeye devam eder.
 *      `DB_TO_LEGACY_SIDE` tablosu DEĞİŞTİRİLEMEZ.
 *
 *   2. Doğru semantik YENİ bir alanla taşınır: `direction`
 *      (REINFORCE → "LONG", ATTACK → "SHORT"). Yalnız yeni istemci okur; eski
 *      istemci bilmediği JSON alanını yok sayar (Swift `Decodable` yalnız
 *      bildirilen CodingKey'leri okur, fazlalık anahtarları görmezden gelir).
 *
 *   3. Girdi tarafı HER İKİ dağarcığı kabul eder — bkz. `normalizeInboundSide`.
 *
 * Bu ayrımın maliyeti: aynı dosyada BİRBİRİNİN TERSİ iki tablo yaşıyor.
 * Karıştırılmasın diye her fonksiyonun adı hangi sınıra ait olduğunu söyler:
 *
 *   • `wireSide` / `withSideFields`   → HTTP + WS ÇIKIŞI (legacy `side` donuk)
 *   • `normalizeInboundSide`          → HTTP İSTEK GÖVDESİ (doğru semantik)
 *   • `dbSideFromPubSub`              → REDIS PAYLOAD'INI GERİ ÇÖZ (legacy ters)
 */
import { DeploymentSide } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';

/* ══════════════════════════════════════════════════════════════════════════ *
 * SÖZLÜK TABLOLARI
 * ══════════════════════════════════════════════════════════════════════════ */

/**
 * ÇIKTI — telde `side`. **DONUK.** Matematiğin tersi olduğu bilinerek
 * dondurulmuştur: bugün sahada çalışan her istemci bu kelimeyi bu anlamda
 * okuyor. Değiştirmek = tüm eski kurulumlarda uPNL işaretini ters çevirmek.
 * Doğru semantik için `DB_TO_DIRECTION` kullanılır.
 */
export const DB_TO_LEGACY_SIDE = { ATTACK: 'LONG', REINFORCE: 'SHORT' } as const;

/** `DB_TO_LEGACY_SIDE` tam tersi — Redis payload'ını DB enum'una geri çözmek için. */
export const LEGACY_SIDE_TO_DB = { LONG: 'ATTACK', SHORT: 'REINFORCE' } as const;

/**
 * ÇIKTI — telde `direction` (YENİ, additive). Matematiğin doğrudan türevi:
 * formül değişmeden bu tablo değişemez.
 */
export const DB_TO_DIRECTION = { ATTACK: 'SHORT', REINFORCE: 'LONG' } as const;

/** GİRDİ — `direction` dağarcığı → DB enum. `DB_TO_DIRECTION` tam tersi. */
export const DIRECTION_TO_DB = { SHORT: 'ATTACK', LONG: 'REINFORCE' } as const;

export type TradeDirection = 'LONG' | 'SHORT';

/* ══════════════════════════════════════════════════════════════════════════ *
 * ÇIKIŞ SINIRI
 * ══════════════════════════════════════════════════════════════════════════ */

/**
 * DB enum → telde `side` (LEGACY, DONUK). Bilinmeyen değer aynen döner.
 *
 * DİKKAT: dönen kelime matematiğin TERSİDİR (ATTACK → "LONG"). Bu kasıtlıdır;
 * bkz. dosya başlığı. Yeni kod `directionOf` okumalıdır.
 */
export const wireSide = (side: unknown): unknown => {
  if (side === DeploymentSide.ATTACK) return DB_TO_LEGACY_SIDE.ATTACK;
  if (side === DeploymentSide.REINFORCE) return DB_TO_LEGACY_SIDE.REINFORCE;
  return side;
};

/** DB enum → telde `direction` (DOĞRU semantik). Bilinmeyen değer → undefined. */
export const directionOf = (side: unknown): TradeDirection | undefined => {
  if (side === DeploymentSide.ATTACK) return DB_TO_DIRECTION.ATTACK;
  if (side === DeploymentSide.REINFORCE) return DB_TO_DIRECTION.REINFORCE;
  return undefined;
};

/**
 * TEK çıkış sınırı şekillendiricisi. Her HTTP/WS boundary bunu çağırır:
 *   • `side`      → legacy kelime (DONUK — bugünkü istemci bunu okuyor)
 *   • `direction` → doğru kelime (ADDITIVE — yalnız yeni istemci okur)
 *
 * Kaynak nesne mutasyona uğramaz. `side` çözülemezse `direction` hiç eklenmez
 * (alanı olmayan payload'a uydurma alan basılmaz).
 */
export const withSideFields = <T extends Record<string, unknown>>(obj: T) => {
  const result = { ...obj } as Record<string, unknown>;
  result.side = wireSide(result.side);
  const direction = directionOf(obj.side);
  if (direction) result.direction = direction;
  return result;
};

/**
 * WS/Redis publish-boundary helper. HTTP yanıtları daha ağır
 * `sanitizeDeployment`/`sanitizeMission` kullanır (alan adlarını da çevirir);
 * WS/Redis olayları HAM alan şeklinde tüketildiği için burada yalnız `side`
 * çevrilir + `direction` eklenir — WS payload sözleşmesi geriye dönük aynıdır.
 */
export const remapSideForClient = <T extends Record<string, unknown>>(obj: T) =>
  withSideFields(obj);

/**
 * Bildirim/copy için Title-case kelime — **DOĞRU YÖNDEN** türer (20.16, 2026-09-06).
 *
 * ═══ BURADA BİR MÜHÜR AÇILDI, GEREKÇESİYLE ═══════════════════════════════
 * Bu satırın yerinde `legacyWireSideTitle` duruyordu (ATTACK → "Long") ve
 * gerekçesi şuydu: *"bildirim metni, sahadaki uygulamanın pozisyon kartında
 * gösterdiği kelimeyle tutarlı olmak zorunda."* O gerekçe DOĞRUYDU — ama
 * ön koşulu 2026-04-28'de değişti ve mühür bunu görmedi.
 *
 * ÖLÇÜM (iOS `Components/Common/SideFormatter.swift`, `055ce1d2` 2026-04-28):
 * sahadaki uygulama artık kartı `direction` alanından yazıyor; `direction`
 * yoksa da donuk `side`ı ÇÖZÜYOR — ve o çözümde `"LONG"` **SHORT** demektir
 * (`legacySideIsShort`: "ATTACK" ve "LONG" → short). Yani bir ATTACK emrinde
 * kart "Short" yazıyor, bildirim "Long" yazıyordu: **aynı emir için ZIT
 * kelime.** Mührün korumak istediği tutarlılığı, mührün kendisi bozuyordu.
 *
 * Kelime artık `directionOf` üzerinden gelir — yani matematiğin (p1xelScore)
 * doğrudan türevi. İKİNCİ BİR EŞLEME TABLOSU YAZILMADI; `DB_TO_DIRECTION`
 * değişmeden bu fonksiyonun çıktısı değişemez.
 *
 * ⚠ `side` TEL ALANI DONUK KALIR (`wireSide`) — açılan mühür yalnız COPY'dir.
 * Tel alanını değiştirmek sahadaki her kurulumda uPNL işaretini ters çevirirdi;
 * o yasak yerinde duruyor.
 *
 * Çözülemeyen değer → `undefined`. Uydurma kelime basılmaz; çağıran bunu
 * loglar (bkz. `deployment.worker` / `deployment.service`).
 */
export const directionTitle = (side: unknown): 'Long' | 'Short' | undefined => {
  const d = directionOf(side);
  if (d === 'SHORT') return 'Short';
  if (d === 'LONG') return 'Long';
  return undefined;
};

/* ══════════════════════════════════════════════════════════════════════════ *
 * GİRİŞ SINIRI (HTTP istek gövdesi / query)
 * ══════════════════════════════════════════════════════════════════════════ */

/**
 * Inbound normalize — HER İKİ DAĞARCIK KABUL EDİLİR:
 *
 *   • `direction` dağarcığı (DOĞRU semantik):
 *       'LONG'  → REINFORCE (= current − entry, yükselişten kazanır)
 *       'SHORT' → ATTACK    (= entry − current, düşüşten kazanır)
 *   • Ham DB enum'u (bugün sahadaki iOS, admin script, mission servisi):
 *       'ATTACK' → ATTACK, 'REINFORCE' → REINFORCE — **passthrough**.
 *
 * NEDEN BU TEK BAŞINA GÜVENLİ:
 *   Bugün yayında olan iOS `side` olarak YALNIZ ham enum gönderiyor
 *   (`Market.swift` createShort/createLong + close-all butonları +
 *   `LongShortSheet` → hepsi "ATTACK"/"REINFORCE"). Ham enum passthrough
 *   olduğu için o istemcinin davranışı BİT-BİREBİR aynı kalır. 'LONG'/'SHORT'
 *   kelimeleri bugün hiçbir istemci tarafından gönderilmiyor: close-all şeması
 *   bugüne kadar çıplak `z.nativeEnum` idi (o kelimelere 400 dönüyordu),
 *   create-order gövdesi ise `.strict()`. Yani bu yol yalnız GELECEK istemci
 *   için açılıyor.
 *
 *   Ham enum'un anlamı sabittir (ATTACK = short matematiği), dolayısıyla
 *   passthrough hiçbir belirsizlik taşımaz. Yeni istemci de bilerek ham enum
 *   gönderir: aynı gövde HEM eski HEM yeni backend'de aynı satırı üretir.
 *
 * Bilinmeyen değer olduğu gibi geçer → zod `nativeEnum` düzgün 400 üretir.
 */
export const normalizeInboundSide = (v: unknown): unknown => {
  if (typeof v !== 'string') return v;
  const up = v.toUpperCase();
  if (up === 'LONG') return DIRECTION_TO_DB.LONG;
  if (up === 'SHORT') return DIRECTION_TO_DB.SHORT;
  if (up === DeploymentSide.ATTACK || up === DeploymentSide.REINFORCE) return up;
  return v;
};

/* ══════════════════════════════════════════════════════════════════════════ *
 * İÇ SINIR — REDIS PAYLOAD'INI GERİ ÇÖZME
 * ══════════════════════════════════════════════════════════════════════════ */

/**
 * `wireSide`'ın TERSİ. Redis'e basılan payload'lar istemci sözlüğüne çevrilmiş
 * hâlde yayınlanır (`remapSideForClient`), ama `activeMissions:change` kanalını
 * yalnız iOS değil BACKEND WORKER'LARI da dinliyor. O worker'lar payload'ı
 * `calculatePnL`'e verirken DB enum'una ihtiyaç duyar.
 *
 * **DİKKAT — `normalizeInboundSide` ile TERSİDİR ve bu doğrudur:**
 * istek gövdesindeki "LONG" kullanıcının niyetidir (⇒ REINFORCE);
 * Redis payload'ındaki "LONG" ise `wireSide(ATTACK)` çıktısıdır (⇒ ATTACK).
 * Aynı kelime iki farklı sınırda iki farklı şey demek — dondurulmuş legacy
 * tablonun bedeli budur.
 */
export const dbSideFromPubSub = (v: unknown): DeploymentSide | undefined => {
  if (typeof v !== 'string') return undefined;
  const up = v.toUpperCase();
  if (up === DeploymentSide.ATTACK || up === DeploymentSide.REINFORCE) {
    return up as DeploymentSide;
  }
  if (up === 'LONG') return LEGACY_SIDE_TO_DB.LONG as DeploymentSide;
  if (up === 'SHORT') return LEGACY_SIDE_TO_DB.SHORT as DeploymentSide;
  return undefined;
};

const toDecimal = (v: unknown): Decimal | undefined => {
  if (v == null) return undefined;
  if (v instanceof Decimal) return v;
  try {
    return new Decimal(v as string | number);
  } catch {
    return undefined;
  }
};

/**
 * Redis'ten gelen HAM JSON pozisyonunu DB-eşdeğeri bir nesneye çevirir.
 *
 * İki canlı hatayı BİRLİKTE kapatır (ayrı ayrı kapatmak TEHLİKELİ):
 *
 *  1. **Decimal kaybı** — JSON.parse sonrası `deploymentIndex`/`baseEnergy`
 *     string'tir; `calculatePnL` içindeki `baseEnergy.times(...)` çağrısı
 *     `TypeError: raw.baseEnergy.times is not a function` fırlatır. Bu throw
 *     `activeMission.worker`'da yutuluyor (pnl = 0), `liquidation.watcher`'da
 *     `continue`'ya düşüyordu ⇒ pub/sub yolundan gelen pozisyonların PnL'i hiç
 *     hesaplanmıyor, likidasyonu hiç kontrol edilmiyordu.
 *
 *  2. **Sözlük tersliği** — payload'daki `side` istemci kelimesidir
 *     ("LONG"/"SHORT"). `calculatePnL` `side === 'ATTACK'` diye bakar; hiçbir
 *     zaman tutmaz ⇒ HER pozisyon REINFORCE (long) matematiğiyle hesaplanır.
 *     Yalnız (1)'i düzeltmek "PnL yok" hatasını "PnL TERS" hatasına çevirirdi —
 *     likidasyon dahil. Bu yüzden ikisi tek fonksiyonda kapatılır.
 *
 * DB'den `findMany` ile okunan satırlar bu yoldan geçmez (zaten doğrudur).
 */
export const hydratePubSubMission = <T extends Record<string, unknown>>(payload: T) => {
  const out = { ...payload } as Record<string, unknown>;

  if (out.symbol != null) out.symbol = String(out.symbol).toUpperCase();

  const side = dbSideFromPubSub(out.side);
  if (side) out.side = side;

  // `takeProfit`/`stopLoss`/`settledP1x` ZORUNLU olarak bu listededir: pub/sub
  // payload'ı JSON'dur, alanlar STRING iner ve `decideTpSl` içindeki `.gte()`
  // `TypeError` fırlatır — bu dosyanın kapattığı hata sınıfının aynısı. Satır
  // atlanırsa TP/SL, worker yeniden başlayana kadar SESSİZCE ÖLÜ kalır.
  for (const field of [
    'deploymentIndex',
    'baseEnergy',
    'energyP1x',
    'craftedP1x',
    'takeProfit',
    'stopLoss',
    'settledP1x',
  ] as const) {
    if (out[field] == null) continue;
    const dec = toDecimal(out[field]);
    if (dec) out[field] = dec;
  }

  return out;
};

/**
 * `orders:change` kanalından gelen HAM emir payload'ını DB-eşdeğeri hâle
 * getirir. `hydratePubSubMission`'ın emir (Deployment) karşılığı; ondan DAR
 * tutuldu çünkü emirlerin sayısal alanları worker'da zaten string olarak
 * tüketiliyor (`new Decimal(ord.price)`, `ord.baseEnergy.toString()`).
 *
 * KAPATTIĞI CANLI HATA — DELİK 1'in ikinci yarısı:
 *   `deployment.service` ve `deployment.worker` emirleri Redis'e
 *   `withSideFields`'ten geçirerek yayınlar ⇒ payload'daki `side` DONMUŞ
 *   TEL KELİMESİDİR ("LONG"/"SHORT"), DB enum'u değil. `deployment.worker`
 *   bu payload'ı doğrudan `pendingBySymbol`'e koyuyordu, sonra:
 *     • dolum kuralı `side === 'ATTACK'` diye bakıyor ⇒ HİÇ tutmuyor ⇒ taze
 *       açılan HER limit emri "REINFORCE" dalıyla değerlendiriliyor:
 *       eski istemcinin Long limiti (ATTACK, piyasanın altında) `mid ≥ limit`
 *       ile ANINDA doluyordu;
 *     • dolduğunda `createActiveMissionWithEvent({ side: ord.side })` çağrısına
 *       "LONG" gidiyor ⇒ `z.nativeEnum(DeploymentSide)` reddediyor ⇒ emir
 *       FILLED yazılıp pozisyon açılmıyordu;
 *     • `legacyWireSideTitle(ord.side)` bildirimi de yanlış kelimeyle üretiyordu.
 *   Worker yeniden başlayınca aynı emir DB'den DOĞRU enum'la yükleniyordu —
 *   yani aynı emir, worker'ın ne zaman restart ettiğine göre iki farklı
 *   davranış gösteriyordu. ALTIN DAVRANIŞ, DB'den yüklenen hâldir; bu
 *   fonksiyon pub/sub yolunu ona eşitler.
 *
 * `sideSemantics` işareti payload'da olduğu gibi taşınır (shallow copy) —
 * taze emirlerin sözlüğü worker restart'ı beklemeden doğru okunur.
 */
export const hydratePubSubOrder = <T extends Record<string, unknown>>(payload: T) => {
  const out = { ...payload } as Record<string, unknown>;
  if (out.symbol != null) out.symbol = String(out.symbol).toUpperCase();
  const side = dbSideFromPubSub(out.side);
  if (side) out.side = side;
  return out;
};

/* ══════════════════════════════════════════════════════════════════════════ *
 * LIMIT DOLUM YÖNÜ
 * ══════════════════════════════════════════════════════════════════════════ */

/**
 * Bir LIMIT emrinin hangi SÖZLÜKLE oluşturulduğu.
 *
 * Neden gerekli: dolum yönü emrin DB enum'una değil, o emri açan istemcinin
 * niyetine bağlı.
 *   • V1 istemcisi (bugün sahada): "Long" butonu → ATTACK yazar, limitini
 *     piyasanın ALTINA koyar ⇒ kural `mid ≤ limit`.
 *   • V2 istemcisi (düzeltilmiş): "Long" butonu → REINFORCE yazar, limitini
 *     yine piyasanın ALTINA koyar ⇒ kural `mid ≤ limit`.
 * Yani enum ↔ niyet eşlemesi değişiyor, kural değil. Aynı enum iki istemcide
 * zıt yön demek.
 *
 * **Kapı `createdAt`'e BAĞLANAMAZ:** eski istemci kesim anından sonra da emir
 * açmaya devam eder (kullanıcılar aynı gün güncellemez). Zaman kapısı o
 * emirleri v2 sayar ve limitlerini ters yönde doldurur — denetimin "kapı
 * yanlış değişkene bağlı" dediği hata tam budur. İşaret EMRİN KENDİSİNDE
 * kalıcı olmak zorunda.
 */
export type SideDictionary = 'V1' | 'V2';

/**
 * Emri açan istemcinin sözlüğünü İSTEK BAŞLIĞINDAN okur.
 *
 * `X-Side-Semantics: 2`  → 'V2'
 * başlık yok / başka değer → undefined  (⇒ kolon NULL ⇒ `orderDictionary` 'V1')
 *
 * NEDEN BAŞLIK, GÖVDE ALANI DEĞİL:
 *   create-order gövde şeması `.strict()`. Yeni bir GÖVDE alanı ESKİ backend'de
 *   400 üretir ⇒ "yeni iOS + eski backend" (App Review'ın çalıştırdığı
 *   kombinasyon) kırılırdı. Bilinmeyen bir BAŞLIK her iki backend sürümünde de
 *   sessizce yok sayılır — kabul kriteri (3).
 *
 * NEDEN "2" ve tolerant parse: değer tek bir sürüm numarasıdır; boşluk/case
 * gürültüsü sessizce temizlenir, tanınmayan her şey V1'e (bugünkü davranışa)
 * düşer. Belirsizlik her zaman GÜVENLİ tarafa yuvarlanır.
 */
export const SIDE_SEMANTICS_HEADER = 'x-side-semantics';

export const sideSemanticsFromHeader = (value: unknown): 'V2' | undefined => {
  const raw = Array.isArray(value) ? value[0] : value;
  if (typeof raw !== 'string') return undefined;
  const norm = raw.trim().toUpperCase();
  return norm === '2' || norm === 'V2' ? 'V2' : undefined;
};

/**
 * Emrin sözlüğünü KALICI işaretten okur (`Deployment.sideSemantics`).
 *
 * Kolon nullable ve backfill'siz eklendi (2026-08-03 migration'ı bugün
 * `prisma/migrations/0_baseline/migration.sql` içine katlanmış — ayrı klasör
 * YOK), `schema.prisma` içinde tanımlı ve `deployment.worker` pending-order
 * select'inde seçiliyor — yani bu kapı ATIL DEĞİL, canlı.
 *
 * Bugün DB'de duran her satır NULL ⇒ 'V1' ⇒ dolum kuralı bugünkünün birebir
 * aynısı. Yalnız `X-Side-Semantics: 2` başlığıyla açılan YENİ emirler 'V2'
 * yazar. Tanınmayan/ bozuk değer (örn. 'v2', 'whatever') V1'e düşer: belirsiz
 * bir işaretle ters yön doldurmaktansa eski kuralda kalmak güvenlidir.
 */
export const orderDictionary = (order: Record<string, unknown> | null | undefined): SideDictionary =>
  order?.sideSemantics === 'V2' ? 'V2' : 'V1';

/**
 * LIMIT emri şu anki mid ile dolmalı mı? Kural tek yerde — worker yalnız çağırır.
 *
 *   V1 (işaretsiz = bugünkü her emir): ATTACK ⇒ mid ≤ limit, REINFORCE ⇒ mid ≥ limit
 *   V2 (`X-Side-Semantics: 2` ile açılan): ATTACK ⇒ mid ≥ limit, REINFORCE ⇒ mid ≤ limit
 *
 * Her iki dal da ERİŞİLEBİLİR ve testlidir: V1 eski istemciden, V2 başlığı
 * gönderen yeni istemciden gelir. Kural aslında TEK: "limit, niyetin lehine
 * olan tarafta bekler". Değişen şey enum ↔ niyet eşlemesi.
 */
export const shouldFillLimitOrder = (params: {
  side: unknown;
  dictionary: SideDictionary;
  mid: Decimal;
  limit: Decimal;
}): boolean => {
  const { side, dictionary, mid, limit } = params;
  const isAttack = side === DeploymentSide.ATTACK;
  if (dictionary === 'V2') {
    return isAttack ? mid.gte(limit) : mid.lte(limit);
  }
  return isAttack ? mid.lte(limit) : mid.gte(limit);
};
