/**
 * TRAIN · TS-K BİRLEŞİM SÖZLEŞMESİ (2026-10-02, dal `sk-train-k`) —
 * TRAIN-MIMARI-NOTU §3.4 · §3.6 · §3.11 · DERSLER KARAR 39 · 40 · 42.
 *
 *  R — kalıp kaydı (`kalip.kayit.ts`) = `kalip/` dizini; her kalıp bağlı ve
 *      sefer tanımı verir (yoksa ders oynanamaz).
 *  T — KARAR 39 tablosu GERÇEK ders JSON sabitlerinden (literal).
 *  S — sabit adı eşlemesi: kalıp tablosu ⊆ ders JSON (ad · değer · kaynak izi);
 *      P07 vektör sabitleri = ders JSON; ders-yalnız sabitler literal liste.
 *  N — ⓘ HOW IT WORKS (`train.ders.<id>`) ↔ ders `nasilCalisir`: ⓘ'nin her
 *      sayısı derste ya da ders sabitinden türer (EN ve TR).
 *  C — sonuç cümlesi sözleşmesi: anahtar `<dal>` + devamı `<dal>-N` (N = 2…),
 *      satır ≤ 49 karakter, EN/TR aynı anahtarlar; kalıbın döndürdüğü dal
 *      anahtarı derste var.
 *  D — dolum nöbeti: kalıplar dolumun fiyat/adedini DB'den okumaz (defter
 *      6 ondalığa yuvarlanarak yazılır; hesap iç durumda tam değerle).
 *  U — DB uç bağları (gerçek vektör verisi; uydurma mum/defter yok): sefer
 *      değerleri, oyuncunun açamadığı turlar 400, P01 ATR sunucuda, P04 sunucu
 *      turu seçer, P06 plan, P07 kilit → gerçek defterle dolum (istemci defter
 *      gönderemez) + karne puanı, P08 bağlam + karar öncesi mumlar (ikizle aynı
 *      net), P05 "görüldü" izi.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';

import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import type { Mum } from '../../src/features/market/klines.service';
import { TAZE_MS } from '../../src/features/sk-onboarding/strike.fiyat';
import { hamDefterCevir } from '../../src/features/sk-train/derinlik';
import { isaretliSanalDolar } from '../../src/features/sk-train/zil.metni';
import { trainIcerigiOku, trainSemaJson, type TrainIcerigi } from '../../src/features/sk-train/icerik.yukleyici';
import { BellekTurMotoru, TRAIN_HATA_HTTP, TrainHatasi, type CanliFiyat, type DersSabitleri } from '../../src/features/sk-train/kalip.arayuz';
import { KALIP_BAGLARI, kartItkisi, kartMumSecimi, kartOkumasi, kartTahmini, kartYaymasi, trainKalipKaydi } from '../../src/features/sk-train/kalip.kayit';
import { zamanaYaymaKipi } from '../../src/features/sk-train/kalip/zamana-yayma-kip';
import { BOLGE_SABITLERI } from '../../src/features/sk-train/kalip/bolge';
import { P03_SABITLERI, cagriKalibi } from '../../src/features/sk-train/kalip/cagri';
import { likiditeKalibi, type DerinlikSonucu, type LikiditeTurSonucu } from '../../src/features/sk-train/kalip/likidite';
import { P02_SABITLERI } from '../../src/features/sk-train/kalip/sinyal-seferi';
import { P08_SABITLERI, tasfiyeKalibi } from '../../src/features/sk-train/kalip/tasfiye';
import type { FundingKaydi, PerpKaynagi } from '../../src/features/sk-train/perp.kaynak';
import { P01_SABITLERI, P05_SABITLERI, tpSlKalibi } from '../../src/features/sk-train/kalip/tp-sl-tur';
import { P06_SABITLERI } from '../../src/features/sk-train/kalip/zamana-yayma';
import type { MumKaynagi } from '../../src/features/sk-train/mum.service';
import {
  IkiliGorunurDurumSemasi,
  IkiliKararGovdesiSemasi,
  IkiliKilitReddiSemasi,
  IkiliOnizlemeDtoSemasi,
  IkiliOnizlemeSorgusuSemasi,
  IlerlemeDtoSemasi,
  KararGovdesiSemasi,
  KayipAynasiDtoSemasi,
  P11OnizlemeDtoSemasi,
  P11OnizlemeSorgusuSemasi,
  P14OnizlemeDtoSemasi,
  TasfiyeKarnesiSemasi,
  TpSlGorunurDurumSemasi,
  TasfiyeSonucSemasi,
  TurAcGovdesiSemasi,
} from '../../src/features/sk-train/train.schema';
import { ANLIK_DENEME, PERP_ONIZLEME_MEMO_MS, TurServisi, kaliplariYukle, motorBaslangicSonucu, motorOku, type TurOrtami } from '../../src/features/sk-train/tur.service';
import type { Prisma } from '@prisma/client';
import { sinyalBul, teklifUygunMu, utcGunAraligi } from '../../src/features/sk-train/kalip/sinyal-seferi';
import { ATR_GECMISI } from '../../src/features/sk-train/atr';
import { acikSinyaller, type TrainSinyalBildirimi, type TrainTurOlayiBildirimi } from '../../src/features/sk-train/sinyal.service';
import { TrainSunucuIsleri, sinyalPushMetni, turOlayiPushMetni } from '../../src/features/sk-train/sunucu.isleri';
import { dersKarti, kalipSuresi, seferSonu, trainHome, trainIlerleme } from '../../src/features/sk-train/ilerleme.service';
import { resetDatabase } from '../utils/resetDatabase';
import express from 'express';
import request from 'supertest';
import errorMiddleware from '../../src/core/middlewares/error';
import { sunucuAcarMi } from '../../src/features/sk-train/kalip.kayit';
import { p05IsaretDersiMi } from '../../src/features/sk-train/kalip/tp-sl-tur';
import {
  BOLGE_RET_NEDENLERI,
  BolgeGorunurDurumSemasi,
  CagriGorunurDurumSemasi,
  DersKartiDtoSemasi,
  KUTU_DEGISTI_NEDENLERI,
  REJIM_DURUMLARI,
  REJIM_KILIT_NEDENLERI,
  RejimGorunurDurumSemasi,
  RejimOnizlemeDtoSemasi,
  AkisRozetiSemasi,
  AkisGorunurDurumSemasi,
  AkisKarariSemasi,
  AkisKarnesiSemasi,
  AkisOnizlemeDtoSemasi,
  P18IzlemeSemasi,
  ItkiGorunurDurumSemasi,
  KABUL_RET_KILIT_NEDENLERI,
  KABUL_RET_OKUMALARI,
  KABUL_RET_RET_NEDENLERI,
  KabulRetGorunurDurumSemasi,
  KabulRetKarariSemasi,
  KabulRetKarnesiSemasi,
  KabulRetOnizlemeDtoSemasi,
  KabulRetOnizlemeSorgusuSemasi,
  KabulRetTurKarnesiSemasi,
  ItkiKarariSemasi,
  ItkiKarnesiSemasi,
  ItkiOnizlemeDtoSemasi,
  ItkiSatiriSemasi,
  ItkiSonucSemasi,
  P16IzlemeSemasi,
  P15IzlemeSemasi,
  SeferDtoSemasi,
  SikismaGorunurDurumSemasi,
  SikismaIcKarariSemasi,
  SikismaKarariSemasi,
  SikismaKarnesiSemasi,
  SikismaOnizlemeDtoSemasi,
  SikismaSonucSemasi,
  TrainHataKoduSemasi,
} from '../../src/features/sk-train/train.schema';

const KOK = path.join(__dirname, '../..');
const DERS_DIZINI = path.join(KOK, 'src/content/sk/train/dersler');
const VEKTOR = (ad: string) => JSON.parse(fs.readFileSync(path.join(KOK, 'tests/sk/train/vektorler', ad), 'utf8'));
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Herhangi = any;
const DERSLER: Record<string, Herhangi> = Object.fromEntries(
  fs.readdirSync(DERS_DIZINI).filter((f) => f.endsWith('.json')).map((f) => {
    const d = JSON.parse(fs.readFileSync(path.join(DERS_DIZINI, f), 'utf8'));
    return [d.id, d];
  }),
);
const sabitler = (id: string): DersSabitleri => DERSLER[id].sabitler;

// ═══ R · kayıt ═════════════════════════════════════════════════════════════

describe('R · kalıp kaydı = kalip/ dizini', () => {
  it('kayıt dizindeki her kalıbı tam bir kez taşır; kalıp nesnesi değişmeden eklerle birleşir', () => {
    const dizin = kaliplariYukle();
    const kayit = trainKalipKaydi();
    expect(kayit.map((k) => k.id).sort()).toEqual(dizin.map((k) => k.id).sort());
    expect(new Set(kayit.map((k) => k.id)).size).toBe(kayit.length);
    for (const k of kayit) {
      const ham = dizin.find((d) => d.id === k.id)!;
      for (const ad of ['dogrula', 'ac', 'ilerlet', 'kararVer', 'canliFiyatGerekir'] as const) expect(k[ad]).toBe(ham[ad]);
      expect(typeof k.seferTanimi).toBe('function');
    }
    expect(KALIP_BAGLARI.map(([k]) => k)).toEqual(expect.arrayContaining([tpSlKalibi, cagriKalibi, likiditeKalibi, tasfiyeKalibi]));
  });
  it('S-P18-2 · `akis` kayıtta (S-P18-0 iskeleti kalktı): bozuk iç karar 400 INVALID_DECISION; durum makinesi `sk-train-p18-kart`', () => {
    const k = trainKalipKaydi().find((x) => x.id === 'akis')!;
    for (const bag of [() => k.dogrula({}, {}), () => k.ac({}, undefined as never, null), () => k.dogrula({}, { islem: 'kart', sym: 'BTCUSDT' })]) {
      expect(bag).toThrow(expect.objectContaining({ kod: 'INVALID_DECISION', http: 400 }));
    }
    expect([k.canliFiyatGerekir, typeof k.kararVer, typeof k.seferTamamMi]).toEqual([false, 'function', 'function']);
  });
  it('S-P17-2 · `kabul-ret` kayıtta (S-P17-0 iskeleti kalktı): sabitsiz ders tanımı kalıp kusuru (RangeError); P04 kancaları + işlem kaydı + önizleme', () => {
    const k = trainKalipKaydi().find((x) => x.id === 'kabul-ret')!;
    expect(() => k.seferTanimi!({}, 'P17')).toThrow(RangeError);
    expect([k.canliFiyatGerekir, typeof k.kararVer, typeof k.kismiVoid, typeof k.uykuda, typeof k.islemKaydiGerekir, typeof k.onizleme, k.sunucuAcar]).toEqual([true, 'function', 'function', 'function', 'function', 'function', undefined]);
  });
  it('S-P16-2 · `itki` kayıtta (S-P16-0 iskeleti kalktı): sabitsiz ders tanımı kalıp kusuru (RangeError), bozuk açılış kalıp kusuru ya da 400', () => {
    const k = trainKalipKaydi().find((x) => x.id === 'itki')!;
    expect(() => k.seferTanimi!({}, 'P16')).toThrow(RangeError);
    expect([k.canliFiyatGerekir, typeof k.kararVer, typeof k.seferTamamMi, k.sunucuAcar!({})]).toEqual([true, 'function', 'function', true]);
  });
  it('S-P15-2 · `sikisma` kayıtta (S-P15-0 iskeleti kalktı): sabitsiz ders tanımı kalıp kusuru (RangeError), bozuk açılış 400 INVALID_DECISION', () => {
    const k = trainKalipKaydi().find((x) => x.id === 'sikisma')!;
    expect(() => k.seferTanimi!({}, 'P15')).toThrow(RangeError);
    expect(() => k.dogrula(sabitler('P03'), {})).toThrow(expect.objectContaining({ kod: 'INVALID_DECISION', http: 400 }));
    expect([k.canliFiyatGerekir, k.piyasa, typeof k.kararVer]).toEqual([true, 'usdm-perp-islem', 'function']);
  });
  it('S-P16-1 · sözleşme: karar gövdesi dört yol (katı); görünür durum · önizleme · nöbet (son itki ≤ 3) · sonuç · karne (puan null) katı', () => {
    for (const yol of ['DOGRUDAN', 'GERI_TEST', 'DINLENME', 'BASARISIZ']) expect(ItkiKarariSemasi.safeParse({ yol }).success).toBe(true);
    for (const g of [{ yol: 'KARARSIZ' }, { yol: 'YOK' }, { yol: 'GIT' }, { yol: 'DOGRUDAN', fazla: 1 }, {}]) expect(ItkiKarariSemasi.safeParse(g).success).toBe(false);
    const ol = { aralikBirim: 1.8, hacimKati: 1.4, govdeYuzdesi: 82 };
    const gd = { sym: 'BTCUSDT', yon: 1, itkiMumMs: 1793836800000, ol, sonKararMs: 1793837760000, yol: null, mumSayisi: 0, kayitBekleniyor: false, turYeri: null };
    expect(ItkiGorunurDurumSemasi.safeParse(gd).success).toBe(true);
    expect(ItkiGorunurDurumSemasi.safeParse({ ...gd, yol: 'YOK', mumSayisi: 12, turYeri: { turNo: 1, yer: 6 } }).success).toBe(true);
    for (const x of [{ ...gd, yol: 'KARARSIZ' }, { ...gd, ol: { ...ol, govdeYuzdesi: 101 } }, { ...gd, fazla: 1 }]) expect(ItkiGorunurDurumSemasi.safeParse(x).success).toBe(false);
    const satir = { sembol: 'BTCUSDT', mumMs: 1793836800000, yon: -1, yol: 'GERI_TEST', j: 7, cagri: true };
    // S-P16-3: j = karar mumu; yol yok / KARARSIZ → null; kararlı yolda zorunlu, ≥ 1 tamsayı; alan eksikse ret
    for (const [x, ok] of [[{ ...satir, yol: 'KARARSIZ', j: null }, true], [{ ...satir, yol: null, j: null }, true], [{ ...satir, j: null }, false], [{ ...satir, yol: 'KARARSIZ', j: 12 }, false], [{ ...satir, yol: null, j: 3 }, false], [{ ...satir, j: 0 }, false], [{ ...satir, j: 1.5 }, false], [{ sembol: 'BTCUSDT', mumMs: 1, yon: 1, yol: 'DOGRUDAN', cagri: false }, false]] as const)
      expect([x, ItkiSatiriSemasi.safeParse(x).success]).toEqual([x, ok]);
    const pay = { DOGRUDAN: 0.3, GERI_TEST: 0.2, DINLENME: 0.1, BASARISIZ: 0.4 };
    const onz = { kalip: 'itki', sonItki: satir, buMum: ol, piyasaYollari: { DOGRUDAN: 3, GERI_TEST: 2, DINLENME: 1, BASARISIZ: 4, KARARSIZ: 1, bekleyen: 1 }, piyasaPayi: pay, piyasaToplam: 12 };
    expect(ItkiOnizlemeDtoSemasi.safeParse(onz).success).toBe(true);
    expect(ItkiOnizlemeDtoSemasi.safeParse({ kalip: 'itki', sonItki: null, buMum: null, piyasaYollari: null, piyasaPayi: null, piyasaToplam: null }).success).toBe(true);
    // S-P16-3: pay KARARSIZ taşımaz, 0–1 oran (yüzde değil); toplam tamsayı; alanlar zorunlu (sunucu her zaman yazar)
    for (const x of [{ ...onz, piyasaPayi: { ...pay, KARARSIZ: 1 } }, { ...onz, piyasaPayi: { ...pay, DOGRUDAN: 30 } }, { ...onz, piyasaToplam: 1.5 }, { ...onz, piyasaToplam: undefined }])
      expect(ItkiOnizlemeDtoSemasi.safeParse(x).success).toBe(false);
    const iz = [{ sembol: 'BTCUSDT', aralikBirim: 210.5, fiyat: 84000, ortHacim: 120, buMum: null, sonItkiler: [satir, satir, satir] }];
    expect(P16IzlemeSemasi.safeParse(iz).success).toBe(true);
    expect(P16IzlemeSemasi.safeParse([{ ...iz[0], sonItkiler: [satir, satir, satir, satir] }]).success).toBe(false);
    expect([SeferDtoSemasi.shape.p16Izleme.safeParse(null).success, SeferDtoSemasi.shape.p16Izleme.safeParse(iz).success]).toEqual([true, true]);
    const sonuc = { sonucTuru: 'GERI_TEST', sayilir: true, yol: 'GERI_TEST', secim: 'DOGRUDAN', isabet: false, j: 3, yon: 1, itkiMumMs: 1793836800000, ust: 84500, alt: 83600, kapanis: 84450, ol, kaynakIzi: 'EKEHBYKZ' };
    expect(ItkiSonucSemasi.safeParse(sonuc).success).toBe(true);
    expect(ItkiSonucSemasi.safeParse({ ...sonuc, sonucTuru: 'KARARSIZ', yol: 'KARARSIZ', isabet: null, j: null }).success).toBe(true);
    for (const x of [{ ...sonuc, netP1x: 0 }, { ...sonuc, secim: 'KARARSIZ' }]) expect(ItkiSonucSemasi.safeParse(x).success).toBe(false);
    const s0 = { n: 0, isabet: 0, iska: 0 };
    const karne = { puanlanan: 6, isabet: 3, tembel: { yol: 'BASARISIZ', isabet: 2 }, kararsiz: 1, kazandi: true, sayilan: 7, secim: { DOGRUDAN: { n: 2, isabet: 1, iska: 1 }, GERI_TEST: s0, DINLENME: s0, BASARISIZ: { n: 4, isabet: 2, iska: 2 }, YOK: s0 }, void: { n: 0 }, cumle: null, puan: null };
    expect(ItkiKarnesiSemasi.safeParse(karne).success).toBe(true);
    for (const x of [{ ...karne, sayilan: -1 }, { ...karne, sayilan: 1.5 }, { ...karne, sayilan: undefined }]) expect(ItkiKarnesiSemasi.safeParse(x).success).toBe(false); // S-P16-3
    for (const x of [{ ...karne, puan: 1 }, { ...karne, tembel: { yol: 'KARARSIZ', isabet: 1 } }, { ...karne, odul: {} }]) expect(ItkiKarnesiSemasi.safeParse(x).success).toBe(false);
  });
  it('S-P18-1 · sözleşme: karar gövdesi iki eylem (W yollanamaz, katı); görünür durumda kilit öncesi hüküm yok; nöbet · piyasa · karne (puan null) katı; kart alanı opsiyonel', () => {
    for (const g of [{ islem: 'kart', sym: 'BTCUSDT' }, { islem: 'sec', okuma: 'H' }, { islem: 'sec', okuma: 'B' }]) expect(AkisKarariSemasi.safeParse(g).success).toBe(true);
    for (const g of [{ islem: 'kart', sym: 'BTCUSDT', W: 1793836800000 }, { islem: 'kart' }, { islem: 'sec', okuma: 'X' }, { islem: 'sec', okuma: 'H', sym: 'BTCUSDT' }, { islem: 'ac', sym: 'BTCUSDT' }, { okuma: 'H' }])
      expect([g, AkisKarariSemasi.safeParse(g).success]).toEqual([g, false]);
    const seri = [{ dakikaMs: 1793836800000, birikimli: 0 }, { dakikaMs: 1793836860000, birikimli: null }];
    const etkin = { sym: 'ETHUSDT', W: 1793836800000, durum: 'CAGRI', sonKararMs: 1793837770000, bant: { fiyatAlt: 3990, fiyatUst: 4010, farkAlt: -120, farkUst: 120 }, seri, deneme: null };
    const ol = { dX: 0.24, pX: -0.5, alinan: 620, satilan: 380, atr: 18.4, okuma: 'D' };
    const defter = { W: 1793835900000, sym: 'BTCUSDT', durum: 'KILITLI', okuma: 'D', secim: 'D', isabet: true, voidNeden: null };
    const gd = { etkinKart: etkin, son: { W: 1793835900000, sym: 'BTCUSDT', secim: 'D', ol, isabet: true }, kartlar: [defter, { ...defter, durum: 'VOID', okuma: null, secim: null, isabet: null, voidNeden: 'nodata' }], turYeri: { turNo: 1, yer: 2 } };
    expect(AkisGorunurDurumSemasi.safeParse(gd).success).toBe(true);
    expect(AkisGorunurDurumSemasi.safeParse({ etkinKart: null, son: null, kartlar: [], turYeri: null }).success).toBe(true);
    for (const x of [
      { ...gd, etkinKart: { ...etkin, okuma: 'H' } }, // hüküm etkin karta sızamaz (K4)
      { ...gd, etkinKart: { ...etkin, ol } },
      { ...gd, etkinKart: { ...etkin, durum: 'KILITLI' } }, // terminal durum etkin kart değil
      { ...gd, son: { W: 1, sym: 'BTCUSDT', secim: 'D', ol: { ...ol, dX: 1.2 }, isabet: true } },
      { ...gd, kartlar: [{ ...defter, voidNeden: 'kapandi' }] },
      { ...gd, fazla: 1 },
    ]) expect(AkisGorunurDurumSemasi.safeParse(x).success).toBe(false);
    const hukum = { W: 1793835900000, sym: 'SOLUSDT', okuma: 'A', dX: -0.31, pX: 0.1 };
    const iz = [{ sembol: 'BTCUSDT', atr: 210.5, mumlar: [{ dakikaMs: 1793836800000, o: 84000, h: 84010, l: 83990, c: 84005 }], serit: seri, olusan: { dakikaMs: 1793836860000, birikimli: 12.5 }, hukumler: [hukum, { W: 1793835000000, sym: 'BTCUSDT', kesik: true }], pencere: { W: 1793836800000, dX: 0.15, pX: 0.16, alinan: 25.61, satilan: 19.07, hacim: 44.68 } }];
    expect(P18IzlemeSemasi.safeParse(iz).success).toBe(true);
    expect(P18IzlemeSemasi.safeParse([{ ...iz[0], atr: null, olusan: null, hukumler: [], pencere: null }]).success).toBe(true);
    // X223 (add-only): `pencere` zorunlu anahtar (null olabilir), ATR yoksa pX null; hüküm taşımaz
    expect(P18IzlemeSemasi.safeParse([{ ...iz[0], pencere: { ...iz[0]!.pencere, pX: null } }]).success).toBe(true);
    for (const x of [[{ ...iz[0], pencere: undefined }], [{ ...iz[0], pencere: { ...iz[0]!.pencere, okuma: 'H' } }], [{ ...iz[0], pencere: { ...iz[0]!.pencere, dX: -1.5 } }], [{ ...iz[0], pencere: { ...iz[0]!.pencere, hacim: undefined } }], [{ ...iz[0], pencere: { ...iz[0]!.pencere, hacim: -1 } }]]) expect(P18IzlemeSemasi.safeParse(x).success).toBe(false);
    for (const x of [[{ ...iz[0], hukumler: [{ ...hukum, kesik: true }] }], [{ ...iz[0], fazla: 1 }]]) expect(P18IzlemeSemasi.safeParse(x).success).toBe(false);
    expect([SeferDtoSemasi.shape.p18Izleme.safeParse(null).success, SeferDtoSemasi.shape.p18Izleme.safeParse(iz).success]).toEqual([true, true]);
    // X132: `piyasaPayi` zorunlu (null olabilir); oran 0–1, okuma başına null olabilir, fazla anahtar yok
    const pay = { H: 1, A: 0, D: 0, B: null };
    expect(AkisOnizlemeDtoSemasi.safeParse({ kalip: 'akis', piyasa: [hukum, { W: 1, sym: 'ETHUSDT', kesik: true }], piyasaPayi: pay }).success).toBe(true);
    expect(AkisOnizlemeDtoSemasi.safeParse({ kalip: 'akis', piyasa: null, piyasaPayi: null }).success).toBe(true);
    expect(AkisOnizlemeDtoSemasi.safeParse({ kalip: 'akis', piyasa: Array(3 * 672 + 1).fill(hukum), piyasaPayi: pay }).success).toBe(false);
    for (const p of [undefined, { ...pay, H: 1.01 }, { ...pay, A: -0.1 }, { ...pay, KESIK: 0 }, { H: 1, A: 0, D: 0 }]) {
      expect(AkisOnizlemeDtoSemasi.safeParse({ kalip: 'akis', piyasa: [hukum], piyasaPayi: p }).success).toBe(false);
    }
    const s0 = { n: 0, isabet: 0 };
    const karne = { sayilan: 6, isabet: 4, tembel: { okuma: 'H', isabet: 3 }, kazandi: true, secim: { H: { n: 3, isabet: 2 }, A: { n: 2, isabet: 1 }, D: { n: 1, isabet: 1 }, B: s0 }, piyasa: { H: 3, A: 1, D: 1, B: 1 }, secilmedi: 1, void: { n: 2, nodata: 1, offline: 1 }, cumle: null, puan: null };
    // S-P18-2 T1 (orkestra 11-08): karne = tur + ders + puan (P17 emsali); tur SURESI_DOLDU'da rozet + süre satırı (İ1); ders `sefer` taşır.
    const sureSatiri = { anahtar: 'train:p18.sure.kapandi', degerler: { p1: { tur: 'sayi', deger: 1, ondalik: 0 }, p2: { tur: 'sayi', deger: 14, ondalik: 0 } } };
    const tam = { tur: karne, ders: { ...karne, sefer: 2 }, puan: null };
    expect(AkisKarnesiSemasi.safeParse(tam).success).toBe(true);
    expect(AkisKarnesiSemasi.safeParse({ ...tam, tur: { ...karne, rozet: 'SURESI_DOLDU', sureSatiri } }).success).toBe(true);
    for (const x of [
      karne, { ...tam, puan: 1 }, { ...tam, tur: { ...karne, puan: 1 } }, { ...tam, tur: { ...karne, tembel: { okuma: 'X', isabet: 1 } } },
      { ...tam, tur: { ...karne, secim: { ...karne.secim, YOK: s0 } } }, { ...tam, odul: {} }, { ...tam, ders: karne }, { ...tam, tur: { ...karne, rozet: 'BITTI' } },
      { ...tam, ders: { ...karne, sefer: 1, rozet: 'SURESI_DOLDU' } },
    ]) expect(AkisKarnesiSemasi.safeParse(x).success).toBe(false);
    const kartAlani = DersKartiDtoSemasi.shape.akis;
    for (const v of [undefined, null, { sayi: 6, sembolSayisi: 3, aralik: '15m' }]) expect([v, kartAlani.safeParse(v).success]).toEqual([v, true]);
    for (const v of [{ sayi: 6, sembolSayisi: 3, aralik: '7m' }, { sayi: 0, sembolSayisi: 3, aralik: '15m' }, { aralik: '15m', sembolSayisi: 3 }]) expect([v, kartAlani.safeParse(v).success]).toEqual([v, false]);
  });
  it('S-P18-1 · i18n: 54 P18 anahtarı EN + TR aynı yer tutucularla; Onay 243 ONAY → defterde değil; iki çoğul; ortak rol sözleri P10 karne · P15 · P16 · P03 · ikiplan anahtarlarında (kopya yok)', () => {
    const oku = (d: string) => JSON.parse(fs.readFileSync(path.join(__dirname, `../../src/content/sk/i18n/${d}/train.json`), 'utf8')) as Record<string, string>;
    const [EN, TR] = [oku('en'), oku('tr')];
    // S-P18-2: `p18.sure.*` (süre tavanı zil satırları) ayrı TR Onay bekler; Onay 243 kümesi 54 satır olarak kalır.
    // X63: `p18.olay.*` · `p18.void.offline` · `p18.okumaKisa` ayrı TR Onay (255) bekler; Onay 243 kümesine girmez.
    // X200 (KARAR 155): `p18.siradaki` Onay 280 ile onaylı doğdu → kendi kaydı (aşağıda); Onay 243 kümesine girmez.
    const p18 = (j: Record<string, string>) => Object.keys(j).filter((k) => k.startsWith('p18.') && !k.startsWith('p18.sure.') && !k.startsWith('p18.olay.') && k !== 'p18.void.offline' && k !== 'p18.okumaKisa' && k !== 'p18.siradaki').sort();
    expect(p18(EN)).toEqual(p18(TR));
    expect(p18(EN)).toHaveLength(54);
    // X200-sayım: S-P18-1 kümesi + Onay 280 = 55 P18 anahtarı (süre/olay/void/okumaKisa ayrı onaylarda).
    const p18Hepsi = (j: Record<string, string>) => [...p18(j), 'p18.siradaki'].filter((k) => k in j).sort();
    expect([p18Hepsi(EN).length, p18Hepsi(TR).length]).toEqual([55, 55]);
    expect([EN['p18.siradaki'], TR['p18.siradaki']]).toEqual(['NEXT', 'SIRADAKİ']); // Onay 280 baytı
    const yt = (v: string) => (v.match(/\{\{p\d\}\}/g) ?? []).sort();
    for (const k of p18(EN)) expect([k, yt(TR[k]!)]).toEqual([k, yt(EN[k]!)]);
    const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '../../src/content/sk/index.json'), 'utf8'));
    expect(p18(TR).map((k) => `train:${k}`).filter((k) => manifest.i18n.onaysiz.tr.includes(k))).toEqual([]); // Onay 243 ONAY
    expect([manifest.i18n.cogul['train:p18.kart.sefer'], manifest.i18n.cogul['train:p18.sayac']]).toEqual(['p1', 'p1']);
    expect(['H', 'A', 'D', 'B'].map((o) => [EN[`p18.okuma.${o}`], TR[`p18.okuma.${o}`]])).toEqual([['HARMONY', 'UYUM'], ['ABSORPTION', 'EMİLİM'], ['DIVERGENCE', 'AYRIŞMA'], ['BALANCE', 'DENGE']]);
    // pilot :755 bant satırı — sabitler yer tutucuda (D_FLAT · P_FLAT p18.json'dan), TR yüzde işareti önde (KARAR 52)
    expect([EN['p18.bant'], TR['p18.bant']]).toEqual(['Bands: flat < {{p1}} units · no push < {{p2}}%', 'Bantlar: yatay < {{p1}} birim · itiş yok < %{{p2}}']);
    for (const k of ['p10.karne.puanlanan', 'p10.karne.isabetin', 'p10.karne.tembel', 'p10.karne.kazandi', 'p10.karne.evet', 'p10.karne.hayir', 'p10.karne.baslik', 'p10.isabet', 'p10.iska', 'p10.sayac.tur', 'p10.sonrakiTur', 'p15.basla', 'p15.fiyat', 'p15.secimYok', 'p15.sectin', 'p15.kayitBekleniyor', 'p15.secHerYerde', 'p15.griSatir', 'p15.tur', 'p15.void.offline', 'p16.aralikBirim', 'p16.piyasa', 'p16.kayitBorsa', 'p16.secimsiz', 'p16.tablo.pay', 'p16.cagrisiz', 'p16.ucCoin', 'p16.karne.tembelSecim', 'p03.secilmedi', 'ikiplan.secimin', 'durum.void', 'p07.cevrimdisiKisa'])
      expect([k, typeof EN[k], typeof TR[k]]).toEqual([k, 'string', 'string']);
    const p18Degerleri = new Set(p18(EN).map((k) => EN[k]));
    for (const ortak of ['HIT', 'MISS', 'SCORED', 'YOUR HITS', 'LAZY HITS', 'LAZY PICK', 'ROUND WON', 'NO CHOICE', 'No choice', 'OFFLINE', 'VOID · NO DATA', 'START WATCH', 'PRICE', 'RANGE UNIT', 'WAITING FOR RECORD', 'YOUR PICK', 'SHARE', 'no call', 'USDT · 15M', 'Waiting for the exchange record', 'No choice in time. Not counted.'])
      expect([ortak, p18Degerleri.has(ortak)]).toEqual([ortak, false]);
  });
  it('S-P16-1 · i18n: 56 P16 anahtarı EN + TR aynı yer tutucularla; Onay 235 ONAY → defterde değil; ortak rol sözleri P10 karne · P09 · P15 · P03 anahtarlarında (kopya yok)', () => {
    const oku = (d: string) => JSON.parse(fs.readFileSync(path.join(__dirname, `../../src/content/sk/i18n/${d}/train.json`), 'utf8')) as Record<string, string>;
    const [EN, TR] = [oku('en'), oku('tr')];
    const P16_1N = new Set(['p16.kapanisNotu', 'p16.okunuyor', 'p16.kararYok', 'p16.kararMumu', 'p16.cagri.satir', 'p16.karakter.bekliyor']); // S-P16-1n: ayrı test, kendi Onay'ı
    const p16 = (j: Record<string, string>) => Object.keys(j).filter((k) => k.startsWith('p16.') && !P16_1N.has(k)).sort();
    expect(p16(EN)).toEqual(p16(TR));
    expect(p16(EN)).toHaveLength(56);
    const yt = (v: string) => (v.match(/\{\{p\d\}\}/g) ?? []).sort();
    for (const k of p16(EN)) expect([k, yt(TR[k]!)]).toEqual([k, yt(EN[k]!)]);
    const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '../../src/content/sk/index.json'), 'utf8'));
    expect(p16(TR).map((k) => `train:${k}`).filter((k) => manifest.i18n.onaysiz.tr.includes(k))).toEqual([]); // Onay 235 ONAY
    expect([EN['p16.yol.DOGRUDAN'], EN['p16.yol.BASARISIZ'], TR['p16.yol.GERI_TEST'], TR['p16.yol.DINLENME']]).toEqual(['STRAIGHT ON', 'IT FAILS', 'GERİ TEST, DEVAM', 'DİNLENME, DEVAM']);
    for (const k of ['p10.karne.puanlanan', 'p10.karne.isabetin', 'p10.karne.tembel', 'p10.karne.kazandi', 'p10.karne.evet', 'p10.karne.hayir', 'p10.karne.baslik', 'p10.isabet', 'p10.iska', 'p10.isabetOrani', 'p09.durum.mixed', 'p15.fiyat', 'p15.ust', 'p15.alt', 'p15.secimYok', 'p15.sectin', 'p15.kayitBekleniyor', 'p15.sekme.kayit', 'p15.secHerYerde', 'p15.griSatir', 'p15.basla', 'p15.tur', 'p03.secilmedi', 'p03.tablo.secim', 'p03.karakter.sayilan', 'durum.void', 'p07.cevrimdisiKisa'])
      expect([k, typeof EN[k], typeof TR[k]]).toEqual([k, 'string', 'string']);
    const p16Degerleri = new Set(p16(EN).map((k) => EN[k]));
    for (const ortak of ['HIT', 'MISS', 'SCORED', 'LAZY HITS', 'ROUND WON', 'UNDECIDED', 'NO CHOICE', 'OFFLINE', 'VOID · NO DATA', 'START WATCH', 'PRICE']) expect([ortak, p16Degerleri.has(ortak)]).toEqual([ortak, false]);
  });
  it('S-P16-1n · i18n: kart satırı (çoğul) + 5 ara hâl sözü pilot P16-T106 baytında, Onay 242 ONAY → defterde değil; kart.itki çoğulu p1', () => {
    const oku = (d: string) => JSON.parse(fs.readFileSync(path.join(__dirname, `../../src/content/sk/i18n/${d}/train.json`), 'utf8')) as Record<string, string>;
    const [EN, TR] = [oku('en'), oku('tr')];
    const B: Record<string, [string, string]> = {
      'kart.itki_one': ['{{p1}} IMPULSE · {{p2}} COINS · {{p3}}', '{{p1}} İTKİ · {{p2}} COIN · {{p3}}'],
      'kart.itki_other': ['{{p1}} IMPULSES · {{p2}} COINS · {{p3}}', '{{p1}} İTKİ · {{p2}} COIN · {{p3}}'],
      'p16.kapanisNotu': ['Closes only · {{p1}} candles or no score', 'Yalnız kapanış · {{p1}} mumda yoksa puansız'],
      'p16.okunuyor': ['Reading candle {{p1}}/{{p2}}', 'Mum {{p1}}/{{p2}} okunuyor'],
      'p16.kararYok': ['No decision in {{p1}} candles · no score', '{{p1}} mumda karar yok · puan yok'],
      'p16.kararMumu': ['Decided at candle {{p1}}', 'Karar {{p1}}. mumda'],
      'p16.cagri.satir': ['Candle {{p1}} closed at {{p2}}, range {{p3}}–{{p4}}. What comes next?', 'Mum {{p1}} {{p2}} kapandı, aralık {{p3}}–{{p4}}. Sırada ne var?'],
    };
    for (const [k, [en, tr]] of Object.entries(B)) expect([k, EN[k], TR[k]]).toEqual([k, en, tr]);
    // Pilot kare 1 baytı (p1 = 6, p2 = 3, p3 = `train:p11.mum.15m`): «6 IMPULSES · 3 COINS · 15M» / «6 İTKİ · 3 COIN · 15DK».
    const doldur = (s: string, p: string[]) => p.reduce((a, v, i) => a.replace(`{{p${i + 1}}}`, v), s);
    expect([doldur(EN['kart.itki_other']!, ['6', '3', EN['p11.mum.15m']!]), doldur(TR['kart.itki_other']!, ['6', '3', TR['p11.mum.15m']!])]).toEqual(['6 IMPULSES · 3 COINS · 15M', '6 İTKİ · 3 COIN · 15DK']);
    expect([EN['kart.itki'], TR['kart.itki']]).toEqual([undefined, undefined]);
    const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '../../src/content/sk/index.json'), 'utf8'));
    expect(manifest.i18n.cogul['train:kart.itki']).toBe('p1');
    expect(Object.keys(B).map((k) => `train:${k}`).filter((k) => manifest.i18n.onaysiz.tr.includes(k))).toEqual([]); // Onay 242 ONAY
  });
  it('S-P16-3 · i18n: karne bekleme satırı `p16.karakter.bekliyor` pilot P16-T106 :823 baytında (ROUND 6 yazılı, P15 emsali biçim); Onay 247 ONAY → defterde değil', () => {
    const oku = (d: string) => JSON.parse(fs.readFileSync(path.join(__dirname, `../../src/content/sk/i18n/${d}/train.json`), 'utf8')) as Record<string, string>;
    const [EN, TR] = [oku('en'), oku('tr')];
    expect([EN['p16.karakter.bekliyor'], TR['p16.karakter.bekliyor']]).toEqual(['The sentence comes after 6 called impulses, from your own calls.', 'Cümle 6 çağrılı itkiden sonra, senin çağrılarınla gelir.']);
    expect([EN['p15.karakter.bekliyor']!.startsWith('The sentence comes after '), TR['p15.karakter.bekliyor']!.startsWith('Cümle ')]).toEqual([true, true]); // aynı rol, aynı biçim
    const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '../../src/content/sk/index.json'), 'utf8'));
    expect(manifest.i18n.onaysiz.tr).not.toContain('train:p16.karakter.bekliyor'); // Onay 247 ONAY
  });
  it('S-P17-1 · sözleşme: karar gövdesi çizim + okuma (zorunlu, katı); ret nedenleri P04 dördü + ZIYARET_YOK; görünür durum · tur/ders karnesi katı (puan null)', () => {
    expect([...KABUL_RET_OKUMALARI]).toEqual(['KABUL', 'RET']);
    expect([...KABUL_RET_RET_NEDENLERI]).toEqual([...BOLGE_RET_NEDENLERI, 'ZIYARET_YOK']);
    const cizim = { a: 84000, b: 84200, dokunus: false };
    for (const okuma of ['KABUL', 'RET']) expect(KabulRetKarariSemasi.safeParse({ cizim, okuma }).success).toBe(true);
    for (const g of [{ cizim }, { cizim, okuma: 'acc' }, { cizim, okuma: 'KABUL', ol: { fitil: 0.5 } }, { cizim: { ...cizim, fazla: 1 }, okuma: 'RET' }, { okuma: 'RET' }])
      expect(KabulRetKarariSemasi.safeParse(g).success).toBe(false);
    const ol = { fitil: 0.62, govde1: 3, govde4: 1, ziyaret: 2 };
    const z = {
      id: 'z1', n: 1, round: 1, y0: 84000, y1: 84200, side: 'S', st: 'wait', okuma: 'RET', ol, lockT: 1793836800000, bitisMs: 1794096000000,
      touchT: null, resT: null, closes: null, lockP: 84600, touchP: null, atr: 420, wAtr: 0.48, dAtr: 0.95, best: null, bestAtr: null,
      tutmaEsigi: 84620, kirilmaKapanisi: 84000, puanMumu: 6, uzaklik: { fiyat: 400, atr: 0.95 }, dogru: null, olay: null,
    };
    const sayac = { acik: 1, puanlanan: 0, dogru: 0, serbest: 2 };
    const gd = { bolgeler: [z], kayitBekleniyor: false, sayac, atr: 418.6, turYeri: { turNo: 1, yer: 1 }, canli: { fiyat: 84600, zamanMs: 1793836860000 } };
    expect(KabulRetGorunurDurumSemasi.safeParse(gd).success).toBe(true);
    const held = { ...z, st: 'held', touchT: 1793840400000, touchP: 84200, resT: 1793844000000, closes: 1, best: 430, bestAtr: 1.02, bitisMs: null, uzaklik: null, dogru: true };
    expect(KabulRetGorunurDurumSemasi.safeParse({ ...gd, bolgeler: [held, { ...z, id: 'z2', n: 2, ol: { ...ol, fitil: null } }], canli: null, atr: null }).success).toBe(true);
    // Q1 önizleme: taslak kilitten önce Server'dan (kıstırılmış aralık + ret nedeni); sorgu üçü birlikte ya da hiçbiri
    expect([...KABUL_RET_KILIT_NEDENLERI]).toEqual(['MAXZ', 'TUR_DOLU', 'HAZIR_DEGIL', 'OFFLINE']);
    for (const q of [{}, { a: '84000', b: '84200', dokunus: '0' }, { a: '84000', b: '84000', dokunus: '1' }]) expect([q, KabulRetOnizlemeSorgusuSemasi.safeParse(q).success]).toEqual([q, true]);
    for (const q of [{ a: '84000' }, { a: '84000', b: '84200' }, { dokunus: '1' }, { a: '-1', b: '2', dokunus: '0' }, { a: '1', b: '2', dokunus: 'evet' }, { a: '1', b: '2', dokunus: '0', okuma: 'RET' }])
      expect([q, KabulRetOnizlemeSorgusuSemasi.safeParse(q).success]).toEqual([q, false]);
    const taslak = { y0: 84000, y1: 84105, side: 'S', wAtr: 0.25, dAtr: 1.18, ret: null };
    const on = { kalip: 'kabul-ret', canli: { fiyat: 84600, zamanMs: 1793836860000 }, atr: 418.6, kilitAcik: true, neden: null, serbest: 3, taslak };
    expect(KabulRetOnizlemeDtoSemasi.safeParse(on).success).toBe(true);
    expect(KabulRetOnizlemeDtoSemasi.safeParse({ ...on, taslak: { ...taslak, ret: 'ZIYARET_YOK' } }).success).toBe(true);
    expect(KabulRetOnizlemeDtoSemasi.safeParse({ ...on, canli: null, atr: null, kilitAcik: false, neden: 'OFFLINE', taslak: null }).success).toBe(true);
    expect(KabulRetOnizlemeDtoSemasi.safeParse({ ...on, atr: null, kilitAcik: false, neden: 'HAZIR_DEGIL', taslak: null, kilitMum: 21 }).success).toBe(true);
    for (const x of [{ ...on, kalip: 'bolge' }, { ...on, neden: 'ZIYARET_YOK' }, { ...on, taslak: { ...taslak, ret: 'OFFLINE' } }, { ...on, taslak: { ...taslak, ol } }, { ...on, serbest: undefined }])
      expect(KabulRetOnizlemeDtoSemasi.safeParse(x).success).toBe(false);
    for (const x of [
      { ...gd, bolgeler: [{ ...z, okuma: null }] }, { ...gd, bolgeler: [{ ...z, turns: 0 }] }, { ...gd, bolgeler: [{ ...z, st: 'turned' }] },
      { ...gd, bolgeler: [{ ...z, ol: { ...ol, fitil: 1.2 } }] }, { ...gd, bolgeler: [{ ...z, ol: { ...ol, ziyaret: 0 } }] }, { ...gd, bolgeler: [{ ...z, ol: { ...ol, inK: 4 } }] },
      { ...gd, kayitBekleniyor: undefined }, { ...gd, fazla: 1 }, { ...gd, atr: undefined }, { ...gd, atr: 0 }, { ...gd, sayac: { ...sayac, serbest: -1 } }, { ...gd, sayac: { acik: 1, puanlanan: 0, dogru: 0 } },
    ])
      expect(KabulRetGorunurDurumSemasi.safeParse(x).success).toBe(false);
    const tk = { okunan: 3, ulasti: 2, dogru: { a: 1, b: 2 }, retDondu: { a: 1, b: 1 }, kabulDonmedi: { a: 0, b: 1 }, kilitAtrOrt: 415.2, void: { n: 1 }, cumle: null, puan: null };
    expect(KabulRetTurKarnesiSemasi.safeParse(tk).success).toBe(true);
    expect(KabulRetTurKarnesiSemasi.safeParse({ ...tk, okunan: 0, ulasti: 0, dogru: { a: 0, b: 0 }, kilitAtrOrt: null }).success).toBe(true);
    for (const x of [{ ...tk, puan: 1 }, { ...tk, odul: {} }, { ...tk, kilitAtrOrt: 0 }, { ...tk, dogru: { a: 1 } }]) expect(KabulRetTurKarnesiSemasi.safeParse(x).success).toBe(false);
    const dk = { okunan: 6, puanlanan: 4, dogruSayisi: 3, dogru: { ok: 3, n: 4 }, ortFitil: 0.55, ortZiyaret: 1.75, hicUlasilmadi: 1, kilitAtrOrt: 401.5, cumle: null, puan: null };
    expect(KabulRetKarnesiSemasi.safeParse(dk).success).toBe(true);
    expect(KabulRetKarnesiSemasi.safeParse({ ...dk, puanlanan: 2, dogruSayisi: 1, dogru: null, ortFitil: null, ortZiyaret: null, kilitAtrOrt: null }).success).toBe(true);
    for (const x of [{ ...dk, dogru: { ok: 1, n: 2 } }, { ...dk, ortZiyaret: 0.5 }, { ...dk, puan: 0 }, { ...dk, fazla: 1 }]) expect(KabulRetKarnesiSemasi.safeParse(x).success).toBe(false);
  });
  it('S-P17-1 · i18n: 64 P17 anahtarı EN + TR aynı yer tutucularla, Onay 248 ile defterde değil; ret anahtarları = KABUL_RET_RET_NEDENLERI; ortak rol sözleri var olan anahtarda (kopya yok)', () => {
    const oku = (d: string) => JSON.parse(fs.readFileSync(path.join(__dirname, `../../src/content/sk/i18n/${d}/train.json`), 'utf8')) as Record<string, string>;
    const [EN, TR] = [oku('en'), oku('tr')];
    const p17 = (j: Record<string, string>) => Object.keys(j).filter((k) => k.startsWith('p17.')).sort();
    expect(p17(EN)).toEqual(p17(TR));
    expect(p17(EN)).toHaveLength(64);
    const yt = (v: string) => (v.match(/\{\{p\d\}\}/g) ?? []).sort();
    for (const k of p17(EN)) expect([k, yt(TR[k]!)]).toEqual([k, yt(EN[k]!)]);
    const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '../../src/content/sk/index.json'), 'utf8'));
    expect(p17(TR).map((k) => `train:${k}`).filter((k) => manifest.i18n.onaysiz.tr.includes(k))).toEqual([]); // Onay 248 ONAY (S-P17-1m)
    expect(p17(EN).filter((k) => k.startsWith('p17.ret.')).map((k) => k.slice('p17.ret.'.length)).sort()).toEqual([...KABUL_RET_RET_NEDENLERI].sort());
    // önizleme kilit sebebi → söz: MAXZ · TUR_DOLU `p17.ret.*` (400 ile aynı anlam), HAZIR_DEGIL · OFFLINE `p17.kilit.*`
    for (const n of KABUL_RET_KILIT_NEDENLERI) expect([n, [`p17.ret.${n}`, `p17.kilit.${n}`].filter((k) => k in EN).length]).toEqual([n, 1]);
    expect(p17(EN).filter((k) => k.startsWith('p17.okuma.')).map((k) => k.slice('p17.okuma.'.length)).sort()).toEqual([...KABUL_RET_OKUMALARI].sort());
    expect([EN['p17.durum.held'], EN['p17.durum.broken'], TR['p17.durum.held'], TR['p17.durum.broken']]).toEqual(['TURNED', 'THROUGH', 'DÖNDÜ', 'GEÇTİ']);
    expect([EN['p17.olay.void'], TR['p17.olay.void']]).toEqual(['{{p1}}: no trade record for its touch. VOID, no points.', '{{p1}}: değme anının işlem kaydı yok. VOID, puan yok.']);
    for (const k of ['p04.taraf.S', 'p04.taraf.R', 'durum.bekliyor', 'p04.durum.eval', 'p04.durum.flat', 'p04.durum.expired', 'durum.void', 'p04.bos.baslik', 'p04.degdi', 'p04.uzaklik', 'p04.olay.degdi', 'p04.tablo.bolge', 'p04.tablo.sonuc', 'p11.mum', 'p09.dogru', 'p09.yanlis', 'p09.segment.1h', 'p09.tur', 'p09.henuzTurYok', 'p09.turKapanisi', 'p09.seriSatiri', 'p09.tumTurlar', 'p09.dogruOkuma', 'p09.puanlanan', 'durum.acik', 'etiket.seri', 'kok.apple', 'kart.tur.ALGI'])
      expect([k, typeof EN[k], typeof TR[k]]).toEqual([k, 'string', 'string']);
    const p17Degerleri = new Set(p17(EN).map((k) => EN[k]));
    for (const ortak of ['SUPPORT', 'RESISTANCE', 'WAITING', 'SCORING', 'NO REACTION', 'NOT TESTED', 'VOID · NO DATA', 'NO ZONES YET', 'TOUCHED', 'DISTANCE TO FIRST TOUCH', 'ZONE', 'RESULT', 'CANDLE', 'RIGHT', 'WRONG', '1H', 'Round close', 'ALL ROUNDS', 'READ RIGHT', 'SCORED', 'NO ROUND YET', 'OPEN', 'Education · VIRTUAL $ · not investment advice'])
      expect([ortak, p17Degerleri.has(ortak)]).toEqual([ortak, false]);
  });
  it('S-P15-1 · sözleşme: akış rozeti sınıfı sayılarla tutarlı (pilot sırası); oyuncu gövdesi rozet taşıyamaz; görünür durum katı', () => {
    const R = (sinif: string, s: number | null, k: number | null, kismi: boolean) =>
      ({ sinif, sikisan$: s, karsi$: k, nSikisan: s === null ? null : 1, nKarsi: k === null ? null : 1, kismi });
    // pilot `flowClass` (P15-T099:493): okuma yok → part · kismi → part · sıkışan > 0 ∧ > karşı → on · değilse off
    for (const [r, ok] of [
      [R('part', null, null, true), true], [R('on', 5, 4, false), true], [R('off', 4, 4, false), true], [R('off', 0, 0, false), true],
      [R('part', 9, 1, true), true], [R('on', 9, 1, true), false], [R('off', 9, 1, false), false], [R('on', 4, 4, false), false],
      [R('part', null, null, false), false], [R('part', 5, null, true), false], [R('on', 0, 0, false), false],
    ] as const) expect([r, AkisRozetiSemasi.safeParse(r).success]).toEqual([r, ok]);
    expect(AkisRozetiSemasi.safeParse({ ...R('on', 5, 4, false), fazla: 1 }).success).toBe(false);
    // oyuncu gövdesi: yalnız GIT · TERS · GEC; rozet/taker/YOK gönderemez (d1 E2: rozeti yalnız sunucu yazar)
    for (const secim of ['GIT', 'TERS', 'GEC']) expect(SikismaKarariSemasi.safeParse({ secim }).success).toBe(true);
    for (const g of [{ secim: 'YOK' }, { secim: 'GIR' }, { secim: 'BEKLE' }, { secim: 'GIT', akis: R('on', 5, 4, false) }, { secim: 'GIT', takerPayi: 0.5 }, {}])
      expect(SikismaKarariSemasi.safeParse(g).success).toBe(false);
    // iç karar: rozet + taker payı (0…1 ya da null)
    expect(SikismaIcKarariSemasi.safeParse({ akis: R('part', null, null, true), takerPayi: null }).success).toBe(true);
    for (const t of [-0.1, 1.01, Number.NaN]) expect(SikismaIcKarariSemasi.safeParse({ akis: R('off', 0, 0, false), takerPayi: t }).success).toBe(false);
    // görünür durum (senkron, donmuş rozet)
    expect(Object.keys(SikismaGorunurDurumSemasi.shape).sort()).toEqual(['akis', 'puanMumu', 'puanlanan', 'secim', 'sonKararMs', 'takerPayi', 'turYeri']);
    const gd = { secim: 'TERS', sonKararMs: 1793840000000, puanlanan: 2, puanMumu: 5, akis: R('on', 5, 4, false), takerPayi: 0.62, turYeri: { turNo: 1, yer: 3 } };
    expect(SikismaGorunurDurumSemasi.safeParse(gd).success).toBe(true);
    expect(SikismaGorunurDurumSemasi.safeParse({ ...gd, secim: null, akis: null, takerPayi: null, turYeri: null }).success).toBe(true);
    for (const x of [{ ...gd, secim: 'GIR' }, { ...gd, dogrulandi: true }, { ...gd, akis: R('on', 4, 4, false) }]) expect(SikismaGorunurDurumSemasi.safeParse(x).success).toBe(false);
    // önizleme: yalnız akış kapsamı
    expect(SikismaOnizlemeDtoSemasi.safeParse({ kalip: 'sikisma', akisKapsam: { tam: false, kapsamBas: 1793836800000 } }).success).toBe(true);
    expect(SikismaOnizlemeDtoSemasi.safeParse({ kalip: 'sikisma', akisKapsam: null }).success).toBe(true);
    expect(SikismaOnizlemeDtoSemasi.safeParse({ kalip: 'cagri', akisKapsam: null }).success).toBe(false);
  });
  it('S-P15-1 · sözleşme: `p15Izleme` (P03 ızgara satırı ortak, son emir ≤ 4) SeferDto\'da; sonuç P03\'ün BEKLE/karşı olgu alanlarını taşımaz; karne iki tablo + puan null', () => {
    const satir = { sembol: 'BTCUSDT', ust: 101, alt: 99, fiyat: 100, yukariUzaklik: { yuzde: 1, fiyat: 1 }, asagiUzaklik: { yuzde: 1, fiyat: 1 }, hal: 'izliyor', disariYon: null, puanlanan: null, puanMumu: 5, olayMumuMs: null };
    const emir = { sembol: 'BTCUSDT', taraf: 'short', usd: 12000, zamanMs: 1793840000000 };
    const iz = {
      satirlar: [satir], akisKapsam: { tam: true, kapsamBas: 1793836800000 }, sonEmirler: [emir, emir, emir, emir],
      buMum: [{ sembol: 'BTCUSDT', mumMs: 1793839500000, short$: 12000, long$: 0, nShort: 1, nLong: 0, kismi: false, takerPayi: 0.55 }],
      cagriRozeti: { sembol: 'BTCUSDT', kirilimMumMs: 1793839500000, yon: 1, akis: { sinif: 'on', sikisan$: 12000, karsi$: 0, nSikisan: 1, nKarsi: 0, kismi: false }, takerPayi: null },
    };
    expect(P15IzlemeSemasi.safeParse(iz).success).toBe(true);
    for (const x of [{ ...iz, sonEmirler: [emir, emir, emir, emir, emir] }, { ...iz, sonEmirler: [{ ...emir, taraf: 'BUY' }] }, { ...iz, satirlar: [{ ...satir, hal: 'kayit' }] }, { ...iz, fazla: 1 }])
      expect(P15IzlemeSemasi.safeParse(x).success).toBe(false);
    expect(SeferDtoSemasi.shape.p15Izleme.safeParse(null).success).toBe(true);
    expect(SeferDtoSemasi.shape.p15Izleme.safeParse(iz).success).toBe(true);
    // sonuç: P03 bitir alanları − (dogrulandi, ortHacim, kirilimHacmi, kirilimKapanisi, karsiOlgu) + akis, takerPayi
    const sonuc = {
      sonucTuru: 'tuttu', sayilir: true, secim: 'GIT', yon: 1, seviye: 101, ust: 101, alt: 99, kirilimFiyati: 101.2, acildiMs: 1793839600000,
      sonKararMs: 1793839660000, secimMs: 1793839630000, giris: 101.3, cikis: 102, cikisMumMs: 1793843100000, tuttu: true, islem: true,
      brutP1x: 691, ucretGirisP1x: 100, ucretCikisP1x: 101, netP1x: 490, basaBasYuzdesi: 0.2, akis: iz.cagriRozeti.akis, takerPayi: 0.55, kaynakIzi: 'EKEHBYKZ',
    };
    expect(SikismaSonucSemasi.safeParse(sonuc).success).toBe(true);
    expect(SikismaSonucSemasi.safeParse({ ...sonuc, secim: 'YOK', sayilir: false, secimMs: null, giris: null, islem: false, brutP1x: null, ucretGirisP1x: 0, ucretCikisP1x: 0, netP1x: null, akis: null, takerPayi: null }).success).toBe(true);
    for (const fazla of ['dogrulandi', 'ortHacim', 'kirilimHacmi', 'kirilimKapanisi', 'karsiOlgu']) expect(SikismaSonucSemasi.safeParse({ ...sonuc, [fazla]: null }).success).toBe(false);
    expect(SikismaSonucSemasi.safeParse({ ...sonuc, secim: 'BEKLE' }).success).toBe(false);
    // karne: akış × (N · TUT · DÖN), seçim × (N · NET), toplamlar sunucuda, puan null (KARAR 32 a/148)
    const say = { n: 1, tuttu: 1, geriDondu: 0 };
    const karne = {
      akis: { on: say, off: { n: 0, tuttu: 0, geriDondu: 0 }, part: { n: 0, tuttu: 0, geriDondu: 0 } },
      secim: { GIT: { n: 1, netP1x: 490 }, TERS: { n: 0, netP1x: null }, GEC: { n: 0, netP1x: null }, YOK: { n: 0, netP1x: null } },
      kirilim: 1, sayilan: 1, tuttu: 1, geriDondu: 0, brutP1x: 691, ucretP1x: 201, netP1x: 490, void: { n: 0, ucretP1x: 0 }, cumle: null, puan: null,
    };
    expect(SikismaKarnesiSemasi.safeParse(karne).success).toBe(true);
    for (const x of [{ ...karne, puan: 3 }, { ...karne, secim: { ...karne.secim, BEKLE: { n: 0, netP1x: null } } }, { ...karne, akis: { ...karne.akis, gap: say } }, { ...karne, bekleEngel: { n: 0 } }, { ...karne, sayilan: -1 }, { ...karne, sayilan: 1.5 }, (({ sayilan: _s, ...r }) => r)(karne)])
      expect(SikismaKarnesiSemasi.safeParse(x).success).toBe(false);
  });
  it('S-P15-1 · i18n: 53 P15 anahtarı EN + TR aynı yer tutucularla; Onay 227 ONAY → defterde değil; ortak rol sözleri P03/P10/etiket anahtarlarında (kopya yok)', () => {
    const oku = (d: string) => JSON.parse(fs.readFileSync(path.join(__dirname, `../../src/content/sk/i18n/${d}/train.json`), 'utf8')) as Record<string, string>;
    const [EN, TR] = [oku('en'), oku('tr')];
    const p15 = (j: Record<string, string>) => Object.keys(j).filter((k) => k.startsWith('p15.') && k !== 'p15.karne.bos').sort(); // karne.bos: Onay 231 (S-P15-3a)
    expect(p15(EN)).toEqual(p15(TR));
    expect(p15(EN)).toHaveLength(53);
    const yt = (v: string) => (v.match(/\{\{p\d\}\}/g) ?? []).sort();
    for (const k of p15(EN)) expect([k, yt(TR[k]!)]).toEqual([k, yt(EN[k]!)]);
    const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '../../src/content/sk/index.json'), 'utf8'));
    expect(p15(TR).map((k) => `train:${k}`).filter((k) => manifest.i18n.onaysiz.tr.includes(k))).toEqual([]);
    // pilot baytı: sınıf rozeti ve seçim tuşları (P15-T099:662 · :362-364)
    expect([EN['p15.akis.on'], EN['p15.akis.off'], EN['p15.akis.part'], TR['p15.akis.on'], TR['p15.akis.off'], TR['p15.akis.part']])
      .toEqual(['FORCED FLOW', 'NO FORCED FLOW', 'PART MEASURED', 'ZORUNLU AKIŞ', 'AKIŞ YOK', 'KISMEN ÖLÇÜLDÜ']);
    expect([TR['p15.git'], TR['p15.ters']]).toEqual(['KIRILIMLA GİT', 'TERSİNE OYNA']);
    // rol tek söz (ders 3 · KARAR 57): P15'in GEÇ · TUTTU · GERİ DÖNDÜ · aralık · VOID · OFFLINE sözleri var olan anahtarlardan
    for (const k of ['p03.gec', 'p03.secilmedi', 'p03.tuttu', 'p03.geriDondu', 'p03.aralikTepe', 'p03.aralikDip', 'p03.seviyeKisa', 'p03.brutNet', 'p03.tablo.secim', 'p03.tablo.tuttu', 'p03.tablo.geriDondu', 'p03.tablo.net', 'p03.uclu.kirilim', 'p03.sekme.kirilim', 'p03.sekme.puan', 'p03.sekme.disarida', 'p03.karakter.sayilan', 'durum.void', 'p07.cevrimdisiKisa', 'etiket.ucret', 'etiket.brutKisa', 'p10.karne.baslik', 'p10.sayac.tur', 'p10.sonrakiTur', 'kok.apple'])
      expect([k, typeof EN[k], typeof TR[k]]).toEqual([k, 'string', 'string']);
    const p15Degerleri = new Set(p15(EN).map((k) => EN[k]));
    for (const ortak of ['PASS', 'HELD', 'FELL BACK', 'VOID · NO DATA', 'OFFLINE', 'GROSS → NET', 'NET P&L', 'CHOICE']) expect([ortak, p15Degerleri.has(ortak)]).toEqual([ortak, false]);
  });
  it('S-P10-2 · `ikili` kayıtta: sefer 0 · 1 · "-" (tur = sefer); iç karar strict (istemci gövdesi 400); ilerlet durumu aynen; kopuş/kısmi VOID/uyku yok', () => {
    const k = trainKalipKaydi().find((x) => x.id === 'ikili')!;
    expect(k.seferTanimi!({}, 'P10')).toEqual({ baslangicP1x: 0, hedefTur: 1, aralik: '-' });
    for (const bag of [() => k.dogrula({}, {}), () => k.dogrula({}, { a: 'BTC', b: 'PAXG', pencereMs: 0, tahminAdim: 1 })]) {
      expect(bag).toThrow(expect.objectContaining({ kod: 'INVALID_DECISION', http: 400 }));
    }
    const dv = { tahminler: [] };
    expect(k.ilerlet({}, { durum: 'ACIK', durumVerisi: dv } as never, [])).toEqual({ durum: 'ACIK', dolumlar: [], durumVerisi: dv });
    expect([k.kopusVoidEdilirMi, k.kismiVoid, k.uykuda, typeof k.bekleyenleriDene, k.sureYalnizYayinda]).toEqual([undefined, undefined, undefined, 'function', true]);
    // D1 (DENETIM-INIS-SP10-2): P10'un motor kancaları yalnız `ikili`de — P01–P09 seri günü, süre yolu, zil ve tarama aynen.
    // S-P17-2: `sureYalnizYayinda` P17'de de (KARAR 149: `p17` zil anahtarları yalnız ders yayındayken; P10 emsali).
    for (const kanca of ['bekleyenleriDene', 'bekleyenSuzgeci', 'turKararAni', 'sureYalnizYayinda'] as const) {
      // S-P18-2: P18 `akis` aynı dört kancayı taşır (kart geçişleri bekleyen taramasında, seri günü 6. kilit, `p18` zilleri yalnız yayında).
      expect([kanca, trainKalipKaydi().filter((x) => x[kanca] !== undefined).map((x) => x.id)]).toEqual([kanca, kanca === 'sureYalnizYayinda' ? ['ikili', 'kabul-ret', 'akis'] : ['ikili', 'akis']]);
    }
    // X56-S: tek zil kancası tp-sl-tur'da da (P01 · P11 kapanış olay zili); P05 · P12 olay döndürmez → genel tur zili aynen.
    expect(trainKalipKaydi().filter((x) => x.olayTurZiliniKarsilar !== undefined).map((x) => x.id).sort()).toEqual(['ikili', 'tp-sl-tur']);
  });
  it('S-P10-1 · kart `tahmin`: ikili `ROUND` ölçülen tahmin (tek kaynak `kartTahmini`); başka kalıpta null; tamsayı değilse hata', () => {
    const k = trainKalipKaydi().find((x) => x.id === 'ikili')!;
    const S = (deger: unknown) => ({ ROUND: { deger, kaynakIzi: 'X' } }) as unknown as DersSabitleri;
    expect(kartTahmini(k, S(5))).toEqual({ sayi: 5 });
    expect(trainKalipKaydi().filter((x) => x.kartTahmin).map((x) => x.id)).toEqual(['ikili']);
    expect(kartTahmini(trainKalipKaydi().find((x) => x.id === 'rejim'), S(5))).toBeNull();
    expect(() => kartTahmini({ kartTahmin: () => ({ sayi: 2.5 }) }, S(5))).toThrow(RangeError);
    expect(DersKartiDtoSemasi.shape.tahmin.safeParse({ sayi: 5 }).success).toBe(true);
    expect(DersKartiDtoSemasi.shape.tahmin.safeParse({ sayi: 0 }).success).toBe(false);
  });
  it('S-P11-1 · kart `mumSecimi`: ders düzeyi (tp-sl-tur yalnız `IVLER` taşıyan derste); P01 · P05 null; iki kart üreticisinde `sure` null', () => {
    const k = trainKalipKaydi().find((x) => x.id === 'tp-sl-tur')!;
    const S = (iv: string, n: unknown = 10) => ({ IVLER: { deger: iv, kaynakIzi: 'X' }, N: { deger: n, kaynakIzi: 'X' } }) as unknown as DersSabitleri;
    expect(kartMumSecimi(k, S('1m,15m'))).toEqual({ tur: 10, araliklar: ['1m', '15m'] });
    for (const d of ['P01', 'P05']) expect(kartMumSecimi(k, ICERIK.dersler.get(d)!.sabitler)).toBeNull();
    // Gerçek P11 (C-P11 `p11.json`, `denetimli`): `N` 10 · `IVLER` "1m,15m" → kart satırı sabitlerden (gömülü «1m/15m» yok).
    expect(kartMumSecimi(k, ICERIK.dersler.get('P11')!.sabitler)).toEqual({ tur: 10, araliklar: ['1m', '15m'] });
    expect(trainKalipKaydi().filter((x) => x.kartMumSecimi).map((x) => x.id)).toEqual(['tp-sl-tur']);
    for (const kotu of [S('1m,7x'), S('1m'), S('1m,15m,1h'), S('1m,15m', 2.5)]) expect(() => kartMumSecimi(k, kotu)).toThrow(RangeError);
    expect(DersKartiDtoSemasi.shape.mumSecimi.safeParse({ tur: 10, araliklar: ['1m', '15m'] }).success).toBe(true);
    for (const x of [{ tur: 0, araliklar: ['1m', '15m'] }, { tur: 10, araliklar: ['1m'] }, { tur: 10, araliklar: ['1m', '7x'] }, { tur: 10, araliklar: ['1m', '15m'], sure: 1 }]) {
      expect(DersKartiDtoSemasi.shape.mumSecimi.safeParse(x).success).toBe(false);
    }
    // İki kart üreticisi (`ilerleme.service › dersKarti` + `kalipSuresi`): P01 kopyası + `IVLER` → `sure` null, `mumSecimi` dolu; P01 aynen.
    // (Kopya P01 kimliğini taşır: P11 `seferTanimi` S-P11-2'de doğar; bugün yalnız kart kuralı sınanır.)
    const p01 = ICERIK.dersler.get('P01')!;
    const ivli = { ...p01, sabitler: { ...p01.sabitler, IVLER: { deger: '1m,15m', kaynakIzi: 'MAVJMJWV' } } } as typeof p01;
    expect(kalipSuresi(ivli)).toBeNull();
    expect(dersKarti(ivli, 'en', 'acik', null, kalipSuresi(ivli))).toMatchObject({ id: 'P01', sure: null, mumSecimi: { tur: 10, araliklar: ['1m', '15m'] } });
    expect(dersKarti(p01, 'en', 'acik', null, kalipSuresi(p01))).toMatchObject({ id: 'P01', sure: { aralik: '15m', tur: 10 }, mumSecimi: null });
  });

  it('S-P11-1 · sözleşme: gorunurDurum `ders` P11 + `iv`/`ucretOrani` (P01 · P05 null, alan zorunlu) · P11 önizleme sorgusu `tpAtr` taşımaz · DTO katı', () => {
    const g = {
      ders: 'P01', faz: 'pozisyon', sembol: 'BTCUSDT', yon: 'LONG', atr: 200, giris: 76000, girisMs: 1, tp: 76400, sl: 75800, bitisMs: null, pencereBitisMs: null,
      baslangic: null, iz: null, plan: null, canli: null, iv: null, ucretOrani: null, kapatIstegiMs: null, olay: null, // X56: + olay (zorunlu, null)
    };
    expect(TpSlGorunurDurumSemasi.safeParse(g).success).toBe(true);
    expect(TpSlGorunurDurumSemasi.safeParse({ ...g, ders: 'P11', iv: '1m', ucretOrani: 0.81 }).success).toBe(true);
    const { iv: _iv, ...ivsiz } = g;
    for (const x of [ivsiz, { ...g, ders: 'P13' }, { ...g, iv: '7x' }, { ...g, ucretOrani: -0.1 }]) expect(TpSlGorunurDurumSemasi.safeParse(x).success).toBe(false);
    expect(P11OnizlemeSorgusuSemasi.parse({ iv: '15m', slAtr: '1.25' })).toEqual({ iv: '15m', slAtr: 1.25 });
    expect(P11OnizlemeSorgusuSemasi.parse({})).toEqual({});
    for (const q of [{ tpAtr: '2' }, { iv: '7x' }, { slAtr: 'x' }]) expect(P11OnizlemeSorgusuSemasi.safeParse(q).success).toBe(false);
    const plan = { giris: 76006.11, tp: 76076.55, sl: 75970.89, adet: 1.5, hedefNetP1x: -4361, stopNetP1x: -10000, rrBrut: 2, rrNet: -0.4, ucretTpP1x: 22811, ucretSlP1x: 8100, basaBas: { d: 152.16, p: 0.2, x: 4.32 }, ucretOrani: 0.81 };
    const dto = {
      ders: 'P11', sembol: 'BTCUSDT', iv: '1m', slAtr: 1, kaydirici: { min: 0.5, max: 3, adim: 0.25, varsayilan: 1 },
      canli: { fiyat: 76006.11, zaman: '2026-10-01T11:14:00.000Z' }, atr: { deger: 35.22, aralik: '1m', mumSayisi: 500, sonMumMs: 1 }, plan,
      esik: { d: 76.08, p: 0.1, x: 2.16 }, ayniUcret: [{ iv: '1m', slAtr: 1, stopYuzde: 0.046, ucretOrani: 0.81, hedefNetP1x: -4361 }], secenekler: { sl: [{ kat: 1, fiyat: 75970.89 }] },
    };
    expect(P11OnizlemeDtoSemasi.safeParse(dto).success).toBe(true);
    expect(P11OnizlemeDtoSemasi.safeParse({ ...dto, canli: null, atr: null, plan: null, esik: null, ayniUcret: null, secenekler: null }).success).toBe(true);
    expect(P11OnizlemeDtoSemasi.safeParse({ ...dto, atr: null, plan: null, esik: { d: 76.08, p: 0.1, x: null }, ayniUcret: null, secenekler: null }).success).toBe(true); // ATR yok: eşik $ ve % var, × ATR yok
    for (const x of [{ ...dto, ders: 'P01' }, { ...dto, tpAtr: 2 }, { ...dto, plan: { ...plan, ucretOrani: undefined } }, { ...dto, ayniUcret: [] }, { ...dto, secenekler: { sl: [], tp: [] } }, { ...dto, esik: { d: 0, p: 0, x: 0 } }]) {
      expect(P11OnizlemeDtoSemasi.safeParse(x).success).toBe(false);
    }
  });

  it('S-P11-1 · i18n: P11 metinleri Server kataloğunda EN + TR doğar; sayılı iki söz çoğul çifti; Onay 223 ONAY → defterde değil (mühür `sk-train-etiket` onay 223)', () => {
    const kat = (d: string) => JSON.parse(fs.readFileSync(path.join(__dirname, '../../src/content/sk/i18n', d, 'train.json'), 'utf8')) as Record<string, string>;
    const EN = kat('en');
    const TR = kat('tr');
    // X56-S: `p11.olay.*` Onay 223'ten sonra doğdu (kendi mührü Onay 249, `sk-train-etiket`) → S-P11-1 sayımının dışında.
    const yeni = Object.keys(EN).filter((k) => (k.startsWith('p11.') && !k.startsWith('p11.olay.')) || k.startsWith('kart.mumSecimi'));
    expect(yeni.length).toBe(38);
    for (const k of yeni) expect([k, typeof TR[k]]).toEqual([k, 'string']);
    for (const c of ['kart.mumSecimi', 'p11.kalan']) {
      expect([EN[`${c}_one`], EN[`${c}_other`]].every((x) => x?.includes('{{p1}}'))).toBe(true);
      expect(EN[c]).toBeUndefined();
    }
    expect(EN['kart.mumSecimi_one']).toMatch(/\{\{p2\}\}.*\{\{p3\}\}/);
    const man = JSON.parse(fs.readFileSync(path.join(__dirname, '../../src/content/sk/index.json'), 'utf8')).i18n;
    expect(yeni.filter((k) => man.onaysiz.tr.includes(`train:${k}`))).toEqual([]);
    expect(man.cogul['train:kart.mumSecimi']).toBe('p1');
    // Ara hâl 5 sayısız (d1 E3): deneme / kalan süre sayısı yok.
    expect(`${EN['p11.kayitOkunuyor']} ${TR['p11.kayitOkunuyor']}`).not.toMatch(/\d|\{\{/);
  });

  it('S-P12-1 · sözleşme: gorunurDurum `ders` P12 + `kapatIstegiMs` (zorunlu, null ya da ms; P01 · P05 · P11 null)', () => {
    const g = {
      ders: 'P01', faz: 'pozisyon', sembol: 'BTCUSDT', yon: 'LONG', atr: 200, giris: 76000, girisMs: 1, tp: 76400, sl: 75800, bitisMs: null, pencereBitisMs: null,
      baslangic: null, iz: null, plan: null, canli: null, iv: null, ucretOrani: null, kapatIstegiMs: null, olay: null, // X56: + olay (zorunlu, null)
    };
    for (const d of ['P01', 'P05', 'P11', 'P12']) expect([d, TpSlGorunurDurumSemasi.safeParse({ ...g, ders: d }).success]).toEqual([d, true]);
    // Ara hâl 6 («CLOSING / KAPANIYOR»): P12 turunda istek anı dolu (Server saati, tamsayı ms).
    expect(TpSlGorunurDurumSemasi.safeParse({ ...g, ders: 'P12', kapatIstegiMs: 1_793_840_000_123 }).success).toBe(true);
    const { kapatIstegiMs: _k, ...kapatsiz } = g;
    for (const x of [kapatsiz, { ...g, kapatIstegiMs: -1 }, { ...g, kapatIstegiMs: 1.5 }, { ...g, kapatIstegiMs: '1' }, { ...g, ders: 'P13' }]) {
      expect(TpSlGorunurDurumSemasi.safeParse(x).success).toBe(false);
    }
    // Üretici (`tpSlGorunurDurum`, bugünkü P01/P05/P11 yolları) alanı null yazar: `sk-train-tpsl-gorunur` (P01 · P05 vektör `toEqual`)
    // ve `sk-train-kalip-p11` / `sk-train-p11-db` (P11, katı parse) sınar; P12 dalı S-P12-2'de doldurur.
  });

  it('S-P12-1 · sözleşme probu: tur gövdesi `{kalip, karar:{}}` + elle kapatma gövdesi `{karar:{islem:\'kapat\'}}` (motor sarmalı) · İlerleme `kayipAynasi` katı', () => {
    expect(TurAcGovdesiSemasi.safeParse({ kalip: 'tp-sl-tur', karar: {} }).success).toBe(true);
    expect(KararGovdesiSemasi.parse({ karar: { islem: 'kapat' } })).toEqual({ karar: { islem: 'kapat' } });
    for (const x of [{ islem: 'kapat' }, { karar: { islem: 'kapat' }, fazla: 1 }, { karar: 'kapat' }]) expect(KararGovdesiSemasi.safeParse(x).success).toBe(false);
    const a = {
      n: 10, w: 4, l: 6, hw: 312_500, hl: 656_250, oran: 2.1, h: 5,
      hwTp: 1, hwBitti: 2, hwIzleniyor: 1, hwVoid: 0, hlSl: 1, hlBitti: 2, hlIzleniyor: 0, hlVoid: 1,
      netP1x: -12_345, ucretP1x: 8_100, seferId: 'sefer-1',
    };
    expect(KayipAynasiDtoSemasi.parse(a)).toEqual(a);
    // Tek taraf yok → süresi ve oran null (NOT-5); hepsi kayıp gerçek defteri.
    expect(KayipAynasiDtoSemasi.safeParse({ ...a, w: 0, hw: null, oran: null, hwTp: 0, hwBitti: 0, hwIzleniyor: 0 }).success).toBe(true);
    const { seferId: _s, ...seferIdsiz } = a;
    for (const x of [seferIdsiz, { ...a, puan: 1 }, { ...a, oran: -1 }, { ...a, n: 1.5 }, { ...a, hw: -1 }, { ...a, netP1x: 0.5 }, { ...a, sonra: 'IZLENIYOR' }]) {
      expect(KayipAynasiDtoSemasi.safeParse(x).success).toBe(false);
    }
    const il = { seferler: [], dersler: [], kisiselSure: null, kayipAynasi: null };
    expect(IlerlemeDtoSemasi.parse(il)).toEqual(il);
    expect(IlerlemeDtoSemasi.safeParse({ ...il, kayipAynasi: a }).success).toBe(true);
    const { kayipAynasi: _a, ...aynasiz } = il;
    expect(IlerlemeDtoSemasi.safeParse(aynasiz).success).toBe(false);
  });

  it('S-P12-1 · i18n: P12 metinleri Server kataloğunda EN + TR doğar (pilot baytları, rol sözleri KARAR 57); iki sayılı söz çoğul çifti; Onay 226 ONAY → defterde değil (mühür `sk-train-etiket` onay 226)', () => {
    const kat = (d: string) => JSON.parse(fs.readFileSync(path.join(__dirname, '../../src/content/sk/i18n', d, 'train.json'), 'utf8')) as Record<string, string>;
    const EN = kat('en');
    const TR = kat('tr');
    // S-P12-2 `p12.void` (orkestra 11-07) ayrı sayılır: Onay 226 sonrası doğdu; Onay 232 ONAY (mühür `sk-train-etiket` onay 232).
    const yeni = Object.keys(EN).filter((k) => k.startsWith('p12.') && k !== 'p12.void' && !k.startsWith('p12.cumle.'));
    expect(yeni.length).toBe(53);
    expect(Object.keys(TR).filter((k) => k.startsWith('p12.') && k !== 'p12.void' && !k.startsWith('p12.cumle.')).sort()).toEqual([...yeni].sort());
    for (const c of ['p12.turSayisi', 'p12.kalan']) {
      expect([EN[`${c}_one`], EN[`${c}_other`], TR[`${c}_one`], TR[`${c}_other`]].every((x) => x?.includes('{{p1}}'))).toBe(true);
      expect([EN[c], TR[c]]).toEqual([undefined, undefined]);
      expect(TR[`${c}_one`]).toBe(TR[`${c}_other`]); // TR'de sayıdan sonra ad tekil (Blok 166)
    }
    // Rol sözleri (P12-PLAN §2 rol notları): iki yön birebir.
    const rol: Array<[string, string, string]> = [
      ['p12.kapat', 'CLOSE NOW', 'ŞİMDİ KAPAT'], ['p12.tut', 'HOLD', 'TUT'], ['p12.tutma', 'HELD', 'TUTMA'], ['p12.elle', 'HAND', 'ELLE'],
      ['p12.ayna', 'Loss mirror', 'Kayıp aynası'], ['p12.oran', 'LOSS ÷ WIN · HOLD', 'KAYIP ÷ KAZANÇ · TUTMA'],
      ['p12.elleKazancTp', 'HAND WIN → TP LATER', 'ELLE KAZANÇ → SONRA TP'], ['p12.elleKayipSl', 'HAND LOSS → SL LATER', 'ELLE KAYIP → SONRA SL'],
      ['p12.sutun.sonra', 'AFTER', 'SONRA'], ['p12.stopAtr', 'STOP · 1 ATR', 'ZARAR DURDUR · 1 ATR'],
      ['p12.kapaniyor', 'Closing at the next live trade…', 'Sonraki canlı işlemden kapanıyor…'], ['p12.yol.kapaniyor', 'CLOSING', 'KAPANIYOR'],
    ];
    for (const [k, en, tr] of rol) expect([k, EN[k], TR[k]]).toEqual([k, en, tr]);
    // Ortak tuş bileşeninin VoiceOver etiketi çağırandan (ders 3): iki tuşun ikisi de P12 anahtarı taşır.
    for (const k of ['p12.kapat.a11y', 'p12.tut.a11y']) expect([k, typeof EN[k], typeof TR[k]]).toEqual([k, 'string', 'string']);
    const man = JSON.parse(fs.readFileSync(path.join(__dirname, '../../src/content/sk/index.json'), 'utf8')).i18n;
    // Onay 226 ONAY → hiçbiri defterde değil (mühür `sk-train-etiket` onay 226).
    expect(yeni.filter((k) => man.onaysiz.tr.includes(`train:${k}`))).toEqual([]);
    expect([man.cogul['train:p12.turSayisi'], man.cogul['train:p12.kalan']]).toEqual(['p1', 'p1']);
    // Ara hâl 5 sayısız (P11 d1 E3 emsali): deneme / kalan süre sayısı yok.
    expect(`${EN['p12.kayitOkunuyor']} ${TR['p12.kayitOkunuyor']}`).not.toMatch(/\d|\{\{/);
    // Fiyat ve sayı sunucudan (KARAR 61): ücret yüzdesi gömülü değil.
    expect([EN['p12.ucretYuzde'], TR['p12.ucretYuzde']].every((x) => x.includes('{{p1}}') && !/0[.,]1/.test(x))).toBe(true);
  });

  it('S-P12-1 · kart: gerçek P12 (C-P12 `p12.json`) `mumSecimi` taşımaz (aralık ders sabiti `IV`); kip sabitlerinde öteki kiplerin ayırt edici adları yok (KARAR 149)', () => {
    const k = trainKalipKaydi().find((x) => x.id === 'tp-sl-tur')!;
    const s = ICERIK.dersler.get('P12')!.sabitler;
    expect(kartMumSecimi(k, s)).toBeNull();
    expect(Object.keys(s).filter((a) => /^(TP_SL_|STOP_)/.test(a) || ['FLAG_MS', 'IVLER', 'SERIES', 'SYMS'].includes(a))).toEqual([]);
  });

  it('S-P16-M · kart `itki`: kanca sabitlerden {sayi, sembol, aralik}; kanca atar ya da sayı bozuksa null (ATMAZ, P14 E4 b); yalnız `itki` verir (S-P16-2); DTO alanı katı', () => {
    const S = { ROUND: { deger: 6, kaynakIzi: 'X' } } as unknown as DersSabitleri;
    expect(kartItkisi({ kartItki: () => ({ sayi: 6, sembol: 3, aralik: '15m' }) }, S)).toEqual({ sayi: 6, sembol: 3, aralik: '15m' });
    for (const bozuk of [
      () => { throw new RangeError('train: sayı sabiti yok: ROUND'); },
      () => ({ sayi: 0, sembol: 3, aralik: '15m' }), () => ({ sayi: 2.5, sembol: 3, aralik: '15m' }), () => ({ sayi: 6, sembol: 0, aralik: '15m' }),
      () => ({ sayi: 6, sembol: 3, aralik: '7m' }), () => ({ sayi: Number.NaN, sembol: 3, aralik: '15m' }),
    ]) expect(kartItkisi({ kartItki: bozuk as never }, S)).toBeNull();
    expect([kartItkisi(undefined, S), kartItkisi({}, S)]).toEqual([null, null]);
    expect(trainKalipKaydi().filter((x) => x.kartItki).map((x) => x.id)).toEqual(['itki']); // S-P16-2: itkiEki kartItki
    expect(DersKartiDtoSemasi.shape.itki.safeParse({ sayi: 6, sembol: 3, aralik: '15m' }).success).toBe(true);
    for (const x of [{ sayi: 0, sembol: 3, aralik: '15m' }, { sayi: 6, sembol: 3, aralik: '15m', fazla: 1 }, { sayi: 6, aralik: '15m' }]) expect(DersKartiDtoSemasi.shape.itki.safeParse(x).success).toBe(false);
    expect(DersKartiDtoSemasi.shape.itki.safeParse(null).success).toBe(true);
  });
  it('S-P10-1 · sözleşme: önizleme `r`/`ort`/`bolge` taşımaz; coin kodu USDT\'siz; tahmin adımı tamsayı; görünür durum katı; PENCERE_ESKI 409', () => {
    // önizleme: kilitten önce ölçüm yok (P10-PLAN §4 S8) — alan kümesi birebir, sızıntı alanı reddedilir
    expect(Object.keys(IkiliOnizlemeDtoSemasi.shape).sort()).toEqual(['a', 'b', 'canli', 'eksik', 'kalip', 'kilitAcik', 'neden', 'okunduMs', 'pencereMs', 'seri'].sort());
    const o = { kalip: 'ikili', a: 'BTC', b: 'PAXG', pencereMs: 1793836800000, okunduMs: 1793840000000, seri: { t: [1793750400000], a: [100], b: [100] }, eksik: null, kilitAcik: true, neden: null, canli: { a: null, b: { fiyat: 3300, zamanMs: 1793840000000 } } };
    expect(IkiliOnizlemeDtoSemasi.safeParse(o).success).toBe(true);
    for (const sizinti of [{ r: 0.4 }, { ort: 0.4 }, { bolge: 'GEVSEK' }]) expect(IkiliOnizlemeDtoSemasi.safeParse({ ...o, ...sizinti }).success).toBe(false);
    // sembol sözleşmesi: yalnız coin kodu (P09 grafik 400 dersi)
    expect(IkiliOnizlemeSorgusuSemasi.safeParse({ a: 'BTC', b: 'PAXG' }).success).toBe(true);
    for (const q of [{ a: 'BTCUSDT', b: 'PAXG' }, { a: 'btc', b: 'PAXG' }, { a: 'BTC' }]) expect(IkiliOnizlemeSorgusuSemasi.safeParse(q).success).toBe(false);
    const g = { a: 'BTC', b: 'PAXG', pencereMs: 1793836800000, tahminAdim: 7 };
    expect(IkiliKararGovdesiSemasi.safeParse(g).success).toBe(true);
    for (const x of [{ ...g, tahminAdim: 0.35 }, { ...g, b: 'PAXGUSDT' }, { ...g, baglam: {} }, { ...g, tahmin: 0.35 }]) expect(IkiliKararGovdesiSemasi.safeParse(x).success).toBe(false);
    expect(IkiliKilitReddiSemasi.safeParse({ neden: 'BEKLEYEN_VAR' }).success).toBe(true);
    expect(IkiliKilitReddiSemasi.safeParse({ neden: 'PENCERE_ESKI' }).success).toBe(false); // 409, ayrı kod
    // görünür durum: katı, ölçülmemiş tahminde sonuç alanları null
    const t = { id: 't1', n: 1, a: 'BTC', b: 'ETH', pencereMs: 1793836800000, kilitMs: 1793840000000, tahminAdim: 14, tahmin: 0.7, deneme: 1, st: 'bekliyor', olcum: null, bolge: null, tahminBolge: 'BIRLIKTE', isabet: null, fark: null, eksikSeri: null, olay: null };
    const gd = { tahminler: [t], sayac: { olculen: 0, boyu: 5, isabet: 0, sonCift: { a: 'BTC', b: 'ETH' }, sonOlcum: null }, turYeri: null, canli: null };
    expect(IkiliGorunurDurumSemasi.safeParse(gd).success).toBe(true);
    expect(IkiliGorunurDurumSemasi.safeParse({ ...gd, fazla: 1 }).success).toBe(false);
    expect(IkiliGorunurDurumSemasi.safeParse({ ...gd, tahminler: [{ ...t, st: 'olculdu', olcum: { r15: 0.9, r30: 0.8, r90: 0.85, r120: 0.88, ort: 1.2 } }] }).success).toBe(false); // −1…+1
    expect([TRAIN_HATA_HTTP.PENCERE_ESKI, TrainHataKoduSemasi.safeParse('PENCERE_ESKI').success]).toEqual([409, true]);
  });
  it('S-P09-2 · `rejim` kayıtta: sefer tanımı KARAR 39 (0 · 1 · 15m), kart okuması, karar öncesi mumlar, push yok', () => {
    const k = trainKalipKaydi().find((x) => x.id === 'rejim')!;
    expect(k.seferTanimi!(sabitler('P09'), 'P09')).toEqual({ baslangicP1x: 0, hedefTur: 1, aralik: '15m', sembol: 'BTCUSDT' });
    expect([k.kararOncesiMumlar, k.canliGorunur, k.dersTurlariGerekir, k.turZiliAksiyon, k.sunucuAcar]).toEqual([true, true, true, undefined, undefined]);
  });
  it('Blok 536 · KARAR 140: kısmi VOID kancası P04 `bolge` ve P09 `rejim`de (okuma başına); öteki kalıplarda veri boşluğu bütün turu VOID eder (davranış değişmedi)', () => {
    // S-P14-2a (P14-PLAN §6 S3): `zamana-yayma` kancayı taşır ama yalnız P14 kipinde adım VOID — P06 sabitleriyle null (bugünkü gibi).
    expect(trainKalipKaydi().filter((k) => typeof k.kismiVoid === 'function').map((k) => k.id)).toEqual(['bolge', 'zamana-yayma', 'rejim', 'kabul-ret']); // S-P17-2: P17 bölge başına (d1 E1, `kabulRetKismiVoid`)
    const zy = trainKalipKaydi().find((k) => k.id === 'zamana-yayma')!;
    const p06Tur = { durum: 'ACIK', durumVerisi: {}, sonIslenenMumMs: 60_000 } as Herhangi;
    for (const ayrinti of [{ eksikMumMs: 120_000 }, { eksikMumMs: 120_000, kaynak: 'aggTrades' }]) expect(zy.kismiVoid!(sabitler('P06'), p06Tur, 'market-data-unavailable', ayrinti)).toBeNull();
  });
});

// ═══ E · kalıp ekleri (TS-1b bağları) ════════════════════════════════════

describe('E · KalipEki bağları (TS-1b B2/B4/B8 · B9 · T4)', () => {
  const ek = (id: string) => trainKalipKaydi().find((k) => k.id === id)!;
  const gor = (durum: string, durumVerisi: unknown) => ({ kalip: 'cagri', durum, sembol: 'BTCUSDT', aralik: '15m', karar: {}, durumVerisi, acilisMumMs: null, sonIslenenMumMs: null, dolumlar: [], oyuncuKarari: false }) as Herhangi;
  it('P01/P05 kanıtı yalnız işlem kaydı (`islem`; ders "first trade") + mum içi işlem kaydı yüklemi bağlı', () => {
    expect(ek('tp-sl-tur').ornekKaynagi).toBe('islem');
    expect(typeof ek('tp-sl-tur').islemKaydiGerekir).toBe('function');
    for (const id of ['sinyal-seferi', 'cagri', 'bolge', 'zamana-yayma', 'likidite', 'tasfiye']) expect([id, ek(id).ornekKaynagi]).toEqual([id, undefined]);
  });
  it('P03 kopuş: karar penceresinde ve canlı kopuk → VOID; canlı tazeyse ya da karar verilmişse değil', () => {
    const k = ek('cagri');
    const dv = { secim: null, sonKararMs: 10_000 };
    expect(k.kopusVoidEdilirMi!(sabitler('P03'), gor('BEKLIYOR', dv), 5_000, false)).toBe(true);
    expect(k.kopusVoidEdilirMi!(sabitler('P03'), gor('BEKLIYOR', dv), 5_000, true)).toBe(false);
    expect(k.kopusVoidEdilirMi!(sabitler('P03'), gor('BEKLIYOR', { ...dv, secim: 'GIR' }), 5_000, false)).toBe(false);
    expect(k.kopusVoidEdilirMi!(sabitler('P03'), gor('BEKLIYOR', dv), 10_000, false)).toBe(false);
  });
  it('P07 kopuş: kilit + KILIT_SN + askı payı (2 × derinlik zaman aşımı) geçti ve hâlâ dolum bekliyor → VOID', () => {
    const k = ek('likidite');
    const dv = { asama: 'dolum-bekliyor', semboller: [], sira: [], kilitMs: 0 };
    const sinir = 3_000 + 2 * 10_000;
    expect(k.kopusVoidEdilirMi!(sabitler('P07'), gor('ACIK', dv), sinir, true)).toBe(false);
    expect(k.kopusVoidEdilirMi!(sabitler('P07'), gor('ACIK', dv), sinir + 1, true)).toBe(true);
    expect(k.kopusVoidEdilirMi!(sabitler('P07'), gor('ACIK', { ...dv, asama: 'bitti' }), sinir + 1, true)).toBe(false);
  });
  it('P06: bırakma canlı fiyat istemez (409 değil), başlatma ister; olay saati kalıptan', () => {
    const k = ek('zamana-yayma');
    const f = k.kararCanliFiyatGerekir as (x: unknown) => boolean;
    expect([f({ eylem: 'birak' }), f({})]).toEqual([false, true]);
    expect(k.siradakiOlayMs!(sabitler('P06'), { startAt: 1_000, ivMs: 60_000, n: 4, endAt: 999_999, B: { fills: [1, 2] } })).toBe(121_000);
  });
  it('P03 görünür durum (B9): seçim · son karar · puanlanan / puan mumu (istemci hesaplamaz)', () => {
    expect(ek('cagri').gorunurDurum!(sabitler('P03'), gor('ACIK', { secim: 'BEKLE', sonKararMs: 7, sonraki: 2, dogrulandi: null }))).toEqual({ secim: 'BEKLE', sonKararMs: 7, puanlanan: 2, puanMumu: 5, dogrulandi: null, turYeri: null });
  });
  it('Blok 532 · P03 turYeri: motorun yazdığı yer aynen döner (yalnız karar verilmiş çağrı); seçimsiz/karar bekleyen/bozuk yer null', () => {
    const g = (dv: Record<string, unknown>) => CagriGorunurDurumSemasi.parse(ek('cagri').gorunurDurum!(sabitler('P03'), gor('ACIK', { sonKararMs: 7, sonraki: 0, dogrulandi: null, ...dv })));
    expect(g({ secim: 'GIR', turYeri: { turNo: 1, yer: 4 } }).turYeri).toEqual({ turNo: 1, yer: 4 });
    expect(g({ secim: 'GEC', turYeri: { turNo: 1, yer: 5 } }).turYeri).toEqual({ turNo: 1, yer: 5 });
    expect(g({ secim: 'YOK' }).turYeri).toBeNull(); // seçimsiz dolan çağrı tura sayılmaz
    expect(g({ secim: null }).turYeri).toBeNull(); // karar bekliyor
    expect(g({ secim: 'BEKLE', turYeri: { turNo: 0, yer: 1 } }).turYeri).toBeNull(); // geçersiz yer uydurulmaz
    expect(() => CagriGorunurDurumSemasi.parse({ ...g({ secim: 'GIR', turYeri: { turNo: 1, yer: 1 } }), fazla: 1 })).toThrow(); // strict
  });
  it('Blok 532 · P04 görünür durum: iç kaydın adları, n sırası; bitisMs yalnız wait (= lockT + EXPIRE); yoksa null; turYeri en son bölgenin yeri', () => {
    const z = (n: number, st: string, ek_: Record<string, unknown> = {}) => ({
      id: `b${n}`, n, round: Math.ceil(n / 3), y0: 100 + n, y1: 101 + n, side: n % 2 ? 'S' : 'R', atr: 2, lockT: 1_000 * n, lockP: 99, wAtr: 0.5, dAtr: 0.3, turns: n - 1, st, ...ek_,
    });
    const EXPIRE = sabitler('P04').EXPIRE!.deger as number;
    const g = BolgeGorunurDurumSemasi.parse(ek('bolge').gorunurDurum!(sabitler('P04'), gor('ACIK', { bolgeler: [z(5, 'eval', { touchT: 5_500, touchP: 1, touchOpen: 5_000, closes: 2, best: 0.4 }), z(4, 'wait')] })));
    expect(g).toEqual({
      bolgeler: [
        {
          id: 'b4', n: 4, round: 2, y0: 104, y1: 105, side: 'R', st: 'wait', turns: 3, lockT: 4_000, bitisMs: 4_000 + EXPIRE, touchT: null, resT: null, closes: null,
          // Blok 533 «Değme anı»: R bölgesi tutma = alt kenar − AWAY×ATR (1×2) · kırılma = üst kenarın ötesinde kapanış.
          lockP: 99, touchP: null, atr: 2, wAtr: 0.5, dAtr: 0.3, best: null, bestAtr: null, tutmaEsigi: 102, kirilmaKapanisi: 105, puanMumu: 6, uzaklik: null, olay: null,
        },
        {
          id: 'b5', n: 5, round: 2, y0: 105, y1: 106, side: 'S', st: 'eval', turns: 4, lockT: 5_000, bitisMs: null, touchT: 5_500, resT: null, closes: 2,
          lockP: 99, touchP: 1, atr: 2, wAtr: 0.5, dAtr: 0.3, best: 0.4, bestAtr: 0.2, tutmaEsigi: 108, kirilmaKapanisi: 105, puanMumu: 6, uzaklik: null,
          // Blok 536 · KARAR 140: puanlanan bölgenin «değdi» cümlesi (pilot toast eval) — i18n `train:` anahtarı
          olay: { anahtar: 'train:p04.olay.degdi', degerler: { p1: { tur: 'metin', deger: 'S5', ondalik: 0 }, p2: { tur: 'fiyat', deger: 1, ondalik: 0 }, p3: { tur: 'sayi', deger: 6, ondalik: 0 } } },
        },
      ],
      turYeri: { turNo: 2, yer: 2 },
      canli: null,
    });
    const bitti = BolgeGorunurDurumSemasi.parse(ek('bolge').gorunurDurum!(sabitler('P04'), gor('KAPANDI', { bolgeler: [z(6, 'expired', { resT: 6_000 + EXPIRE }), z(3, 'held', { touchT: 3_100, closes: 1, resT: 3_900 })] })));
    expect(bitti.bolgeler.map((b) => [b.n, b.st, b.bitisMs, b.resT])).toEqual([[3, 'held', null, 3_900], [6, 'expired', null, 6_000 + EXPIRE]]);
    expect(bitti.turYeri).toEqual({ turNo: 2, yer: 3 });
    expect(ek('bolge').gorunurDurum!(sabitler('P04'), gor('ACIK', { bolgeler: [] }))).toEqual({ bolgeler: [], turYeri: null, canli: null });
    // Blok 533: sonuçlanan bölgenin olay cümlesi (p04.json; zone = S/R + n) · bekleyen bölgede canlı uzaklık ($ · ATR)
    expect(bitti.bolgeler.map((b) => b.olay)).toEqual([
      { anahtar: 'tuttu', degerler: { zone: { tur: 'metin', deger: 'S3', ondalik: 0 } } },
      { anahtar: 'sinanmadi', degerler: { zone: { tur: 'metin', deger: 'R6', ondalik: 0 } } },
    ]);
    for (const b of bitti.bolgeler) for (const dil of ['en', 'tr'] as const) expect(b.olay!.anahtar in DERSLER.P04.metin[dil].sonucCumleleri).toBe(true);
    // Blok 536 · KARAR 140: VOID bölge (yeni durum) şemadan geçer; cümlesi `train:p04.olay.void`, anahtarlar i18n kataloğunda (iki dil)
    const vd = BolgeGorunurDurumSemasi.parse(ek('bolge').gorunurDurum!(sabitler('P04'), gor('ACIK', { bolgeler: [z(7, 'void', { resT: 7_999, voidNeden: 'veri yok', voidMs: 7_000 })] })));
    expect(vd.bolgeler.map((b) => [b.st, b.resT, b.bitisMs, b.olay])).toEqual([['void', 7_999, null, { anahtar: 'train:p04.olay.void', degerler: { p1: { tur: 'metin', deger: 'S7', ondalik: 0 } } }]]);
    for (const dil of ['en', 'tr']) {
      const kat = JSON.parse(fs.readFileSync(path.join(KOK, `src/content/sk/i18n/${dil}/train.json`), 'utf8'));
      for (const a of ['p04.olay.degdi', 'p04.olay.void', 'p04.durum.void']) expect([dil, a, typeof kat[a]]).toEqual([dil, a, 'string']);
    }
    const c = { sembol: 'BTCUSDT', fiyat: 100, zamanMs: 9_000 };
    const canliG = BolgeGorunurDurumSemasi.parse(ek('bolge').gorunurDurum!(sabitler('P04'), gor('ACIK', { bolgeler: [z(4, 'wait'), z(5, 'wait')] }), c));
    expect(canliG.canli).toEqual({ fiyat: 100, zamanMs: 9_000 });
    expect(canliG.bolgeler.map((b) => b.uzaklik)).toEqual([{ fiyat: 4, atr: 2 }, { fiyat: 0, atr: 0 }]); // R: y0 − p = 4 · S: p − y1 < 0 → 0 (değdi)
    expect(BolgeGorunurDurumSemasi.parse(ek('bolge').gorunurDurum!(sabitler('P04'), gor('ACIK', { bolgeler: [z(4, 'wait')] }), { ...c, sembol: 'ETHUSDT' })).canli).toBeNull();
  });
  it('P02 koşul (T4 · EP3G0FAK) = karnenin `dusukDusus` alanı: BITTI ve en derin düşüş ≤ DD_OK', () => {
    const tur = (net: number, bakiye: number) => ({ durum: 'KAPANDI', oyuncuKarari: true, netP1x: net, sonuc: { riskYuzde: 2, bakiyeSonrasiP1x: bakiye, ucretP1x: 10, brutP1x: net + 10, neden: 'TP', gecikmeMs: 1000 } }) as Herhangi;
    expect(ek('sinyal-seferi').kosulTuttu!(sabitler('P02'), [tur(10_000, 1_010_000), tur(-150_000, 860_000)], { bitenSefer: 1 })).toBe(true); // %14,9 düşüş
    expect(ek('sinyal-seferi').kosulTuttu!(sabitler('P02'), [tur(10_000, 1_010_000), tur(-250_000, 760_000)], { bitenSefer: 1 })).toBe(false); // %24,8
  });
  it('P04 koşul (T4 · KARAR 48 · EOXH6TD0): seferler arası, yalnız 5. biten seferde — 4 hayır, 5 evet, 6 hayır (bir kez)', () => {
    const k = ek('bolge');
    expect(sabitler('P04').ROZET_SEFER).toEqual({ deger: 5, kaynakIzi: 'EOXH6TD0' });
    expect([1, 4, 5, 6, 50].map((bitenSefer) => k.kosulTuttu!(sabitler('P04'), [], { bitenSefer }))).toEqual([false, false, true, false, false]);
    const kayit = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/kaynak-izi/kayit.json'), 'utf8'));
    const m = kayit.kayitlar.find((x: Herhangi) => x.kod === 'EOXH6TD0');
    expect([m.durum, /KARAR 48/.test(m.kaynak.karar_satiri)]).toEqual(['READER_KARARI', true]);
  });
});

// ═══ T · KARAR 39 ═════════════════════════════════════════════════════════

describe('T · KARAR 39 sefer değerleri (gerçek ders sabitlerinden)', () => {
  const BEKLENEN: Record<string, { baslangicP1x: number; hedefTur: number | null; aralik: string }> = {
    P01: { baslangicP1x: 0, hedefTur: 10, aralik: '15m' },
    P02: { baslangicP1x: 1_000_000, hedefTur: 30, aralik: '15m' },
    P03: { baslangicP1x: 0, hedefTur: 5, aralik: '15m' },
    P04: { baslangicP1x: 0, hedefTur: 1, aralik: '5m' },
    P05: { baslangicP1x: 1_000_000, hedefTur: 5, aralik: '15m' },
    P06: { baslangicP1x: 0, hedefTur: 1, aralik: '-' },
    P07: { baslangicP1x: 0, hedefTur: 3, aralik: '-' },
    P08: { baslangicP1x: 100_000, hedefTur: null, aralik: '1m' },
  };
  it.each(Object.keys(BEKLENEN))('%s', (id) => {
    const k = trainKalipKaydi().find((x) => x.id === DERSLER[id].kalip)!;
    expect(k.seferTanimi!(sabitler(id), id)).toMatchObject(BEKLENEN[id]!);
  });
  it('P08 MMR = 0.004 (KARAR 40 · MJDHV22M DOGRULANDI), ders JSON ve kalıp aynı', () => {
    expect(sabitler('P08').MMR).toEqual({ deger: 0.004, kaynakIzi: 'MJDHV22M' });
    expect(P08_SABITLERI.MMR).toEqual({ deger: 0.004, kaynakIzi: 'MJDHV22M' });
    const kayit = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/kaynak-izi/kayit.json'), 'utf8'));
    const m = kayit.kayitlar.find((x: Herhangi) => x.kod === 'MJDHV22M');
    expect([m.durum, /KARAR 40/.test(m.kaynak.karar_satiri)]).toEqual(['DOGRULANDI', true]);
  });
});

// ═══ S · sabit adı eşlemesi ═══════════════════════════════════════════════

describe('S · sabit adı eşlemesi (kalıp ↔ ders JSON ↔ vektör)', () => {
  /** Ders-yalnız sabitler (istemci gösterimi ya da sunucu bağlamı; kalıp tablosunda yok) — literal. */
  const DERS_YALNIZ: Record<string, string[]> = {
    P01: [],
    P02: ['KAYIP_SERISI', 'RISK_ARTIS_ORANI'],
    P03: ['IV_MS'],
    P04: ['ATRN', 'IDLE_BELL_MS', 'IDLE_CLOSE_MS', 'ROZET_SEFER'], // 4c: süre tavanı (ortak çekirdek okur, kalıp tablosu değil)
    P05: ['IV_MS'],
    P06: ['CFG_AMOUNT', 'CFG_IV', 'CFG_N', 'CFG_SYM', 'KUR_MUM_IV', 'KUR_MUM_N'],
    P08: ['KALDIRAC_ADIM', 'KALDIRAC_VARSAYILAN', 'MARGIN_KIPI', 'MINT_ATR', 'SCALE', 'TEMINAT_VARSAYILAN'],
  };
  const KALIP: Record<string, DersSabitleri> = {
    P01: P01_SABITLERI, P02: P02_SABITLERI, P03: P03_SABITLERI, P04: BOLGE_SABITLERI as unknown as DersSabitleri,
    P05: P05_SABITLERI, P06: P06_SABITLERI as unknown as DersSabitleri, P08: P08_SABITLERI,
  };
  it.each(Object.keys(KALIP))('%s: kalıp tablosu ⊆ ders JSON (ad · değer · kaynak izi); fazlası literal', (id) => {
    const j = sabitler(id);
    const k = KALIP[id]!;
    for (const [ad, s] of Object.entries(k)) expect({ ad, ...j[ad] }).toEqual({ ad, deger: s.deger, kaynakIzi: s.kaynakIzi });
    expect(Object.keys(j).filter((ad) => !(ad in k)).sort()).toEqual(DERS_YALNIZ[id]);
  });
  it('P07: vektör sabitleri = ders JSON (13 ad, değer, kaynak izi)', () => {
    const v = VEKTOR('p07.json').sabitler as Record<string, { deger: unknown; kaynakIzi: string }>;
    const j = sabitler('P07');
    for (const [ad, s] of Object.entries(v)) expect({ ad, ...j[ad] }).toEqual({ ad, deger: s.deger, kaynakIzi: s.kaynakIzi });
  });
  it('kaynak izisiz sabit yok: her ders sabitinin kodu kayıtta (P07 CUMLE_KAT · P02 GAP_IV/KMAX dahil)', () => {
    const kayit = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/kaynak-izi/kayit.json'), 'utf8'));
    const kodlar = new Set(kayit.kayitlar.map((x: Herhangi) => x.kod));
    for (const [id, d] of Object.entries(DERSLER)) for (const [ad, s] of Object.entries(d.sabitler as DersSabitleri)) expect({ id, ad, var: kodlar.has(s.kaynakIzi) }).toEqual({ id, ad, var: true });
    for (const kod of ['SZ1YFECZ', 'SZ1ZSKQ8', 'SZXQEVMV']) expect(kodlar.has(kod)).toBe(true);
    const zsk = kayit.kayitlar.find((x: Herhangi) => x.kod === 'SZ1ZSKQ8');
    expect(zsk.kullanim.map((u: Herhangi) => u.deger.split(' ')[0]).sort()).toEqual(['GERI_DOLUM_DENEME', 'ISLEM_KAYDI_SAYFA_TAVANI', 'ORNEK_DENEME_ARALIGI_MS', 'ORNEK_GECIKME_MS', 'ORNEK_TIK_BASI_SAYFA']);
  });
});

// ═══ N · ⓘ ↔ nasilCalisir ════════════════════════════════════════════════

describe('N · ⓘ HOW IT WORKS ↔ ders nasilCalisir (sayı eşliği, EN + TR)', () => {
  const INFO = {
    en: JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/info/train.icerik.json'), 'utf8')).sayfalar,
    tr: JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/info-tr/train.icerik.tr.json'), 'utf8')).sayfalar,
  };
  const sayilar = (t: string) => new Set([...t.replace(/(\d)[.,](\d{3})\b/g, '$1$2').matchAll(/\d+(?:[.,]\d+)?/g)].map((m) => Number(m[0].replace(',', '.'))));
  /** Ders sabitinden türeyen sayılar: değer, ms→sn, ms→dk, oran→%. */
  const turev = (s: DersSabitleri) => {
    const out = new Set<number>();
    for (const x of Object.values(s)) {
      const vs = typeof x.deger === 'number' ? [x.deger] : typeof x.deger === 'string' ? [...sayilar(x.deger)] : [];
      for (const v of vs) for (const t of [v, v / 1000, v / 60_000, Math.round(v * 100 * 1e9) / 1e9]) out.add(t);
    }
    return out;
  };
  // X32: P15 ⓘ «5 candles (75 minutes)» — 75 = M (5 mum) × IV (15 dk), sabitlerin çarpımı; turev() çarpım üretmez.
  // X77: P16 ⓘ «12 candles (3 hours)» — 3 = M (12 mum) × IV (15 dk) saat cinsinden, sabitlerin çarpımı.
  const ACIK: Record<string, number[]> = { p15: [75], p16: [3] };
  // X32 (2026-11-07): P09–P15 ⓘ sayfaları eklendi; P13'ün Server ders JSON'u henüz yok (`dersler/p13.json`), eşliği ders gelince.
  it.each(['p01', 'p02', 'p03', 'p04', 'p05', 'p06', 'p07', 'p08', 'p09', 'p10', 'p11', 'p12', 'p14', 'p15', 'p16', 'p17', 'p18'])('%s: ⓘ nasil sayıları ⊆ ders nasilCalisir ∪ sabit türevi', (id) => {
    const d = DERSLER[id.toUpperCase()];
    for (const dil of ['en', 'tr'] as const) {
      const ders = sayilar(d.metin[dil].nasilCalisir.join(' '));
      const t = turev(d.sabitler);
      const bilgi = [...sayilar(INFO[dil][`train.ders.${id}`].nasil.join(' '))];
      const disari = bilgi.filter((x) => !ders.has(x) && !t.has(x)).sort((a, b) => a - b);
      expect({ id, dil, disari }).toEqual({ id, dil, disari: ACIK[id] ?? [] });
    }
  });
  it('P08-perp KAPANDI: ders + ⓘ metni MMR\'yi sabitten yazar (0,4); "assumed"/"varsayım", 0,5, "No funding"/"Funding yok"/"Fonlama yok" yok; funding cümlesi var (EN funding + mark price · TR fonlama + mark fiyatı — KARAR 49, TR onayı 4b)', () => {
    const mmrYuzde = (sabitler('P08').MMR!.deger as number) * 100;
    expect(mmrYuzde).toBeCloseTo(0.4, 12);
    const metinler = {
      en: [...DERSLER.P08.metin.en.nasilCalisir, ...INFO.en['train.ders.p08'].nasil].join(' '),
      tr: [...DERSLER.P08.metin.tr.nasilCalisir, ...INFO.tr['train.ders.p08'].nasil].join(' '),
    };
    expect(metinler.en).toContain(`m = ${mmrYuzde}%`);
    expect(metinler.tr).toContain(`m = %${String(mmrYuzde).replace('.', ',')}`);
    for (const t of Object.values(metinler)) {
      expect(t).not.toMatch(/assumed|varsayım|0[.,]5\s?%|%0,5|No funding|Funding yok|Fonlama yok|0\.995|1\.005|3[.,]5\s?%/i);
    }
    // Rol adı dil başına tek söz: EN funding · mark price; TR fonlama · mark
    // fiyatı (KARAR 49 + KARAR 57 · TR onayı 4b, `DURUM.md` 2026-10-03).
    expect(metinler.en).toMatch(/[Ff]unding/);
    expect(metinler.en).toMatch(/mark price/);
    expect(metinler.tr).toMatch(/[Ff]onlama/);
    expect(metinler.tr).toMatch(/mark fiyat/);
    expect(metinler.tr).not.toMatch(/[Ff]unding|mark price/);
  });
});

// ═══ C · sonuç cümlesi sözleşmesi ═════════════════════════════════════════

describe('C · sonuç cümlesi sözleşmesi: <dal> + <dal>-N, satır ≤ 49, EN = TR anahtarları', () => {
  const DESEN = /^([a-z][a-zA-Z0-9]*)(?:-([2-9]))?$/;
  it.each(Object.keys(DERSLER).sort())('%s', (id) => {
    const en = DERSLER[id].metin.en.sonucCumleleri as Record<string, string>;
    const tr = DERSLER[id].metin.tr.sonucCumleleri as Record<string, string>;
    expect(Object.keys(tr).sort()).toEqual(Object.keys(en).sort());
    for (const k of Object.keys(en)) {
      const m = DESEN.exec(k);
      expect({ k, gecerli: !!m }).toEqual({ k, gecerli: true });
      if (m![2]) {
        const n = Number(m![2]);
        expect({ k, ana: m![1]! in en, onceki: (n === 2 ? m![1]! : `${m![1]}-${n - 1}`) in en }).toEqual({ k, ana: true, onceki: true });
      }
      for (const dil of [en, tr]) expect({ k, uzun: dil[k]!.length > 49 }).toEqual({ k, uzun: false });
    }
  });
  it('kalıbın döndürdüğü dal anahtarları derste var (P03 sonucTuru · P07 cümle anahtarı)', () => {
    const p03 = fs.readFileSync(path.join(KOK, 'src/features/sk-train/kalip/cagri.ts'), 'utf8');
    for (const [, k] of p03.matchAll(/sonucTuru: tuttu \? '([^']+)' : '([^']+)'/g)) expect(k in DERSLER.P03.metin.en.sonucCumleleri).toBe(true);
    expect([...p03.matchAll(/sonucTuru: tuttu \? '([^']+)' : '([^']+)'/g)].flatMap((m) => [m[1], m[2]])).toEqual(['tuttu', 'geriDondu']);
    for (const k of ['ikiKatIcinde', 'kaymaFazla', 'kaymaAz']) expect(k in DERSLER.P07.metin.en.sonucCumleleri).toBe(true);
  });
});

// ═══ D · dolum nöbeti ═════════════════════════════════════════════════════

describe('D · kalıplar dolumun fiyat/adedini DB satırından okumaz (yalnız tamsayı ücret)', () => {
  /** `tur.dolumlar`dan türeyen ad → o adın `.fiyat`/`.adet` okuması = ihlal. */
  function tara(kod: string): string[] {
    const adlar = new Set<string>();
    for (const m of kod.matchAll(/(?:const|let)\s+(\w+)\s*=\s*[^;\n]*tur\.dolumlar/g)) adlar.add(m[1]!);
    const ihlal: string[] = [];
    for (const a of adlar) if (new RegExp(`\\b${a}!?\\??\\.(fiyat|adet)\\b`).test(kod)) ihlal.push(a);
    if (/tur\.dolumlar[^;\n]*\.(fiyat|adet)\b/.test(kod)) ihlal.push('tur.dolumlar');
    if (/tur\.dolumlar[^;\n]*\(\s*[\w,\s]*\)\s*=>\s*[^;\n]*\.(fiyat|adet)\b/.test(kod)) ihlal.push('lambda');
    return ihlal;
  }
  it('yedi kalıp temiz', () => {
    const dizin = path.join(KOK, 'src/features/sk-train/kalip');
    for (const f of fs.readdirSync(dizin)) expect({ f, ihlal: tara(fs.readFileSync(path.join(dizin, f), 'utf8')) }).toEqual({ f, ihlal: [] });
  });
  it('VAKUM: tarayıcı okumayı yakalar', () => {
    expect(tara('const giris = tur.dolumlar[0];\nconst p = giris.fiyat;')).toEqual(['giris']);
    expect(tara('const x = tur.dolumlar.map((d) => d.adet)')).not.toEqual([]);
    expect(tara('const g = tur.dolumlar[0];\nconst u = g.ucretP1x;')).toEqual([]);
  });
});

// ═══ U · DB uç bağları ════════════════════════════════════════════════════

/** Gerçek ders JSON'ları, yayın kapısı geçilmiş hâlde (yalnız test: telif ölçümü + TR onayı fikstürü). */
function yayindaIcerik(): TrainIcerigi {
  const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'sk-train-k-'));
  fs.mkdirSync(path.join(kok, 'dersler'));
  fs.writeFileSync(path.join(kok, 'sema.json'), JSON.stringify(trainSemaJson()));
  fs.copyFileSync(path.join(KOK, 'src/content/sk/train/index.json'), path.join(kok, 'index.json'));
  for (const d of Object.values(DERSLER)) {
    const y = { ...d, durum: 'yayinda', durumTr: 'onayli', telif: { skor: 0, bayrakli: 0, adIsabeti: 0, olcumTarihi: '2026-10-02' } };
    fs.writeFileSync(path.join(kok, 'dersler', `${String(d.id).toLowerCase()}.json`), JSON.stringify(y));
  }
  return trainIcerigiOku(kok);
}

type Satir = (number | string)[];
const mum = (r: Satir): Mum => ({ openTime: +r[0]!, open: +r[1]!, high: +r[2]!, low: +r[3]!, close: +r[4]!, volume: r.length > 6 ? +r[5]! : 0, closeTime: +r[r.length - 1]! });

const ICERIK = yayindaIcerik();
let simdi = 0;
let canli: Record<string, CanliFiyat | null> = {};
let seriler: Record<string, Mum[]> = {};
let derinlik: (s: string, l: number, o: { enErkenMs?: number }) => Promise<DerinlikSonucu> = async () => ({ durum: 'OFFLINE', sebep: 'BAG' });
const zil: unknown[] = [];

/**
 * Y3 yarış engeli: kurulunca her mum okuması, `hedef` sayıda okuma gelene dek bekler. Böylece eşzamanlı iki tur açma isteğinin
 * İKİSİ DE kilit dışı ön kapıyı geçmiş olur, ancak sonra ikisi birlikte tur açma işlemine girer (yarış kesin, zamanlamaya bağlı değil).
 */
let engel: { gelen: number; hedef: number; bekleyen: Array<() => void> } | null = null;
async function engeldenGec(): Promise<void> {
  const e = engel;
  if (!e) return;
  e.gelen += 1;
  if (e.gelen >= e.hedef) {
    engel = null;
    e.bekleyen.splice(0).forEach((f) => f());
    return;
  }
  await new Promise<void>((r) => e.bekleyen.push(r));
}
const mumKaynagi: MumKaynagi = {
  async getir(sembol, aralik, bas, limit) {
    await engeldenGec();
    return (seriler[`${sembol}|${aralik}`] ?? []).filter((m) => m.openTime >= bas).slice(0, limit);
  },
};
/** P08-perp sahte kaynağı (gerçek vektör verisiyle beslenir): son işlem + mark + mark mumları (`mark|<aralık>`) + funding kaydı. */
let perpIslem: { fiyat: number; zamanMs: number; kimlik: number } | null = null;
/** S-P08: perp son işlem okuma sayısı (önizleme memosu ölçülür). */
let perpIslemSayisi = 0;
let perpMark: { fiyat: number; zamanMs: number; sonrakiFundingMs: number } | null = null;
let fundingKayitlari: FundingKaydi[] | null = [];
/** Borsanın `nextFundingTime`ı sorulduğu ANA göredir: kayıt listesinde şimdiden sonraki ilk an (yoksa açılıştaki değer). */
const perpSonrakiFunding = () => fundingKayitlari?.find((f) => f.anMs > simdi)?.anMs;
const perpKaynagi: PerpKaynagi = {
  sonIslem: async () => (perpIslemSayisi++, perpIslem),
  mark: async () => (perpMark ? { ...perpMark, sonrakiFundingMs: perpSonrakiFunding() ?? perpMark.sonrakiFundingMs } : null),
  markMumlari: { getir: async (sembol, aralik, bas, limit) => (await engeldenGec(), (seriler[`${sembol}|mark-${aralik}`] ?? []).filter((m) => m.openTime >= bas).slice(0, limit)) },
  fundingKayitlari: async (_s, bas, son) => (fundingKayitlari === null ? null : fundingKayitlari.filter((f) => f.kayitMs >= bas && f.kayitMs <= son)),
};
/** Blok 533: `pushIptal` çağrıları (KARAR 138 · 14c «oyuncu harekete geçince bekleyen push iptal»). */
const pushIptaller: Array<[string, string]> = [];
const ortam = (): TurOrtami => ({
  db: prisma,
  saat: () => simdi,
  tazeMs: TAZE_MS,
  canli: { son: async (s) => canli[s] ?? null },
  kaliplar: trainKalipKaydi,
  icerik: () => ICERIK,
  bildir: async (b) => void zil.push(b),
  pushIptal: async (u, o) => void pushIptaller.push([u, o]),
  yayinla: async () => undefined,
  kancalar: { kaynak: 'test', turKapanisi: async () => undefined, seferSonu: async () => undefined },
  islemKaydi: { getir: async () => null },
  mumlar: mumKaynagi,
  perp: perpKaynagi,
  derinlik: (s, l, o) => derinlik(s, l, o),
  hacim24: async (s, omurMs) => ({ durum: 'VAR', hacim: { sembol: s, hacimUsd: omurMs, degisimYuzde: 1.5, alindiMs: simdi } }),
  uyu: async (ms) => {
    simdi += ms;
  },
  rastgele: () => 0.5,
});
const svc = new TurServisi(ortam());
const UID = 'sk_train_k_oyuncu_0001';

async function hata(f: () => Promise<unknown>): Promise<TrainHatasi> {
  try {
    await f();
  } catch (h) {
    if (h instanceof TrainHatasi) return h;
    throw h;
  }
  throw new Error('TrainHatasi bekleniyordu');
}

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await resetDatabase();
  await prisma.user.create({
    data: { id: UID, username: 'trk_0001', email: null, isGuest: true, identities: { anonymous: [UID] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') },
  });
}, 60_000);
afterAll(async () => {
  if (redisClient.isOpen) await redisClient.close();
  await prisma.$disconnect();
});
beforeEach(async () => {
  engel = null;
  await prisma.skTrainDolum.deleteMany({});
  await prisma.skTrainTur.deleteMany({});
  await prisma.skTrainSefer.deleteMany({});
  canli = {};
  seriler = {};
  zil.length = 0;
});

describe('U · DB uç bağları (TurServisi + kalıp kaydı)', () => {
  it('S-P11-1 · `TurServisi` kartı (GET /dersler): `IVLER` taşıyan tp-sl-tur dersinde `mumSecimi` dolu, `sure` null; P05 aynen', async () => {
    const p01 = ICERIK.dersler.get('P01')!;
    const ivli = { ...p01, sabitler: { ...p01.sabitler, IVLER: { deger: '1m,15m', kaynakIzi: 'MAVJMJWV' } } } as typeof p01;
    const icerik = { ...ICERIK, dersler: new Map([...ICERIK.dersler].map(([id, d]) => [id, id === 'P01' ? ivli : d])) } as TrainIcerigi;
    const kartlar = await new TurServisi({ ...ortam(), icerik: () => icerik }).dersler(UID, 'en');
    const k = Object.fromEntries(kartlar.map((d) => [d.id, d]));
    expect(k.P01).toMatchObject({ sure: null, mumSecimi: { tur: 10, araliklar: ['1m', '15m'] } });
    expect(k.P05).toMatchObject({ sure: { aralik: '15m', tur: 5 }, mumSecimi: null });
  });

  it('ders kartı süresi + sefer açılış değerleri = KARAR 39 (P08 süre yok, hedef null)', async () => {
    simdi = Date.parse('2026-10-01T12:00:10Z');
    canli = { BTCUSDT: { sembol: 'BTCUSDT', fiyat: 84000, zamanMs: simdi - 500 } };
    // P08 sefer açılışı tazeliği PERP'te ölçer (KARAR 40): son işlem + mark (spot `canli` P08'e girmez)
    perpIslem = { fiyat: 84000, zamanMs: simdi - 500, kimlik: 1 };
    perpMark = { fiyat: 84000, zamanMs: simdi - 500, sonrakiFundingMs: Date.parse('2026-10-01T16:00:00Z') };
    const kart = Object.fromEntries((await svc.dersler(UID, 'en')).map((d) => [d.id, d.sure]));
    expect(kart).toEqual({
      P01: { aralik: '15m', tur: 10 }, P02: { aralik: '15m', tur: 30 }, P03: { aralik: '15m', tur: 5 }, P04: null,
      P05: { aralik: '15m', tur: 5 }, P06: null, P07: null, P08: null, P09: null, P10: null, P11: null, // S-P11-2: P11 mumu oyuncu seçer (`mumSecimi`) · S-P10-2: P10 kartı ölçülen tahmin sayısıyla (`tahmin`), mumla değil
      // C-P14: P14 (denetimli; burada yayında zorlanır) `p14` kipine çözülür (S-P14-E4); sefer tanımı iki kipte aynı. P14 tur/önizleme kancaları S-P14-2'de.
      P14: null,
      P17: null, // S-P17-2: P17 (denetimli; burada yayında zorlanır) kartı P04 gibi bölgeyle (`bolge`), süre yok
      // S-P15-2: P15 sefer tanımı artık var (0 · ROUND · IV) → kart P03 gibi 15m · 5 kırılım.
      P15: { aralik: '15m', tur: 5 },
      // C-P16: P16 sefer tanımı `hedefTur: null` (P16-PLAN d1 E1 · §3 `seferTanimi`) → `sure` null; kart P16 sayısını `itki` kancasıyla taşır (S-P16-M).
      P16: null,
      P12: { aralik: '15m', tur: 10 }, // S-P12-2: P12 kartı «10 × 15M» (`sure` doğru, yeni alan yok — P12-PLAN §3 ders 6)
      // S-P18-2: P18 sefer tanımı {0, 1, '-'} (tur = sefer, p18.json); kart sayılan pencereyi `akis` alanıyla taşır → `sure` null.
      P18: null,
    });
    // S-P18-2 (orkestra 11-07: ders tanımından doğrulandı — p18.json ROUND 6 · SYMS 3 sembol · IV 15m): «6 PENCERE · 3 COIN · 15DK»
    const akis = Object.fromEntries((await svc.dersler(UID, 'en')).map((d) => [d.id, d.akis ?? null]));
    expect(akis).toEqual({ P01: null, P02: null, P03: null, P04: null, P05: null, P06: null, P07: null, P08: null, P09: null, P10: null, P11: null, P14: null, P15: null, P16: null, P12: null, P17: null, P18: { sayi: 6, sembolSayisi: 3, aralik: '15m' } });
    // S-P04k (Onay 218; P09 K8): P04 kartı bölgeyle ölçülür (pilot kare 1 «BTCUSDT · 5M» + «MAX 3 ZONES»); «5M CANDLES · 1 ROUND» değil
    const bolge = Object.fromEntries((await svc.dersler(UID, 'en')).map((d) => [d.id, d.bolge]));
    expect(bolge).toEqual({ P01: null, P02: null, P03: null, P04: { aralik: '5m', enCok: 3 }, P05: null, P06: null, P07: null, P08: null, P09: null, P10: null, P11: null, P14: null, P15: null, P16: null, P12: null, P17: { aralik: '1h', enCok: 3 }, P18: null }); // S-P17-2 · d2: P17 kartı P04 `bolge` alanıyla
    // S-P09-2 · §4 S4: P09 kartı okuma sayısı · puanlama penceresi (MAXO · WIN×IVMS); «— CANDLES» ya da «1 × 15M» değil
    const okuma = Object.fromEntries((await svc.dersler(UID, 'en')).map((d) => [d.id, d.okuma]));
    expect(okuma).toEqual({ P01: null, P02: null, P03: null, P04: null, P05: null, P06: null, P07: null, P08: null, P09: { sayi: 3, pencereSaat: 4 }, P10: null, P11: null, P14: null, P15: null, P16: null, P12: null, P17: null, P18: null });
    // P06 kapanış Z1: parçalı kalıbın süresi `yayma`da (pilot kare 1 «7 DAYS · 1 SLICE A DAY» = CFG_N × CFG_IV); öteki dersler null.
    const yayma = Object.fromEntries((await svc.dersler(UID, 'en')).map((d) => [d.id, d.yayma]));
    expect(yayma).toEqual({ P01: null, P02: null, P03: null, P04: null, P05: null, P06: { parca: 7, aralik: '1d' }, P07: null, P08: null, P09: null, P10: null, P11: null, P14: null, P15: null, P16: null, P12: null, P17: null, P18: null });
    // S-P14-2c (K7, denetim N5): P14 kartı P06'nın «SLICE» sözünü basmaz — kendi `adim`ı («30 DAYS · 1 STEP A DAY» = CFG_N × CFG_IV); öteki dersler null.
    const adim = Object.fromEntries((await svc.dersler(UID, 'en')).map((d) => [d.id, d.adim]));
    expect(adim).toEqual({ P01: null, P02: null, P03: null, P04: null, P05: null, P06: null, P07: null, P08: null, P09: null, P10: null, P11: null, P14: { sayi: 30, aralik: '1d' }, P15: null, P16: null, P12: null, P17: null, P18: null });
    // P07 kapanış K1: tur başına kalıbın süresi `turSuresi`de (pilot kare 1 «ONE ROUND ~1 MIN»; «— CANDLES · 3 ROUNDS» değil)
    const turSuresi = Object.fromEntries((await svc.dersler(UID, 'en')).map((d) => [d.id, d.turSuresi]));
    expect(turSuresi).toEqual({ P01: null, P02: null, P03: null, P04: null, P05: null, P06: null, P07: { yaklasikDk: 1 }, P08: null, P09: null, P10: null, P11: null, P14: null, P15: null, P16: null, P12: null, P17: null, P18: null });
    // S-P08 · §4 S2: koşulla biten sefer kartı (KARAR 39) — «— CANDLES» ya da boş satır yok
    const bitis = Object.fromEntries((await svc.dersler(UID, 'en')).map((d) => [d.id, d.bitis]));
    expect(bitis).toEqual({ P01: null, P02: null, P03: null, P04: null, P05: null, P06: null, P07: null, P08: 'pozisyon', P09: null, P10: null, P11: null, P14: null, P15: null, P16: null, P12: null, P17: null, P18: null });
    const deger: Record<string, [number, number | null]> = {};
    for (const id of Object.keys(kart)) {
      const { sefer } = await svc.seferAc(UID, id, 'en');
      deger[id] = [sefer.baslangicP1x, sefer.hedefTur];
      expect(sefer.bakiyeP1x).toBe(sefer.baslangicP1x);
    }
    expect(deger).toEqual({ P01: [0, 10], P02: [1_000_000, 30], P03: [0, 5], P04: [0, 1], P05: [1_000_000, 5], P06: [0, 1], P07: [0, 3], P08: [100_000, null], P09: [0, 1], P10: [0, 1], P11: [0, 10], P14: [0, 1], P12: [0, 10], P15: [0, 5], P16: [0, null], P17: [0, 1], P18: [0, 1] }); // S-P18-2: P18 sefer = 1 tur (ikili emsali, p18.json) // S-P17-2: P17 sefer = 1 tur (P04 emsali) // C-P14: sefer = tek tur (zamana-yayma, iki kipte aynı) · C-P16: sefer bitişi kalıbın `seferTamamMi`si, hedef null (P16-PLAN d1 E1)
  });

  it('oyuncu açamaz → 400 INVALID_DECISION, tur yok: P02 (sinyal) · P03 (kırılım) · P05 (işaret)', async () => {
    simdi = Date.parse('2026-10-01T12:00:10Z');
    canli = { BTCUSDT: { sembol: 'BTCUSDT', fiyat: 84000, zamanMs: simdi - 500 } };
    for (const [id, kalip] of [['P02', 'sinyal-seferi'], ['P03', 'cagri'], ['P05', 'tp-sl-tur']] as const) {
      const { sefer } = await svc.seferAc(UID, id, 'en');
      const h = await hata(() => svc.turAc(UID, sefer.id, { kalip, karar: {} }));
      expect([id, h.kod, h.http]).toEqual([id, 'INVALID_DECISION', 400]);
    }
    expect(await prisma.skTrainTur.count()).toBe(0);
  });

  it('Y3: tek açık tur kapısı yalnız oyuncunun açtığı derste — P05 (aynı kalıp) açık tur varken de kendi reddini verir', async () => {
    simdi = Date.parse('2026-10-01T12:00:10Z');
    const { sefer } = await svc.seferAc(UID, 'P05', 'en');
    // sunucunun açtığı P05 turu (işaret) — kapı sayımı yalnız satırı okur
    await prisma.skTrainTur.create({ data: { seferId: sefer.id, userId: UID, sira: 1, kalip: 'tp-sl-tur', durum: 'ACIK', sembol: 'BTCUSDT', aralik: '1s', kararJson: {}, oyuncuKarari: false, idemKey: `y3-p05-${sefer.id}` } });
    const h = await hata(() => svc.turAc(UID, sefer.id, { kalip: 'tp-sl-tur', karar: {} }));
    expect([h.kod, h.message]).toEqual(['INVALID_DECISION', 'P05 rounds open from a live flag, not from a request']);
    expect(trainKalipKaydi().find((k) => k.id === 'tp-sl-tur')!.tekAcikTur!('P05')).toBeNull();
    // S-P11-1 · P11-PLAN §3 kapı 4: P11 aynı ortak kapıdan, P01 ile aynı sözle (kendi ayrı kontrolü yok).
    expect(trainKalipKaydi().find((k) => k.id === 'tp-sl-tur')!.tekAcikTur!('P11')).toBe('A round is already open');
  });

  it('Blok 532 · ders kartı `sunucuAcar` = kalıp kaydından (P02 sinyal · P03 kırılım · P05 işaret); oyuncunun açamadığı derslerle aynı küme', async () => {
    simdi = Date.parse('2026-10-01T12:00:10Z');
    const kartlar = await svc.dersler(UID, 'en');
    const harita = Object.fromEntries(kartlar.map((d) => [d.id, d.sunucuAcar]));
    expect(harita).toEqual({ P01: false, P02: true, P03: true, P04: false, P05: true, P06: false, P07: false, P08: false, P09: false, P10: false, P11: false, P14: false, P15: true, P16: true, P12: false, P17: false, P18: false }); // S-P18-2: P18 kartını istemci açar (sunucu değil) // S-P17-2: P17 oyuncu açar // S-P12-2: P12 oyuncu açar · // S-P15-2: P15 kırılımı sunucu açar · // C-P16: P16 çağrısını 15m itki kapanışında sunucu açar (P16-PLAN §3 sunucu işi) // C-P14: P14 oyuncu açar (zamana-yayma)
    for (const id of Object.keys(harita)) expect([id, (await svc.ders(UID, id, 'en')).sunucuAcar]).toEqual([id, harita[id]]);
    // aynı yüklem: sunucu işinin P05 ders seçimi ve dersKarti (Home)
    for (const id of Object.keys(harita)) expect([id, sunucuAcarMi(trainKalipKaydi().find((k) => k.id === DERSLER[id].kalip), sabitler(id))]).toEqual([id, harita[id]]);
    expect([p05IsaretDersiMi(sabitler('P05')), p05IsaretDersiMi(sabitler('P01'))]).toEqual([true, false]);
    const { SERIES, SYMS } = sabitler('P05');
    expect([p05IsaretDersiMi({ SERIES: SERIES! }), p05IsaretDersiMi({ SYMS: SYMS! })]).toEqual([false, false]); // iki sabit birlikte
    // sunucuAcar ⇔ oyuncunun tur açma isteği "sunucu açar" reddi (gövde geçerli olsa da)
    canli = { BTCUSDT: { sembol: 'BTCUSDT', fiyat: 84000, zamanMs: simdi - 500 } };
    for (const id of ['P02', 'P03', 'P05']) {
      const { sefer } = await svc.seferAc(UID, id, 'en');
      const h = await hata(() => svc.turAc(UID, sefer.id, { kalip: DERSLER[id].kalip, karar: id === 'P05' ? { secim: 'gir' } : {} }));
      expect([id, h.kod, /not (from a |on )request/.test(h.message)]).toEqual([id, 'INVALID_DECISION', true]);
    }
  });

  it('P01: ATR sunucuda ölçülür (500 kapanmış 15m, Wilder = vektör); istemci ATR gönderemez; defter 6 ondalık, iç durum tam', async () => {
    const V = VEKTOR('p01.json');
    const v = V.vakalar.find((x: Herhangi) => x.ad === 'p01-tp-1x1x');
    seriler = { 'BTCUSDT|15m': V.atrMumlari.mumlar.map(mum).filter((m: Mum) => m.closeTime < v.giris.zamanMs) };
    simdi = v.giris.zamanMs + 1;
    canli = { BTCUSDT: { sembol: 'BTCUSDT', fiyat: v.giris.fiyat, zamanMs: v.giris.zamanMs } };
    const { sefer } = await svc.seferAc(UID, 'P01', 'en');
    expect((await hata(() => svc.turAc(UID, sefer.id, { kalip: 'tp-sl-tur', karar: { tpAtr: 1, slAtr: 1, atr: 1 } }))).kod).toBe('INVALID_DECISION');
    const { tur } = await svc.turAc(UID, sefer.id, { kalip: 'tp-sl-tur', karar: { tpAtr: 1, slAtr: 1 } });
    expect([tur.durum, tur.aralik, tur.sembol]).toEqual(['ACIK', '1s', 'BTCUSDT']);
    expect(tur.karar.atr).toBeCloseTo(v.atr.wilder, 9);
    expect(tur.karar.atrMumSayisi).toBe(500);
    const t = await prisma.skTrainTur.findUniqueOrThrow({ where: { id: tur.id }, include: { dolumlar: true } });
    const dv = motorOku(t.sonucJson).durumVerisi as { adet: number; tp: number };
    expect(dv.adet).toBeCloseTo(v.beklenen.plan.qty, 12); // tam kesir (pilot planı)
    expect(Number(t.dolumlar[0]!.adet)).toBe(Number(dv.adet.toFixed(6))); // defter: Dec(36,6)
    expect(dv.tp).toBeCloseTo(v.beklenen.plan.tp, 9);
    // eksik mum geçmişi → MARKET_OFFLINE (uydurma mum yok). P09 tur hızı: aynı mum sınırında servis kapanmış mumları memodan
    // verir (kapanmış mum sınır içinde değişmez) → kaynağın veremediği durum, memosu boş servisle ölçülür.
    // p01-tek-tur: açık tur varken ikinci tur mumdan önce 400 → mum kapısını ölçmek için ilk tur terminal.
    await prisma.skTrainTur.update({ where: { id: tur.id }, data: { durum: 'KAPANDI', kapandi: new Date(simdi) } });
    seriler = { 'BTCUSDT|15m': seriler['BTCUSDT|15m']!.slice(0, -1) }; // son kapanmış mum yok
    expect((await hata(() => new TurServisi(ortam()).turAc(UID, sefer.id, { kalip: 'tp-sl-tur', karar: { tpAtr: 1, slAtr: 1 } }))).kod).toBe('MARKET_OFFLINE');
  });

  it('P01 tek tur (P11 denetimi): açık tur varken ikinci tur 400 INVALID_DECISION, mum okunmadan; tur bitince sıradaki açılır', async () => {
    const V = VEKTOR('p01.json');
    const v = V.vakalar.find((x: Herhangi) => x.ad === 'p01-tp-1x1x');
    const kapanmis = V.atrMumlari.mumlar.map(mum).filter((m: Mum) => m.closeTime < v.giris.zamanMs);
    seriler = { 'BTCUSDT|15m': kapanmis };
    simdi = v.giris.zamanMs + 1;
    canli = { BTCUSDT: { sembol: 'BTCUSDT', fiyat: v.giris.fiyat, zamanMs: v.giris.zamanMs } };
    const { sefer } = await svc.seferAc(UID, 'P01', 'en');
    const a = await svc.turAc(UID, sefer.id, { kalip: 'tp-sl-tur', karar: { tpAtr: 1, slAtr: 1 } }, 'tek-tur-a');
    expect(a.tur.durum).toBe('ACIK');
    // ikinci istek (başka anahtar = başka dokunuş/cihaz): kapı mumdan önce — mum kaynağı boş, memosuz servis yine 400 der (409 MARKET_OFFLINE değil)
    seriler = {};
    const h = await hata(() => new TurServisi(ortam()).turAc(UID, sefer.id, { kalip: 'tp-sl-tur', karar: { tpAtr: 2, slAtr: 1 } }, 'tek-tur-b'));
    expect([h.kod, h.http, h.message]).toEqual(['INVALID_DECISION', 400, 'A round is already open']);
    expect(await prisma.skTrainTur.count({ where: { seferId: sefer.id } })).toBe(1);
    // aynı anahtarın tekrarı kapıya takılmaz: ilk tur döner (idem)
    expect((await svc.turAc(UID, sefer.id, { kalip: 'tp-sl-tur', karar: { tpAtr: 1, slAtr: 1 } }, 'tek-tur-a')).tur.id).toBe(a.tur.id);
    // tur terminal → sıradaki tur açılır (sira 2)
    seriler = { 'BTCUSDT|15m': kapanmis };
    await prisma.skTrainTur.update({ where: { id: a.tur.id }, data: { durum: 'KAPANDI', kapandi: new Date(simdi) } });
    const b = await svc.turAc(UID, sefer.id, { kalip: 'tp-sl-tur', karar: { tpAtr: 2, slAtr: 1 } }, 'tek-tur-b');
    expect([b.yeni, b.tur.durum]).toEqual([true, 'ACIK']);
    expect((await prisma.skTrainTur.findMany({ where: { seferId: sefer.id }, orderBy: { sira: 'asc' } })).map((t) => [t.sira, t.durum])).toEqual([[1, 'KAPANDI'], [2, 'ACIK']]);
  });

  /**
   * X57 (DENETIM-INIS-SP17-2 N3): P04 bağlamı (`aktif` · `n` · hangi tur) kilit dışında okunur. Aynı oyuncunun iki çizimi
   * aynı anlığı okur (engel: ikisi de mum okumada buluşur), birincisi yazar; ikincisinin anlığı eskimiştir. Önceden
   * `RangeError` → 500 (karar yolu) ya da 409 «sefer bitti» (açılış yolu). Şimdi motor tazeden kurar: dürüst kalıp cevabı.
   */
  const p04Yaris = async (onceden: number) => {
    const V = VEKTOR('p04.json');
    const c = V.cizimler.find((x: Herhangi) => x.id === 'yarim-dakika-kilit');
    const c2 = V.cizimler.find((x: Herhangi) => x.id === 'sinir-sure-dolarken-ilk-nokta-degdi');
    seriler = { 'BTCUSDT|5m': V.mumlar5m.map(mum) };
    simdi = c.kilitMs;
    canli = { BTCUSDT: { sembol: 'BTCUSDT', fiyat: c.kilitFiyat, zamanMs: c.kilitMs } };
    const { sefer } = await svc.seferAc(UID, 'P04', 'en');
    if (onceden) await svc.turAc(UID, sefer.id, { kalip: 'bolge', karar: { cizim: c.cizim } }, 'x57-once');
    simdi = c2.kilitMs;
    canli = { BTCUSDT: { sembol: 'BTCUSDT', fiyat: c2.kilitFiyat, zamanMs: c2.kilitMs } };
    engel = { gelen: 0, hedef: 2, bekleyen: [] };
    const sonuc = await Promise.allSettled(['x57-a', 'x57-b'].map((k) => new TurServisi(ortam()).turAc(UID, sefer.id, { kalip: 'bolge', karar: { cizim: c2.cizim } }, k)));
    expect(engel).toBeNull(); // engel açıldı = iki istek de anlığı okuyup mum okumada buluştu (yarış kuruldu)
    const turlar = await prisma.skTrainTur.findMany({ where: { seferId: sefer.id }, orderBy: { sira: 'asc' } });
    const bolgeler = turlar.flatMap((t) => (motorOku(t.sonucJson).durumVerisi as Herhangi).bolgeler as Herhangi[]);
    return { sonuc, turlar, bolgeler };
  };
  const reddi = (x: PromiseSettledResult<unknown>) =>
    x.status === 'rejected' ? [x.reason instanceof TrainHatasi ? x.reason.http : 500, x.reason.kod ?? x.reason.name, x.reason.ayrinti?.neden ?? null] : null;

  for (const onceden of [1, 0]) {
    it(`X57 P04: eşzamanlı iki çizim (${onceden ? 'açık tura ekleme — karar yolu' : 'boş sefer — açılış yolu'}): 500 yok, «sefer bitti» yok; ikincisi tazeden kurulur → tek tur, sıra numaraları tekil`, async () => {
      const { sonuc, turlar, bolgeler } = await p04Yaris(onceden);
      const redler = sonuc.map(reddi).filter((r) => r !== null);
      // dürüst cevap: ikisi de eklenir ya da kalıbın kendi reddi (400 INVALID_DECISION, neden kodlu) — 500 ve CAMPAIGN_CLOSED değil
      for (const r of redler) expect(r).toEqual([400, 'INVALID_DECISION', expect.any(String)]);
      expect(sonuc.filter((x) => x.status === 'fulfilled').length + redler.length).toBe(2);
      expect(sonuc.some((x) => x.status === 'fulfilled')).toBe(true);
      expect(turlar).toHaveLength(1); // hedefTur 1 (KARAR 39): ikinci çizim aynı tura eklenir, yeni tur yok
      expect(bolgeler.map((z) => z.n)).toEqual(bolgeler.map((_z, i) => i + 1)); // n çakışmaz, boşluk yok
      expect(new Set(bolgeler.map((z) => z.id)).size).toBe(bolgeler.length);
      expect(bolgeler.length).toBe(onceden + sonuc.filter((x) => x.status === 'fulfilled').length);
    });
  }

  for (const yol of ['acilis', 'karar'] as const) {
    it(`X57 kapı (${yol} yolu): anlık her denemede değişirse tavanda dürüst 400 ESZAMANLI (500 değil), yazım yok; değişmeyen anlıkta tek deneme`, async () => {
      const V = VEKTOR('p04.json');
      const c = V.cizimler.find((x: Herhangi) => x.id === 'yarim-dakika-kilit');
      const c2 = V.cizimler.find((x: Herhangi) => x.id === 'sinir-sure-dolarken-ilk-nokta-degdi');
      seriler = { 'BTCUSDT|5m': V.mumlar5m.map(mum) };
      simdi = c.kilitMs;
      canli = { BTCUSDT: { sembol: 'BTCUSDT', fiyat: c.kilitFiyat, zamanMs: c.kilitMs } };
      const { sefer } = await svc.seferAc(UID, 'P04', 'en');
      if (yol === 'karar') {
        await svc.turAc(UID, sefer.id, { kalip: 'bolge', karar: { cizim: c.cizim } }, 'x57-ilk');
        simdi = c2.kilitMs;
        canli = { BTCUSDT: { sembol: 'BTCUSDT', fiyat: c2.kilitFiyat, zamanMs: c2.kilitMs } };
      }
      const cizim = (yol === 'karar' ? c2 : c).cizim;
      const bolgeSayisi = async () => (await prisma.skTrainTur.findMany({ where: { seferId: sefer.id } })).flatMap((t) => (motorOku(t.sonucJson).durumVerisi as Herhangi).bolgeler).length;
      const once = [await prisma.skTrainTur.count({ where: { seferId: sefer.id } }), await bolgeSayisi()];
      const ek = trainKalipKaydi().find((k) => k.id === 'bolge')!;
      let sayac = 0;
      const imza = jest.spyOn(ek, 'anlikImzasi' as never).mockImplementation((() => String(sayac++)) as never);
      try {
        const h = await hata(() => svc.turAc(UID, sefer.id, { kalip: 'bolge', karar: { cizim } }, 'x57-tavan'));
        expect([h.http, h.kod, h.ayrinti?.neden]).toEqual([400, 'INVALID_DECISION', 'ESZAMANLI']);
        expect(sayac).toBe(2 * ANLIK_DENEME); // her denemede bir okuma + bir kilit altı ölçüm
        expect([await prisma.skTrainTur.count({ where: { seferId: sefer.id } }), await bolgeSayisi()]).toEqual(once); // hiçbir deneme yazmadı
      } finally {
        imza.mockRestore();
      }
      const okuma = jest.spyOn(ek, 'anlikImzasi' as never);
      try {
        const r = await svc.turAc(UID, sefer.id, { kalip: 'bolge', karar: { cizim } }, 'x57-tek');
        expect([r.yeni, okuma.mock.calls.length, await bolgeSayisi()]).toEqual([yol === 'acilis', 2, once[1]! + 1]);
      } finally {
        okuma.mockRestore();
      }
    });
  }

  /**
   * X58 (DENETIM-INIS-X57 N1 · N3) P04: eşzamanlı bir yazıcı sefer kilidini tutarken açık turu kapatır (süre tavanı · VOID; burada
   * yalnız tur). İstek `istemciTurAc`ta turu ACIK okumuş, kilidi bekliyor. Kapı kilit ALTINDA ölçer ve imzada tur durumu var →
   * taze okumayla yeni tur (önceden 409 ROUND_CLOSED). Kilitten önce ölçen kapı eski anlığı görürdü (N3 mutantı).
   */
  it('X58 N1 P04: okuma ile kilit arasında tur kapanırsa 409 ROUND_CLOSED değil, taze okumayla yeni tur (kapı kilit altında)', async () => {
    const V = VEKTOR('p04.json');
    const c = V.cizimler.find((x: Herhangi) => x.id === 'yarim-dakika-kilit');
    const c2 = V.cizimler.find((x: Herhangi) => x.id === 'sinir-sure-dolarken-ilk-nokta-degdi');
    seriler = { 'BTCUSDT|5m': V.mumlar5m.map(mum) };
    simdi = c.kilitMs;
    canli = { BTCUSDT: { sembol: 'BTCUSDT', fiyat: c.kilitFiyat, zamanMs: c.kilitMs } };
    const { sefer } = await svc.seferAc(UID, 'P04', 'en');
    const ilk = (await svc.turAc(UID, sefer.id, { kalip: 'bolge', karar: { cizim: c.cizim } }, 'x58-ilk')).tur;
    simdi = c2.kilitMs;
    canli = { BTCUSDT: { sembol: 'BTCUSDT', fiyat: c2.kilitFiyat, zamanMs: c2.kilitMs } };
    let birak!: () => void;
    const bekle = new Promise<void>((r) => (birak = r));
    let tutucuPid!: number;
    let kilitte!: () => void;
    const kilitAlindi = new Promise<void>((r) => (kilitte = r));
    const tutucu = prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "SkTrainSefer" WHERE "id" = ${sefer.id} FOR UPDATE`;
      tutucuPid = ((await tx.$queryRaw<Array<{ pid: number }>>`SELECT pg_backend_pid() AS pid`)[0]!).pid;
      kilitte();
      await bekle;
      await tx.skTrainTur.update({ where: { id: ilk.id }, data: { durum: 'VOID', kapandi: new Date(simdi) } });
    }, { timeout: 20_000 });
    await kilitAlindi;
    const istek = Promise.allSettled([new TurServisi(ortam()).turAc(UID, sefer.id, { kalip: 'bolge', karar: { cizim: c2.cizim } }, 'x58-n1')]).then((r) => r[0]!);
    let bekleyen = 0; // istek tutucunun kilidini bekliyor olmalı; bekleyen yoksa ölçüm kurulamadı → test düşer
    for (let i = 0; i < 400 && bekleyen === 0; i++) {
      const r = await prisma.$queryRaw<Array<{ n: number }>>`SELECT count(*)::int AS n FROM pg_stat_activity WHERE ${tutucuPid}::int = ANY(pg_blocking_pids(pid))`;
      bekleyen = r[0]!.n;
      if (!bekleyen) await new Promise((r2) => setTimeout(r2, 25));
    }
    expect(bekleyen).toBeGreaterThan(0);
    birak();
    await tutucu;
    const r = await istek;
    expect(reddi(r)).toBeNull(); // önceden [409, 'ROUND_CLOSED', null]
    const t = (r as PromiseFulfilledResult<{ tur: { id: string }; yeni: boolean }>).value;
    expect([t.yeni, t.tur.id === ilk.id]).toEqual([true, false]);
    const turlar = await prisma.skTrainTur.findMany({ where: { seferId: sefer.id }, orderBy: { sira: 'asc' } });
    expect(turlar.map((x) => x.durum)).toEqual(['VOID', 'ACIK']);
    expect(turlar.flatMap((x) => (motorOku(x.sonucJson).durumVerisi as Herhangi).bolgeler.map((z: Herhangi) => z.n))).toEqual([1, 2]);
  });

  it('Y3 (P11 KUYRUK K4) P01: eşzamanlı iki ilk tur isteği (ayrı anahtar, ayrı servis) — kapı kilit İÇİNDE: biri açar, öbürü 400, tek tur', async () => {
    const V = VEKTOR('p01.json');
    const v = V.vakalar.find((x: Herhangi) => x.ad === 'p01-tp-1x1x');
    seriler = { 'BTCUSDT|15m': V.atrMumlari.mumlar.map(mum).filter((m: Mum) => m.closeTime < v.giris.zamanMs) };
    simdi = v.giris.zamanMs + 1;
    canli = { BTCUSDT: { sembol: 'BTCUSDT', fiyat: v.giris.fiyat, zamanMs: v.giris.zamanMs } };
    const { sefer } = await svc.seferAc(UID, 'P01', 'en');
    engel = { gelen: 0, hedef: 2, bekleyen: [] }; // ikisi de ön kapıyı geçip mum okumada buluşur
    const sonuc = await Promise.allSettled(['yaris-a', 'yaris-b'].map((k) => new TurServisi(ortam()).turAc(UID, sefer.id, { kalip: 'tp-sl-tur', karar: { tpAtr: 1, slAtr: 1 } }, k)));
    expect(engel).toBeNull(); // engel açıldı = iki istek de ön kapıyı geçti (yarış gerçekten kuruldu)
    const red = sonuc.filter((x): x is PromiseRejectedResult => x.status === 'rejected').map((x) => [x.reason.kod, x.reason.http, x.reason.message]);
    expect([sonuc.filter((x) => x.status === 'fulfilled').length, red]).toEqual([1, [['INVALID_DECISION', 400, 'A round is already open']]]);
    expect((await prisma.skTrainTur.findMany({ where: { seferId: sefer.id } })).map((t) => [t.sira, t.durum])).toEqual([[1, 'ACIK']]);
  });

  it('Y3 P01: aynı anahtarla eşzamanlı iki istek (ikiz) — ikisi de AYNI turu alır, 400 yok, tek tur', async () => {
    const V = VEKTOR('p01.json');
    const v = V.vakalar.find((x: Herhangi) => x.ad === 'p01-tp-1x1x');
    seriler = { 'BTCUSDT|15m': V.atrMumlari.mumlar.map(mum).filter((m: Mum) => m.closeTime < v.giris.zamanMs) };
    simdi = v.giris.zamanMs + 1;
    canli = { BTCUSDT: { sembol: 'BTCUSDT', fiyat: v.giris.fiyat, zamanMs: v.giris.zamanMs } };
    const { sefer } = await svc.seferAc(UID, 'P01', 'en');
    engel = { gelen: 0, hedef: 2, bekleyen: [] };
    const [a, b] = await Promise.all([0, 1].map(() => new TurServisi(ortam()).turAc(UID, sefer.id, { kalip: 'tp-sl-tur', karar: { tpAtr: 1, slAtr: 1 } }, 'ikiz')));
    expect([a!.tur.id === b!.tur.id, [a!.yeni, b!.yeni].sort()]).toEqual([true, [false, true]]);
    expect(await prisma.skTrainTur.count({ where: { seferId: sefer.id } })).toBe(1);
  });

  it('P14-PLAN E4 (a)(b): zamana-yayma kipi çözülmeyen ders (karışım · hiçbiri) listede yok, uçları 404 — 500 yolu yok; kart kancası atmaz', async () => {
    const p06 = ICERIK.dersler.get('P06')!;
    const bozuk = (sabitler: DersSabitleri): TrainIcerigi => ({ ...ICERIK, dersler: new Map([...ICERIK.dersler].map(([id, d]) => [id, id === 'P06' ? { ...d, sabitler } : d])) });
    const { PARCALAR: _parcalar, ...parcasiz } = p06.sabitler;
    const vakalar: Array<[string, DersSabitleri]> = [
      ['karışım (P06 + ADIMLAR)', { ...p06.sabitler, ADIMLAR: { deger: '7,14,30,60', kaynakIzi: p06.sabitler.FEE!.kaynakIzi } }],
      ['hiçbiri (PARCALAR yok)', parcasiz],
    ];
    const tamListe = (await svc.dersler(UID, 'en')).map((d) => d.id);
    expect(tamListe).toContain('P06');
    for (const [ad, sabitler] of vakalar) {
      const icerik = bozuk(sabitler);
      const s2 = new TurServisi({ ...ortam(), icerik: () => icerik });
      const liste = (await s2.dersler(UID, 'en')).map((d) => d.id);
      expect([ad, liste]).toEqual([ad, tamListe.filter((id) => id !== 'P06')]); // öteki dersler aynen (liste 500 değil)
      for (const f of [() => s2.ders(UID, 'P06', 'en'), () => s2.seferAc(UID, 'P06', 'en')]) {
        const h = await f().then(() => null, (e: Herhangi) => e);
        expect([ad, h?.statusCode, h?.code]).toEqual([ad, 404, 'LESSON_NOT_FOUND']);
      }
    }
    // (b) kart kancası: sabit okunamazsa null (Home kartı açık seferden kurulurken de atmaz); P06 sabitleriyle değer aynen
    const ek = trainKalipKaydi().find((k) => k.id === 'zamana-yayma')!;
    const { CFG_N: _n, ...cfgsiz } = p06.sabitler;
    expect([kartYaymasi(ek, p06.sabitler), kartYaymasi(ek, cfgsiz)]).toEqual([{ parca: 7, aralik: '1d' }, null]);
    expect(dersKarti({ ...p06, sabitler: cfgsiz }, 'en', 'acik', null, null)!.yayma).toBeNull();
  });

  it('S-P14-2a (DB): P14 kipli ders — önizleme göstergesi sunucudan; tur açılışı 1d kapanışlarını sunucu okur (istemci veremez), iç karar istemciye gün listesiz; gösterge yoksa 409', async () => {
    const p06 = ICERIK.dersler.get('P06')!;
    const ks = (deger: string | number) => ({ deger, kaynakIzi: p06.sabitler.FEE!.kaynakIzi });
    const P14S: DersSabitleri = {
      FEE: ks(0.001), SEMBOLLER: ks('BTCUSDT,ETHUSDT,SOLUSDT'), TUTARLAR: ks('1000,5000,10000'), ADIMLAR: ks('7,14,30,60'), ARALIKLAR: ks('1m,1h,1d'),
      CFG_SYM: ks('BTCUSDT'), CFG_AMOUNT: ks(5000), CFG_N: ks(30), CFG_IV: ks('1d'), BERABERE: ks(0.001),
      // pencere üst sınırı 120: motorun `kapanmisMumlar`ı n mumu tam ister (eksikse null, uydurma yok); vektörde 120 gerçek gün var (ürün 1000)
      GOSTERGE_PENCERE: ks('60,120'), ALIM_BOLGESI: ks(25), HIZ_EGRISI: ks('0:10,10:5,25:1'), YETIS_KAT: ks(2), MIN_DOLUM: ks(1), BASLANGICLAR: ks('gentle,catch'),
    };
    const icerik: TrainIcerigi = { ...ICERIK, dersler: new Map([...ICERIK.dersler, ['P14', { ...p06, id: 'P14', sabitler: P14S }]]) };
    const s2 = new TurServisi({ ...ortam(), icerik: () => icerik });
    const G = 864e5;
    // gerçek BTC 1d kapanışları (P10 vektörü) — gösterge geçmişi
    const V = VEKTOR('p10.json');
    const anahtar = Object.keys(V.seriler).filter((k: string) => k.startsWith('BTC|')).sort().pop()!;
    const gunluk: Mum[] = V.seriler[anahtar].map(([o, c, T]: number[]) => ({ openTime: o, open: c, high: c, low: c, close: c, volume: 0, closeTime: T }));
    simdi = gunluk[gunluk.length - 1]!.closeTime + 1 + 36e5;
    seriler = { 'BTCUSDT|1d': gunluk };
    canli = { BTCUSDT: { sembol: 'BTCUSDT', fiyat: gunluk[gunluk.length - 1]!.close, zamanMs: simdi - 300 } };
    const { sefer } = await s2.seferAc(UID, 'P14', 'en');
    const o = P14OnizlemeDtoSemasi.parse(await s2.onizleme(UID, sefer.id, { baslangic: 'catch' }));
    expect([o.kip, o.plan.baslangic, o.gosterge?.gun]).toEqual(['p14', 'catch', 120]);
    // istemci gün listesi gönderemez
    const govde = { kalip: 'zamana-yayma', karar: { sembol: 'BTCUSDT', tutar: 5000, adim: 7, aralik: '1d', baslangic: 'catch', secim: 'paced' } };
    expect((await hata(() => s2.turAc(UID, sefer.id, { ...govde, karar: { ...govde.karar, gunler: [[1, 2]] } }))).kod).toBe('INVALID_DECISION');
    // gösterge yoksa (1d okunamadı) tur açılmaz → 409 (memosuz servis; önizlemenin memosu kullanılmaz), tur yazılmaz
    const sakli = seriler;
    seriler = {};
    const h = await hata(() => new TurServisi({ ...ortam(), icerik: () => icerik }).turAc(UID, sefer.id, govde, 'p14-ac-0'));
    expect([h.kod, h.http, (h.ayrinti as Herhangi).neden]).toEqual(['MARKET_OFFLINE', 409, 'GOSTERGE_YOK']);
    expect(await prisma.skTrainTur.count({ where: { seferId: sefer.id } })).toBe(0);
    seriler = sakli;
    const { tur } = await s2.turAc(UID, sefer.id, govde, 'p14-ac-1');
    expect([tur.durum, tur.aralik, (tur.karar as Herhangi).gunler, (tur.karar as Herhangi).secim]).toEqual(['ACIK', '1m', undefined, 'paced']);
    const t = await prisma.skTrainTur.findUniqueOrThrow({ where: { id: tur.id } });
    const dv = motorOku(t.sonucJson).durumVerisi as Herhangi;
    expect([dv.kip, dv.k, dv.gunler.length, dv.adimlar[0].gun, dv.adimlar[0].puan]).toEqual(['p14', 1, 120, 120, o.gosterge!.puan]);
    expect((t.kararJson as Herhangi).gunler.length).toBe(120); // denetim izi: sunucunun ölçtüğü günler DB'de
  });

  it('P14-PLAN E4 (c): her zamana-yayma dersi tek kipe çözülür (içerik)', () => {
    const kipler = Object.fromEntries([...ICERIK.dersler.values()].filter((d) => d.kalip === 'zamana-yayma').map((d) => [d.id, zamanaYaymaKipi(d.sabitler)]));
    // C-P14 (538) P14'ü eklediğinde beklenen: P14 → 'p14'. Bugün içerikte yalnız P06.
    const beklenen: Record<string, string> = { P06: 'p06', P14: 'p14' };
    expect(Object.keys(kipler).length).toBeGreaterThan(0);
    for (const [id, kip] of Object.entries(kipler)) expect([id, kip]).toEqual([id, beklenen[id]]);
  });

  it('P04: sunucu turu seçer — ilk çizim tur açar, ikincisi aynı tura eklenir (hedefTur 1); aynı anahtar tekrar no-op', async () => {
    const V = VEKTOR('p04.json');
    const c = V.cizimler.find((x: Herhangi) => x.id === 'yarim-dakika-kilit');
    seriler = { 'BTCUSDT|5m': V.mumlar5m.map(mum) };
    simdi = c.kilitMs;
    canli = { BTCUSDT: { sembol: 'BTCUSDT', fiyat: c.kilitFiyat, zamanMs: c.kilitMs } };
    const { sefer } = await svc.seferAc(UID, 'P04', 'en');
    const a = await svc.turAc(UID, sefer.id, { kalip: 'bolge', karar: { cizim: c.cizim } }, 'bolge-anahtar-1');
    expect([a.yeni, a.tur.durum, (motorOku((await prisma.skTrainTur.findUniqueOrThrow({ where: { id: a.tur.id } })).sonucJson).durumVerisi as Herhangi).bolgeler.length]).toEqual([true, 'ACIK', 1]);
    const tekrar = await svc.turAc(UID, sefer.id, { kalip: 'bolge', karar: { cizim: c.cizim } }, 'bolge-anahtar-1');
    expect(tekrar.tur.id).toBe(a.tur.id);
    expect(await prisma.skTrainTur.count()).toBe(1);
    const z0 = (motorOku((await prisma.skTrainTur.findUniqueOrThrow({ where: { id: a.tur.id } })).sonucJson).durumVerisi as Herhangi).bolgeler;
    expect(z0).toHaveLength(1);
    // ikinci (başka) çizim: sunucu açık turu seçer — yeni tur açılmaz (hedefTur 1 zaten izin vermez)
    const c2 = V.cizimler.find((x: Herhangi) => x.id === 'sinir-sure-dolarken-ilk-nokta-degdi');
    simdi = c2.kilitMs;
    canli = { BTCUSDT: { sembol: 'BTCUSDT', fiyat: c2.kilitFiyat, zamanMs: c2.kilitMs } };
    const b = await svc.turAc(UID, sefer.id, { kalip: 'bolge', karar: { cizim: c2.cizim } }, 'bolge-anahtar-2');
    expect([b.yeni, b.tur.id]).toEqual([false, a.tur.id]);
    expect(await prisma.skTrainTur.count()).toBe(1);
    const z1 = (motorOku((await prisma.skTrainTur.findUniqueOrThrow({ where: { id: a.tur.id } })).sonucJson).durumVerisi as Herhangi).bolgeler;
    expect(z1.map((z: Herhangi) => z.id)).toEqual(['bolge-anahtar-1', 'bolge-anahtar-2']);
    // istemci bağlam gönderemez
    expect((await hata(() => svc.turAc(UID, sefer.id, { kalip: 'bolge', karar: { cizim: c.cizim, baglam: { mumlar5m: [] } } }))).kod).toBe('INVALID_DECISION');
    // Blok 541-c: POST /tur/:id/karar da bağlam taşıyamaz — iç kararın biçiminde uydurma mumlar (kapanmış mumlar, fitiller ±%1 → ATR şişer) 400, tur değişmez
    const sahte = { id: 'sahte-bolge', cizim: c2.cizim, baglam: { mumlar5m: V.mumlar5m.map(mum).filter((x: Mum) => x.closeTime < simdi).map((x: Mum) => ({ ...x, high: x.high * 1.01, low: x.low * 0.99 })), aktif: 2, n: 3 } };
    expect((await hata(() => svc.kararVer(UID, a.tur.id, { karar: sahte }))).kod).toBe('INVALID_DECISION');
    expect((motorOku((await prisma.skTrainTur.findUniqueOrThrow({ where: { id: a.tur.id } })).sonucJson).durumVerisi as Herhangi).bolgeler.map((z: Herhangi) => z.id)).toEqual(['bolge-anahtar-1', 'bolge-anahtar-2']);
    // Blok 532: turun görünür durumu = iki bölge, iç kayıttan; yer = en son bölge (1. tur, 2. yer)
    const g = BolgeGorunurDurumSemasi.parse(b.tur.gorunurDurum);
    expect(g.bolgeler.map((z) => [z.id, z.n, z.round, z.y0, z.y1, z.side, z.st, z.lockT, z.bitisMs])).toEqual(
      z1.map((z: Herhangi) => [z.id, z.n, z.round, z.y0, z.y1, z.side, z.st, z.lockT, z.st === 'wait' ? z.lockT + BOLGE_SABITLERI.EXPIRE.deger : null]),
    );
    expect(g.turYeri).toEqual({ turNo: 1, yer: 2 });
    // Blok 533: GET canlı fiyatı okur → bekleyen bölgede uzaklık + `canli`; geri kalan alanlar POST cevabıyla aynı.
    const karneSorgusu = jest.spyOn(prisma.skTrainTur, 'findMany');
    const sGet = await svc.sefer(UID, sefer.id);
    // Denetim 533 DÜZELT-1: P04 karnesi ders geneli bölgeleri ister (KARAR 39) → tam 1 sorgu (sefer turları yeniden çekilmez).
    expect(karneSorgusu.mock.calls.filter(([a]) => (a as Herhangi)?.select?.ucretP1x === true).map(([a]) => Object.keys((a as Herhangi).where).sort())).toEqual([['sefer', 'userId']]);
    karneSorgusu.mockRestore();
    expect(sGet.araKarne).toMatchObject({ ders: { sinanan: 0, hazir: false, cumle: null }, puan: null });
    const gg = BolgeGorunurDurumSemasi.parse(sGet.turlar[0]!.gorunurDurum);
    expect({ ...gg, canli: null, bolgeler: gg.bolgeler.map((z) => ({ ...z, uzaklik: null })) }).toEqual(g);
    const p = canli.BTCUSDT!.fiyat;
    expect(gg.canli).toEqual({ fiyat: p, zamanMs: canli.BTCUSDT!.zamanMs });
    for (const z of gg.bolgeler) {
      const ara = Math.max(0, z.side === 'S' ? p - z.y1 : z.y0 - p);
      expect(z.uzaklik!.fiyat).toBeCloseTo(ara, 6);
      expect(z.uzaklik!.atr).toBeCloseTo(ara / z.atr, 9);
    }
    // Blok 532: çizim reddi → 400 INVALID_DECISION + details.neden (mevcut hata zarfı)
    const ret = await hata(() => svc.turAc(UID, sefer.id, { kalip: 'bolge', karar: { cizim: { a: c2.kilitFiyat - 20, b: c2.kilitFiyat + 20, dokunus: false } } }, 'bolge-anahtar-ret'));
    expect([ret.kod, ret.http, ret.ayrinti?.neden]).toEqual(['INVALID_DECISION', 400, 'FIYATI_KAPSIYOR']);
    expect(BOLGE_RET_NEDENLERI).toContain(ret.ayrinti?.neden);
    const a_ = express();
    a_.get('/p', (_q, _r, next) => next(ret));
    a_.use(errorMiddleware);
    const r = await request(a_).get('/p');
    expect([r.status, r.body.code, r.body.details?.neden]).toEqual([400, 'INVALID_DECISION', 'FIYATI_KAPSIYOR']);
  });

  it('Blok 536 · KARAR 140 (DB motoru): mum boşluğu yalnız uzanan bölgeyi VOID eder, imleç boşluğu geçer, sonraki mum süreklidir; kancasız ayrıntıda bütün tur VOID', async () => {
    const V = VEKTOR('p04.json');
    const c = V.cizimler.find((x: Herhangi) => x.id === 'yarim-dakika-kilit');
    seriler = { 'BTCUSDT|5m': V.mumlar5m.map(mum) };
    simdi = c.kilitMs;
    canli = { BTCUSDT: { sembol: 'BTCUSDT', fiyat: c.kilitFiyat, zamanMs: c.kilitMs } };
    const { sefer } = await svc.seferAc(UID, 'P04', 'en');
    const { tur } = await svc.turAc(UID, sefer.id, { kalip: 'bolge', karar: { cizim: c.cizim } }, 'k140-1');
    const g = Math.floor(c.kilitMs / 60_000) * 60_000; // kilit dakikası: imleç henüz yok
    const oku = async () => prisma.skTrainTur.findUniqueOrThrow({ where: { id: tur.id } });
    simdi = g + 5 * 60_000;
    const v = await svc.voidEt(tur.id, 'veri yok', { sembol: 'BTCUSDT', aralik: '1m', eksikMumMs: g, deneme: 3 }, new Date(simdi));
    expect([v.durum, v.kapandi, v.acilisMumMs === null ? null : Number(v.acilisMumMs)]).toEqual(['ACIK', null, g]);
    const m = motorOku((await oku()).sonucJson);
    expect(m.sonIslenenMumMs).toBe(g);
    expect((m.durumVerisi as Herhangi).bolgeler.map((z: Herhangi) => [z.st, z.resT, z.voidNeden, z.voidMs])).toEqual([['void', g + 59_999, 'veri yok', g]]);
    // görünür durum: VOID bölge şemadan geçer, olay cümlesi `train:p04.olay.void`
    const gd = BolgeGorunurDurumSemasi.parse((await svc.sefer(UID, sefer.id)).turlar[0]!.gorunurDurum);
    expect(gd.bolgeler.map((z) => [z.st, z.olay?.anahtar])).toEqual([['void', 'train:p04.olay.void']]);
    // sonraki mum (g + 1 dk) süreklilikle işlenir — RangeError yok, imleç ilerler
    const sonraki = V.mumlar1m.map(mum).find((x: Mum) => x.openTime === g + 60_000);
    await svc.mumlariIsle(tur.id, [sonraki], new Date(simdi));
    expect(motorOku((await oku()).sonucJson).sonIslenenMumMs).toBe(g + 60_000);
    // imleçle uyuşmayan boşluk (araya işlenmemiş dakika) → kanca null → bütün tur VOID (önceki yol, ayrıntı aynen)
    const ayrinti = { sembol: 'BTCUSDT', aralik: '1m', eksikMumMs: g + 3 * 60_000, deneme: 3 };
    const w = await svc.voidEt(tur.id, 'veri yok', ayrinti, new Date(simdi));
    expect(w.durum).toBe('VOID');
    const sw = motorOku((await oku()).sonucJson);
    expect(sw.sonIslenenMumMs).toBe(g + 60_000);
    expect((await oku()).sonucJson).toMatchObject({ void: 'veri yok', ...ayrinti });
  });

  it('Blok 531-d1 · P04: açık tur 3 bölgeyle dolu + hedef tur 1 → 4. çizim 400 INVALID_DECISION TUR_DOLU (409 «sefer bitti» değil); tekrar no-op; sefer kapanınca 409 aynen', async () => {
    const V = VEKTOR('p04.json');
    const c = V.cizimler.find((x: Herhangi) => x.id === 'sinir-sure-dolarken-ilk-nokta-degdi');
    seriler = { 'BTCUSDT|5m': V.mumlar5m.map(mum) };
    simdi = c.kilitMs;
    canli = { BTCUSDT: { sembol: 'BTCUSDT', fiyat: c.kilitFiyat, zamanMs: c.kilitMs } };
    const { sefer } = await svc.seferAc(UID, 'P04', 'en');
    expect(sefer.hedefTur).toBe(1);
    const ilk: Array<Awaited<ReturnType<typeof svc.turAc>>> = [];
    for (const k of ['d1-1', 'd1-2', 'd1-3']) ilk.push(await svc.turAc(UID, sefer.id, { kalip: 'bolge', karar: { cizim: c.cizim } }, k));
    expect(ilk.map((r) => r.tur.id)).toEqual([ilk[0]!.tur.id, ilk[0]!.tur.id, ilk[0]!.tur.id]);
    const zs = async () => (motorOku((await prisma.skTrainTur.findUniqueOrThrow({ where: { id: ilk[0]!.tur.id } })).sonucJson).durumVerisi as Herhangi).bolgeler;
    expect((await zs()).map((z: Herhangi) => z.id)).toEqual(['d1-1', 'd1-2', 'd1-3']);
    const ret = await hata(() => svc.turAc(UID, sefer.id, { kalip: 'bolge', karar: { cizim: c.cizim } }, 'd1-4'));
    expect([ret.kod, ret.http, ret.ayrinti?.neden]).toEqual(['INVALID_DECISION', 400, 'TUR_DOLU']);
    expect(await prisma.skTrainTur.count()).toBe(1);
    expect(await zs()).toHaveLength(3);
    // HTTP zarfı: 400 + details.neden (istemci `p04.ret.TUR_DOLU`)
    const a_ = express();
    a_.get('/p', (_q, _r, next) => next(ret));
    a_.use(errorMiddleware);
    const r = await request(a_).get('/p');
    expect([r.status, r.body.code, r.body.details?.neden]).toEqual([400, 'INVALID_DECISION', 'TUR_DOLU']);
    // aynı bölgenin tekrarı ret değil, no-op
    const tekrar = await svc.turAc(UID, sefer.id, { kalip: 'bolge', karar: { cizim: c.cizim } }, 'd1-3');
    expect([tekrar.yeni, tekrar.tur.id]).toEqual([false, ilk[0]!.tur.id]);
    // sefer gerçekten kapandıysa 409 CAMPAIGN_CLOSED aynen kalır
    await prisma.skTrainSefer.update({ where: { id: sefer.id }, data: { durum: 'BITTI' } });
    const kapali = await hata(() => svc.turAc(UID, sefer.id, { kalip: 'bolge', karar: { cizim: c.cizim } }, 'd1-5'));
    expect([kapali.kod, kapali.http]).toEqual(['CAMPAIGN_CLOSED', 409]);
  });

  it('P07: tur sunucuda kurulur (oyuncu kararı değil) → kilit → KILIT_SN sonra gerçek defterle dolum; istemci defter gönderemez; 3 turda BITTI + karne puanı', async () => {
    const V = VEKTOR('p07.json');
    const turlar = V.turlar.filter((t: Herhangi) => t.anlik === 'A1').slice(0, 3);
    const a = V.anliklar.find((x: Herhangi) => x.id === 'A1');
    const sonuc = (y: Herhangi): DerinlikSonucu => ({ durum: 'VAR', defter: { sembol: y.sembol, limit: y.limit, alindiMs: y.alindiMs, kaynak: 'data-api.binance.vision', ...hamDefterCevir(y.govde)! } });
    derinlik = async (s, l) => {
      const y = (l === 500 ? a.dolum : a.secim).find((x: Herhangi) => x.sembol === s);
      if (!y) return { durum: 'SEMBOL_YOK', http: 400 };
      simdi = Math.max(simdi, y.alindiMs);
      return sonuc(y);
    };
    simdi = a.secim[0].alindiMs - 1000;
    const { sefer } = await svc.seferAc(UID, 'P07', 'en');
    let puanToplami = 0;
    for (const [i, t] of turlar.entries()) {
      simdi = a.secim[0].alindiMs - 1000;
      const ac = await svc.turAc(UID, sefer.id, { kalip: 'likidite', karar: {} });
      expect([ac.tur.durum, ac.tur.oyuncuKarari, ac.tur.aralik]).toEqual(['BEKLIYOR', false, '-']);
      if (i === 0) {
        const h = await hata(() => svc.kararVer(UID, ac.tur.id, { karar: { asama: 'dolum', defterler: [] } }));
        expect(h.kod).toBe('INVALID_DECISION'); // dolum yalnız sunucunun
      }
      simdi = a.kilitMs;
      const son = await svc.kararVer(UID, ac.tur.id, { karar: { tahminler: t.tahmin } });
      expect([son.durum, son.oyuncuKarari, son.kapatan]).toEqual(['KAPANDI', true, 'OYUNCU']);
      expect(son.kararAni).toBe(new Date(a.kilitMs).toISOString());
      expect((son.sonuc as unknown as LikiditeTurSonucu).puan).toBe(t.beklenen.puan);
      puanToplami += t.beklenen.puan;
    }
    const s = await svc.sefer(UID, sefer.id);
    expect([s.durum, s.bitenTur]).toEqual(['BITTI', 3]);
    expect(s.bakiyeP1x).toBe(s.turlar.reduce((x, t) => x + t.netP1x!, 0)); // başlangıç 0 → NET
    expect(s.karne).toMatchObject({ tur: 3, puanToplam: puanToplami, puanTavani: 900, puan: (100 * puanToplami) / 900 });
    // Tur zili yok (oyuncu yanıtı bu istekte gördü); S-P07 · §4 S7: her puanlı dolum TEK olay kaydı (aksiyon değil,
    // push yok; P06 parça zili emsali) — oyuncu kilitten sonra ekrandan çıktıysa sonucu gelen kutusunda bulur.
    expect((zil as Herhangi[]).map((z) => [z.olay.endsWith(':dolum'), z.aksiyon, z.metin.en.govde])).toEqual(
      turlar.map((t: Herhangi) => [true, false, `Your exits filled from the live book. Round score ${t.beklenen.puan}/300.`]),
    );
    expect((zil as Herhangi[])[0].metin.tr.govde).toBe(`Çıkışların canlı emir defterinden doldu. Tur puanı ${turlar[0].beklenen.puan}/300.`);
    // /home: karne ortalaması = kalıbın puanı; en iyi karne ilerlemede (TS-5 kancası seferSonu)
    await seferSonu(sefer.id, {}, ICERIK);
    const h = await trainHome(UID, 'en', new Date(simdi), ICERIK);
    expect(h.sayaclar.karneOrtalamasi).toBeCloseTo((100 * puanToplami) / 900, 9);
    const il = await trainIlerleme(UID);
    expect(il.kayipAynasi).toBeNull(); // S-P12-1: biten P12 seferi yok → ayna null (bağı S-P12-2)
    expect(il.dersler.find((d) => d.dersId === 'P07')!.enIyiKarne).toMatchObject({ puan: (100 * puanToplami) / 900, seferId: sefer.id });
  });

  it('S-P07: GET /sefer gorunurDurum (gösterim sırası) · önizleme yalnız tahmin bekleyen turda, defterler gösterim sırasıyla · ara karne cümlesi = son kapanan tur', async () => {
    const V = VEKTOR('p07.json');
    const a = V.anliklar.find((x: Herhangi) => x.id === 'A1');
    const t = V.turlar.find((x: Herhangi) => x.anlik === 'A1');
    const sorulan: Array<[string, number, number | undefined]> = [];
    derinlik = async (s, l, o) => {
      sorulan.push([s, l, o.enErkenMs]);
      const y = (l === 500 ? a.dolum : a.secim).find((x: Herhangi) => x.sembol === s);
      if (!y) return { durum: 'SEMBOL_YOK', http: 400 };
      simdi = Math.max(simdi, y.alindiMs);
      return { durum: 'VAR', defter: { sembol: y.sembol, limit: y.limit, alindiMs: y.alindiMs, kaynak: 'data-api.binance.vision', ...hamDefterCevir(y.govde)! } };
    };
    simdi = a.secim[0].alindiMs - 1000;
    const { sefer } = await svc.seferAc(UID, 'P07', 'en');
    expect(await hata(() => svc.onizleme(UID, sefer.id, {}))).toMatchObject({ kod: 'WINDOW_CLOSED' }); // tur yok
    const ac = await svc.turAc(UID, sefer.id, { kalip: 'likidite', karar: {} });
    const g = (await svc.sefer(UID, sefer.id)).turlar[0]!.gorunurDurum as Herhangi;
    expect(g).toMatchObject({ asama: 'tahmin', tahminler: null, kilitMs: null, dolumEnErkenMs: null });
    expect(ac.tur.sembol).toBe(g.sira.join(','));
    // S-P07 d1: tur DTO `karar` yalnız gösterim sırası; seçim kanıtı (grup sırası) DB'de kalır, cevaba gitmez
    expect(Object.keys(ac.tur.karar)).toEqual(['sira']);
    expect(Object.keys((await svc.sefer(UID, sefer.id)).turlar[0]!.karar)).toEqual(['sira']);
    expect((ac.tur.karar as Herhangi).sira).toEqual(g.sira);
    const satir = await prisma.skTrainTur.findUniqueOrThrow({ where: { id: ac.tur.id } });
    expect(Object.keys(satir.kararJson as object).sort()).toEqual(['secim', 'sira']);
    expect([...g.sira].sort()).toEqual([...a.pilotSecimi].sort());
    sorulan.length = 0;
    const o = (await svc.onizleme(UID, sefer.id, {})) as Herhangi;
    expect(o.pariteler.map((p: Herhangi) => p.sembol)).toEqual(g.sira);
    expect(o.pariteler.every((p: Herhangi) => p.defter !== null && p.hacim.hacimUsd === 60_000)).toBe(true);
    expect(sorulan.map(([s, l]) => [s, l])).toEqual(g.sira.map((s: string) => [s, 100]));
    simdi = a.kilitMs;
    await svc.kararVer(UID, ac.tur.id, { karar: { tahminler: t.tahmin } });
    expect(await hata(() => svc.onizleme(UID, sefer.id, {}))).toMatchObject({ kod: 'WINDOW_CLOSED' }); // kapandı → tahmin turu yok
    const s = await svc.sefer(UID, sefer.id);
    expect(s.turlar[0]!.gorunurDurum).toMatchObject({ asama: 'bitti', kilitMs: a.kilitMs, dolumEnErkenMs: a.kilitMs + 3000 });
    expect(Object.keys((s.turlar[0]!.gorunurDurum as Herhangi).tahminler)).toEqual(g.sira);
    const cumle = (s.araKarne as Herhangi)?.cumle;
    expect(cumle?.[0]?.anahtar).toBe(/^All three within/.test(t.beklenen.cumle) ? 'ikiKatIcinde' : /The book gave only/.test(t.beklenen.cumle) ? 'kaymaAz' : 'kaymaFazla');
  });

  it('/home bugünün dersi: açık sefer olmadan da kart (süre kalıptan, KARAR 39); P08 kartı süresiz', async () => {
    const h = await trainHome(UID, 'en', new Date('2026-10-01T12:00:00Z'), ICERIK);
    expect(h.bugununDersi).toMatchObject({ id: 'P01', sure: { aralik: '15m', tur: 10 }, oyuncuDurumu: 'acik' });
    expect(kalipSuresi(ICERIK.dersler.get('P08')!)).toBeNull();
    // S-P04k: Home kartı da (bugünün dersi) aynı kural — P04 süre `bolge`de, `sure` null.
    const p04 = ICERIK.dersler.get('P04')!;
    expect(kalipSuresi(p04)).toBeNull();
    expect(dersKarti(p04, 'en', 'acik', null, kalipSuresi(p04))).toMatchObject({ id: 'P04', sure: null, bolge: { aralik: '5m', enCok: 3 } });
    // P06 kapanış Z1: Home kartı da (bugünün dersi) aynı kural — süre `yayma`da, `sure` null.
    const p06 = ICERIK.dersler.get('P06')!;
    expect(kalipSuresi(p06)).toBeNull();
    expect(dersKarti(p06, 'en', 'acik', null, kalipSuresi(p06))).toMatchObject({ id: 'P06', sure: null, yayma: { parca: 7, aralik: '1d' }, turSuresi: null });
    const p07 = ICERIK.dersler.get('P07')!;
    expect(kalipSuresi(p07)).toBeNull(); // K1: Home kartı da
    expect(dersKarti(p07, 'en', 'acik', null, kalipSuresi(p07))).toMatchObject({ id: 'P07', sure: null, yayma: null, turSuresi: { yaklasikDk: 1 } });
    const p08 = ICERIK.dersler.get('P08')!;
    expect(dersKarti(p08, 'en', 'acik', null, kalipSuresi(p08))).toMatchObject({ id: 'P08', sure: null, bitis: 'pozisyon' }); // S-P08: Home kartı da
  });

  /** P08-perp vektör ortamı: mark 1m (yalnız kapanmış — açık dakikanın kısmi uçları kayıtta yok) · mark 1h (kapanmış + oluşan saatin o anki hâli) · funding kaydı. */
  const p08V = () => VEKTOR('p08.json');
  function p08An(V: Herhangi, g: Herhangi, M0: number): void {
    const tr = V.islemler[String(M0)];
    const m1: Mum[] = V.markMumlari1m.map(mum);
    const ac = m1.find((x) => x.openTime === M0)!;
    simdi = tr.T + 1000;
    perpIslem = { fiyat: tr.p, zamanMs: tr.T, kimlik: tr.a };
    perpMark = { fiyat: ac.open, zamanMs: M0, sonrakiFundingMs: (V.funding.find((f: Herhangi) => f.anMs > tr.T) ?? V.funding[V.funding.length - 1]).anMs };
    const hs = Math.floor(g.girisMs / 3_600_000) * 3_600_000;
    const once = m1.filter((x) => x.openTime >= hs && x.openTime < g.girisMs);
    const markAc = m1.find((x) => x.openTime === g.girisMs)!.open;
    const olusan: Mum = { openTime: hs, open: once.length ? once[0]!.open : markAc, high: Math.max(markAc, ...once.map((x) => x.high)), low: Math.min(markAc, ...once.map((x) => x.low)), close: markAc, volume: 0, closeTime: hs + 3_599_999 };
    const h1 = V.markMumlari1h.map(mum).filter((x: Mum) => x.closeTime < simdi);
    seriler = { 'BTCUSDT|mark-1h': [...h1, olusan], 'BTCUSDT|mark-1m': m1.filter((x) => x.closeTime < simdi) };
    fundingKayitlari = V.funding.map((f: Herhangi) => ({ kayitMs: f.kayitMs, anMs: f.anMs, oran: f.oran, markPrice: f.markPrice }));
  }

  it('Y3 (P11 KUYRUK K4) P08: eşzamanlı iki pozisyon açma isteği — kapı kilit İÇİNDE: biri açar, öbürü 400 «A position is already open», tek tur', async () => {
    const V = p08V();
    const g = V.vektorler.find((x: Herhangi) => x.ad === 'funding-teminattan-cizgi-kayar').girdi;
    p08An(V, g, g.girisMs);
    const { sefer } = await svc.seferAc(UID, 'P08', 'en');
    await prisma.skTrainSefer.update({ where: { id: sefer.id }, data: { bakiyeP1x: BigInt(g.bakiyeP1x) } });
    const karar = { yon: g.yon, kaldirac: g.kaldirac, teminat: g.teminat };
    engel = { gelen: 0, hedef: 2, bekleyen: [] };
    const sonuc = await Promise.allSettled(['p08-a', 'p08-b'].map((k) => new TurServisi(ortam()).turAc(UID, sefer.id, { kalip: 'tasfiye', karar }, k)));
    expect(engel).toBeNull();
    const red = sonuc.filter((x): x is PromiseRejectedResult => x.status === 'rejected').map((x) => [x.reason.kod, x.reason.http, x.reason.message]);
    expect([sonuc.filter((x) => x.status === 'fulfilled').length, red]).toEqual([1, [['INVALID_DECISION', 400, 'A position is already open']]]);
    expect(await prisma.skTrainTur.count({ where: { seferId: sefer.id } })).toBe(1);
  });

  it('P08-perp: bağlam sunucuda (bakiye + 59 kapanmış MARK 1h + oluşan saat); açıkken ikinci pozisyon 400; kapat öncesi kapanmış mark 1m + funding (teminattan) işlenir; net = kâhin', async () => {
    const V = p08V();
    const v = V.vektorler.find((x: Herhangi) => x.ad === 'funding-teminattan-cizgi-kayar');
    const g = v.girdi;
    p08An(V, g, g.girisMs);
    const { sefer } = await svc.seferAc(UID, 'P08', 'en');
    expect(Number((await prisma.skTrainSefer.findUniqueOrThrow({ where: { id: sefer.id } })).bakiyeP1x)).toBe(100_000);
    await prisma.skTrainSefer.update({ where: { id: sefer.id }, data: { bakiyeP1x: BigInt(g.bakiyeP1x) } }); // kâhinin sefer bakiyesi (kullanılabilir bakiye 10 P1X)
    const karar = { yon: g.yon, kaldirac: g.kaldirac, teminat: g.teminat };
    // S-P08 (b): pozisyon yokken açılış önizlemesi — ATR açılışla aynı kaynaktan (kapanmış MARK saatlik mumları), bakiye seferin
    const onAcilis = (await svc.onizleme(UID, sefer.id, { yon: g.yon, kaldirac: String(g.kaldirac), teminat: String(g.teminat) })) as Herhangi;
    expect(onAcilis).toMatchObject({ kalip: 'tasfiye', dal: 'acilis', bakiyeP1x: g.bakiyeP1x, giris: perpIslem!.fiyat });
    expect((await hata(() => svc.turAc(UID, sefer.id, { kalip: 'tasfiye', karar: { ...karar, baglam: {} } }))).kod).toBe('INVALID_DECISION');
    const { tur } = await svc.turAc(UID, sefer.id, { kalip: 'tasfiye', karar });
    expect(tur.durum).toBe('ACIK');
    // S-P08 (d): istemciye yalnız seçim (`kararGorunur`); sunucu bağlamı DB'de denetim izi
    expect(Object.keys(tur.karar)).toEqual(['yon', 'kaldirac', 'teminat']);
    expect(tur.karar).toEqual(karar);
    const kararJson = (await prisma.skTrainTur.findUniqueOrThrow({ where: { id: tur.id } })).kararJson as Herhangi;
    expect(kararJson.baglam).toMatchObject({ bakiyeP1x: g.bakiyeP1x });
    expect(kararJson.baglam.atrMumlari).toHaveLength(59);
    expect([Number(tur.dolumlar[0]!.fiyat), tur.dolumlar[0]!.kaynak]).toEqual([perpIslem!.fiyat, `perp-son-islem:${perpIslem!.kimlik}`]);
    expect(tur.gorunurDurum).toMatchObject({ kaldirac: g.kaldirac, ogrenildi: false, funding: { netP1x: 0, sonrakiMs: perpMark!.sonrakiFundingMs } });
    expect(onAcilis.atr).toBe((tur.gorunurDurum as Herhangi).atr.deger); // açılış ATR'si = önizlemenin ATR'si (mark 1h)
    expect(onAcilis.tasfiyeFiyati).toBe((tur.gorunurDurum as Herhangi).tasfiyeFiyati);
    // S-P08 (a): GET /sefer görünür durumu perp canlıyla (son işlem + mark — spot değil); (b) açık pozisyonda kaldıraç önizlemesi
    const gd = (await svc.sefer(UID, sefer.id)).turlar[0]!.gorunurDurum as Herhangi;
    expect([gd.sonIslem, gd.markFiyat, typeof gd.kzNetP1x, gd.tasfiyeBekliyor]).toEqual([perpIslem!.fiyat, perpMark!.fiyat, 'number', false]);
    // S-P08 d1 · D1: GET /sefer (1 Hz) aynı sembol memosunu kullanır — aynı saniyede tekrar okumalar Binance'e gitmez
    const sayacS = perpIslemSayisi;
    for (let i = 0; i < 3; i++) await svc.sefer(UID, sefer.id);
    expect(perpIslemSayisi - sayacS).toBe(0);
    const on = (await svc.onizleme(UID, sefer.id, { kaldirac: String(g.kaldirac + 1) })) as Herhangi;
    expect(on).toMatchObject({ kalip: 'tasfiye', dal: 'kaldirac', istenen: g.kaldirac + 1, canli: { sonIslem: perpIslem!.fiyat, mark: perpMark!.fiyat } });
    expect((await hata(() => svc.onizleme(UID, sefer.id, { yon: 'long' }))).kod).toBe('INVALID_DECISION'); // açıkken açılış dalı yok
    // §4 S4: kaydırıcı ritmi — perp canlısı sembol başına PERP_ONIZLEME_MEMO_MS paylaşılır (Binance'e oyuncudan bağımsız ≤ 1/sn)
    const sayac0 = perpIslemSayisi;
    for (let i = 0; i < 4; i++) await svc.onizleme(UID, sefer.id, { kaldirac: String(g.kaldirac + 1) });
    expect(perpIslemSayisi - sayac0).toBe(0); // az önceki önizlemenin memosu (aynı an)
    simdi += PERP_ONIZLEME_MEMO_MS;
    await svc.onizleme(UID, sefer.id, { kaldirac: String(g.kaldirac + 1) });
    expect(perpIslemSayisi - sayac0).toBe(1);
    simdi -= PERP_ONIZLEME_MEMO_MS;
    expect((await hata(() => svc.turAc(UID, sefer.id, { kalip: 'tasfiye', karar }))).kod).toBe('INVALID_DECISION'); // pozisyon açık
    // hat: P08 turu perp yoluna gider (mark mumu + funding olayı), olay anı = sıradaki funding
    expect((await svc.acikTurlar()).find((x) => x.id === tur.id)).toMatchObject({ piyasa: 'usdm-perp', aralik: '1m', olayMs: perpMark!.sonrakiFundingMs });
    const k = g.kararlar[0];
    p08An(V, g, k.ms);
    // tazelik İKİ fiyatta da ölçülür: bayat mark (son işlem taze) → 409, tur açık kalır
    const markTaze = perpMark!;
    perpMark = { ...markTaze, zamanMs: simdi - TAZE_MS - 1 };
    expect((await hata(() => svc.kararVer(UID, tur.id, { karar: { islem: 'kapat' } }))).kod).toBe('MARKET_OFFLINE');
    // S-P08 saat (b): borsa damgası SAAT_KAYMASI_MS'ten ileride (2 sn) → 409 CANLI_BAYAT, tur açık kalır
    perpMark = { ...markTaze, zamanMs: simdi + 2_000 };
    const ileri = await hata(() => svc.kararVer(UID, tur.id, { karar: { islem: 'kapat' } }));
    expect([ileri.kod, ileri.http, ileri.ayrinti?.neden, ileri.ayrinti?.markYasMs]).toEqual(['MARKET_OFFLINE', 409, 'CANLI_BAYAT', -2_000]);
    // S-P08 saat (a): canlı penceredeki ölçüm — mark 170 ms ileride (markYasMs −170) → taze, kapat işlenir (aşağıda)
    perpMark = { ...markTaze, zamanMs: simdi + 170 };
    const son = await svc.kararVer(UID, tur.id, { karar: { islem: 'kapat' } });
    expect([son.durum, son.kapatan]).toEqual(['KAPANDI', 'OYUNCU']);
    expect(son.netP1x).toBe(v.beklenen.netP1x);
    expect((son.sonuc as Herhangi).funding).toEqual(v.beklenen.funding);
    expect((son.sonuc as Herhangi).funding.teminattanP1x).toBeGreaterThan(0);
    expect(son.ucretP1x).toBe(v.beklenen.acilisUcretiP1x + v.beklenen.cikisUcretiP1x);
    // P08 KUYRUK #4: DTO'daki sonuç ve karne (biten ya da süren sefer) Zod sözleşmesine uyar
    expect(TasfiyeSonucSemasi.safeParse(son.sonuc).success).toBe(true);
    const sd = await svc.sefer(UID, sefer.id);
    const kar = sd.karne ?? sd.araKarne;
    expect([kar !== null, TasfiyeKarnesiSemasi.safeParse(kar).success]).toEqual([true, true]);
    expect(Number((await prisma.skTrainSefer.findUniqueOrThrow({ where: { id: sefer.id } })).bakiyeP1x)).toBe(v.beklenen.kalanBakiyeP1x);
    const dolum = await prisma.skTrainDolum.findMany({ where: { turId: tur.id } });
    expect(dolum.map((d) => d.kaynak).sort()).toEqual([`perp-son-islem:${perpIslem!.kimlik}`, `perp-son-islem:${V.islemler[String(g.girisMs)].a}`].sort());
  });

  it('S-P08 mark: dakika başı +5 sn — açık dakikanın mark mumu borsada henüz yok, kapanmışlar tam → karar işlenir (200); kapanmış dakika gerçekten yoksa 409 MARK_MUMU_YOK', async () => {
    const V = p08V();
    const v = V.vektorler.find((x: Herhangi) => x.ad === 'funding-teminattan-cizgi-kayar');
    const g = v.girdi;
    p08An(V, g, g.girisMs);
    const { sefer } = await svc.seferAc(UID, 'P08', 'en');
    const { tur } = await svc.turAc(UID, sefer.id, { kalip: 'tasfiye', karar: { yon: g.yon, kaldirac: g.kaldirac, teminat: g.teminat } });
    const dk = Math.floor(g.girisMs / 60_000) * 60_000 + 2 * 60_000;
    simdi = dk + 5_000; // önceki dakika "hazır" (MUM_GECIKME_MS), açık dakikanın mumu borsada henüz yok (ölçüldü: ~10–16 sn)
    expect(perpMark!.sonrakiFundingMs).toBeGreaterThan(simdi);
    const m1: Mum[] = V.markMumlari1m.map(mum);
    const onceki = m1.find((x) => x.openTime === dk - 60_000)!;
    perpIslem = { fiyat: onceki.close, zamanMs: simdi - 300, kimlik: 9 };
    perpMark = { ...perpMark!, fiyat: onceki.close, zamanMs: simdi - 300 };
    // kapanmış dakika (dk − 1 dk) gerçekten yok → veri yok, 409; tur açık kalır. +5 sn: hat onu işlemeye çalışır (MUM_EKSIK);
    // +2 sn: henüz "hazır" değil, karar aralığı onu ister (MARK_MUMU_YOK) — açık dakikayı affeden kural kapanmışı affetmez
    const eksik = m1.filter((x) => x.closeTime < simdi && x.openTime !== dk - 60_000);
    seriler['BTCUSDT|mark-1m'] = eksik;
    const yok5 = await hata(() => svc.kararVer(UID, tur.id, { karar: { islem: 'kapat' } }));
    expect([yok5.kod, yok5.http, yok5.ayrinti?.neden]).toEqual(['MARKET_OFFLINE', 409, 'MUM_EKSIK']);
    simdi = dk + 2_000;
    perpIslem = { ...perpIslem!, zamanMs: simdi - 300 };
    perpMark = { ...perpMark!, zamanMs: simdi - 300 };
    const yok2 = await hata(() => svc.kararVer(UID, tur.id, { karar: { islem: 'kapat' } }));
    expect([yok2.kod, yok2.http, yok2.ayrinti?.neden, yok2.ayrinti?.basMs]).toEqual(['MARKET_OFFLINE', 409, 'MARK_MUMU_YOK', dk - 60_000]);
    expect((await prisma.skTrainTur.findUniqueOrThrow({ where: { id: tur.id } })).durum).toBe('ACIK');
    simdi = dk + 5_000;
    perpIslem = { ...perpIslem!, zamanMs: simdi - 300 };
    perpMark = { ...perpMark!, zamanMs: simdi - 300 };
    // kapanmışlar tam, açık dakika (dk) yok → aralık kapanmışlardan + canlı mark; kapat işlenir
    seriler['BTCUSDT|mark-1m'] = m1.filter((x) => x.closeTime < simdi);
    expect(seriler['BTCUSDT|mark-1m']!.some((x) => x.openTime === dk)).toBe(false);
    const son = await svc.kararVer(UID, tur.id, { karar: { islem: 'kapat' } });
    expect([son.durum, son.kapatan]).toEqual(['KAPANDI', 'OYUNCU']);
    expect((son.sonuc as Herhangi).kapanis).not.toBe('tasfiye');
  });

  it('P08-perp karar öncesi: oyuncu yokken MARK çizgiye değdiyse (aradaki funding anları gerçek kayıtla) kapat isteği tasfiyeyi işler → ROUND_CLOSED; mum/kayıt eksikse 409; saat başı +5 sn içinde açılış 409', async () => {
    const V = p08V();
    const v = V.vektorler.find((x: Herhangi) => x.ad === 'short-50x-250-tasfiye');
    const g = v.girdi;
    p08An(V, g, g.girisMs);
    const { sefer } = await svc.seferAc(UID, 'P08', 'en');
    const { tur } = await svc.turAc(UID, sefer.id, { kalip: 'tasfiye', karar: { yon: g.yon, kaldirac: g.kaldirac, teminat: g.teminat } });
    const tasfiyeDk = Math.floor(v.beklenen.cikisMs / 60_000) * 60_000;
    simdi = tasfiyeDk + 3 * 60_000 + 1_000;
    seriler['BTCUSDT|mark-1m'] = V.markMumlari1m.map(mum).filter((x: Mum) => x.closeTime < simdi);
    expect((await hata(() => svc.kararVer(UID, tur.id, { karar: { islem: 'kapat' } }))).kod).toBe('ROUND_CLOSED');
    const t = await prisma.skTrainTur.findUniqueOrThrow({ where: { id: tur.id } });
    expect([t.durum, t.kapatan, Number(t.netP1x)]).toEqual(['KAPANDI', 'SUNUCU', v.beklenen.netP1x]);
    expect((t.sonucJson as Herhangi).kapanis).toBe('tasfiye');
    expect((t.sonucJson as Herhangi).funding).toEqual(v.beklenen.funding);
    expect(v.beklenen.funding.satirlar.length).toBeGreaterThanOrEqual(2);
    // S-P08 · §4 S6: borsa kapattı → tur zili push taşır (aksiyon); her funding anı ayrı zil olayı (aksiyon değil)
    const z = (zil as Herhangi[]).filter((b) => b.olay.startsWith(`tur:${tur.id}:`));
    expect(z.find((b) => b.olay === `tur:${tur.id}:sonuc`)?.aksiyon).toBe(true);
    const fz = z.filter((b) => b.olay.startsWith(`tur:${tur.id}:funding:`));
    expect([fz.length, fz.every((b) => b.aksiyon === false)]).toEqual([v.beklenen.funding.satirlar.length, true]);
    const ilkFunding = v.beklenen.funding.satirlar[0];
    expect(fz[0]!.metin.en.govde).toBe(`Funding settled: ${isaretliSanalDolar(ilkFunding.tutarP1x, 'en')}.`);
    // funding anı geçti, kaydı yok → karar verilmez (KARAR 33 bekle); mark mumu yok → 409
    await prisma.skTrainSefer.updateMany({ where: { id: sefer.id }, data: { durum: 'VOID' } });
    p08An(V, g, g.girisMs);
    const s2 = (await svc.seferAc(UID, 'P08', 'en')).sefer;
    const t2 = (await svc.turAc(UID, s2.id, { kalip: 'tasfiye', karar: { yon: g.yon, kaldirac: g.kaldirac, teminat: g.teminat } })).tur;
    const ilkF = V.funding.find((f: Herhangi) => f.anMs > Date.parse(t2.dolumlar[0]!.zaman));
    simdi = ilkF.anMs + 2 * 60_000 + 6_000;
    seriler['BTCUSDT|mark-1m'] = V.markMumlari1m.map(mum).filter((x: Mum) => x.closeTime < simdi);
    fundingKayitlari = [];
    const h1 = await hata(() => svc.kararVer(UID, t2.id, { karar: { islem: 'kapat' } }));
    expect([h1.kod, h1.message, h1.ayrinti?.neden]).toEqual(['MARKET_OFFLINE', 'Funding record is pending', 'FUNDING_BEKLIYOR']); // S-P08 d1 Z1
    fundingKayitlari = null;
    expect((await hata(() => svc.kararVer(UID, t2.id, { karar: { islem: 'kapat' } }))).kod).toBe('MARKET_OFFLINE');
    seriler['BTCUSDT|mark-1m'] = [];
    expect((await hata(() => svc.kararVer(UID, t2.id, { karar: { islem: 'kapat' } }))).kod).toBe('MARKET_OFFLINE');
    expect((await prisma.skTrainTur.findUniqueOrThrow({ where: { id: t2.id } })).durum).toBe('ACIK');
    // saat başı +2 sn: biten saat henüz "kapanmış" okunmaz → oluşan saat bitişik değil → 409 (ATR sessizce donmaz)
    await prisma.skTrainSefer.updateMany({ where: { id: s2.id }, data: { durum: 'VOID' } });
    const hs = V.markMumlari1h[V.markMumlari1h.length - 1][0] + 3_600_000;
    simdi = hs + 2_000;
    perpIslem = { fiyat: 84000, zamanMs: simdi - 300, kimlik: 2 };
    perpMark = { fiyat: 84000, zamanMs: simdi - 300, sonrakiFundingMs: hs + 8 * 3_600_000 };
    const s3 = (await svc.seferAc(UID, 'P08', 'en')).sefer;
    seriler['BTCUSDT|mark-1h'] = [...V.markMumlari1h.map(mum), { openTime: hs, open: 1, high: 1, low: 1, close: 1, volume: 0, closeTime: hs + 3_599_999 }];
    const h3 = await hata(() => svc.turAc(UID, s3.id, { kalip: 'tasfiye', karar: { yon: 'long', kaldirac: 10, teminat: 50 } }));
    expect([h3.kod, h3.message, h3.ayrinti?.neden]).toEqual(['MARKET_OFFLINE', 'Hourly candle is settling', 'SAAT_OTURUYOR']); // S-P08 d1 Z1
  });

  it('P05 görüldü izi (KARAR 42 d): işaret penceresi açıkken GET /sefer/:id gorulduMs yazar (bir kez); kapalıyken yazmaz', async () => {
    const V = VEKTOR('p05.json');
    const v = V.vakalar.find((x: Herhangi) => x.beklenen.olay === 'expired');
    simdi = v.isaret.flagT + 4_000;
    canli = { [v.isaret.sembol]: { sembol: v.isaret.sembol, fiyat: v.isaret.flagP, zamanMs: v.isaret.flagT + 3_000 } };
    const { sefer } = await svc.seferAc(UID, 'P05', 'en');
    const isaret = { ...v.isaret, zirve: v.zirveBaslangic };
    const { tur } = await svc.turAcSunucu({ seferId: sefer.id, karar: { ders: 'P05', isaret }, idemKey: `p05:${sefer.id}:x` });
    expect([tur.durum, tur.oyuncuKarari]).toEqual(['BEKLIYOR', false]);
    await svc.sefer(UID, sefer.id);
    const ilk = (await prisma.skTrainTur.findUniqueOrThrow({ where: { id: tur.id } })).kararJson as Herhangi;
    expect(ilk.gorulduMs).toBe(simdi);
    simdi += 60_000;
    await svc.sefer(UID, sefer.id);
    expect(((await prisma.skTrainTur.findUniqueOrThrow({ where: { id: tur.id } })).kararJson as Herhangi).gorulduMs).toBe(ilk.gorulduMs);
    // ikinci sefer: pencere geçtikten sonra bakılır → iz yok
    await prisma.skTrainTur.updateMany({ data: { durum: 'VOID' } });
    await prisma.skTrainSefer.updateMany({ data: { durum: 'VOID' } });
    const s2 = (await svc.seferAc(UID, 'P05', 'en')).sefer;
    simdi = v.isaret.flagT + 4_000;
    const t2 = (await svc.turAcSunucu({ seferId: s2.id, karar: { ders: 'P05', isaret }, idemKey: `p05:${s2.id}:x` })).tur;
    simdi = v.isaret.flagT + sabitler('P05').FLAG_MS!.deger as number;
    await svc.sefer(UID, s2.id);
    expect(((await prisma.skTrainTur.findUniqueOrThrow({ where: { id: t2.id } })).kararJson as Herhangi).gorulduMs).toBeUndefined();
  });
});

// ═══ W · worker kancaları (sunucu işleri; gerçek vektör verisi) ═══════════

describe('W · sunucu işleri: oyuncu yokken turu açan olaylar (P02 · P05 · P03)', () => {
  const bildirimler: TrainSinyalBildirimi[] = [];
  const olaylar: TrainTurOlayiBildirimi[] = [];
  const isler = () =>
    new TrainSunucuIsleri({
      db: prisma, servis: svc, icerik: () => ICERIK, mumlar: mumKaynagi, canli: { son: async (x) => canli[x] ?? null }, tazeMs: TAZE_MS,
      bildirici: { sinyalPenceresiAcildi: async (b) => void bildirimler.push(b), turOlayiAcildi: async (b) => void olaylar.push(b) },
    });
  beforeEach(() => void ((bildirimler.length = 0), (olaylar.length = 0)));

  it('P02: 15m kapanışında (+5 sn) sinyal + BEKLIYOR teklif (iç durumlu → hat yürütür) + tek bildirim; aynı kapanış ikinci tikte no-op', async () => {
    const V = VEKTOR('p02.json');
    const M15: Mum[] = V.mum15m.map(mum);
    // ATR_GECMISI (500) kapanmış mum gerektirir: geçmişi yeten ilk gerçek kapanışta kalıbın kendi kuralı sinyal veriyor mu
    const aday = M15.map((m, i) => ({ m, i })).filter(({ i }) => i >= ATR_GECMISI - 1).find(({ m, i }) => sinyalBul(sabitler('P02'), M15.slice(i - ATR_GECMISI + 1, i + 1), m.closeTime + 5_001) !== null)!;
    expect(aday).toBeDefined();
    const kap = aday.m;
    seriler = { 'BTCUSDT|15m': M15 };
    simdi = kap.closeTime + 5_001;
    canli = { BTCUSDT: { sembol: 'BTCUSDT', fiyat: kap.close, zamanMs: simdi - 500 } };
    const { sefer } = await svc.seferAc(UID, 'P02', 'en');
    const w = isler();
    expect((await w.tikle(new Date(simdi))).p02).toBe(1);
    const sinyal = await prisma.skTrainSinyal.findFirstOrThrow({ where: { dersId: 'P02' } });
    expect(Number(sinyal.mumMs)).toBe(kap.openTime);
    const tur = await prisma.skTrainTur.findFirstOrThrow({ where: { seferId: sefer.id } });
    expect([tur.durum, tur.oyuncuKarari, tur.sinyalId]).toEqual(['BEKLIYOR', false, sinyal.id]);
    expect(motorOku(tur.sonucJson).acilisAniMs).toBe(simdi); // hat bu turu işleyebilir
    expect(bildirimler).toHaveLength(1);
    expect(bildirimler[0]).toMatchObject({ userId: UID, turId: tur.id, sembol: 'BTCUSDT' });
    expect(sinyalPushMetni('P02', bildirimler[0]!.yon, 'BTCUSDT', bildirimler[0]!.kisiselBitis).en.baslik).toBe('Train · signal window open');
    expect((await w.tikle(new Date(simdi + 1_000))).p02).toBe(0);
    expect(await prisma.skTrainTur.count({ where: { seferId: sefer.id } })).toBe(1);
    // DTO iç durumu taşımaz (GET /sefer · GET /sinyaller)
    expect((await svc.sefer(UID, sefer.id)).turlar[0]!.sonuc).toBeNull();
    const acik = await acikSinyaller(UID, simdi + 1_000, { db: prisma, fiyatOku: async () => canli.BTCUSDT ?? null, sabitlerGetir: () => sabitler('P02') });
    expect(acik).toHaveLength(1);
    expect(acik[0]!.tur.sonuc).toBeNull();
  });

  it('P05: 15m kapanışında işaret = pilot taraması (Wilder) → sefere BEKLIYOR tur (oyuncu kararı değil); idempotent', async () => {
    const V = VEKTOR('p05.json');
    const ilk = V.tarama.wilder[0];
    seriler = Object.fromEntries(Object.entries(V.degerlendirme.mumlar15m as Record<string, Satir[]>).map(([sym, a]) => [`${sym}|15m`, a.map(mum)]));
    simdi = ilk.flagT + 5_001;
    canli = { BTCUSDT: { sembol: 'BTCUSDT', fiyat: 84000, zamanMs: simdi - 500 }, [ilk.sembol]: { sembol: ilk.sembol, fiyat: ilk.flagP, zamanMs: simdi - 500 } };
    const { sefer } = await svc.seferAc(UID, 'P05', 'en');
    const w = isler();
    expect((await w.tikle(new Date(simdi))).p05).toBe(1);
    const tur = await prisma.skTrainTur.findFirstOrThrow({ where: { seferId: sefer.id } });
    const k = tur.kararJson as Herhangi;
    expect([tur.durum, tur.oyuncuKarari, tur.sembol]).toEqual(['BEKLIYOR', false, ilk.sembol]);
    expect({ s: k.isaret.sembol, d: k.isaret.dir, o: k.isaret.origin, ot: k.isaret.originT, ft: k.isaret.flagT, fp: k.isaret.flagP }).toEqual({ s: ilk.sembol, d: ilk.dir, o: ilk.origin, ot: ilk.originT, ft: ilk.flagT, fp: ilk.flagP });
    expect(k.isaret.atr).toBeCloseTo(ilk.atr, 6);
    // Blok 533 · KARAR 138: işaret = tek bildirim; son süre = flagT + FLAG_MS (görünür durumun pencere sonu).
    expect(olaylar).toEqual([{ userId: UID, turId: tur.id, dersId: 'P05', tur: 'isaret', yon: ilk.dir > 0 ? 'LONG' : 'SHORT', sembol: ilk.sembol, bitis: new Date(ilk.flagT + 900_000) }]);
    expect((await w.tikle(new Date(simdi + 1_000))).p05).toBe(0);
    expect(olaylar).toHaveLength(1); // aynı işaret iki kez bildirilmez
    expect(await prisma.skTrainTur.count({ where: { seferId: sefer.id } })).toBe(1);
  });

  /** 288 kapanışlık tam tarama: tek başına 13,1 sn ölçüldü (yük ~120); yük > 100'de genel 15 sn sınırını aşıyordu → ~4 katı. İddialar aynı. */
  const P05_TARAMA_SINIRI_MS = 60_000;
  it('P05: 3 gün × 96 kapanış boyunca kanca = pilot taraması birebir (kurulum tikler arası kalıcı; açık tur varken işaret yok)', async () => {
    const V = VEKTOR('p05.json');
    const M: Record<string, Mum[]> = Object.fromEntries(Object.entries(V.degerlendirme.mumlar15m as Record<string, Satir[]>).map(([sym, a]) => [sym, a.map(mum)]));
    seriler = Object.fromEntries(Object.entries(M).map(([sym, a]) => [`${sym}|15m`, a]));
    const anlar = V.degerlendirme.anlar as number[];
    const fiyatlar = (T: number) => Object.fromEntries(Object.entries(M).map(([sym, a]) => [sym, { sembol: sym, fiyat: a.filter((m) => m.closeTime < T).slice(-1)[0]!.close, zamanMs: T + 4_500 }]));
    simdi = anlar[0]! + 5_001;
    canli = fiyatlar(anlar[0]!);
    const { sefer } = await svc.seferAc(UID, 'P05', 'en');
    const w = isler();
    const bulunan: Herhangi[] = [];
    for (const T of anlar) {
      simdi = T + 5_001;
      canli = fiyatlar(T);
      await w.tikle(new Date(simdi));
      const yeni = await prisma.skTrainTur.findMany({ where: { seferId: sefer.id, durum: 'BEKLIYOR' } });
      for (const t of yeni) {
        bulunan.push((t.kararJson as Herhangi).isaret);
        await prisma.skTrainTur.update({ where: { id: t.id }, data: { durum: 'VOID' } }); // tur kapandı (bekleme yok: exitT yok)
      }
    }
    const w0 = V.tarama.wilder as Herhangi[];
    expect(bulunan.map((x) => [x.sembol, x.flagT, x.origin])).toEqual(w0.map((x) => [x.sembol, x.flagT, x.origin]));
    // açık tur engeli: ilk işaretin turu açıkken, ikinci işaretin kapanışında yeni tur yok
    const w2 = isler();
    await prisma.skTrainSefer.update({ where: { id: sefer.id }, data: { durum: 'VOID' } });
    simdi = w0[0].flagT + 5_001;
    canli = fiyatlar(w0[0].flagT);
    await svc.seferAc(UID, 'P05', 'en');
    canli = fiyatlar(w0[0].flagT);
    expect((await w2.tikle(new Date(simdi))).p05).toBe(1);
    simdi = w0[1].flagT + 5_001;
    canli = fiyatlar(w0[1].flagT);
    expect((await w2.tikle(new Date(simdi))).p05).toBe(0); // ilk tur hâlâ BEKLIYOR
  }, P05_TARAMA_SINIRI_MS);

  it('P03: canlı fiyat aralıktan çıkınca (gerçek saniyeler) çağrı açılır = pilot olayı; oyuncu yokken, tek kez', async () => {
    const V = VEKTOR('p03.json');
    const sc = V.senaryolar.find((x: Herhangi) => x.id === 'v01-gir-yukari-tuttu');
    seriler = { [`${sc.sembol}|15m`]: sc.mumlar.map(mum) };
    simdi = sc.kirilimMumMs + 10_000;
    canli = { BTCUSDT: { sembol: 'BTCUSDT', fiyat: sc.saniyeler[0][1], zamanMs: simdi - 500 } };
    const { sefer } = await svc.seferAc(UID, 'P03', 'en');
    const w = isler();
    let acilan = 0;
    for (const [t, p] of sc.saniyeler as Array<[number, number]>) {
      if (t < sc.kirilimMumMs + 6_000) continue; // son kapanmış mum sınır + 5 sn'de hazır
      simdi = t;
      canli = { [sc.sembol]: { sembol: sc.sembol, fiyat: p, zamanMs: t } };
      acilan += (await w.tikle(new Date(t))).p03;
    }
    expect(acilan).toBe(1);
    const tur = await prisma.skTrainTur.findFirstOrThrow({ where: { seferId: sefer.id } });
    const k = tur.kararJson as Herhangi;
    const olay = sc.pilot.olay;
    expect([tur.durum, tur.oyuncuKarari, k.yon, k.seviye, k.kirilimMumMs]).toEqual(['BEKLIYOR', false, olay.dir, olay.level, olay.candleT]);
    expect(motorOku(tur.sonucJson).acilisAniMs).toBe(olay.t); // pilotun olay anı = kırılımı gösteren ilk canlı saniye
    // Blok 533 · KARAR 138: çağrı = tek bildirim; yön kırılımın yönü, son süre = çağrının son karar anı.
    expect(olaylar).toEqual([{ userId: UID, turId: tur.id, dersId: 'P03', tur: 'cagri', yon: olay.dir > 0 ? 'LONG' : 'SHORT', sembol: sc.sembol, bitis: new Date((motorOku(tur.sonucJson).durumVerisi as Herhangi).sonKararMs) }]);
  });

  it('Blok 532 · P03 turYeri uçtan uca: açılan çağrıda null; oyuncu seçince {1,1} (sefer DTO\'sunda da)', async () => {
    const V = VEKTOR('p03.json');
    const sc = V.senaryolar.find((x: Herhangi) => x.id === 'v01-gir-yukari-tuttu');
    seriler = { [`${sc.sembol}|15m`]: sc.mumlar.map(mum) };
    simdi = sc.kirilimMumMs + 10_000;
    canli = { BTCUSDT: { sembol: 'BTCUSDT', fiyat: sc.saniyeler[0][1], zamanMs: simdi - 500 } };
    const { sefer } = await svc.seferAc(UID, 'P03', 'en');
    const w = isler();
    let son: [number, number] | null = null;
    for (const [t, p] of sc.saniyeler as Array<[number, number]>) {
      if (t < sc.kirilimMumMs + 6_000) continue;
      simdi = t;
      canli = { [sc.sembol]: { sembol: sc.sembol, fiyat: p, zamanMs: t } };
      if ((await w.tikle(new Date(t))).p03) {
        son = [t, p];
        break;
      }
    }
    expect(son).not.toBeNull();
    const acik = (await svc.sefer(UID, sefer.id)).turlar[0]!;
    expect(CagriGorunurDurumSemasi.parse(acik.gorunurDurum)).toMatchObject({ secim: null, turYeri: null });
    simdi = son![0] + 1_000;
    canli = { [sc.sembol]: { sembol: sc.sembol, fiyat: son![1], zamanMs: simdi - 200 } };
    pushIptaller.length = 0;
    const t = await svc.kararVer(UID, acik.id, { karar: { secim: 'GIR' } });
    expect(pushIptaller).toEqual([[UID, `olay:${acik.id}`]]); // Blok 533 · KARAR 138: oyuncu seçti → çağrı push'u iptal
    expect(CagriGorunurDurumSemasi.parse(t.gorunurDurum)).toMatchObject({ secim: 'GIR', turYeri: { turNo: 1, yer: 1 } });
    expect(CagriGorunurDurumSemasi.parse((await svc.sefer(UID, sefer.id)).turlar[0]!.gorunurDurum).turYeri).toEqual({ turNo: 1, yer: 1 });
  });

  it('Blok 533 · KARAR 139: P02 biten seferden sonra yeni sefer ertesi UTC günü (409 LESSON_LOCKED ERTESI_GUN + kartta gerçek açılış); VOID beklemez; öteki ders açık', async () => {
    const gun = 86_400_000;
    const taze = () => void (canli = { BTCUSDT: { sembol: 'BTCUSDT', fiyat: 80_000, zamanMs: simdi - 500 } });
    simdi = 20 * gun + 13 * 3_600_000; // 13:00 UTC
    taze();
    const { sefer } = await svc.seferAc(UID, 'P02', 'en');
    await prisma.skTrainSefer.update({ where: { id: sefer.id }, data: { durum: 'IFLAS', bitti: new Date(simdi) } });
    simdi += 3_600_000; // aynı gün 14:00
    taze();
    const e = await hata(() => svc.seferAc(UID, 'P02', 'en'));
    expect([e.kod, e.http, e.ayrinti]).toEqual(['LESSON_LOCKED', 409, { neden: 'ERTESI_GUN', acilis: new Date(21 * gun).toISOString(), kosul: null }]);
    const kart = (await svc.dersler(UID, 'en')).find((d) => d.id === 'P02')!;
    expect([kart.oyuncuDurumu, kart.yeniSeferAcilis]).toEqual(['bitti', new Date(21 * gun).toISOString()]);
    expect((await svc.dersler(UID, 'en')).find((d) => d.id === 'P01')!.yeniSeferAcilis).toBeNull(); // kural yalnız P02
    simdi = 21 * gun; // ertesi gün 00:00 UTC
    taze();
    expect((await svc.dersler(UID, 'en')).find((d) => d.id === 'P02')!.yeniSeferAcilis).toBeNull();
    const yeni = await svc.seferAc(UID, 'P02', 'en');
    expect(yeni.yeni).toBe(true);
    await prisma.skTrainSefer.update({ where: { id: yeni.sefer.id }, data: { durum: 'VOID', bitti: new Date(simdi) } });
    expect((await svc.seferAc(UID, 'P02', 'en')).yeni).toBe(true); // VOID sefer dersin sonu değil → beklemez
  });

  it('Blok 533 · P03 araKarne: açık seferde kalıp karnesi (seçime göre; puanlanmayan çağrı sayılmaz), cümle sefer bitmeden null; ders detayı şablonları isteğin dilinde', async () => {
    const V = VEKTOR('p03.json');
    const sc = V.senaryolar.find((x: Herhangi) => x.id === 'v01-gir-yukari-tuttu');
    seriler = { [`${sc.sembol}|15m`]: sc.mumlar.map(mum) };
    simdi = sc.kirilimMumMs + 10_000;
    canli = { BTCUSDT: { sembol: 'BTCUSDT', fiyat: sc.saniyeler[0][1], zamanMs: simdi - 500 } };
    const { sefer } = await svc.seferAc(UID, 'P03', 'en');
    expect(sefer.araKarne).toMatchObject({ kirilim: 0, secimler: { GIR: { n: 0 } }, void: { n: 0 }, cumle: null, puan: null });
    expect(sefer.karne).toBeNull();
    const w = isler();
    for (const [t, p] of sc.saniyeler as Array<[number, number]>) {
      if (t < sc.kirilimMumMs + 6_000) continue;
      simdi = t;
      canli = { [sc.sembol]: { sembol: sc.sembol, fiyat: p, zamanMs: t } };
      if ((await w.tikle(new Date(t))).p03) break;
    }
    // Denetim 533 DÜZELT-1: araKarne yüklü turları kullanır; P03 karnesi ders geneli turları istemez → karne sorgusu 0.
    const karneSorgusu = jest.spyOn(prisma.skTrainTur, 'findMany');
    const s = await svc.sefer(UID, sefer.id);
    const karneSorgulari = () => karneSorgusu.mock.calls.filter(([a]) => (a as Herhangi)?.select?.ucretP1x === true).length;
    expect(karneSorgulari()).toBe(0);
    karneSorgusu.mockRestore();
    expect(s.turlar).toHaveLength(1);
    expect(s.araKarne).toMatchObject({ kirilim: 0, cumle: null }); // çağrı açık, puanlanmadı
    const d = await svc.ders(UID, 'P03', 'tr');
    expect(d.sonucCumleleri).toEqual(DERSLER.P03.metin.tr.sonucCumleleri);
    expect((await svc.ders(UID, 'P03', 'en')).sonucCumleleri.turTuttu).toBe(DERSLER.P03.metin.en.sonucCumleleri.turTuttu);
  });
});

describe('R3 · Blok 542 · GET /sefer/:id bekleme alanları (KARAR 146; kalıp kancası `bekleme`)', () => {
  const isler = () =>
    new TrainSunucuIsleri({
      db: prisma, servis: svc, icerik: () => ICERIK, mumlar: mumKaynagi, canli: { son: async (x) => canli[x] ?? null }, tazeMs: TAZE_MS,
      bildirici: { sinyalPenceresiAcildi: async () => undefined, turOlayiAcildi: async () => undefined },
    });
  const taze = (syms: readonly string[], fiyat: number, t: number) => Object.fromEntries(syms.map((x) => [x, { sembol: x, fiyat, zamanMs: t }]));

  it('P05: ölçer işaret kapanışında işaretli sembolü eşikte + üstte verir (tur yokken de, varken de); bir sembol bayat → null; P03 alanı null', async () => {
    const V = VEKTOR('p05.json');
    const ilk = V.tarama.wilder[0];
    const SYMS = String(sabitler('P05').SYMS!.deger).split(',');
    seriler = Object.fromEntries(Object.entries(V.degerlendirme.mumlar15m as Record<string, Satir[]>).map(([sym, a]) => [`${sym}|15m`, a.map(mum)]));
    simdi = ilk.flagT + 5_001;
    canli = taze(SYMS, ilk.flagP, simdi - 500);
    const { sefer } = await svc.seferAc(UID, 'P05', 'en');
    expect(sefer.p03Izleme).toBeNull();
    const satir = (o: typeof sefer.p05Olcer) => o!.find((x) => x.sembol === ilk.sembol)!;
    expect(sefer.p05Olcer!.map((x) => x.sembol)).toEqual(SYMS);
    expect([satir(sefer.p05Olcer).esikteMi, satir(sefer.p05Olcer).ust, satir(sefer.p05Olcer).yon]).toEqual([true, true, ilk.dir > 0 ? 'LONG' : 'SHORT']);
    expect(satir(sefer.p05Olcer).hareketAtr).toBeCloseTo(satir(sefer.p05Olcer).oran * Number(sabitler('P05').TH!.deger), 12);
    expect((await isler().tikle(new Date(simdi))).p05).toBe(1); // worker aynı ölçümle işaret açtı
    expect((await isler().tikle(new Date(simdi))).p16).toBe(0); // S-P16-M: P16 dalı iskelet — oynanabilir `itki` dersi yok, çağrı açılmaz
    const s = await svc.sefer(UID, sefer.id);
    expect(s.turlar).toHaveLength(1);
    expect(s.p05Olcer).toEqual(sefer.p05Olcer);
    canli = { ...canli, [SYMS[2]!]: { sembol: SYMS[2]!, fiyat: ilk.flagP, zamanMs: simdi - TAZE_MS - 1 } };
    expect((await svc.sefer(UID, sefer.id)).p05Olcer).toBeNull(); // OFFLINE
  });

  it('P03: izleme ızgarası 3 sembol; kırılımda çağrının sembolü BREAK + olayMumuMs = karar.kirilimMumMs; bir sembol bayat → null; P05 alanı null', async () => {
    const V = VEKTOR('p03.json');
    const sc = V.senaryolar.find((x: Herhangi) => x.id === 'v01-gir-yukari-tuttu');
    const SYMS = String(sabitler('P03').SYMS!.deger).split(',');
    seriler = Object.fromEntries(SYMS.map((x) => [`${x}|15m`, sc.mumlar.map(mum)]));
    simdi = sc.kirilimMumMs + 10_000;
    canli = taze(SYMS, sc.saniyeler[0][1], simdi - 500);
    const { sefer } = await svc.seferAc(UID, 'P03', 'en');
    expect(sefer.p05Olcer).toBeNull();
    expect(sefer.p03Izleme!.map((x) => [x.sembol, x.ust, x.alt])).toEqual(SYMS.map((x) => [x, sc.pilot.aralik.hi, sc.pilot.aralik.lo]));
    const w = isler();
    for (const [t, p] of sc.saniyeler as Array<[number, number]>) {
      if (t < sc.kirilimMumMs + 6_000) continue;
      simdi = t;
      canli = taze(SYMS, p, t);
      if ((await w.tikle(new Date(t))).p03) break;
    }
    const s = await svc.sefer(UID, sefer.id);
    expect(s.turlar).toHaveLength(1);
    const tur = s.turlar[0]!;
    const r = s.p03Izleme!.find((x) => x.sembol === tur.sembol)!;
    expect([r.hal, r.olayMumuMs, r.puanlanan]).toEqual(['kirilim', (tur.karar as Herhangi).kirilimMumMs, null]);
    canli = { ...canli, [SYMS[1]!]: null };
    expect((await svc.sefer(UID, sefer.id)).p03Izleme).toBeNull(); // OFFLINE
  });

  it('P02 (kancasız kalıp): iki alan da null', async () => {
    simdi = Date.parse('2026-10-01T12:00:10Z');
    canli = { BTCUSDT: { sembol: 'BTCUSDT', fiyat: 84000, zamanMs: simdi - 500 } };
    const { sefer } = await svc.seferAc(UID, 'P02', 'en');
    expect([sefer.p05Olcer, sefer.p03Izleme]).toEqual([null, null]);
  });

  it('Blok 542-b · P02 araKarne: `bugun` = UTC gün aralığında karar anı olan tur (sunucunun teklif sayımıyla aynı sorgu) / PER_DAY; `iflasEsigiP1x` = START × BUST; sefer bitince araKarne null', async () => {
    simdi = Date.parse('2026-10-01T12:00:10Z');
    canli = { BTCUSDT: { sembol: 'BTCUSDT', fiyat: 84000, zamanMs: simdi - 500 } };
    const { sefer } = await svc.seferAc(UID, 'P02', 'en');
    const ilk = await svc.sefer(UID, sefer.id);
    expect(ilk.araKarne).toMatchObject({ bugun: { girilen: 0, sinir: 5 }, iflasEsigiP1x: 500_000 });
    const gun = utcGunAraligi(simdi);
    // Sınırlar: dünün son ms'i (dışarıda) · bugün 00:00 (içeride) · bugün son ms (içeride) · yarın 00:00 (dışarıda) · karar yok (sayılmaz) · 3 tur bugün.
    const anlar = [gun.basMs - 1, gun.basMs, gun.bitisMs - 1, gun.bitisMs, null, simdi - 3_000, simdi - 2_000, simdi - 1_000];
    for (const [i, an] of anlar.entries()) {
      await prisma.skTrainTur.create({
        data: {
          seferId: sefer.id, userId: UID, sira: i + 1, kalip: 'sinyal-seferi', durum: 'VOID', sembol: 'BTCUSDT', aralik: '15m', kararJson: {},
          sonucJson: motorBaslangicSonucu(null, simdi, sabitler('P02')) as Prisma.InputJsonValue, oyuncuKarari: an !== null,
          kararAni: an === null ? null : new Date(an), idemKey: `542b:${sefer.id}:${i}`,
        },
      });
    }
    // Sunucunun teklif sayımı (`sinyal.service` p02KapanisiIsle) ile birebir aynı sorgu.
    const sunucuSayimi = await prisma.skTrainTur.count({ where: { seferId: sefer.id, kararAni: { gte: new Date(gun.basMs), lt: new Date(gun.bitisMs) } } });
    expect(sunucuSayimi).toBe(5);
    const s = await svc.sefer(UID, sefer.id);
    expect(s.araKarne).toMatchObject({ bugun: { girilen: sunucuSayimi, sinir: 5 }, iflasEsigiP1x: 500_000 });
    expect(teklifUygunMu(sabitler('P02'), { seferDurumu: 'ACIK', acikVeyaBekleyenTur: false, bugunGirilen: (s.araKarne!.bugun as { girilen: number }).girilen })).toBe(false);
    // Ertesi gün: dünün turları düşer, yarın 00:00 olan tur bugüne girer.
    simdi = gun.bitisMs + 60_000;
    canli = { BTCUSDT: { sembol: 'BTCUSDT', fiyat: 84000, zamanMs: simdi - 500 } };
    expect((await svc.sefer(UID, sefer.id)).araKarne).toMatchObject({ bugun: { girilen: 1, sinir: 5 } });
    await prisma.skTrainSefer.update({ where: { id: sefer.id }, data: { durum: 'IFLAS', bitti: new Date(simdi) } });
    expect((await svc.sefer(UID, sefer.id)).araKarne).toBeNull();
  });
});

// ═══ S-P09-1 · rejim şema + kart + i18n (P09-PLAN §3 Sözleşme) ═══════════

describe('S-P09-1 · rejim sözleşmesi', () => {
  const rejim = () => trainKalipKaydi().find((k) => k.id === 'rejim')!;
  const p09 = (ek: Record<string, number> = {}): DersSabitleri =>
    Object.fromEntries(Object.entries({ MAXO: 3, WIN: 16, IVMS: 900000, ...ek }).map(([ad, deger]) => [ad, { deger, kaynakIzi: 'TEST' }]));

  it('BOX_CHANGED: 409, TrainHataKoduSemasi kodu, hata satırı EN+TR', () => {
    expect(TRAIN_HATA_HTTP.BOX_CHANGED).toBe(409);
    expect(TrainHataKoduSemasi.options).toContain('BOX_CHANGED');
    expect(new TrainHatasi('BOX_CHANGED', 'x', { neden: 'KAPANIS', kutuSonMumMs: 0 }).http).toBe(409);
    expect(KUTU_DEGISTI_NEDENLERI).toEqual(['KAPANIS', 'OTURUYOR']);
    for (const dil of ['en', 'tr']) {
      const j = JSON.parse(fs.readFileSync(path.join(KOK, `src/content/sk/i18n/${dil}/train.json`), 'utf8'));
      for (const k of ['hata.BOX_CHANGED', 'p09.kutuDegisti.KAPANIS', 'p09.kutuDegisti.OTURUYOR']) expect([dil, k, typeof j[k]]).toEqual([dil, k, 'string']);
    }
  });

  it('kart `okuma`: tek kaynak `kartOkumasi` (MAXO · WIN×IVMS); `sure` null; öteki kalıplarda null', () => {
    expect(kartOkumasi(rejim(), p09())).toEqual({ sayi: 3, pencereSaat: 4 });
    expect(() => kartOkumasi(rejim(), p09({ WIN: 10 }))).toThrow(/kart okuma/); // 2,5 sa: uydurma saat yok
    for (const k of trainKalipKaydi().filter((x) => x.id !== 'rejim')) expect([k.id, kartOkumasi(k, {})]).toEqual([k.id, null]);
    expect(kalipSuresi({ id: 'P09', kalip: 'rejim', sabitler: p09() } as Herhangi)).toBeUndefined(); // iskelet: seferTanimi null → kart yok
    const kart = DersKartiDtoSemasi.shape;
    expect(kart.okuma.parse({ sayi: 3, pencereSaat: 4 })).toEqual({ sayi: 3, pencereSaat: 4 });
    expect(kart.okuma.parse(null)).toBeNull();
    expect(() => kart.okuma.parse({ sayi: 3, pencereSaat: 4, acik: 1 })).toThrow(); // canlı sayaç kartta değil (§2.1)
  });

  it('önizleme: yükseklik · yön payı · ilk açılış · sahte kırılım YOK (sızma, §4 S9)', () => {
    expect(Object.keys(RejimOnizlemeDtoSemasi.shape).sort()).toEqual(['atr', 'canli', 'kalanMum', 'kalip', 'kilitAcik', 'kutu', 'neden', 'sonrakiKapanisMs', 'sonrakiKilitMs']);
    const kutu = RejimOnizlemeDtoSemasi.shape.kutu.unwrap();
    expect(Object.keys(kutu.shape).sort()).toEqual(['alt', 'baslangic', 'ilkMumMs', 'sonMumMs', 'ust']);
    expect(Object.keys(kutu.shape.baslangic.shape).sort()).toEqual(['15m', '1h']);
    expect(REJIM_KILIT_NEDENLERI).toEqual(['MAXO', 'SPACE', 'HAZIR_DEGIL', 'TUR_DOLU', 'OFFLINE']);
  });

  it('görünür durum: sözleşme alanları, .strict()', () => {
    const okuma = RejimGorunurDurumSemasi.shape.okumalar.element;
    expect(Object.keys(RejimGorunurDurumSemasi.shape).sort()).toEqual(['bekliyor', 'canli', 'okumalar', 'sayac', 'turYeri']);
    expect(Object.keys(okuma.shape).sort()).toEqual(
      ['alt', 'atr', 'baslangic', 'endClose', 'id', 'k', 'konum', 'lockP', 'lockT', 'n', 'olay', 'pencereMum', 'rejim', 'resT', 'sahte', 'sonKapanis', 'sonKonum', 'st', 'trendAlt', 'trendUst', 'ust', 'winEnd', 'winStart', 'yonPayi', 'yukseklikAtr'].sort(),
    );
    expect(REJIM_DURUMLARI).toEqual(['run', 'range', 'trend', 'mixed', 'void']);
    expect(() => RejimGorunurDurumSemasi.parse({ okumalar: [], sayac: { acik: 0, puanlanan: 0, dogru: 0 }, turYeri: null, bekliyor: null, canli: null, fazla: 1 })).toThrow();
  });

  it('KARAR 57 (§4 S3 · denetim 6): P09 EN «call» 0 · TR «çağrı» 0 · rol olarak «PUANSIZ» 0; KARARSIZ tek anahtar', () => {
    const oku = (dil: string) => JSON.parse(fs.readFileSync(path.join(KOK, `src/content/sk/i18n/${dil}/train.json`), 'utf8')) as Record<string, string>;
    const p09Satir = (j: Record<string, string>) => Object.entries(j).filter(([k]) => k.startsWith('p09.') || k.startsWith('kart.okuma'));
    expect(p09Satir(oku('en')).filter(([, v]) => /\bcalls?\b/i.test(v))).toEqual([]);
    expect(p09Satir(oku('tr')).filter(([, v]) => /çağrı/iu.test(v) || /PUANSIZ/u.test(v))).toEqual([]);
    expect(p09Satir(oku('en')).filter(([, v]) => v === 'UNDECIDED').map(([k]) => k)).toEqual(['p09.durum.mixed']);
  });
});
