/**
 * SK ZORUNLU AKIŞ WORKER — Binance forceOrder dinleyicisi (Blok 517 A2, 2026-10-27) —
 * `KARAR-NOTU-517-OYUN-DILIMI-2026-10-27.md` §1.4 · KUYRUK 16 · D7 şart 1 + 2.
 *
 * TEK İŞ: dinle ve yaz (D7 ders 1). Puan/kırılım yok; okuyucu Train'de
 * (`zorunlu-akis.okuyucu.ts`). Bayrak `SK_LIQ_STREAM_ENABLED` kapalı doğar;
 * kapalıyken soket açılmaz.
 *
 * Kapsam = BAŞARILI YAZIM (DÜZELT-2): olay ve `kapsam:acik.son` tek Lua
 * çağrısında yazılır; yazım hatasında açık aralık Redis'teki son başarılı
 * `son` ile `sebep=redis` kapanır (bekletilmiş tek yazım, yeni aralıktan
 * ÖNCE). Delik = aralıkların tümleyeni; ayrı kayıt yok.
 *
 * Sessizlik bekçisi forceOrder'a bakamaz (seyrek); aynı soketteki 1 sn'lik
 * `markPrice` nabzına bakar. Mesajsız soket de açılıştan 10 sn sonra düşer.
 * Yeniden bağlanma `min(15 sn, 1,5 sn × fails)`; `fails ≥ 10` → 5 dk soğuma.
 *
 * Testler `ZorunluAkisDinleyici`yi enjekte soket + saat + zamanlayıcı ile
 * yürütür; Redis'i AÇIKÇA 6380 ve kendi önekiyle kurar.
 */
import WebSocket from 'ws';
import logger from '../core/config/logger';
import redisClient from '../core/config/redis';
import { bayrakAcikMi } from '../features/sk/sk.service';
import {
  BAYRAK_MS,
  BEKCI_MS,
  CANLI_SIFIR_MS,
  LIQ_AKIS_URL,
  LIQ_DK_TTL_S,
  LIQ_KAPAT_LUA,
  LIQ_KAPSAM_KEEP_MS,
  LIQ_KEEP_MS,
  LIQ_ONEK,
  LIQ_YAZ_LUA,
  OZET_MS,
  SESSIZ_MS,
  SOGUMA_MS,
  TAVAN_FAILS,
  akisMesajiCoz,
  dakikaBasi,
  hamUye,
  liqAnahtar,
  yenidenBaglanmaMs,
  type AkisMesaji,
  type KapanisSebebi,
} from '../features/sk-train/zorunlu-akis.kayit';

export const SK_LIQ_BAYRAGI = 'SK_LIQ_STREAM_ENABLED';
const ACIK = 1; // WebSocket.OPEN

export type LiqDurum = 'kapali' | 'bagliyor' | 'canli' | 'kopuk' | 'soguma';

export interface LiqSoket {
  readyState: number;
  on(olay: 'open' | 'close', fn: () => void): unknown;
  on(olay: 'message', fn: (veri: WebSocket.RawData | string) => void): unknown;
  on(olay: 'error', fn: (hata: unknown) => void): unknown;
  terminate(): void;
}

export type LiqRedis = Pick<typeof redisClient, 'eval' | 'hSet' | 'isReady'>;

type Log = Pick<typeof logger, 'info' | 'warn' | 'error'>;

export interface ZorunluAkisAyari {
  redis: LiqRedis;
  onek?: string;
  bayrak: () => Promise<boolean>;
  soketYap: (url: string) => LiqSoket;
  saat?: () => number;
  zamanla?: (fn: () => void, ms: number) => unknown;
  iptal?: (h: unknown) => void;
  log?: Log;
  url?: string;
  /** Test/kanıt kancası: true dönen mesaj hiç gelmemiş sayılır (elle sessizlik). */
  yut?: (m: AkisMesaji) => boolean;
}

export class ZorunluAkisDinleyici {
  private readonly r: LiqRedis;
  private readonly k: ReturnType<typeof liqAnahtar>;
  private readonly saat: () => number;
  private readonly zamanla: (fn: () => void, ms: number) => unknown;
  private readonly iptal: (h: unknown) => void;
  private readonly log: Log;
  private readonly url: string;

  private soket: LiqSoket | null = null;
  private sonMesaj = 0;
  /** Redis'te açık aralık var mı (bellek); null = açık aralık yok. */
  private acikFrom: number | null = null;
  /** Yazılamamış kapanış (Redis dönünce yeni aralıktan ÖNCE gider). */
  private bekleyenKapanis: KapanisSebebi | null = null;
  private canliBas: number | null = null;
  private fails = 0;
  private st: LiqDurum = 'kapali';
  private sonHata = '';
  private yenidenZaman: unknown = null;
  private sogumada = false;
  private bayrakSon = false;
  private zincir: Promise<unknown> = Promise.resolve();
  readonly sayac = { mesaj: 0, nabiz: 0, tasfiye: 0, atlanan: 0, yazimHatasi: 0 };

  constructor(private readonly a: ZorunluAkisAyari) {
    this.r = a.redis;
    this.k = liqAnahtar(a.onek ?? LIQ_ONEK);
    this.saat = a.saat ?? Date.now;
    this.zamanla = a.zamanla ?? ((fn, ms) => setTimeout(fn, ms));
    this.iptal = a.iptal ?? ((h) => clearTimeout(h as NodeJS.Timeout));
    this.log = a.log ?? logger;
    this.url = a.url ?? LIQ_AKIS_URL;
  }

  get durum() {
    return { st: this.st, fails: this.fails, acik: this.acikFrom !== null, bekleyenKapanis: this.bekleyenKapanis, soket: this.soket !== null };
  }

  /** Sıradaki bütün Redis işleri bitene kadar bekler (test ve durdurucu). */
  bekle(): Promise<unknown> {
    return this.zincir;
  }

  private sira<T>(fn: () => Promise<T>): Promise<unknown> {
    this.zincir = this.zincir.then(fn).catch((e) => this.log.error('sk.liq.zincir_hatasi', { error: String((e as Error)?.message ?? e) }));
    return this.zincir;
  }

  /**
   * Süreç açılışı: önceki süreçten kalan açık aralık `[from, son]` ile kapanır (kural 6).
   * Redis hazır değilse kapanış BEKLETİLİR (Blok 522 · 2.8): yoksa ilk başarılı
   * YAZ eski `from/son`u ezer ve önceki sürecin kapsamı kaybolur.
   */
  async basla(): Promise<void> {
    await this.sira(async () => {
      if (!(await this.kapatBetik('yeniden-baslama'))) this.bekleyenKapanis = 'yeniden-baslama';
    });
    await this.sira(() => this.durumYaz('kapali'));
  }

  async bayrakTik(): Promise<void> {
    const acik = await this.a.bayrak().catch(() => false);
    this.bayrakSon = acik;
    if (!acik) {
      if (this.yenidenZaman) {
        this.iptal(this.yenidenZaman);
        this.yenidenZaman = null;
        this.sogumada = false;
      }
      // Blok 522 · 2.9: bayrak kapanışı seriyi bitirir; yeniden açılışta ilk
      // kopuş eski `fails ≥ 10` yüzünden anında yeni 5 dk soğuma başlatmasın.
      this.fails = 0;
      const s = this.soket;
      if (s || this.st !== 'kapali') {
        this.soket = null;
        s?.terminate();
        await this.sira(() => this.kapatAralik('bayrak'));
        await this.sira(() => this.durumYaz('kapali'));
      }
      return;
    }
    if (!this.soket && !this.yenidenZaman && !this.sogumada) this.baglan();
  }

  private baglan(): void {
    const s = this.a.soketYap(this.url);
    this.soket = s;
    this.sonMesaj = this.saat();
    this.canliBas = null;
    void this.sira(() => this.durumYaz('bagliyor'));
    s.on('open', () => {
      if (this.soket !== s) return;
      this.sonMesaj = this.saat();
      this.log.info('sk.liq.soket.acildi', { url: this.url });
    });
    s.on('message', (veri) => {
      if (this.soket !== s) return;
      this.mesaj(String(veri));
    });
    s.on('error', (hata) => {
      if (this.soket !== s) return;
      this.sonHata = String((hata as Error)?.message ?? hata);
      this.log.warn('sk.liq.soket.hata', { error: this.sonHata });
    });
    s.on('close', () => {
      if (this.soket !== s) return;
      this.soket = null;
      this.fails += 1;
      void this.sira(() => this.kapatAralik('kopus'));
      this.planla();
    });
  }

  private mesaj(ham: string): void {
    const m = akisMesajiCoz(ham);
    if (this.a.yut?.(m)) return;
    const simdi = this.saat();
    this.sonMesaj = simdi;
    this.sayac.mesaj += 1;
    if (m.tur === 'atla') {
      this.sayac.atlanan += 1;
      return;
    }
    if (m.tur === 'nabiz') this.sayac.nabiz += 1;
    else this.sayac.tasfiye += 1;
    void this.sira(() => this.yaz(m, simdi));
  }

  private async yaz(m: Exclude<AkisMesaji, { tur: 'atla' }>, simdi: number): Promise<void> {
    if (this.bekleyenKapanis) {
      await this.kapatAralik(this.bekleyenKapanis);
      if (this.bekleyenKapanis) return; // kapanış yazılamadı → olay da yazılmaz
    }
    if (!this.r.isReady) return this.yazimHatasi(new Error('redis isReady=false'));
    const from = this.acikFrom ?? simdi;
    const olay = m.tur === 'tasfiye' ? m.olay : null;
    try {
      await this.r.eval(LIQ_YAZ_LUA, {
        keys: [this.k.kapsamAcik, this.k.ham(olay?.sym ?? 'YOK'), this.k.dk(olay?.sym ?? 'YOK', dakikaBasi(olay?.T ?? 0))],
        arguments: [
          String(from),
          String(simdi),
          olay ? '1' : '0',
          String(olay?.T ?? 0),
          olay ? hamUye(olay) : '',
          olay?.S === 'BUY' ? 'b' : 's',
          String(olay?.usdMikro ?? 0),
          String(simdi - LIQ_KEEP_MS),
          String(LIQ_DK_TTL_S),
        ],
      });
    } catch (e) {
      return this.yazimHatasi(e);
    }
    if (this.acikFrom === null) {
      this.acikFrom = from;
      if (this.canliBas === null) this.canliBas = simdi;
      this.log.info('sk.liq.kapsam.acildi', { from });
      await this.durumYaz('canli');
    }
  }

  private yazimHatasi(e: unknown): void {
    this.sayac.yazimHatasi += 1;
    this.sonHata = String((e as Error)?.message ?? e);
    if (this.acikFrom !== null) {
      this.bekleyenKapanis = 'redis';
      this.acikFrom = null;
      this.log.warn('sk.liq.redis_yazamadi', { error: this.sonHata });
    }
  }

  /** İdempotent: açık aralık yoksa (bellek) ve bekleyen kapanış yoksa no-op. */
  private async kapatAralik(sebep: KapanisSebebi): Promise<void> {
    if (this.acikFrom === null && !this.bekleyenKapanis) return;
    const gercekSebep = this.bekleyenKapanis ?? sebep;
    this.acikFrom = null;
    const ok = await this.kapatBetik(gercekSebep);
    this.bekleyenKapanis = ok ? null : gercekSebep;
  }

  /** KAPAT betiği; Redis yoksa false (kapanış bekletilir). */
  private async kapatBetik(sebep: KapanisSebebi): Promise<boolean> {
    if (!this.r.isReady) return false;
    try {
      const sonuc = (await this.r.eval(LIQ_KAPAT_LUA, {
        keys: [this.k.kapsamAcik, this.k.kapsam],
        arguments: [sebep, String(this.saat() - LIQ_KAPSAM_KEEP_MS)],
      })) as [string, string] | null;
      if (sonuc) {
        const from = Number(sonuc[0]);
        const to = Number(sonuc[1]);
        this.log.info('sk.liq.kapsam.kapandi', { from, to, sure: to - from, sebep });
      }
      return true;
    } catch (e) {
      this.sonHata = String((e as Error)?.message ?? e);
      return false;
    }
  }

  private async durumYaz(st: LiqDurum): Promise<void> {
    this.st = st;
    try {
      if (!this.r.isReady) return;
      await this.r.hSet(this.k.durum, { st, fails: String(this.fails), sonHata: this.sonHata, at: String(this.saat()) });
    } catch {
      /* durum en iyi çaba; kapsam kuralı ona dayanmaz */
    }
  }

  private planla(): void {
    if (this.yenidenZaman) this.iptal(this.yenidenZaman);
    if (this.fails >= TAVAN_FAILS) {
      this.sogumada = true;
      this.log.error('sk.liq.soguma', { fails: this.fails, sureMs: SOGUMA_MS, sonHata: this.sonHata });
      void this.sira(() => this.durumYaz('soguma'));
      this.yenidenZaman = this.zamanla(() => {
        this.yenidenZaman = null;
        this.sogumada = false;
        this.fails = 0;
        if (this.bayrakSon && !this.soket) this.baglan();
      }, SOGUMA_MS);
      return;
    }
    void this.sira(() => this.durumYaz('kopuk'));
    this.yenidenZaman = this.zamanla(() => {
      this.yenidenZaman = null;
      if (this.bayrakSon && !this.soket) this.baglan();
    }, yenidenBaglanmaMs(this.fails));
  }

  /** 2 sn'de bir: sessiz soketi düşürür; ≥ 60 sn canlı bağlantıda `fails` sıfırlanır. */
  bekciTik(): void {
    const simdi = this.saat();
    if (this.canliBas !== null && simdi - this.canliBas >= CANLI_SIFIR_MS && this.fails > 0) this.fails = 0;
    const s = this.soket;
    if (s && s.readyState === ACIK && simdi - this.sonMesaj > SESSIZ_MS) {
      this.log.warn('sk.liq.sessiz', { sessizMs: simdi - this.sonMesaj });
      void this.sira(() => this.kapatAralik('sessiz'));
      s.terminate();
    }
  }

  ozetTik(): void {
    this.log.info('sk.liq.ozet', { ...this.sayac, st: this.st, fails: this.fails });
    for (const k of Object.keys(this.sayac) as (keyof typeof this.sayac)[]) this.sayac[k] = 0;
  }

  async dur(): Promise<void> {
    if (this.yenidenZaman) this.iptal(this.yenidenZaman);
    this.yenidenZaman = null;
    const s = this.soket;
    this.soket = null;
    s?.terminate();
    await this.sira(() => this.kapatAralik('dur'));
    await this.sira(() => this.durumYaz('kapali'));
  }
}

export function startSkZorunluAkisWorker(ayar: Partial<ZorunluAkisAyari> = {}): () => Promise<void> {
  const d = new ZorunluAkisDinleyici({
    redis: redisClient,
    bayrak: () => bayrakAcikMi(SK_LIQ_BAYRAGI),
    soketYap: (url) => new WebSocket(url, { handshakeTimeout: 10_000 }),
    ...ayar,
  });
  const zamanlayicilar: NodeJS.Timeout[] = [];
  void d.basla().then(async () => {
    await d.bayrakTik();
    zamanlayicilar.push(
      setInterval(() => void d.bayrakTik(), BAYRAK_MS),
      setInterval(() => d.bekciTik(), BEKCI_MS),
      setInterval(() => d.ozetTik(), OZET_MS),
    );
  });
  logger.info('[SkZorunluAkisWorker] started', { bayrak: SK_LIQ_BAYRAGI });
  return async () => {
    zamanlayicilar.forEach(clearInterval);
    await d.dur();
  };
}
