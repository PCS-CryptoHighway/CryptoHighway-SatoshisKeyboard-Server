/**
 * TRAIN · SUNUCU İŞLERİ — oyuncu yokken turu AÇAN olaylar (TS-K, 2026-10-02) —
 * TRAIN-MIMARI-NOTU §3.6 (kalıp tablosu "oyuncu yokken sunucu ne yapar") ·
 * DERSLER KARAR 5 · 9b · 12 · 14 · TS-1 devri C grubu (worker kancaları).
 *
 * Mum hattı (`mum.service › MumHatti`) AÇIK turları yürütür; burası turu
 * doğuran piyasa olaylarını izler. Worker her tikte `tikle` çağırır:
 *  · P02 (sinyal-seferi): 15m kapanışı + `MUM_GECIKME_MS` → kural kapanmış
 *    mumlarda bir kez (`p02KapanistaIsle`): global sinyal + uygun seferlere
 *    BEKLIYOR teklif + günlük tek push (yalnız aksiyon olayı, §9 D6).
 *  · P05 (tp-sl-tur): 15m kapanışı → `p05IsaretAra` (pilot detect + maybeFlag);
 *    işaret varsa sefere BEKLIYOR tur (oyuncu kararı değil; KARAR 9b).
 *  · P03 (cagri): canlı fiyat her tik `kirilimAdimi` (sembol başına izleyici,
 *    pilot armed/outside); kırılımda kapı açık seferlere çağrı (`cagriAc`).
 * Kalıp kuralına dokunulmaz (saf fonksiyonlar kalıplarda); turlar yalnız
 * `TurServisi.turAcSunucu` (ya da P02'nin kendi servisi) ile açılır →
 * idempotent (`idemKey`), canlı fiyat bayatsa açılmaz (MARKET_OFFLINE).
 * Yalnız oynanabilir derste ve AÇIK sefer varken kaynağa istek gider.
 *
 * Bellek durumu (süreç yeniden başlarsa sıfırlanır; göç yok): P05 kurulumu
 * (pilot `armed`) ve P03 izleyicisi (pilot da yeniden bağlanınca sıfırlar).
 * İşlenen 15m kapanışı da bellekte → yeniden başlayan süreç aynı kapanışı
 * yeniden işler: P02 sinyali tekil (`@@unique`), teklif ve işaret turu
 * `idemKey` ile tekil → çift tur yok.
 */
import { NotificationTopic, type PrismaClient } from '@prisma/client';

import trainEn from '../../content/sk/i18n/en/train.json';
import trainTr from '../../content/sk/i18n/tr/train.json';
import logger from '../../core/config/logger';
import type { Mum } from '../market/klines.service';
import { ATR_GECMISI } from './atr';
import { TRAIN_VARISI, bildir, turOlayiAnahtari } from './bildirim';
import type { CanliFiyatKaynagi } from './canli.fiyat';
import type { TrainIcerigi } from './icerik.yukleyici';
import { TERMINAL_TUR_DURUMLARI, TrainHatasi, canliTazeMi, type CanliFiyat, type DersSabitleri } from './kalip.arayuz';
import {
  YENI_IZLEYICI,
  aralikTazeMi,
  cagriAc,
  cagriAraligi,
  cagriSabitleri,
  kirilimAdimi,
  type CagriAraligi,
  type CagriDurumu,
  type KirilimIzleyici,
} from './kalip/cagri';
import { sikismaAc, type SikismaDurumu } from './kalip/sikisma';
import { itkiAc, itkiSabitleri, type ItkiDurumu } from './kalip/itki';
import { p05BeklemeBitisi, p05IsaretAra, p05IsaretDersiMi, type P05Kurulum } from './kalip/tp-sl-tur';
import { MUM_GECIKME_MS, sonHazirMumMs, sonKapanmisMumlar, type MumKaynagi } from './mum.service';
import { p15IcKarari, varsayilanP15Okuyuculari, type P15Okuyuculari } from './p15.okuma';
import { p02KapanistaIsle, type TrainSinyalBildirici } from './sinyal.service';
import { motorOku, type TurServisi } from './tur.service';
import type { TurDto } from './train.schema';

export interface SunucuIsleriOrtami {
  db: PrismaClient;
  servis: TurServisi;
  icerik: () => TrainIcerigi;
  mumlar: MumKaynagi;
  canli: CanliFiyatKaynagi;
  tazeMs: number;
  bildirici: TrainSinyalBildirici;
  /**
   * S-P15-2 · P15 (`usdm-perp-islem`): perp SON-İŞLEM 15m mumları + perp son işlem canlı fiyatı (mark yok). Yoksa
   * P15 işi hiç çalışmaz (çağrı açılmaz; spot yedeğe DÜŞMEZ — d1 E1).
   */
  perpIslem?: { mumlar: MumKaynagi; canli(sembol: string, simdiMs: number): Promise<CanliFiyat | null> };
  /** S-P15-2: P15 akış/taker okuyucuları (seçimsiz çağrının donmuş rozeti); yoksa üretim okuyucuları. */
  p15Okuyuculari?: P15Okuyuculari;
  /**
   * X37 (P16 N7): ağ hatası sonrası TEK yeniden denemenin spot bütçe kapısı (`p16.okuma › spotButcesiVarMi`). Yoksa kapı
   * açık sayılır (testler); üretim worker'ı Redis sayacına bağlar.
   */
  p16Butce?: (simdiMs: number) => Promise<boolean>;
  /**
   * X43 (N1/N2): P16 işinin mum kaynağı — üretimde ortak spot sayacından P16 tavanıyla (`spot.butce`) ayıran kaynak; İLK
   * okuma da kapıdan geçer, ayrılamazsa null (kaynak hatası gibi → X37 tek yeniden deneme). Yoksa `mumlar`.
   */
  p16Mumlar?: MumKaynagi;
  /**
   * X52 (DENETIM-INIS-X43 N1): okuma düşünce P16 spot kapısının açılmasına kalan ms (açıksa 0; `p16.okuma › p16SpotBekleMs`).
   * > 0 ise düşüş bütçe/bekleme reddidir (kapı–ayırma yarışı dahil): kapanış YAKILMAZ, deneme bu kadar ertelenir (geç
   * açılış sınırı yine keser). Yoksa 0 sayılır (X37 davranışı aynen).
   */
  p16BekleMs?: (simdiMs: number) => Promise<number>;
}

/** X37: P16 mum okuması ağ hatasıyla düşerse aynı kapanışta tek yeniden deneme, en erken bu kadar sonra (CALL_S penceresi içinde). */
export const P16_YENIDEN_DENEME_MS = 10_000;

export interface SunucuIsiSonucu {
  /** Bu tikte işlenen P02 kapanışı (ders başına). */
  p02: number;
  /** Açılan P05 işaret turu. */
  p05: number;
  /** Açılan P03 çağrısı. */
  p03: number;
  /** S-P15-2: açılan P15 çağrısı. */
  p15: number;
  /** S-P15-2: akışı sunucunun yazdığı (seçimsiz) P15 çağrısı. */
  p15Akis: number;
  /** S-P16-M: açılan P16 itki çağrısı (dal iskeleti; kural S-P16-2). */
  p16: number;
}

/** P02 penceresi push metni: olgu (yön · sembol · gerçek son süre), vaat yok (KARAR 14c · 37). */
export function sinyalPushMetni(dersId: string, yon: 'LONG' | 'SHORT', sembol: string, bitis: Date) {
  const saat = bitis.toISOString().slice(11, 16);
  return {
    en: { baslik: 'Train · signal window open', govde: `${dersId} · ${yon} ${sembol} · until ${saat} UTC` },
    tr: { baslik: 'Train · sinyal penceresi açık', govde: `${dersId} · ${yon} ${sembol} · ${saat} UTC'ye kadar` },
  };
}

/**
 * Blok 533 · KARAR 138: P03 kırılım çağrısı / P05 işaret push metni — P02 ile aynı biçim (olgu: yön · sembol ·
 * gerçek son süre; vaat ve uydurma aciliyet yok). P03 penceresi 60 sn → saniyeli saat.
 */
export function turOlayiPushMetni(tur: 'cagri' | 'isaret' | 'sikisma' | 'itki', dersId: string, yon: 'LONG' | 'SHORT', sembol: string, bitis: Date) {
  const saat = bitis.toISOString().slice(11, tur === 'isaret' ? 16 : 19);
  const baslik = tur === 'cagri'
    ? { en: 'Train · range break', tr: 'Train · kırılım' }
    : tur === 'sikisma'
      ? { en: trainEn['push.baslik.p15'], tr: trainTr['push.baslik.p15'] } // S-P15-3a (KARAR 138): i18n kataloğu, Onay 231; P03 baytı aynı
      : tur === 'itki'
        ? { en: trainEn['push.baslik.p16'], tr: trainTr['push.baslik.p16'] } // S-P16-M (P16-PLAN §4 S13): i18n kataloğu, Onay 231
      : { en: 'Train · move flagged', tr: 'Train · hareket işaretlendi' };
  return {
    en: { baslik: baslik.en, govde: `${dersId} · ${yon} ${sembol} · until ${saat} UTC` },
    tr: { baslik: baslik.tr, govde: `${dersId} · ${yon} ${sembol} · ${saat} UTC'ye kadar` },
  };
}

/** Üretim bildiricisi: TS-1 `bildir` (olay başına tek satır, günde 1 push, konu SIGNAL). */
export function trainSinyalBildirici(): TrainSinyalBildirici {
  return {
    async turOlayiAcildi(b) {
      await bildir({
        userId: b.userId, olay: turOlayiAnahtari(b.turId), aksiyon: true, konu: NotificationTopic.SIGNAL,
        metin: turOlayiPushMetni(b.tur, b.dersId, b.yon, b.sembol, b.bitis),
        veri: { turId: b.turId, dersId: b.dersId },
        ...TRAIN_VARISI,
      });
    },
    async sinyalPenceresiAcildi(b) {
      const ders = b.dersId;
      await bildir({
        userId: b.userId, olay: `sinyal:${b.sinyalId}`, aksiyon: true, konu: NotificationTopic.SIGNAL,
        metin: sinyalPushMetni(ders, b.yon, b.sembol, b.kisiselBitis),
        veri: { turId: b.turId, sinyalId: b.sinyalId, dersId: ders },
        ...TRAIN_VARISI,
      });
    },
  };
}

const metin = (s: DersSabitleri, ad: string): string => {
  const v = s[ad];
  if (!v || typeof v.deger !== 'string') throw new RangeError(`train: metin sabiti yok: ${ad}`);
  return v.deger;
};

export class TrainSunucuIsleri {
  /** `<dersId>` → işlenen son 15m kapanışının (hazır) mum açılışı. */
  private readonly p02Son = new Map<string, number>();
  private readonly p05Son = new Map<string, number>();
  /** P05 seferi → pilot `armed` (sembol başına). */
  private readonly p05Kurulum = new Map<string, P05Kurulum>();
  /** `<dersId>|<sembol>` → P03 kırılım izleyicisi + o anki aralık. */
  private readonly p03Iz = new Map<string, KirilimIzleyici>();
  private readonly p03Aralik = new Map<string, { hazirMs: number; mumlar: Mum[]; aralik: CagriAraligi | null }>();
  /** S-P15-2: `<dersId>|<sembol>` → P15 kırılım izleyicisi + perp son-işlem aralığı (P03'ünkinden ayrı). */
  private readonly p15Iz = new Map<string, KirilimIzleyici>();
  private readonly p15Aralik = new Map<string, { hazirMs: number; mumlar: Mum[]; aralik: CagriAraligi | null }>();

  constructor(private readonly o: SunucuIsleriOrtami) {}

  /**
   * Blok 533 · KARAR 138: yeni açılan, oyuncunun kararını bekleyen tur için tek bildirim (zil + günde 1 push
   * ortak bütçe). Yön, sembol ve gerçek son süre turun görünür durumundan (P03 `sonKararMs`, P05
   * `pencereBitisMs`); bildirim düşerse tur açılmış kalır (bildirim defter değildir).
   */
  private async olayBildir(userId: string, dersId: string, tur: 'cagri' | 'isaret' | 'sikisma' | 'itki', t: TurDto): Promise<void> {
    if (!this.o.bildirici.turOlayiAcildi) return;
    try {
      const g = (t.gorunurDurum ?? {}) as { sonKararMs?: unknown; pencereBitisMs?: unknown; yon?: unknown };
      const bitis = tur === 'isaret' ? g.pencereBitisMs : g.sonKararMs;
      if (typeof bitis !== 'number') throw new RangeError('son süre yok');
      const yon = tur !== 'isaret' ? (Number((t.karar as { yon?: unknown }).yon) > 0 ? 'LONG' : 'SHORT') : g.yon === 'SHORT' ? 'SHORT' : 'LONG';
      await this.o.bildirici.turOlayiAcildi({ userId, turId: t.id, dersId, tur, yon, sembol: t.sembol, bitis: new Date(bitis) });
    } catch (error) {
      logger.warn('sk.train.olay_bildirim_failed', { turId: t.id, olay: turOlayiAnahtari(t.id), error: String((error as Error)?.message ?? error) });
    }
  }

  /** Kalıbı `kalip` olan, oynanabilir ve AÇIK seferi olan dersler. */
  private async dersler(kalip: string): Promise<Array<{ id: string; sabitler: DersSabitleri; seferler: Array<{ id: string; userId: string }> }>> {
    const out = [];
    for (const d of this.o.icerik().dersler.values()) {
      if (d.kalip !== kalip || !this.o.servis.oynanabilir(d.id)) continue;
      const seferler = await this.o.db.skTrainSefer.findMany({ where: { dersId: d.id, durum: 'ACIK' }, select: { id: true, userId: true } });
      if (seferler.length) out.push({ id: d.id, sabitler: d.sabitler, seferler });
    }
    return out;
  }

  async tikle(an: Date): Promise<SunucuIsiSonucu> {
    const sonuc: SunucuIsiSonucu = { p02: 0, p05: 0, p03: 0, p15: 0, p15Akis: 0, p16: 0 };
    for (const [ad, f] of [['p02', () => this.p02(an, sonuc)], ['p05', () => this.p05(an, sonuc)], ['p03', () => this.p03(an, sonuc)], ['p15', () => this.p15(an, sonuc)], ['p16', () => this.p16(an, sonuc)]] as const) {
      try {
        await f();
      } catch (error) {
        logger.error('sk.train.sunucu_isi_failed', { is: ad, error: String((error as Error)?.message ?? error) });
      }
    }
    return sonuc;
  }

  // ── P02 ─────────────────────────────────────────────────────────────────
  private async p02(an: Date, sonuc: SunucuIsiSonucu): Promise<void> {
    const t = an.getTime();
    for (const d of await this.dersler('sinyal-seferi')) {
      const iv = metin(d.sabitler, 'IV');
      const hazir = sonHazirMumMs(iv, t);
      if (this.p02Son.get(d.id) === hazir) continue;
      const sym = metin(d.sabitler, 'SYM');
      const mumlar = await sonKapanmisMumlar(sym, iv, ATR_GECMISI, t, this.o.mumlar);
      if (!mumlar) continue; // kaynak eksik → sonraki tikte yeniden (uydurma mum yok)
      await p02KapanistaIsle({
        dersId: d.id, sabitler: d.sabitler, mumlar15m: mumlar, simdiMs: t, canli: await this.o.canli.son(sym, t),
        bildirici: this.o.bildirici, tazeMs: this.o.tazeMs, db: this.o.db,
      });
      this.p02Son.set(d.id, hazir);
      sonuc.p02 += 1;
    }
  }

  // ── P05 ─────────────────────────────────────────────────────────────────
  private async p05(an: Date, sonuc: SunucuIsiSonucu): Promise<void> {
    const t = an.getTime();
    for (const d of await this.dersler('tp-sl-tur')) {
      if (!p05IsaretDersiMi(d.sabitler)) continue; // P05 (işaret dersi); P01 oyuncu açar
      const iv = metin(d.sabitler, 'IV');
      const hazir = sonHazirMumMs(iv, t);
      if (this.p05Son.get(d.id) === hazir) continue;
      const mumlar: Record<string, Mum[]> = {};
      let eksik = false;
      for (const sym of metin(d.sabitler, 'SYMS').split(',')) {
        const m = await sonKapanmisMumlar(sym, iv, ATR_GECMISI, t, this.o.mumlar);
        if (!m) eksik = true;
        else mumlar[sym] = m;
      }
      if (eksik) continue;
      for (const s of d.seferler) {
        const turlar = await this.o.db.skTrainTur.findMany({ where: { seferId: s.id }, select: { durum: true, sonucJson: true } });
        const kapanislar = turlar
          .map((x) => (x.sonucJson as { exitT?: unknown } | null)?.exitT)
          .filter((v): v is number => typeof v === 'number');
        const r = p05IsaretAra(d.sabitler, {
          mumlar, simdiMs: t, kurulum: this.p05Kurulum.get(s.id) ?? {},
          acikTurVar: turlar.some((x) => !TERMINAL_TUR_DURUMLARI.has(x.durum)),
          beklemeBitisMs: p05BeklemeBitisi(d.sabitler, kapanislar.length ? Math.max(...kapanislar) : null),
        });
        this.p05Kurulum.set(s.id, r.kurulum);
        if (!r.isaret) continue;
        const i = r.isaret;
        try {
          const a = await this.o.servis.turAcSunucu({ seferId: s.id, karar: { ders: 'P05', isaret: i }, idemKey: `p05:${s.id}:${i.sembol}:${i.flagT}` });
          if (a.yeni) {
            sonuc.p05 += 1;
            await this.olayBildir(s.userId, d.id, 'isaret', a.tur);
          }
        } catch (error) {
          if (!(error instanceof TrainHatasi)) throw error;
          logger.warn('sk.train.p05_isaret_acilamadi', { seferId: s.id, kod: error.kod }); // MARKET_OFFLINE · CAMPAIGN_CLOSED
        }
      }
      this.p05Son.set(d.id, hazir);
    }
  }

  // ── P03 ─────────────────────────────────────────────────────────────────
  private async p03(an: Date, sonuc: SunucuIsiSonucu): Promise<void> {
    const t = an.getTime();
    for (const d of await this.dersler('cagri')) {
      const c = cagriSabitleri(d.sabitler);
      for (const sym of c.semboller) {
        const anahtar = `${d.id}|${sym}`;
        const hazir = sonHazirMumMs(c.aralik, t);
        let ar = this.p03Aralik.get(anahtar);
        if (!ar || ar.hazirMs !== hazir) {
          const mumlar = await sonKapanmisMumlar(sym, c.aralik, c.n, t, this.o.mumlar);
          ar = { hazirMs: hazir, mumlar: mumlar ?? [], aralik: mumlar ? cagriAraligi(d.sabitler, mumlar) : null };
          if (mumlar) this.p03Aralik.set(anahtar, ar);
        }
        const fiyat = await this.o.canli.son(sym, t);
        if (!canliTazeMi(fiyat, t, this.o.tazeMs) || !ar.aralik || !aralikTazeMi(d.sabitler, ar.aralik, fiyat!.zamanMs)) {
          this.p03Iz.delete(anahtar); // pilot: bağlantı/aralık yoksa izleyici sıfırlanır
          continue;
        }
        const adim = kirilimAdimi(this.p03Iz.get(anahtar) ?? YENI_IZLEYICI, ar.aralik, fiyat!.fiyat);
        this.p03Iz.set(anahtar, adim.iz);
        if (adim.yon === null) continue;
        for (const s of d.seferler) {
          const turlar = (await this.o.db.skTrainTur.findMany({ where: { seferId: s.id }, select: { sembol: true, durum: true, sonucJson: true } })).map((x) => ({
            sembol: x.sembol, durum: x.durum, durumVerisi: motorOku(x.sonucJson).durumVerisi as CagriDurumu,
          }));
          try {
            const a = await cagriAc(
              { turAc: (g) => this.o.servis.turAcSunucu({ seferId: g.seferId, karar: g.karar, idemKey: g.idemKey }) },
              { seferId: s.id, sabitler: d.sabitler, kapanmisMumlar: ar.mumlar, yon: adim.yon, canli: fiyat!, turlar },
            );
            const acilan = a ? await a : null;
            if (acilan?.yeni) {
              sonuc.p03 += 1;
              await this.olayBildir(s.userId, d.id, 'cagri', acilan.tur);
            }
          } catch (error) {
            if (!(error instanceof TrainHatasi)) throw error;
            logger.warn('sk.train.p03_cagri_acilamadi', { seferId: s.id, kod: error.kod });
          }
        }
      }
    }
  }
  // ── P15 (S-P15-2) ───────────────────────────────────────────────────────
  /**
   * P03 işinin perp kardeşi: perp son-işlem aralığı + perp son işlem fiyatıyla `kirilimAdimi`; kırılımda kapı açık
   * seferlere çağrı (`sikismaAc`) + push (P15 metni). Akış yokluğu kırılımı DURDURMAZ (kabul g). Ayrıca karar
   * penceresi biten ve akışı yazılmamış çağrılara (seçimsiz; ya da seçim sonrası okuması düşmüş) donmuş rozeti
   * `kararVerSunucu` ile bir kez yazar — pencere sonu seçim anı, yoksa süre sonu (d1 E2 b).
   */
  private async p15(an: Date, sonuc: SunucuIsiSonucu): Promise<void> {
    const p = this.o.perpIslem;
    if (!p) return;
    const t = an.getTime();
    const ok = this.o.p15Okuyuculari ?? (this.p15OkuyucuOnbellegi ??= varsayilanP15Okuyuculari());
    for (const d of await this.dersler('sikisma')) {
      const c = cagriSabitleri(d.sabitler);
      await this.p15Akislar(d, c.aralik, t, ok, sonuc);
      for (const sym of c.semboller) {
        const anahtar = `${d.id}|${sym}`;
        const hazir = sonHazirMumMs(c.aralik, t);
        let ar = this.p15Aralik.get(anahtar);
        if (!ar || ar.hazirMs !== hazir) {
          const mumlar = await sonKapanmisMumlar(sym, c.aralik, c.n, t, p.mumlar);
          ar = { hazirMs: hazir, mumlar: mumlar ?? [], aralik: mumlar ? cagriAraligi(d.sabitler, mumlar) : null };
          if (mumlar) this.p15Aralik.set(anahtar, ar);
        }
        const fiyat = await p.canli(sym, t).catch(() => null);
        if (!canliTazeMi(fiyat, t, this.o.tazeMs) || !ar.aralik || !aralikTazeMi(d.sabitler, ar.aralik, fiyat!.zamanMs)) {
          this.p15Iz.delete(anahtar); // pilot: bağlantı/aralık yoksa izleyici sıfırlanır
          continue;
        }
        const adim = kirilimAdimi(this.p15Iz.get(anahtar) ?? YENI_IZLEYICI, ar.aralik, fiyat!.fiyat);
        this.p15Iz.set(anahtar, adim.iz);
        if (adim.yon === null) continue;
        for (const s of d.seferler) {
          const turlar = (await this.o.db.skTrainTur.findMany({ where: { seferId: s.id }, select: { sembol: true, durum: true, sonucJson: true } })).map((x) => ({
            sembol: x.sembol, durum: x.durum, durumVerisi: motorOku(x.sonucJson).durumVerisi as SikismaDurumu,
          }));
          try {
            const a = await sikismaAc(
              { turAc: (g) => this.o.servis.turAcSunucu({ seferId: g.seferId, karar: g.karar, idemKey: g.idemKey }) },
              { seferId: s.id, sabitler: d.sabitler, kapanmisMumlar: ar.mumlar, yon: adim.yon, canli: fiyat!, turlar },
            );
            const acilan = a ? await a : null;
            if (acilan?.yeni) {
              sonuc.p15 += 1;
              await this.olayBildir(s.userId, d.id, 'sikisma', acilan.tur);
            }
          } catch (error) {
            if (!(error instanceof TrainHatasi)) throw error;
            logger.warn('sk.train.p15_cagri_acilamadi', { seferId: s.id, kod: error.kod });
          }
        }
      }
    }
  }

  private p15OkuyucuOnbellegi: P15Okuyuculari | null = null;

  /** Karar penceresi biten (`t ≥ sonKararMs`), terminal olmayan, akışı yazılmamış P15 çağrıları → donmuş rozet. */
  private async p15Akislar(d: { seferler: Array<{ id: string }> }, aralik: string, t: number, ok: P15Okuyuculari, sonuc: SunucuIsiSonucu): Promise<void> {
    const turlar = await this.o.db.skTrainTur.findMany({
      where: { seferId: { in: d.seferler.map((s) => s.id) }, kalip: 'sikisma', durum: { notIn: [...TERMINAL_TUR_DURUMLARI] } },
      select: { id: true, sonucJson: true },
    });
    for (const x of turlar) {
      const dv = motorOku(x.sonucJson).durumVerisi as SikismaDurumu;
      if (dv.akis !== null || t < dv.sonKararMs) continue;
      try {
        await this.o.servis.kararVerSunucu(x.id, await p15IcKarari(ok, dv, aralik, dv.secimMs ?? dv.sonKararMs, t));
        sonuc.p15Akis += 1;
      } catch (error) {
        logger.warn('sk.train.p15_akis_yazilamadi', { turId: x.id, kod: error instanceof TrainHatasi ? error.kod : String((error as Error)?.message ?? error) });
      }
    }
  }

  // ── P16 (S-P16-2) ───────────────────────────────────────────────────────
  /** `<dersId>|<sembol>` → o sembolde işlenen son hazır 15m kapanışı (DENETIM-INIS-SP16-2 Ş1: bellek SEMBOL başına). */
  private readonly p16Son = new Map<string, number>();
  /** X37: `<dersId>|<sembol>` → ağ hatası alan kapanış + en erken yeniden deneme anı (kapanış başına tek deneme). */
  private readonly p16Deneme = new Map<string, { hazir: number; sonrakiMs: number }>();

  /**
   * P16-PLAN §4 S4 · d1 E1/K2/K3/K4: itki çağrısını sunucu açar, 15m kapanışta. Her sembol (`SYMS` sırası) kapanış başına BİR
   * kez okunur (Ş1): canlı fiyat taze değilse mum okunmaz, sembol sonraki tikte yeniden denenir; okunduysa (itki olsun olmasın,
   * kapı açık/kapalı, pencere delikli → K3 b) o kapanış o sembol için işlenmiştir. Aynı kapanışta iki itki → ilki açılır, öteki
   * kapıya takılır ve yeniden denenmez (K2: geç ikinci çağrı yok). Geç açılış üst sınırı (N3 · K4): itki mumu kapanıp hazır
   * olduktan (kapanış + MUM_GECIKME_MS) sonra en çok CALL_S içinde açılır; sonrası «geç çağrı» sayılır, açılmaz (pilot kapanışta açar).
   * (Denetimdeki örnek formül `hazır`ı kapanış anı varsayıyordu; `sonHazirMumMs` mumun AÇILIŞINI verir → kapanış = hazır + IV.)
   */
  private async p16(an: Date, sonuc: SunucuIsiSonucu): Promise<void> {
    const t = an.getTime();
    for (const d of await this.dersler('itki')) {
      const c = itkiSabitleri(d.sabitler);
      const hazir = sonHazirMumMs(c.aralik, t);
      if (t >= hazir + c.ivMs + MUM_GECIKME_MS + c.kararMs) continue; // geç açılış yok: kapanış + gecikme + CALL_S
      for (const sym of c.semboller) {
        const anahtar = `${d.id}|${sym}`;
        if (this.p16Son.get(anahtar) === hazir) continue;
        const deneme = this.p16Deneme.get(anahtar);
        const yeniden = deneme?.hazir === hazir;
        if (yeniden && t < deneme!.sonrakiMs) continue; // X37: yeniden deneme anı gelmedi
        const fiyat = await this.o.canli.son(sym, t);
        if (!canliTazeMi(fiyat, t, this.o.tazeMs)) continue; // okunmadı → sonraki tik (üst sınıra dek)
        if (yeniden && this.o.p16Butce && !(await this.o.p16Butce(t))) continue; // X37: spot bütçesi yok → istek yok (pencere içinde sonraki tik)
        // X37 (N7): kaynak hatası (ağ, bozuk gövde, istisna) ile borsa kaydındaki deliği ayır — yalnız ilki yeniden denenir.
        let kaynakHatasi = false;
        const izli: MumKaynagi = {
          getir: async (s0, a0, b0, l0) => {
            const r = await (this.o.p16Mumlar ?? this.o.mumlar).getir(s0, a0, b0, l0).catch(() => null);
            if (r === null) kaynakHatasi = true;
            return r;
          },
        };
        const mumlar = await sonKapanmisMumlar(sym, c.aralik, c.atrLook + 1, t, izli).catch(() => null); // kaynak istisnası `izli`de yakalanır; buraya yalnız RangeError (programcı hatası) düşer
        if (!mumlar && kaynakHatasi) {
          // X52 (N1): kapı kapalıysa düşüş bütçe/bekleme reddidir → yakılmaz, kapı açılana dek ertelenir (sayılan okuma değil).
          const bekleMs = this.o.p16BekleMs ? await this.o.p16BekleMs(t).catch(() => 0) : 0;
          if (!yeniden || bekleMs > 0) {
            this.p16Deneme.set(anahtar, { hazir, sonrakiMs: t + Math.max(yeniden ? 0 : P16_YENIDEN_DENEME_MS, bekleMs) }); // kapanış yakılmaz
            continue;
          }
        }
        this.p16Son.set(anahtar, hazir); // okundu (ya da yeniden deneme de düştü): bu kapanışta bir daha okunmaz (Ş1)
        this.p16Deneme.delete(anahtar);
        if (!mumlar) continue; // K3 b: delikli pencerede açılış yok, öteki semboller sürer
        for (const s of d.seferler) {
          const turlar = (await this.o.db.skTrainTur.findMany({ where: { seferId: s.id, kalip: 'itki' }, select: { sembol: true, durum: true, sonucJson: true } })).map((x) => ({
            sembol: x.sembol, durum: x.durum, durumVerisi: motorOku(x.sonucJson).durumVerisi as ItkiDurumu,
          }));
          try {
            const a = await itkiAc(
              { turAc: (g) => this.o.servis.turAcSunucu({ seferId: g.seferId, karar: g.karar, idemKey: g.idemKey }) },
              { seferId: s.id, sabitler: d.sabitler, sembol: sym, kapanmisMumlar: mumlar, canli: fiyat!, turlar },
            );
            const acilan = a ? await a : null;
            if (acilan?.yeni) {
              sonuc.p16 += 1;
              await this.olayBildir(s.userId, d.id, 'itki', acilan.tur);
            }
          } catch (error) {
            if (!(error instanceof TrainHatasi)) throw error;
            logger.warn('sk.train.p16_cagri_acilamadi', { seferId: s.id, kod: error.kod });
          }
        }
      }
    }
  }
}
