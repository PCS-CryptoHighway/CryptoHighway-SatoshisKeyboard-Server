/**
 * SK terminali gözcüsü — SK_1 satırlarının tetikleri (M1-D S1-c, 2026-09-27; not §4.4 · §4.5)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Tek makine: `liquidation.watcher` (API süreci, `instances: 1`) her
 * `market:price_update`'te satırları `rulesVersion`'a göre dağıtır — CH_13
 * bugünkü yolda kalır, SK_1 buraya gelir. Bu dosya para yazmaz: kapanış
 * `terminal.service` › `pozisyonuKapat` (manuel uçla AYNI yol, aynı imza).
 *
 *  · OFFLINE (§4.5, tek sayı): olayın `meta.ts`'i yoksa ya da `TAZE_MS`
 *    (5 s) eskiyse HİÇBİR tetik değerlendirilmez, çapa yazılmaz. Olay hiç
 *    gelmezse nabız zamanlayıcısı OFFLINE'ı kendisi görür. Geçişte tek log:
 *    `sk-terminal:feed.offline` / `sk-terminal:feed.online`. Geri gelince o
 *    anki tikle değerlendirilir; kaçırılan uç uydurulmaz.
 *  · Sıra (canlı tikte): `nextTrailAnchor` → `checkTriggers` (likidasyon →
 *    SL → TP → trailing) → tetik varsa kapanış.
 *  · Çapa bellekte her tikte ilerler; DB'ye pozisyon başına ≤ 1 yazma/s,
 *    KOŞULLU (long: yalnız daha yükseğe, short: yalnız daha aşağıya) — geç
 *    kalan yazma yeni çapayı geri almaz. Yeniden başlatmada çapa DB'den gelir
 *    (≤ 1 s ratchet kaybı, `docs/feature_sk-terminal.md`).
 *  · Boot gözlem penceresi (`liquidation.safety`) SK_1'de de geçerli: pencere
 *    içinde tetik KAPATMAZ, yalnız bir kez loglanır; çapa gerçek tikle ilerler.
 *  · Bayraktan BAĞIMSIZ: `SK_TERMINAL_ENABLED` kapansa da açık pozisyon kapanır.
 *  · Payload'a güvenilmez: değişim olayında satır DB'den yeniden okunur
 *    (pub/sub `side` sözlüğü ve Decimal dizeleri bu yolu bozmaz).
 *  · S2-b' (2026-10-01) DENEME BİTİŞİ: nabızla (2 sn) `denemeTara` — deneme
 *    klavyesi biten açık pozisyon `trial-ended` ile kapanır (`terminal.deneme`;
 *    fiyat bitiş anının tiki). Oyuncu hiç dönmese de pozisyon bitişte kapanır.
 *    Boot penceresi bunu da bekletir. Sorgu yalnız klavyeli izlenen
 *    pozisyonlar için (birincil anahtar listesi).
 *  · KARAR 75 (b) (2026-10-08) MANİPÜLASYON DENEME BİTİŞİ: aynı nabızla
 *    `manipDenemeTara` — deneme klavyesiyle açılmış manipülasyon pozisyonu
 *    `trial-ended` ile kapanır (`sk-piyasa/manip.deneme`; eğriye gerçek satış).
 *    İzlenen terminal pozisyonu olmasa da koşar (manip pozisyonu gözcüde izlenmez).
 *    Aynı tur taht kaybını da kapatır: kaybedilen Satoshi's Keyboard'la açılmış
 *    manipülasyon pozisyonu `legend-lost` (terminalle aynı kural).
 *  · X165 · KARAR 153 (2026-11-13) CANLI PnL: aynı canlı tik her izlenen SK_1
 *    pozisyonun net PnL'ini (`sk1NetP1xPozisyon`, liste ile tek formül) hesaplar;
 *    son yayından ≥ 1 sn (`PNL_YAYIN_ARALIGI_MS`) geçmişse VE değer (2 hane)
 *    değiştiyse `pcs:update` `{positionId,userId,pcs,asOf,rulesVersion:'SK_1'}`.
 *    `asOf` = tikin `meta.ts`'i (fiyatın anı, `now` DEĞİL). Kullanıcı başına
 *    ≤ 1/2 sn (`EQUITY_YAYIN_ARALIGI_MS`) `equity:update` — yalnız WS'de bağlı
 *    kullanıcı için (DB okuması), gövde worker'la ortak (`equity.projected`).
 *    OFFLINE tikte hiçbir yayın yok (yaşı bilinmeyen sayı yayınlanmaz, K1).
 *  · X165-S3 · KARAR 153 Ek 2 (i) KALP ATIŞI: `asOf` değerin DOĞRU olduğu son
 *    tik anıdır, son DEĞİŞTİĞİ an değil. Tik canlıyken değer değişmese de
 *    pozisyon başına en geç `KALP_MS` (2 sn, S3c; S3'te 4 sn) sonra aynı `pcs`
 *    YENİ `asOf` ile yeniden yayınlanır; `equity:update` de aynı alt sıklıkla
 *    (değişmese de ≥ 1/2 sn, değişince ≤ 1/2 sn). Kalp yalnız tik gelince
 *    sınanır: en büyük yaş ≈ `KALP_MS` + tik boşluğu (canlıda en uzun 2,51 sn →
 *    ≈ 4,5 sn < 5 sn). Tik bayatsa kalp de yok — yaş istemcide büyür
 *    (KARAR 97). İstemci eşiği (5 sn, K3) değişmez.
 *    Worker SK_1'i atlamaya devam eder (455 S1 çapası).
 *  · Efsane #8 (2026-10-02) TAHT KAYBI: aynı nabız kaybedilen Satoshi's
 *    Keyboard'daki açık pozisyonu `legend-lost` ile kapatır (`terminal.efsane`;
 *    fiyat kayıp anının tiki).
 */
import { NotificationTopic } from '@prisma/client';

import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { publisher } from '../../core/config/redis';
import { ucustakiIs } from '../../core/process/surec-kapanisi';
import { sendNotificationEvent } from '../notification/notification.queue';
import { checkTriggers, nextTrailAnchor, type Position } from '../sk-piyasa/perps.rules';
import { klavyeRefi, satirdanPozisyon, type TerminalKapanisSebebi, type TerminalSatiri } from './terminal.adapter';
import { denemesiBitenManipleriKapat, efsaneKaybindaManipleriKapat } from '../sk-piyasa/manip.deneme';
import { denemesiBitenleriKapat } from './terminal.deneme';
import { efsaneKaybindaKapat } from './terminal.efsane';
import { TAZE_MS } from './terminal.fiyat';
import { pozisyonuKapat } from './terminal.service';
import { sk1NetP1xPozisyon } from './terminal.klasik.rules';
import { pozisyonP1x } from './p1x';
import { publishProjected, type ProjectedParca } from '../leverage/activeMission/equity.projected';
import { wsKullaniciBagliMi } from '../../sockets/wsBaglilar';
import { Decimal } from '@prisma/client/runtime/library';

export const SK_TERMINAL_HEARTBEAT_KEY = 'health:heartbeat:skTerminal';
const HEARTBEAT_TTL_SEC = 10;
const NABIZ_MS = 2_000;
/** Çapa yazma sınırı: pozisyon başına saniyede en fazla bir (not §4.4). */
export const CIPA_YAZMA_ARALIGI_MS = 1_000;
/** Canlı PnL yayını: pozisyon başına saniyede en fazla bir (KARAR 153 K1; emsal çapa). */
export const PNL_YAYIN_ARALIGI_MS = 1_000;
/** uPnL / projected yayını: kullanıcı başına 2 sn'de en fazla bir (KARAR 153 K2; emsal nabız). */
export const EQUITY_YAYIN_ARALIGI_MS = NABIZ_MS;
/**
 * Canlı akışta tolere edilen tik boşluğu (X165-S3c). `market:price_update` 0,5 sn
 * ızgarasında ama boşluklu: `binance.service` › `flushPricesToRedis` o dilimde işlem
 * gelmediyse kare yayınlamaz. Canlı ölçüm (92 sn, 143 kare): medyan 0,50 · p95 1,50 ·
 * p99 2,00 · en uzun 2,51 sn. Kalp yalnız tik gelince sınanır, bu yüzden istemcinin
 * gördüğü en büyük yaş ≈ `KALP_MS` + tik boşluğu; bu pay boşluğu eşiğin altında tutar.
 */
export const TIK_BOSLUGU_PAYI_MS = 3_000;
/**
 * Kalp atışı (KARAR 153 Ek 2 (i)): canlı tikte değişmeyen değer en geç bu kadar
 * sonra yeni `asOf` ile yeniden yayınlanır. İstemcinin yaş eşiğinden (K3: `now −
 * asOf > 5 sn` = `TAZE_MS`) türetilir: `TAZE_MS − TIK_BOSLUGU_PAYI_MS` = 2 sn →
 * 3 sn'ye kadar tik boşluğunda eşik aşılmaz (ölçülen en uzun 2,51 sn → yaş ≈ 4,5 sn).
 * S3/S3b'de 4 sn idi: 4 + 2,5 = 6,5 sn → canlıda 6,52 sn ölçüldü (X165-S3c).
 * PnL alt aralığı (≤ 1/sn, K1) ve equity tavanı (≤ 1/2 sn, K2) aynen.
 */
export const KALP_MS = TAZE_MS - TIK_BOSLUGU_PAYI_MS;
export const PCS_UPDATE_CHANNEL = 'pcs:update';
export const GOZCU_YAYIN_KAYNAGI = 'terminal-gozcu';

/** `pcs:update` SK_1 payload'ı (CH_13 alanları + add-only `asOf`/`rulesVersion`). */
export type Sk1PnlPayload = { positionId: string; userId: string; pcs: string; asOf: string; rulesVersion: 'SK_1' };

export type BeslemeDurumu = 'live' | 'offline';

type Izlenen = {
  pos: Position;
  userId: string;
  sonCipaYazimi: number;
  /** Bellekteki çapa DB'nin önünde mi (yazılmayı bekliyor). */
  cipaBekliyor: boolean;
  /** Son `pcs:update` yayınının anı (ms) ve değeri (2 hane). */
  sonPnlYayini: number;
  sonPcs: string | null;
  /** Son canlı tikte hesaplanan net PnL (P1X) — equity toplamı için. */
  sonNet: number | null;
};

type Kapatici = typeof pozisyonuKapat;
type DenemeKapatici = (now: Date, secim: { ids: string[] }) => Promise<number>;
type ManipDenemeKapatici = (now: Date) => Promise<number>;
type Pencere = { startedAt: number; windowMs: number };
type BagliMi = (userId: string) => boolean;
type ProjectedYayinci = typeof publishProjected;

export class TerminalGozcusu {
  private izlenen = new Map<string, Izlenen>();
  private kapaniyor = new Set<string>();
  private gozlenen = new Set<string>();
  private sonCanliTik = 0;
  private durum: BeslemeDurumu | null = null;
  private nabizZamanlayici: NodeJS.Timeout | null = null;
  private pencere: Pencere = { startedAt: 0, windowMs: 0 };
  private denemeTaraniyor = false;
  private manipTaraniyor = false;
  /** Kullanıcı başına son `equity:update` denemesinin anı ve son yayınlanan projected. */
  private sonEquityDenemesi = new Map<string, number>();
  private sonProjected = new Map<string, string>();
  /** Kalp atışı: kullanıcı başına son `equity:update` yayınının anı. */
  private sonProjectedAni = new Map<string, number>();

  constructor(
    private readonly kapat: Kapatici = pozisyonuKapat,
    // Efsane #8: aynı nabız kaybedilen Satoshi's Keyboard'daki pozisyonu da kapatır (`legend-lost`).
    private readonly denemeKapat: DenemeKapatici = async (now, secim) =>
      (await denemesiBitenleriKapat(now, secim)) + (await efsaneKaybindaKapat(now, secim)),
    // KARAR 75 (b): deneme klavyesiyle açılmış manipülasyon pozisyonu (`trial-ended`) ve
    // kaybedilen Satoshi's Keyboard'la açılmış olan (`legend-lost`) — terminalle aynı kural.
    private readonly manipDenemeKapat: ManipDenemeKapatici = async (now) =>
      (await denemesiBitenManipleriKapat(now)) + (await efsaneKaybindaManipleriKapat(now)),
    // X165: equity yalnız WS'de bağlı kullanıcıya (DB okuması boşa gitmesin).
    private readonly bagliMi: BagliMi = wsKullaniciBagliMi,
    private readonly projectedYayinla: ProjectedYayinci = publishProjected,
  ) {}

  /** Watcher `start()`'ında: pencereyi paylaşır, nabzı başlatır. */
  baslat(pencere: Pencere): void {
    this.pencere = pencere;
    this.nabiz(Date.now());
    if (this.nabizZamanlayici) return;
    this.nabizZamanlayici = setInterval(() => {
      const t = Date.now();
      this.nabiz(t);
      // X219: tur kayıtlı — API kapanışı koşan kapanışı yarıda kesmez.
      void ucustakiIs(this.denemeTara(t));
      void ucustakiIs(this.manipDenemeTara(t));
    }, NABIZ_MS);
    this.nabizZamanlayici.unref?.();
  }

  /**
   * S2-b' — deneme klavyesi biten açık pozisyonları kapatır (prototip
   * `engine.ts:203-230`). Yalnız klavyeli izlenen pozisyonlar sorulur; bitiş
   * kontrolü ve kapanış `terminal.deneme`de (bitiş anının tiki). Boot penceresi
   * içinde kapatmaz. Üst üste binmez. Kapanan sayısını döner.
   */
  async denemeTara(now: number): Promise<number> {
    if (this.denemeTaraniyor) return 0;
    if (this.pencere.windowMs > 0 && now - this.pencere.startedAt < this.pencere.windowMs) return 0;
    const ids = [...this.izlenen.entries()]
      .filter(([id, iz]) => !this.kapaniyor.has(id) && klavyeRefi(iz.pos.keyboardId) != null)
      .map(([id]) => id);
    if (ids.length === 0) return 0;
    this.denemeTaraniyor = true;
    try {
      return await this.denemeKapat(new Date(now), { ids });
    } catch (e) {
      logger.error('sk-terminal:trial_sweep.failed', { err: String(e) });
      return 0;
    } finally {
      this.denemeTaraniyor = false;
    }
  }

  /**
   * KARAR 75 (b) — deneme klavyesi biten açık manipülasyon pozisyonlarını kapatır
   * (prototip `engine.ts:188-192`). Boot penceresi içinde kapatmaz; üst üste binmez.
   * Kapanan sayısını döner.
   */
  async manipDenemeTara(now: number): Promise<number> {
    if (this.manipTaraniyor) return 0;
    if (this.pencere.windowMs > 0 && now - this.pencere.startedAt < this.pencere.windowMs) return 0;
    this.manipTaraniyor = true;
    try {
      return await this.manipDenemeKapat(new Date(now));
    } catch (e) {
      logger.error('sk-manip:trial_sweep.failed', { err: String(e) });
      return 0;
    } finally {
      this.manipTaraniyor = false;
    }
  }

  durdur(): void {
    if (this.nabizZamanlayici) clearInterval(this.nabizZamanlayici);
    this.nabizZamanlayici = null;
  }

  /** Test yardımcısı: bellek sıfırlanır (pencere dahil). */
  sifirla(): void {
    this.izlenen.clear();
    this.kapaniyor.clear();
    this.gozlenen.clear();
    this.sonCanliTik = 0;
    this.durum = null;
    this.pencere = { startedAt: 0, windowMs: 0 };
    this.denemeTaraniyor = false;
    this.manipTaraniyor = false;
    this.sonEquityDenemesi.clear();
    this.sonProjected.clear();
    this.sonProjectedAni.clear();
  }

  get izlenenSayisi(): number {
    return this.izlenen.size;
  }

  izlenenPozisyon(id: string): Position | undefined {
    return this.izlenen.get(id)?.pos;
  }

  /** Açık SK_1 satırı haritaya girer (boot yüklemesi ve değişim olayı). */
  ekle(r: TerminalSatiri & { userId: string; status: string }): void {
    if (r.rulesVersion !== 'SK_1') return;
    if (r.status !== 'OPEN') {
      this.izlenen.delete(r.id);
      return;
    }
    let pos: Position;
    try {
      pos = satirdanPozisyon(r);
    } catch (e) {
      // Sessiz düşüm yasak: izlenmeyen pozisyonun tetiği ÇALIŞMAZ.
      logger.error('sk-terminal:watch.row_unreadable — tetikleri İZLENMİYOR', { positionId: r.id, err: String(e) });
      return;
    }
    const onceki = this.izlenen.get(r.id);
    // Trail aynıysa bellekteki çapa DB'nin önünde olabilir: ileri olan kalır.
    if (onceki && onceki.pos.trailPct != null && onceki.pos.trailPct === pos.trailPct) {
      pos.trailAnchor = nextTrailAnchor(pos, onceki.pos.trailAnchor);
    }
    this.izlenen.set(r.id, {
      pos,
      userId: r.userId,
      sonCipaYazimi: onceki?.sonCipaYazimi ?? 0,
      cipaBekliyor: onceki?.cipaBekliyor ?? false,
      sonPnlYayini: onceki?.sonPnlYayini ?? 0,
      sonPcs: onceki?.sonPcs ?? null,
      sonNet: onceki?.sonNet ?? null,
    });
  }

  cikar(id: string): void {
    this.izlenen.delete(id);
  }

  /** `activeMissions:change` SK_1 olayı: CLOSED çıkarır, öteki satırı DB'den yeniden okur. */
  async olay(type: string, id: string): Promise<void> {
    if (type === 'CLOSED') {
      this.cikar(id);
      return;
    }
    const r = await prisma.activeMission.findUnique({ where: { id } });
    if (!r) {
      this.cikar(id);
      return;
    }
    this.ekle(r);
  }

  /** Olayın yaşı: `meta.ts` yok ya da > 5 s ⇒ OFFLINE. */
  static canliMi(metaTs: number | null, now: number): boolean {
    return metaTs != null && Number.isFinite(metaTs) && now - metaTs <= TAZE_MS && metaTs <= now + TAZE_MS;
  }

  /**
   * `market:price_update` işleyicisi. `prices` anahtarları pazar sembolüdür
   * (BTC/ETH/SOL/JUP). Döndürdüğü söz tüm yazma ve kapanışlar bitince çözülür.
   */
  async tik(prices: Record<string, number>, metaTs: number | null, now: number = Date.now()): Promise<void> {
    if (!TerminalGozcusu.canliMi(metaTs, now)) {
      this.durumuYaz('offline', now);
      return;
    }
    this.sonCanliTik = metaTs as number;
    this.durumuYaz('live', now);
    if (this.izlenen.size === 0) return;

    const pencereAcik = this.pencere.windowMs > 0 && now - this.pencere.startedAt < this.pencere.windowMs;
    const isler: Promise<unknown>[] = [];
    const asOf = new Date(metaTs as number).toISOString();
    const fiyatliKullanicilar = new Set<string>();

    for (const [id, iz] of this.izlenen) {
      if (this.kapaniyor.has(id)) continue;
      const price = prices[iz.pos.marketId];
      if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) continue;

      if (iz.pos.trailPct != null) {
        const yeni = nextTrailAnchor(iz.pos, price);
        if (yeni !== iz.pos.trailAnchor) {
          iz.pos.trailAnchor = yeni;
          iz.cipaBekliyor = true;
        }
        if (iz.cipaBekliyor && now - iz.sonCipaYazimi >= CIPA_YAZMA_ARALIGI_MS) {
          iz.sonCipaYazimi = now;
          iz.cipaBekliyor = false;
          isler.push(this.cipaYaz(id, iz.pos));
        }
      }

      this.pnlYayinla(id, iz, price, now, asOf, isler);
      fiyatliKullanicilar.add(iz.userId);

      const sebep = checkTriggers(iz.pos, price, now);
      if (!sebep) continue;
      if (pencereAcik) {
        if (!this.gozlenen.has(id)) {
          this.gozlenen.add(id);
          logger.warn('sk-terminal:would_trigger (safety window)', { positionId: id, reason: sebep, price });
        }
        continue;
      }
      this.kapaniyor.add(id);
      isler.push(this.tetikle(id, iz, price, now, sebep));
    }
    for (const uid of fiyatliKullanicilar) this.equityYayinla(uid, now, asOf, isler);
    await Promise.all(isler);
  }

  /** KARAR 153 K1 + Ek 2: ≥ 1 sn ve (değer değiştiyse ya da `KALP_MS` geçtiyse) `pcs:update` (asOf = tik anı). */
  private pnlYayinla(id: string, iz: Izlenen, price: number, now: number, asOf: string, isler: Promise<unknown>[]): void {
    let net: number;
    try {
      net = sk1NetP1xPozisyon(iz.pos, price, now);
    } catch (e) {
      logger.error('sk-terminal:pnl.unreadable', { positionId: id, err: String(e) });
      return;
    }
    if (!Number.isFinite(net)) return;
    iz.sonNet = net;
    const pcs = net.toFixed(2);
    const gecen = now - iz.sonPnlYayini;
    if (gecen < PNL_YAYIN_ARALIGI_MS) return;
    // Değişmeyen değer yalnız kalp atışında (yeni `asOf` ile) yeniden yayınlanır.
    if (pcs === iz.sonPcs && gecen < KALP_MS) return;
    iz.sonPcs = pcs;
    iz.sonPnlYayini = now;
    const payload: Sk1PnlPayload = { positionId: id, userId: iz.userId, pcs, asOf, rulesVersion: 'SK_1' };
    const evt = { version: 'v1', type: 'PNL_UPDATE', payload, meta: { ts: new Date(now).toISOString(), source: GOZCU_YAYIN_KAYNAGI } };
    isler.push(
      publisher
        .publish(PCS_UPDATE_CHANNEL, JSON.stringify(evt))
        .catch((e: unknown) => logger.error('sk-terminal:pnl.publish_failed', { positionId: id, err: String(e) })),
    );
  }

  /**
   * KARAR 153 K2: kullanıcı başına ≤ 1/2 sn, yalnız WS'de bağlıysa; gövde worker'la ortak.
   * S3b (Ek 2 (i)): kalp vakti (son yayından ≥ `KALP_MS`) geldiyse 2 sn deneme kapısı BEKLENMEZ —
   * kalp yalnız kapı noktalarında sınanınca gerçek aralık 4,5–6 sn'ye kayıyordu (canlı 5,51 sn).
   * Kalp denemesi kalp başına BİR kez: o deneme yayınlayamazsa (ör. memoryCore yok) kapıya dönülür.
   * S3c: `KALP_MS` (2 sn) = kapı aralığı → her deneme son yayından ≥ 2 sn sonra olduğundan bu
   * atlama şu an hiç tetiklenmez (S3b mutantları g01/g03 eşdeğer). `KALP_MS` kapıdan büyüğe
   * dönerse sınırı yeniden korur — o yüzden kaldırılmadı.
   */
  private equityYayinla(uid: string, now: number, asOf: string, isler: Promise<unknown>[]): void {
    const sonDeneme = this.sonEquityDenemesi.get(uid) ?? 0;
    const sonYayin = this.sonProjectedAni.get(uid);
    const kalpDenemesi = sonYayin !== undefined && now - sonYayin >= KALP_MS && sonDeneme < sonYayin + KALP_MS;
    if (!kalpDenemesi && now - sonDeneme < EQUITY_YAYIN_ARALIGI_MS) return;
    if (!this.bagliMi(uid)) return;
    const parcalar: ProjectedParca[] = [];
    for (const [id, iz] of this.izlenen) {
      if (iz.userId !== uid || iz.sonNet == null || this.kapaniyor.has(id)) continue;
      parcalar.push({ pnlP1x: new Decimal(iz.sonNet), marginP1x: new Decimal(pozisyonP1x(iz.pos.margin)) });
    }
    if (parcalar.length === 0) return;
    this.sonEquityDenemesi.set(uid, now);
    isler.push(
      this.projectedYayinla({ prisma, publisher }, uid, parcalar, {
        source: GOZCU_YAYIN_KAYNAGI,
        sonYayin: this.sonProjected,
        asOf,
        rulesVersion: 'SK_1',
        kalp: { sonAn: this.sonProjectedAni, ms: KALP_MS, simdi: now },
      }).catch((e: unknown) => logger.error('sk-terminal:equity.publish_failed', { userId: uid, err: String(e) })),
    );
  }

  /** Koşullu: yalnız çapa gerçekten ilerliyorsa yazar (geç kalan yazma geri almaz). */
  private async cipaYaz(id: string, pos: Position): Promise<void> {
    const deger = pos.trailAnchor.toFixed(6);
    try {
      await prisma.activeMission.updateMany({
        where: {
          id,
          status: 'OPEN',
          trailPct: { not: null },
          OR: [{ trailAnchor: null }, { trailAnchor: pos.side === 'long' ? { lt: deger } : { gt: deger } }],
        },
        data: { trailAnchor: deger },
      });
    } catch (e) {
      logger.error('sk-terminal:anchor.write_failed', { positionId: id, err: String(e) });
      const iz = this.izlenen.get(id);
      if (iz) iz.cipaBekliyor = true;
    }
  }

  private async tetikle(id: string, iz: Izlenen, price: number, now: number, sebep: TerminalKapanisSebebi): Promise<void> {
    try {
      const kapanmis = await this.kapat(id, price, new Date(now), sebep);
      this.izlenen.delete(id);
      if (!kapanmis) {
        // Yarışı kaybetmek sağlıklıdır: manuel uç ya da "hepsini kapat" önce yazdı.
        logger.info('sk-terminal:close.lost_race', { positionId: id, reason: sebep });
        return;
      }
      logger.warn(`sk-terminal:close ${sebep} ${id.slice(0, 8)} ${iz.pos.marketId} @ ${price}`);
      if (sebep === 'liquidation') {
        void sendNotificationEvent({
          userId: iz.userId,
          topic: NotificationTopic.TRADE,
          templateKey: 'mission_failed',
          data: { symbol: iz.pos.marketId, path: 'terminal' },
        });
      }
    } catch (e) {
      logger.error('sk-terminal:close.failed', { positionId: id, reason: sebep, err: String(e) });
    } finally {
      const t = setTimeout(() => this.kapaniyor.delete(id), 5_000);
      t.unref?.();
    }
  }

  /** Nabız: `{ts, feed, open}` — olay gelmese de OFFLINE'ı görür. */
  nabiz(now: number): void {
    const feed: BeslemeDurumu = this.sonCanliTik > 0 && now - this.sonCanliTik <= TAZE_MS ? 'live' : 'offline';
    this.durumuYaz(feed, now);
  }

  get besleme(): BeslemeDurumu {
    return this.durum ?? 'offline';
  }

  private durumuYaz(feed: BeslemeDurumu, now: number): void {
    if (this.durum !== feed) {
      // İlk durum da loglanır; sonrası yalnız geçişte (tik başına log yok).
      if (feed === 'offline') logger.warn('sk-terminal:feed.offline', { lastLiveTickAt: this.sonCanliTik || null });
      else logger.info('sk-terminal:feed.online');
      this.durum = feed;
    }
    publisher
      .setEx(SK_TERMINAL_HEARTBEAT_KEY, HEARTBEAT_TTL_SEC, JSON.stringify({ ts: now, feed, open: this.izlenen.size }))
      .catch((e: unknown) => logger.error('sk-terminal:heartbeat.failed', { err: String(e) }));
  }
}

export const terminalGozcusu = new TerminalGozcusu();
