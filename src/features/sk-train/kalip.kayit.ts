/**
 * TRAIN · KALIP KAYDI + BAĞLAR (TS-K, 2026-10-02) — TEK YAZAR.
 * TRAIN-MIMARI-NOTU §3.4 · §3.6 · §3.11 · DERSLER KARAR 39 · 42.
 *
 * Saf kalıplar (TS-2a…g · P09 `rejim` · P10 `ikili` · P15 `sikisma` · P16 `itki` · P17 `kabul-ret` · P18 `akis`) kendi dosyalarında kalır; DB tur makinesine
 * (`tur.service`) bağlandıkları yer BURASI — kalıp başına:
 *  · `seferTanimi` — KARAR 39 tablosu (başlangıç P1X · hedefTur · aralık):
 *      P01 0 · N · IV            P02 START × 100 · TOTAL · IV     P03 0 · ROUND · IV
 *      P04 0 · 1 · IV (5m)       P05 START_BAL × 100 · SERIES · IV P06 0 · 1 · "-"
 *      P07 0 · TUR · "-"         P08 BAL0 × 100 · null (kalıp bitirir) · MUM_ARALIK (1m)
 *      P09 iskelet: null (ders hazır değil; S-P09-2)
 *      P10 iskelet: null (ders hazır değil; S-P10-2)
 *      P15 0 · ROUND · IV (P03 sabitleri; piyasa usdm-perp-islem)
 *      P16 iskelet: null (ders hazır değil; S-P16-2)
 *      P17 iskelet: null (ders hazır değil; S-P17-2)
 *      P18 iskelet: null (ders hazır değil; S-P18-2)
 *    Sayılar ders sabitlerinden okunur (koda gömülmez); başlangıcı pilotta
 *    olmayan derste 0 = kararlaşmış sıfır ("bu derste taşınan bakiye yok").
 *  · uç bağı (`istemciTurAc` / `istemciKarari` / `kararSonrasi`) — oyuncu
 *    gövdesi iç karara SUNUCUDA çevrilir (ATR mumları, defter, bakiye sunucu
 *    ölçer; istemci veremez §3.11). Oyuncunun açamadığı tur 400.
 *  · TS-1b `KalipEki` bağları (örnek kipi, mum içi işlem kaydı, kopuş yüklemi,
 *    olay saati, karar canlı-fiyat bayrağı) · karne (`karneJson`) · görünür durum (B9).
 *
 * Kayıt, `kalip/` dizininin taramasına (`kaliplariYukle`) testte eşitlenir:
 * dizine yeni kalıp girip buraya girmezse kırmızı.
 */
import { randomUUID } from 'crypto';

import logger from '../../core/config/logger';
import { HttpError } from '../../core/types/error';

import type { Mum } from '../market/klines.service';
import { dolardanP1x } from '../sk-cekirdek/para.rules';
import { ATR_GECMISI, wilderAtr } from './atr';
import { DERINLIK_ZAMAN_ASIMI_MS } from './derinlik';
import { TERMINAL_TUR_DURUMLARI, TrainHatasi, dolumUcretiP1x, sayiSabiti, type CanliFiyat, type DersSabitleri, type HerhangiKalip } from './kalip.arayuz';
import {
  BOLGE_KURAL_LITERALLERI,
  BolgeGovdesiSemasi,
  bolgeAktifMi,
  bolgeGecisleri,
  bolgeKalibi,
  bolgeSabitleri,
  bolgeSeferKarnesi,
  bolgeTurDoluHatasi,
  bolgeTurDoluMu,
  bolgeTurKarnesi,
  bolgeSureDurumu,
  bolgeSureSabitleri,
  type Bolge,
  type BolgeTurDurumu,
} from './kalip/bolge';
import { gecerliTurYeri, siraninTurYeri } from './tur.atama';
import {
  BolgeGorunurDurumSemasi,
  CagriGorunurDurumSemasi,
  P15IzlemeSemasi,
  ItkiGorunurDurumSemasi,
  ItkiKarnesiSemasi,
  ItkiOnizlemeDtoSemasi,
  P16IzlemeSemasi,
  SikismaGorunurDurumSemasi,
  SikismaKarnesiSemasi,
  SikismaOnizlemeDtoSemasi,
  AkisKapsamSemasi,
  type KartAkisKapsami,
  OnizlemeSorgusuSemasi,
  P02GorunurDurumSemasi,
  P11OnizlemeSorgusuSemasi,
  P12OnizlemeSorgusuSemasi,
  ZamanaYaymaGorunurDurumSemasi,
  ZamanaYaymaOnizlemeDtoSemasi,
  ZamanaYaymaOnizlemeSorgusuSemasi,
  type BolgeGorunurDurum,
  type CagriGorunurDurum,
  type KOSU_GRAFIGI_ARALIKLARI,
  LikiditeGorunurDurumSemasi,
  RejimGorunurDurumSemasi,
  RejimOnizlemeDtoSemasi,
  type RejimGorunurDurum,
  type RejimOnizlemeDto,
  TasfiyeGorunurDurumSemasi,
  TasfiyeKarnesiSemasi,
  sozlesmeyle,
  P14GorunurDurumSemasi,
  P14KarnesiSemasi,
  P14SonucSemasi,
  type P14GorunurDurum,
  type P14Karnesi,
  TasfiyeOnizlemeDtoSemasi,
  TasfiyeOnizlemeSorgusuSemasi,
  type TasfiyeGorunurDurum,
  type TasfiyeOnizlemeDto,
  LikiditeOnizlemeDtoSemasi,
  type LikiditeGorunurDurum,
  type LikiditeOnizlemeDto,
  type YaymaAraligi,
  type ZamanaYaymaGorunurDurum,
  type ZamanaYaymaOnizlemeDto,
  YAYMA_ARALIKLARI,
  ADIM_ARALIKLARI,
  type AdimAraligi,
  IkiliGorunurDurumSemasi,
  IkiliKararGovdesiSemasi,
  IkiliOnizlemeDtoSemasi,
  IkiliOnizlemeSorgusuSemasi,
  KabulRetGorunurDurumSemasi,
  KabulRetKarariSemasi,
  KabulRetKarnesiSemasi,
  KabulRetOnizlemeDtoSemasi,
  KabulRetOnizlemeSorgusuSemasi,
  KabulRetTurKarnesiSemasi,
  type KabulRetGorunurDurum,
  type KabulRetOnizlemeDto,
  type IkiliGorunurDurum,
  type IkiliOnizlemeDto,
  AkisGorunurDurumSemasi,
  AkisKarariSemasi,
  AkisKarnesiSemasi,
  AkisOnizlemeDtoSemasi,
  P18IzlemeSemasi,
} from './train.schema';
import { cagriAraligi, cagriKalibi, cagriKarnesi, cagriSabitleri, cagriSeferHedefi, cagriTurAcIsle, kopusVoidEdilirMi, p03Izleme, type CagriAcilisi, type CagriDurumu } from './kalip/cagri';
import {
  OyuncuTurGovdesiSemasi,
  ayristir,
  defterBiciminiDenetle,
  likiditeAcisKarari,
  likiditeDolumKarari,
  likiditeKalibi,
  likiditeKilitKarari,
  likiditeSabitleri,
  likiditeSeferAyari,
  type DefterGirdisi,
  type LikiditeDurumu,
  type LikiditeTurSonucu,
} from './kalip/likidite';
import {
  RejimGovdesiSemasi,
  rejimAcikMi,
  rejimDersKarnesi,
  rejimDogruMu,
  rejimKalibi,
  rejimKapisi,
  rejimKonumu,
  rejimKutusu,
  rejimPuanlandiMi,
  rejimSabitleri,
  rejimSureDurumu,
  rejimSureSabitleri,
  rejimTurKarnesi,
  type Okuma,
  type RejimTurDurumu,
} from './kalip/rejim';
import {
  denemeZamani,
  eksikSeri,
  gunSiniriMs,
  ikiliDenemeAdimi,
  ikiliKalibi,
  ikiliKapisi,
  ikiliReddi,
  ikiliSabitleri,
  ikiliSembol,
  ikiliSureDurumu,
  ikiliSureSabitleri,
  ikiliTablosu,
  ikiliTurKarnesi,
  ikiliTurSonu,
  normalize,
  olculenler,
  pencereBasiMs,
  pencereMumlari,
  seridenOlc,
  tahminDegeri,
  tahminSonucu,
  turKararAni,
  type IkiliSabitDegerleri,
  type IkiliTahmin,
  type IkiliTurDurumu,
} from './kalip/ikili';
import {
  sikismaGorunurDurum,
  sikismaIstemciKarari,
  sikismaIcKarariMi,
  sikismaKalibi,
  sikismaKarnesi,
  sikismaKopusVoidEdilirMi,
  sikismaTurAcIsle,
  type SikismaAcilisi,
  type SikismaDurumu,
} from './kalip/sikisma';
import { p15CanliRozet, p15IcKarari, p15KartKapsam, p15Nobet, varsayilanP15Okuyuculari, type P15Okuyuculari } from './p15.okuma';
import {
  itkiGorunurDurum,
  itkiIstemciKarari,
  itkiKalibi,
  itkiKarnesi,
  piyasaPayi,
  itkiKopusVoidEdilirMi,
  itkiSabitleri,
  itkiTurAcIsle,
  type ItkiAcilisi,
  type ItkiDurumu,
  type ItkiSabitleri,
} from './kalip/itki';
import {
  KABUL_RET_KARNE_ESIGI,
  kabulRetAktifMi,
  kabulRetCumleGirdisi,
  kabulRetDersKarnesi,
  kabulRetIslemKaydiGerekir,
  kabulRetKalibi,
  kabulRetSabitleri,
  kabulRetSerileri,
  kabulRetSureDurumu,
  kabulRetSureSabitleri,
  kabulRetTaslagi,
  kabulRetTazeMi,
  kabulRetTurDoluHatasi,
  kabulRetTurKarnesi,
  type KabulRetBolgesi,
  type KabulRetTurDurumu,
} from './kalip/kabul-ret';
import {
  akisAcilisPenceresi,
  akisAtr,
  akisBekleyenIs,
  akisDenemeAdimi,
  akisEtkinMi,
  akisGorunurDurum,
  akisHukumAcikMi,
  akisKalibi,
  akisKartKapisi,
  akisOlc,
  akisPiyasaPayi,
  akisSabitleri,
  akisSayilanlar,
  akisTurKararAni,
  akisTurKarnesi,
  type AkisKarti,
  type AkisOlcusu,
  type AkisSabitleri,
  type AkisTurDurumu,
} from './kalip/akis';
import { akisOlusanNoktasi, akisOlusanPenceresi, akisPiyasa, varsayilanAkisOkuyuculari, type AkisOkuyuculari, type AkisPiyasaSatiri } from './p18.okuma';
import { sureSabitleri, yarimTurSuresi } from './kalip/sure.tavani';
import { olusanOlcu, p16Piyasa, varsayilanP16Okuyuculari, type P16Okuyuculari } from './p16.okuma';
import { FarkOkumasiSuruyor, MUM_GECIKME_MS, aralikMs, sonHazirMumMs } from './mum.service';
import { p02Ayari, p02GorunurDurum, p02Karnesi, sinyalSeferiKalibi, yeniSeferAcilisMs, type P02Durumu, type P02KarneIslemi, type P02Teklifi } from './kalip/sinyal-seferi';
import {
  brutKz,
  canliAcilisMi,
  cizgiyeDegdi,
  isaretliP1x,
  kaldiracDegisimiHesapla,
  mesafe,
  ogrenildiMi,
  p08AcisKarari,
  p08BaslangicP1x,
  p08Baglami,
  tasfiyeFiyati,
  tasfiyeKalibi,
  teminatSecenekleri,
  type P08Durum,
} from './kalip/tasfiye';
import { p01KararKur, p01Karne, p01Onizleme, p05IsaretDersiMi, p05Karne, p05Olcer, p11GovdeCoz, p11Ivleri, p11KararKur, p11Karne, p11Onizleme, p12GovdeDogrula, p12KararKur, p12Karne, p12Onizleme, tpSlGorunurDurum, tpSlIslemKaydiGerekir, tpSlKalibi, tpSlKapanisCumlesi, type TpSlDurumu, type TpSlKarari } from './kalip/tp-sl-tur';
import {
  bolgeCumleSatirlari,
  type CumleDegeri,
  type CumleSatiri,
  rejimCumleleri,
  likiditeCumleleri,
  para,
  tasfiyeCumleleri,
  type TasfiyeCumleGirdisi,
  p01Cumleleri,
  p11Cumleleri,
  p12Cumleleri,
  p02BitisSatirlari,
  p02Cumleleri,
  p03Cumleleri,
  p15Cumleleri,
  p16Cumleleri,
  p16TurBitmedi,
  p17Cumleleri,
  p17TurBitmedi,
  p18Cumleleri,
  p18TurBitmedi,
  ikiliCumleleri,
  metinDegeri,
  p05Cumleleri,
  sayi,
  zamanaYaymaCumleleri,
  zamanaYaymaDefterFarki,
  zamanaYaymaKarneNotu,
  p14Cumleleri,
  p14DefterFarki,
  p14KarneNotu,
} from './sonuc.cumlesi';
import { ARALIK_MS, zamanaYaymaAnlik, zamanaYaymaKalibi, zamanaYaymaSiradakiOlayMs, type ParcaDolumu, type ZamanaYaymaDurumu, type ZamanaYaymaSonucu } from './kalip/zamana-yayma';
import { p14KipiMi, zamanaYaymaKipi } from './kalip/zamana-yayma-kip';
import { P14_CEVRIMDISI_GECIKMESI_MS, p14Gostergesi, p14IstemciTurAc, p14KayittanMi, p14Onizlemesi, p14PlanAnlik, p14Sabitleri, p14SiradakiOlayMs, type P14Durumu, type P14Sonucu } from './kalip/zamana-yayma-p14';
import type { IstemciTurBaglami, IstemciTurEylemi, KalipEki, KalipZilOlayi, KarneGirdisi, KayitliKalip, OnizlemeBaglami, SeferTuru, SeferTurOzeti } from './tur.service';
import type { SureSabitDegerleri, YarimTurSuresi } from './kalip/sure.tavani';

// ─── yardımcılar ────────────────────────────────────────────────────────────

function metin(s: DersSabitleri, ad: string): string {
  const v = s[ad];
  if (!v || typeof v.deger !== 'string' || v.deger.length === 0) throw new RangeError(`train: metin sabiti yok: ${ad}`);
  return v.deger;
}

function tamsayi(s: DersSabitleri, ad: string): number {
  const n = sayiSabiti(s, ad);
  if (!Number.isInteger(n) || n < 1) throw new RangeError(`train: ${ad} pozitif tamsayı olmalı`);
  return n;
}

const gecersiz = (mesaj: string, ayrinti?: Record<string, unknown>) => new TrainHatasi('INVALID_DECISION', mesaj, ayrinti);
const kapali = (mesaj: string, ayrinti?: Record<string, unknown>) => new TrainHatasi('MARKET_OFFLINE', mesaj, ayrinti);

/** Kapanmış mumlar; eksiksiz gelmezse 409 MARKET_OFFLINE (uydurma mum yok). */
async function mumlarYaDaKapali(b: IstemciTurBaglami, sembol: string, aralik: string, n: number): Promise<Mum[]> {
  const m = await b.kapanmisMumlar(sembol, aralik, n);
  if (!m) throw kapali('Closed candles are unavailable', { neden: 'MUM_EKSIK', sembol, aralik });
  return m;
}

const kapandi = (t: SeferTurOzeti) => t.durum === 'KAPANDI' && t.sonuc !== null && t.netP1x !== null;

/**
 * P07 kilit–dolum askısı (TS-1b B4): kilitten KILIT_SN sonra defter iki kez
 * zaman aşımına uğrayacak kadar (`DERINLIK_ZAMAN_ASIMI_MS` × 2, ölçülmüş tavan)
 * beklenmiş ve tur hâlâ dolum bekliyorsa isteği süren süreç düşmüştür → VOID.
 */
export const LIKIDITE_ASKI_PAYI_MS = 2 * DERINLIK_ZAMAN_ASIMI_MS;

// ─── P01 · P05 (tp-sl-tur) ──────────────────────────────────────────────────

const tpSlEki: KalipEki = {
  /** P11-PLAN §4 S5: mumu oyuncu seçen ders (P11: `IVLER` sabiti) · `N` tur. P01 · P05'te `IVLER` yok → null (kartları değişmez). */
  kartMumSecimi: (s) => (s.IVLER ? { tur: tamsayi(s, 'N'), araliklar: metin(s, 'IVLER').split(',') } : null),
  /** S-P12-3: elle kapanış dersi (P12 kip işareti `ELLE_KAPANIS` = 1) sonucunu Train › İlerleme'deki «Kayıp aynası»nda da gösterir. */
  kartAynaYeri: (s) => (s.ELLE_KAPANIS && sayiSabiti(s, 'ELLE_KAPANIS') === 1 ? 'ilerleme' : null),
  seferTanimi(s, dersId) {
    if (dersId === 'P05') return { baslangicP1x: dolardanP1x(sayiSabiti(s, 'START_BAL')), hedefTur: tamsayi(s, 'SERIES'), aralik: metin(s, 'IV') };
    if (dersId === 'P01') return { baslangicP1x: 0, hedefTur: tamsayi(s, 'N'), aralik: metin(s, 'IV'), sembol: metin(s, 'SEMBOL') };
    // S-P11-2: P01 gibi — oyuncu açar, sefer `N` KAPANAN tur (VOID sayılmaz), aralık = varsayılan mum `IV`.
    if (dersId === 'P11') return { baslangicP1x: 0, hedefTur: tamsayi(s, 'N'), aralik: metin(s, 'IV'), sembol: metin(s, 'SEMBOL') };
    // S-P12-2 §3 Uçlar: P01 gibi — oyuncu açar, sefer `N` KAPANAN tur (VOID sayılmaz; HAND sayılır), aralık `IV`.
    if (dersId === 'P12') return { baslangicP1x: 0, hedefTur: tamsayi(s, 'N'), aralik: metin(s, 'IV'), sembol: metin(s, 'SEMBOL') };
    throw new RangeError(`train: tp-sl-tur dersi değil: ${dersId}`);
  },
  // Blok 532: P05 turunu sunucu açar (canlı işaret); P01'i oyuncu.
  sunucuAcar: p05IsaretDersiMi,
  canliSembol: (s, k) => ((k as TpSlKarari).ders === 'P05' ? (k as Extract<TpSlKarari, { ders: 'P05' }>).isaret.sembol : metin(s, 'SEMBOL')),
  // "The first trade that touches TP or SL closes it" (TS-1b kararı): kanıt yalnız işlem kaydı.
  ornekKaynagi: 'islem',
  islemKaydiGerekir: (_s, tur, m) => tpSlIslemKaydiGerekir(tur.durumVerisi as TpSlDurumu, m),
  // X56 (P04 olay rolü, KARAR 61/140): P01 · P11 kapanış/VOID olay cümlesi (`train:<ders>.olay.*`) — ekranda `gorunurDurum.olay`,
  // terminal yazımda olay zili; P05 · P12 null (genel tur zili kalır). Olay zili sonucu söylediyse genel «round closed» zili yazılmaz.
  kapanisOlayi: (_s, tur) => tpSlKapanisCumlesi(tur),
  olayTurZiliniKarsilar: true,
  // KARAR 42 d: P05 işaret penceresi açıkken GET /sefer/:id "görüldü" izini yazar.
  gorulebilir(s, tur, simdi) {
    const d = tur.durumVerisi as TpSlDurumu;
    return d.faz === 'isaret' && simdi < d.isaret.flagT + sayiSabiti(s, 'FLAG_MS');
  },
  // P11 denetimi (p01-tek-tur) · Y3: bilet tek — açık tur varken ikinci tur yok; kapıyı motor kilit içinde sorar (mum okunmadan da).
  // P11-PLAN §3 kapı 4 (S-P11-1, orkestra 11-06): P11 de oyuncunun açtığı tek biletli ders → aynı ortak kapı, aynı söz (bir rol bir söz).
  // P12-PLAN §3 kapı 4 (S-P12-2): P12 de tek biletli, oyuncunun açtığı ders → aynı kapı, aynı söz (d1 K11).
  tekAcikTur: (dersId) => (dersId === 'P01' || dersId === 'P11' || dersId === 'P12' ? 'A round is already open' : null),
  // S-P12-2 (d1 E3): ŞİMDİ KAPAT isteğinin anı sefer kilidi ALINDIKTAN sonra (hattın son tiki < istek; KARAR 42 a). P01 · P05 · P11 kapalı.
  kararAniKilitte: (dersId) => dersId === 'P12',
  // S-P12-2 (d1 E1 · S1-a): yalnız P12'nin HAND turları sonrası izlenir; karne girdisine izlemeler yalnız P12'de gelir.
  izlemeDersi: (dersId) => dersId === 'P12',
  async istemciTurAc(b): Promise<IstemciTurEylemi> {
    if (b.dersId === 'P12') {
      // P12-PLAN §3 kapılar 5–6 (1–4 · 7 motorda): iç karar `{}` strict (mum okunmadan) → `IV` ATR'si (409 MARKET_OFFLINE).
      p12GovdeDogrula(b.karar);
      const mumlar = await mumlarYaDaKapali(b, metin(b.sabitler, 'SEMBOL'), metin(b.sabitler, 'IV'), ATR_GECMISI);
      return { eylem: 'ac', karar: p12KararKur(b.sabitler, b.karar, mumlar, b.simdiMs) };
    }
    if (b.dersId === 'P11') {
      // P11-PLAN §3 kapılar 5–8 (1–4 motorda): gövde strict → LISTE_DISI → IZGARA_DISI → seçili mumun ATR'si (409 MARKET_OFFLINE).
      const g = p11GovdeCoz(b.sabitler, b.karar);
      const mumlar = await mumlarYaDaKapali(b, metin(b.sabitler, 'SEMBOL'), g.iv, ATR_GECMISI);
      return { eylem: 'ac', karar: p11KararKur(b.sabitler, g, mumlar, b.simdiMs) };
    }
    if (b.dersId !== 'P01') throw gecersiz('P05 rounds open from a live flag, not from a request');
    const mumlar = await mumlarYaDaKapali(b, metin(b.sabitler, 'SEMBOL'), metin(b.sabitler, 'IV'), ATR_GECMISI);
    return { eylem: 'ac', karar: p01KararKur(b.sabitler, b.karar, mumlar, b.simdiMs) };
  },
  /** Blok 528: çizilecek giriş/TP/SL + saatler (iç durumdan; §3.11 istemci hesaplamaz). */
  gorunurDurum: (s, tur, canli) => tpSlGorunurDurum(s, tur.durumVerisi as TpSlDurumu, tur.karar as TpSlKarari, canli, tur.durum === 'BEKLIYOR' || tur.durum === 'ACIK'),
  // Blok 533: açık K/Z (P01/P05) ve P05 ENTRY DELAY son taze fiyatla (DENETIM-KAYIP P01 #25 · P05 #17).
  canliGorunur: true,
  // S-P11-2 §3 Uçlar: P11 istemciye yalnız oyuncunun seçimi `{iv, slAtr}` (iç ATR alanları süzülür); P01 · P05 kararı AYNEN.
  // S-P12-2 §3 Uçlar: P12 kararında oyuncu alanı yok → `{}` (iç ATR alanları süzülür).
  kararGorunur: (k) => (k.ders === 'P11' ? { iv: k.iv, slAtr: k.slAtr } : k.ders === 'P12' ? {} : k),
  /** Blok 528: P01 tur açılmadan TP/SL fiyatı + ATR (canlı veriden; yoksa null). P05 turu sunucu açar → önizleme yok. */
  async onizleme(b) {
    if (b.dersId === 'P12') {
      // P12 §3 Uçlar: seçim yok (boş sorgu); `IV` kapanmış mumları (ATR) + canlı fiyat → P01 plan alanları.
      const q = P12OnizlemeSorgusuSemasi.safeParse(b.sorgu);
      if (!q.success) throw gecersiz('query: none (P12 has no selection)', { alanlar: q.error.issues.map((i) => i.path.join('.')) });
      const sembol = metin(b.sabitler, 'SEMBOL');
      const [mumlar, canli] = await Promise.all([b.kapanmisMumlar(sembol, metin(b.sabitler, 'IV'), ATR_GECMISI), b.canli(sembol)]);
      return p12Onizleme(b.sabitler, mumlar, canli, b.simdiMs);
    }
    if (b.dersId === 'P11') {
      // P11 §3 Uçlar: iki aralığın kapanmış mumları (ATR + «aynı ücret» tablosu; servis aralık başına memolar) + canlı fiyat.
      const q = P11OnizlemeSorgusuSemasi.safeParse(b.sorgu);
      if (!q.success) throw gecersiz('query: iv, slAtr only', { alanlar: q.error.issues.map((i) => i.path.join('.')) });
      const sembol = metin(b.sabitler, 'SEMBOL');
      const ivler = p11Ivleri(b.sabitler);
      const [mumlar, canli] = await Promise.all([Promise.all(ivler.map((iv) => b.kapanmisMumlar(sembol, iv, ATR_GECMISI))), b.canli(sembol)]);
      return p11Onizleme(b.sabitler, q.data, Object.fromEntries(ivler.map((iv, i) => [iv, mumlar[i]!])), canli, b.simdiMs);
    }
    if (b.dersId !== 'P01') throw new HttpError(404, 'Preview not available', undefined, 'PREVIEW_NOT_FOUND');
    const q = OnizlemeSorgusuSemasi.safeParse(b.sorgu);
    if (!q.success) throw gecersiz('query: tpAtr, slAtr (numbers) only', { alanlar: q.error.issues.map((i) => i.path.join('.')) });
    const sembol = metin(b.sabitler, 'SEMBOL');
    const [mumlar, canli] = await Promise.all([b.kapanmisMumlar(sembol, metin(b.sabitler, 'IV'), ATR_GECMISI), b.canli(sembol)]);
    return p01Onizleme(b.sabitler, q.data, mumlar, canli, b.simdiMs);
  },
  /** R3-PLAN (g) · KARAR 146: P05 bekleme ölçeri — worker'ın işaret aramasıyla aynı mumlar (IV · ATR_GECMISI) ve `p05Olc`. */
  async bekleme(b) {
    if (!p05IsaretDersiMi(b.sabitler)) return {};
    const syms = metin(b.sabitler, 'SYMS').split(',');
    const iv = metin(b.sabitler, 'IV');
    const [mumlar, canli] = await Promise.all([Promise.all(syms.map((x) => b.kapanmisMumlar(x, iv, ATR_GECMISI))), Promise.all(syms.map((x) => b.canli(x)))]);
    return { p05Olcer: p05Olcer(b.sabitler, { mumlar: Object.fromEntries(syms.map((x, i) => [x, mumlar[i]!])), canliTaze: canli.every((c) => c !== null) }) };
  },
  karne(s, g) {
    // Blok 533 · KARAR 10: cümle (`sonuc.cumlesi.ts`) P05'te NEED girişten sonra (pilot «3. girişten sonra»,
    // sefer açıkken de), P01'de seri bitince (pilot «10. turdan sonra»); hazır değilse null.
    if (g.dersId === 'P05') {
      const k = p05Karne(s, g.turlar);
      return { ...k, cumle: k.cumleHazir ? p05Cumleleri(k) : null, puan: null };
    }
    if (g.dersId === 'P12') {
      // P12-PLAN S-P12-2 (h)–(j): ayna (izleme verisi `g.izlemeler`'den, E1); cümle yalnız sefer BITTI'de; `puan` YOK (d1 K3).
      const k = p12Karne(s, g.turlar, g.izlemeler ?? []);
      return { ...k, cumle: g.durum === 'BITTI' && k.n > 0 ? p12Cumleleri(k) : null };
    }
    if (g.dersId === 'P11') {
      // Pilot «10. turdan sonra»: cümle yalnız sefer BITTI'de (N kapanan tur); önce iOS bekleme satırı (P01 emsali).
      const k = p11Karne(g.turlar);
      return { ...k, cumle: g.durum === 'BITTI' && k.n > 0 ? p11Cumleleri(k) : null, puan: null };
    }
    const k = p01Karne(g.turlar);
    return { ...k, cumle: g.durum !== 'ACIK' && k.n > 0 ? p01Cumleleri(k) : null, puan: null }; // pilotta sayısal puan yok (uydurma yok)
  },
};

// ─── P02 (sinyal-seferi) ────────────────────────────────────────────────────

function p02Karnesi_(s: DersSabitleri, g: Parameters<NonNullable<KalipEki['karne']>>[1]) {
  const islemler: P02KarneIslemi[] = g.turlar.filter(kapandi).map((t) => {
    const r = t.sonuc!;
    return {
      riskYuzde: Number(r.riskYuzde), netP1x: t.netP1x!, bakiyeSonrasiP1x: Number(r.bakiyeSonrasiP1x),
      ucretP1x: Number(r.ucretP1x), brutP1x: Number(r.brutP1x), neden: r.neden as P02KarneIslemi['neden'],
      kapanisMs: typeof r.kapanisMs === 'number' ? r.kapanisMs : null,
    };
  });
  const kacirmalar = g.turlar.flatMap((t) => (t.durum === 'KACIRILDI_GECERLI' || t.durum === 'KACIRILDI_HATA' ? [t.durum] : []));
  const lags = g.turlar.filter(kapandi).map((t) => Number(t.sonuc!.gecikmeMs)).filter((x) => Number.isFinite(x));
  // Blok 542-b: `bugun` = seferin turlarının karar anları (sunucunun teklif sayımı da sefer başına, durumdan bağımsız).
  const bugun = g.simdiMs === undefined ? undefined : { kararAnlari: g.turlar.map((t) => t.kararAniMs ?? null), simdiMs: g.simdiMs };
  return p02Karnesi(s, { durum: g.durum, islemler, kacirmalar, lags, ...(bugun ? { bugun } : {}) });
}

const p02Eki: KalipEki = {
  seferTanimi(s) {
    const a = p02Ayari(s);
    return { baslangicP1x: a.startP1x, hedefTur: a.total, aralik: a.iv, sembol: a.sym };
  },
  // Blok 532: P02 teklifini sunucu açar (15m kapanışında canlı sinyal).
  sunucuAcar: () => true,
  /**
   * Blok 533 · KARAR 139 (pilot :306 `canNew`, T027): biten seferden sonra yeni sefer ertesi UTC günü — «hemen geri
   * al» dürtüsünü keser; öteki dersler açık kalır. VOID sefer beklemez.
   */
  yeniSeferAcilisMs: (_s, son, simdiMs) => yeniSeferAcilisMs(son, simdiMs),
  /** Blok 533: stop/hedef/süre sonu iç durumdan + canlı açık net (DENETIM-KAYIP P02 #3/#21). */
  gorunurDurum: (s, tur, canli) => P02GorunurDurumSemasi.parse(p02GorunurDurum(s, tur.durumVerisi as P02Durumu | null, tur.karar as P02Teklifi, canli)),
  canliGorunur: true,
  async istemciTurAc() {
    throw gecersiz('P02 rounds open from a live signal, not from a request'); // giriş: POST /tur/:id/karar
  },
  karne(s, g) {
    const k = p02Karnesi_(s, g);
    // Blok 533 · KARAR 10: cümle sefer bitince (pilot kare 5 · 2,4 sn sonra); `bitis` = rozet altı neden satırı.
    const bitti = g.durum !== 'ACIK' && k.n > 0;
    return { ...k, cumle: bitti ? p02Cumleleri(k, sayiSabiti(s, 'RISK_ARTIS_ORANI')) : null, bitis: p02BitisSatirlari(k, p02Ayari(s).startP1x), puan: null };
  },
  // T4 (TS-5 · EP3G0FAK): 30 işlemde en derin düşüş ≤ DD_OK — karnenin kendi alanı.
  kosulTuttu: (s, turlar) => p02Karnesi_(s, { dersId: 'P02', durum: 'BITTI', baslangicP1x: 0, turlar, dersTurlari: turlar }).dusukDusus,
};

// ─── P03 (cagri) ────────────────────────────────────────────────────────────

const cagriEki: KalipEki = {
  seferTanimi(s) {
    const c = cagriSabitleri(s);
    return { baslangicP1x: 0, hedefTur: cagriSeferHedefi(s), aralik: c.aralik };
  },
  canliSembol: (_s, k) => String((k as { sembol: unknown }).sembol),
  // Blok 532: çağrıyı sunucu açar (canlı aralık kırılımı).
  sunucuAcar: () => true,
  async istemciTurAc(b) {
    return cagriTurAcIsle(b.karar); // oyuncu çağrı açamaz → 400; çağrıyı canlı aralık kırılımı açar
  },
  // TS-1b B4: karar penceresinde canlı veri koptu → VOID offline (pilot :511).
  kopusVoidEdilirMi: (_s, tur, simdi, taze) => !taze && kopusVoidEdilirMi(tur as { durum: typeof tur.durum; durumVerisi: CagriDurumu }, simdi),
  gorunurDurum: (s, tur) => cagriGorunurDurum(s, tur.durumVerisi as CagriDurumu),
  /** R3-PLAN (g) · KARAR 146: P03 izleme ızgarası — worker'ın kırılım dedektörüyle aynı aralık (`cagriAraligi`, N kapanmış mum). */
  async bekleme(b) {
    const c = cagriSabitleri(b.sabitler);
    const [mumlar, canli] = await Promise.all([Promise.all(c.semboller.map((x) => b.kapanmisMumlar(x, c.aralik, c.n))), Promise.all(c.semboller.map((x) => b.canli(x)))]);
    return {
      p03Izleme: p03Izleme(b.sabitler, {
        araliklar: Object.fromEntries(c.semboller.map((x, i) => [x, mumlar[i] ? cagriAraligi(b.sabitler, mumlar[i]!) : null])),
        canli: Object.fromEntries(c.semboller.map((x, i) => [x, canli[i]!])),
        turlar: b.turlar.filter((t) => t.kalip === 'cagri').map((t) => ({
          sembol: t.sembol, durum: t.durum, durumVerisi: t.durumVerisi as CagriDurumu, kirilimMumMs: (t.karar as CagriAcilisi).kirilimMumMs,
        })),
        simdiMs: b.simdiMs, tazeMs: b.tazeMs,
      }),
    };
  },
  /** Blok 533 (DENETIM-KAYIP P03 #19/#20/#28/#30): seçime göre karne + cümle (sefer bitince). Pilotta puan yok. */
  karne(_s, g) {
    const k = cagriKarnesi(g.turlar);
    const cumle = g.durum !== 'ACIK' && k.kirilim > 0
      ? p03Cumleleri({ GIR: k.secimler.GIR, BEKLE: k.secimler.BEKLE, kirilim: k.kirilim, tuttu: k.tuttu, ucretP1x: k.ucretP1x, bekleEngel: k.bekleEngel, birakilan: k.birakilan })
      : null;
    return { ...k, cumle, puan: null };
  },
};

/**
 * B9 + Blok 532: P03 görünür durumu. `turYeri` motorun karar anında yazdığı yer (`turYeriAta`;
 * yalnız GIR/BEKLE/GEC sayılır) — seçimsiz (YOK) ya da karar bekleyen çağrı null.
 */
export function cagriGorunurDurum(s: DersSabitleri, d: CagriDurumu): CagriGorunurDurum {
  return CagriGorunurDurumSemasi.parse({
    secim: d.secim, sonKararMs: d.sonKararMs, puanlanan: d.sonraki, puanMumu: cagriSabitleri(s).m, dogrulandi: d.dogrulandi,
    turYeri: gecerliTurYeri(d.turYeri),
  });
}

// ─── P04 (bolge) ────────────────────────────────────────────────────────────

/**
 * Blok 532: P04 açık/kapanmış turdaki bölgelerin oyuncuya görünen hâli (iç kayıt `Bolge`nin adları).
 * `bitisMs` yalnız `wait`te (`lockT + EXPIRE`, pilot `onPrice` süre kuralı); `turYeri` en son bölgenin
 * yeri (`siraninTurYeri(n, TUR_BOYU)`). Hesap sunucuda; istemci saymaz.
 */
export function bolgeGorunurDurum(s: DersSabitleri, d: BolgeTurDurumu, canli?: CanliFiyat | null): BolgeGorunurDurum {
  const sb = bolgeSabitleri(s);
  const boyu = BOLGE_KURAL_LITERALLERI.TUR_BOYU.deger;
  const bolgeler = [...d.bolgeler].sort((a, b) => a.n - b.n);
  const son = bolgeler[bolgeler.length - 1];
  const c = canli && canli.sembol === sb.SYM && canli.fiyat > 0 ? canli : null;
  return BolgeGorunurDurumSemasi.parse({
    bolgeler: bolgeler.map((z) => {
      // Blok 533 (DENETIM-KAYIP P04 #21/#24 «Değme anı»): kilit/değme fiyatı, ATR, kenardan en iyi uzaklaşma ve
      // pilotun iki eşiği (tutma: kenardan AWAY×ATR · kırılma: öbür kenarın ötesinde kapanış) — `fiyatOlayi`/`kapanisOlayi` ile aynı.
      const ara = c && z.st === 'wait' ? (z.side === 'S' ? c.fiyat - z.y1 : z.y0 - c.fiyat) : null;
      return {
        id: z.id, n: z.n, round: z.round, y0: z.y0, y1: z.y1, side: z.side, st: z.st, turns: z.turns, lockT: z.lockT,
        bitisMs: z.st === 'wait' ? z.lockT + sb.EXPIRE : null,
        touchT: z.touchT ?? null, resT: z.resT ?? null, closes: z.closes ?? null,
        lockP: z.lockP, touchP: z.touchP ?? null, atr: z.atr, wAtr: z.wAtr, dAtr: z.dAtr, best: z.best ?? null,
        bestAtr: z.best === undefined ? null : z.best / z.atr,
        tutmaEsigi: z.side === 'S' ? z.y1 + sb.AWAY * z.atr : z.y0 - sb.AWAY * z.atr,
        kirilmaKapanisi: z.side === 'S' ? z.y0 : z.y1,
        puanMumu: sb.K,
        uzaklik: ara === null ? null : { fiyat: Math.max(0, ara), atr: Math.max(0, ara) / z.atr },
        olay: bolgeOlayCumlesi(z, sb.K),
      };
    }),
    turYeri: son ? siraninTurYeri(son.n, boyu) : null,
    canli: c ? { fiyat: c.fiyat, zamanMs: c.zamanMs } : null,
  });
}

/**
 * Blok 533 (DENETIM-KAYIP P04 #23, pilot `toast(z)` :560-567): sonuçlanan bölgenin cümlesi (p04.json anahtarı);
 * bekleyen bölgede null. Blok 536 · KARAR 140: pilotun «değdi» (eval) ve «VOID» tostu ders JSON'unda değil
 * i18n `train:` kataloğunda (ders JSON TR'sinde anahtar başına onay kapısı yok) — `{{p1}}` bölge · `{{p2}}`
 * değme fiyatı · `{{p3}}` puan mumu `K` (pilot `f0(z.touchP)` · `K`).
 */
export function bolgeOlayCumlesi(z: Pick<Bolge, 'side' | 'n' | 'st' | 'touchP'>, puanMumu: number): CumleSatiri | null {
  const zone = { tur: 'metin' as const, deger: `${z.side}${z.n}`, ondalik: 0 };
  switch (z.st) {
    case 'eval': return {
      anahtar: 'train:p04.olay.degdi',
      degerler: { p1: zone, p2: { tur: 'fiyat', deger: z.touchP ?? null, ondalik: 0 }, p3: { tur: 'sayi', deger: puanMumu, ondalik: 0 } },
    };
    case 'void': return { anahtar: 'train:p04.olay.void', degerler: { p1: zone } };
    case 'held': return { anahtar: 'tuttu', degerler: { zone } };
    case 'broken': return { anahtar: 'kirildi', degerler: { zone } };
    case 'flat': return { anahtar: 'tepkisiz', degerler: { zone } };
    case 'expired': return { anahtar: 'sinanmadi', degerler: { zone } };
    default: return null;
  }
}

const bolgeleri = (dv: unknown): Bolge[] => (dv as BolgeTurDurumu | null)?.bolgeler ?? [];

/**
 * X57 (DENETIM-INIS-SP17-2 N3) · X58 (DENETIM-INIS-X57 N1): bölge kalıplarının (P04 `bolge` · P17 `kabul-ret`) sefer anlığı imzası.
 * `istemciTurAc` bağlamı (`aktif` · `n` · hangi tur) seferin turlarından kilit dışında kurulur; imza = her tur için kimlik +
 * durum + bölge kimlikleri, sırasıyla. Eşzamanlı ikinci çizim kilidi bekler, imza değişmiştir → motor tazeden kurar (500 yok).
 * Tur durumu (X58 N1): okuma ile kilit arasında tur kapanırsa (süre tavanı · VOID) karar 409 ROUND_CLOSED değil, taze okumayla
 * yeniden kurulur. Bölge durumu (`wait`→`eval`→bitti) imzaya girmez: açık bölge sayısı yalnız YENİ bölgeyle artar.
 */
export function bolgeAnlikImzasi(turlar: readonly SeferTuru[], oku: (dv: unknown) => readonly { id: string }[]): string {
  return turlar.map((t) => [t.id, t.durum, ...oku(t.durumVerisi).map((z) => z.id)].join(' ')).join('\n');
}

const bolgeEki: KalipEki = {
  seferTanimi(s) {
    return { baslangicP1x: 0, hedefTur: 1, aralik: metin(s, 'IV'), sembol: metin(s, 'SYM') };
  },
  /** S-P04k (Onay 218): kart «IV mum · en çok MAXZ bölge» (pilot kare 1 «BTCUSDT · 5M» + «MAX 3 ZONES»); «1 ROUND» değil. */
  kartBolge: (s) => ({ aralik: metin(s, 'IV'), enCok: tamsayi(s, 'MAXZ') }),
  /**
   * KARAR 48: pilotun "5 tur" koşulu seferler arası — P04'te tur = sefer (KARAR 39). Yalnız
   * sayının ROZET_SEFER'e EŞİT olduğu seferde tutar → T4 ömürde bir (KARAR 35 K5).
   */
  kosulTuttu: (s, _turlar, g) => g.bitenSefer === tamsayi(s, 'ROZET_SEFER'),
  /** Blok 532: turdaki bölgeler + yer (iç durumdan; istemci hesaplamaz). Blok 533: + değme anı + canlı uzaklık. */
  gorunurDurum: (s, tur, canli) => bolgeGorunurDurum(s, tur.durumVerisi as BolgeTurDurumu, canli),
  canliGorunur: true,
  /**
   * R3-PLAN (c): her bölge geçişi (değdi · tuttu · kırıldı · tepkisiz · sınanmadı · VOID) zile bir kayıt;
   * cümle görünür durumun `olay`ı ile aynı (`bolgeOlayCumlesi`). Tekillik `bolge:<id>:<durum>`; an = değme `touchT` ·
   * sonuç `resT`. Gelen kutusu `sentAt desc, createdAt desc` sıralar (`delivery.config.ts`; `queuedAt` görünmez,
   * bir partinin `sentAt`ı aynı) → sıra = yazım sırası: olaylar bölge sırasıyla değil ANA göre (kararlı) döner,
   * çok bölgeli geri dolumda da `createdAt` sırası = olay sırası.
   */
  olayZilleri(s, onceki, sonraki) {
    const K = bolgeSabitleri(s).K;
    return bolgeGecisleri(bolgeleri(onceki), bolgeleri(sonraki)).flatMap(({ bolge: z, st }) => {
      const cumle = bolgeOlayCumlesi({ ...z, st }, K);
      const anMs = st === 'eval' ? z.touchT : z.resT;
      return cumle ? [{ olay: `bolge:${z.id}:${st}`, cumle, ...(anMs === undefined ? {} : { anMs }), veri: { bolgeId: z.id, bolgeDurumu: st } }] : [];
    }).sort((a, b) => (a.anMs ?? 0) - (b.anMs ?? 0));
  },
  /** 4c S-P04-SURE (P09-PLAN :424): uykuda (bölge var, aktif yok) son çizimden 7 gün tek dönüş zili, 14 gün SURESI_DOLDU. */
  sureTavani(s, dv, simdi) {
    const t = bolgeSureSabitleri(s);
    return sureTavaniOlaylari('bolge', 'p04', 'adet', t, bolgeSureDurumu(t, bolgeleri(dv), simdi));
  },
  /** 4c: karne bölgeleri turun SONUCUNDAN okur (`bolgeKayitlari`) → süresi dolan turun sonucu KAPANDI biçimiyle (KARAR 10). */
  sureSonucu: (_s, dv) => ({ ...bolgeTurKarnesi(bolgeleri(dv)), bolgeKayitlari: bolgeleri(dv) }),
  /**
   * Oyuncu bir bölge çizer; sunucu turu seçer (açık tur 3 bölgeden azsa ona
   * eklenir, değilse yeni tur) — istemci tur hesabı yapmaz (§3.11). ATR ve
   * dönüş sayımı kapanmış 5m mumdan; bölge kimliği = istemcinin tekrar anahtarı.
   */
  async istemciTurAc(b) {
    const g = BolgeGovdesiSemasi.safeParse(b.karar);
    if (!g.success) throw gecersiz('Invalid zone body', { sorunlar: g.error.issues.map((i) => i.path.join('.')) });
    const s = bolgeSabitleri(b.sabitler);
    const turlar = await b.turlar();
    const id = b.anahtar ?? randomUUID();
    const tekrar = turlar.find((t) => bolgeleri(t.durumVerisi).some((z) => z.id === id));
    // Blok 531-d1: açık tur 3 bölgeyle dolu + hedef tur dolu → yeni tur açılamaz; sefer açıkken
    // 409 «sefer bitti» değil 400 TUR_DOLU (mum okunmadan). Aynı bölgenin tekrarı no-op kalır.
    const sonTur = turlar[turlar.length - 1];
    if (!tekrar && bolgeTurDoluMu({
      sonTurBolgeSayisi: sonTur && !TERMINAL_TUR_DURUMLARI.has(sonTur.durum) ? bolgeleri(sonTur.durumVerisi).length : null,
      hedefTur: b.hedefTur, bitenTur: b.bitenTur,
      acikTur: turlar.filter((t) => t.durum === 'BEKLIYOR' || t.durum === 'ACIK').length,
    })) throw bolgeTurDoluHatasi();
    const mumlar5m = await mumlarYaDaKapali(b, s.SYM, metin(b.sabitler, 'IV'), s.NK);
    const tumu = turlar.flatMap((t) => bolgeleri(t.durumVerisi));
    const karar = { id, cizim: g.data.cizim, baglam: { mumlar5m, aktif: tumu.filter(bolgeAktifMi).length, n: tumu.length + 1 } };
    if (tekrar) return { eylem: 'karar', turId: tekrar.id, karar }; // aynı bölge: kalıp no-op
    const son = turlar[turlar.length - 1];
    if (son && !TERMINAL_TUR_DURUMLARI.has(son.durum) && bolgeleri(son.durumVerisi).length < BOLGE_KURAL_LITERALLERI.TUR_BOYU.deger) {
      return { eylem: 'karar', turId: son.id, karar };
    }
    return { eylem: 'ac', karar, idemKey: `bolge:${b.seferId}:${id}` };
  },
  /** X57 · X58: `bolgeAnlikImzasi` (bölge kimlikleri + tur kimliği ve durumu). */
  anlikImzasi: (turlar) => bolgeAnlikImzasi(turlar, bolgeleri),
  /**
   * Blok 541-c: oyuncu `POST /tur/:id/karar` ile bölge kararı veremez — iç karar sunucu bağlamı (5m mumlar,
   * sayım) taşır ve yalnız `istemciTurAc` kurar (§3.11); gövdeden gelen mum oyuncunun puanını uydururdu.
   */
  istemciKarari: () => {
    throw gecersiz('Zones are drawn via POST /sefer/:id/tur; this round takes no client decision');
  },
  // Blok 533: ana cümle oyuncunun BÜTÜN P04 bölgelerinden → karne ders geneli turları ister.
  dersTurlariGerekir: true,
  karne(s, g) {
    const sabit = bolgeSabitleri(s);
    const zs = (t: SeferTurOzeti) => (Array.isArray(t.sonuc?.bolgeKayitlari) ? (t.sonuc!.bolgeKayitlari as Bolge[]) : []);
    // KARAR 39: ana cümle oyuncunun BÜTÜN P04 bölgelerinden; eşik 3 sınanmış bölge (pilot `hazir`).
    const ders = bolgeSeferKarnesi(sabit, g.dersTurlari.flatMap(zs));
    const tur = bolgeTurKarnesi(g.turlar.flatMap(zs));
    // 4c S-P04-SURE: süre tavanıyla kapanan sefer — sunucunun sebep satırı (KARAR 61; seri yok). P04 karnesinde rozet yok;
    // istemci «süresi doldu»yu sefer durumundan okur.
    const sure = g.durum === 'SURESI_DOLDU' ? bolgeSureSabitleri(s) : null;
    return {
      tur: sure ? { ...tur, sureSatiri: { anahtar: 'train:p04.sure.kapandi', degerler: { p1: sayi(tur.cizilen), p2: sayi(GUN_SAY(sure.IDLE_CLOSE_MS)) } } } : tur,
      // Blok 533: dalın şablon satırları (p04.json anahtarları); 3 sınanmış bölgeden önce null (pilot `hazir`).
      ders: { ...ders, cumle: ders.hazir ? bolgeCumleSatirlari(ders.cumleler) : null },
      puan: null,
    };
  },
};

// ─── P06 (zamana-yayma) ─────────────────────────────────────────────────────

/** S1 (P06-PLAN §4): koşu grafiğinin yol aralığı plan aralığından — 1m → 1m · 1h → 5m · 4h → 15m · 1d → 1h. */
export const KOSU_GRAFIGI_ARALIGI: Readonly<Record<string, (typeof KOSU_GRAFIGI_ARALIKLARI)[number]>> = { '1m': '1m', '1h': '5m', '4h': '15m', '1d': '1h' };

const parcaAni = (f: ParcaDolumu) => ({ zamanMs: f.t, fiyat: f.p, usd: f.usd, adet: f.q });

/**
 * S-P06 · KARAR 146: pilot kare 3 tablosu = `zamanaYaymaAnlik` (istemci hesaplamaz). Canlı fiyat yalnız
 * açık turda ve aynı sembolde; yoksa fiyat isteyen sayılar null. Fiyat istemeyenler (ort · adet · nakit ·
 * ücret · en kötü · dip/tepe) aynı tablodan, son dolumun fiyatıyla okunur — o fiyat yola zaten işlenmiştir
 * (`parcaAl` ardından `isaretle`), durum değişmez.
 */
export function zamanaYaymaGorunurDurum(d: ZamanaYaymaDurumu, canli?: CanliFiyat | null, acik = false, kapandiMs: number | null = null): ZamanaYaymaGorunurDurum {
  const c = acik && canli && canli.sembol === d.sym && canli.fiyat > 0 ? canli : null;
  const a = zamanaYaymaAnlik(d, c ? c.fiyat : d.B.fills[d.B.fills.length - 1]!.p);
  const grafik = KOSU_GRAFIGI_ARALIGI[d.iv];
  if (!grafik) throw new RangeError(`train: koşu grafiği aralığı yok: ${d.iv}`);
  const satir = (p: (typeof a.planlar)['now']) => ({ ...p, deger: c ? p.deger : null, net: c ? p.net : null });
  return ZamanaYaymaGorunurDurumSemasi.parse({
    plan: { sembol: d.sym, tutar: d.amount, parca: d.n, aralik: d.iv, secim: d.pick },
    parca: a.parca, toplamParca: a.toplamParca, baslangicMs: d.startAt, planBitisMs: a.planBitisMs, siradakiParcaMs: a.siradakiParcaMs,
    turBitisMs: acik ? null : kapandiMs,
    dip: c ? Math.min(d.low, c.fiyat) : d.low,
    tepe: c ? Math.max(d.high, c.fiyat) : d.high,
    planlar: { now: satir(a.planlar.now), spread: satir(a.planlar.spread) },
    dolumlar: { now: [parcaAni(d.A.fill)], spread: d.B.fills.map(parcaAni) },
    fark: c ? a.fark : null,
    grafik: { aralik: grafik, baslangicMs: d.startAt },
    canli: c ? { fiyat: c.fiyat, zamanMs: c.zamanMs } : null,
  });
}

/**
 * S-P06 · KARAR 61 (sk_train_guard T1): pilot kare 2 kurulum özeti sunucudan — istemci para/ücret hesaplamaz.
 * Seçim kalıbın `dogrula`sıyla ders sabitlerine karşı (TUTARLAR · PARCALAR · ARALIKLAR · SEMBOLLER); verilmeyen
 * alan `CFG_*`. Tutar/ücret kalıbın dolum kuralıyla (`yeniSefer` + `parcaAl`, aynı işlem sırası): fiyattan bağımsız.
 */
export async function zamanaYaymaOnizlemesi(b: OnizlemeBaglami): Promise<ZamanaYaymaOnizlemeDto> {
  const q = ZamanaYaymaOnizlemeSorgusuSemasi.safeParse(b.sorgu);
  if (!q.success) throw gecersiz('query: sembol, tutar, parca, aralik only', { alanlar: q.error.issues.map((i) => i.path.join('.')) });
  const s = b.sabitler;
  const varsayilan = { sembol: metin(s, 'CFG_SYM'), tutar: tamsayi(s, 'CFG_AMOUNT'), parca: tamsayi(s, 'CFG_N'), aralik: metin(s, 'CFG_IV') };
  const plan = { ...varsayilan, ...q.data };
  zamanaYaymaKalibi.dogrula(s, { ...plan, secim: 'spread' }); // seçenek dışı → 400 INVALID_DECISION (hatalar: alan adları)
  const fee = sayiSabiti(s, 'FEE');
  // Pilot `parcaAl`: son parça kalanı alır; ücret her dolumda tutar × FEE, aynı birikim sırası.
  const slice = plan.tutar / plan.parca;
  let spent = 0;
  // S-P06 d1 (N6): ücret sente yuvarlı, dolum başına (defterin `dolumUcretiP1x` kuralı) — kayan nokta artığı yok.
  const ucretP1x = (usd: number) => Math.round(usd * fee * 100);
  let spreadUcretP1x = 0;
  for (let k = 0; k < plan.parca; k += 1) {
    const usd = k === plan.parca - 1 ? plan.tutar - spent : slice;
    spent += usd;
    spreadUcretP1x += ucretP1x(usd);
  }
  const liste = (ad: string) => metin(s, ad).split(',').map((x) => x.trim());
  const semboller = liste('SEMBOLLER');
  const canli = await Promise.all(semboller.map((x) => b.canli(x)));
  const aralikMs = ARALIK_MS[plan.aralik]!;
  return ZamanaYaymaOnizlemeDtoSemasi.parse({
    kalip: 'zamana-yayma', plan, varsayilan,
    secenekler: { semboller, tutarlar: liste('TUTARLAR').map(Number), parcalar: liste('PARCALAR').map(Number), araliklar: liste('ARALIKLAR') },
    hepsiSimdiUsd: plan.tutar, parcaUsd: slice, ucret: { now: ucretP1x(plan.tutar) / 100, spread: spreadUcretP1x / 100 }, ucretOrani: fee,
    aralikMs, bitisMs: b.simdiMs + plan.parca * aralikMs,
    canli: Object.fromEntries(semboller.map((x, i) => {
      const c = canli[i];
      return [x, c && c.sembol === x && c.fiyat > 0 ? { fiyat: c.fiyat, zamanMs: c.zamanMs } : null];
    })),
  });
}

/**
 * S-P06 · P06-PLAN §4 S4: her parça dolumu zile TEK kalıcı kayıt (push yok, toast yok — «Leave the app: the server
 * buys every slice» izini oyuncu görür). Olay `parca:<k>` (tur içinde tekil), an = dolum anı, cümle `train:` kataloğu.
 * START'taki 1. parça oyuncunun kendi dokunuşudur: tur açılışı olay kancasını çağırmaz, zil 2. parçadan başlar
 * (DB testi ölçer). Önceki durum verilmezse 0 dolum sayılır.
 */
export function zamanaYaymaOlayZilleri(onceki: unknown, sonraki: unknown): KalipZilOlayi[] {
  const s = sonraki as ZamanaYaymaDurumu | null;
  if (!s?.B) return [];
  const once = (onceki as ZamanaYaymaDurumu | null)?.B?.fills.length ?? 0;
  return s.B.fills.slice(once).map((f, i) => {
    const k = once + i + 1;
    return {
      olay: `parca:${k}`,
      anMs: f.t,
      cumle: { anahtar: 'train:zamanaYayma.olay.parca', degerler: { p1: sayi(k), p2: sayi(s.n), p3: { tur: 'fiyat', deger: f.p, ondalik: 2 } } },
      veri: { parca: String(k), toplamParca: String(s.n) },
    };
  });
}

// ─── P14 (zamana-yayma `p14` kipi; S-P14-2b) ────────────────────────────────

/**
 * S-P14-2b · pilot kare 3 (KARAR 146: sayılar sunucudan). Canlı fiyat yalnız açık turda ve aynı sembolde; yoksa değer/net,
 * fark ve gösterge null (iskelet aynı). Gösterge turun kapanmış günleriyle (açılışta okunan + kampanyada kapanan; KARAR A).
 */
export function p14GorunurDurum(sabitler: DersSabitleri, d: P14Durumu, canli?: CanliFiyat | null, acik = false, kapandiMs: number | null = null): P14GorunurDurum {
  const c = acik && canli && canli.sembol === d.sym && canli.fiyat > 0 ? canli : null;
  const grafik = KOSU_GRAFIGI_ARALIGI[d.iv];
  if (!grafik) throw new RangeError(`train: koşu grafiği aralığı yok: ${d.iv}`);
  const flat = p14PlanAnlik(d, 'flat', c ? c.fiyat : null);
  const paced = p14PlanAnlik(d, 'paced', c ? c.fiyat : null);
  const siradakiAdimMs = d.k < d.n ? d.startAt + d.k * d.ivMs : null;
  return P14GorunurDurumSemasi.parse({
    kip: 'p14',
    plan: { sembol: d.sym, tutar: d.amount, adim: d.n, aralik: d.iv, baslangic: d.start, secim: d.pick },
    adim: d.k, toplamAdim: d.n, baslangicMs: d.startAt, planBitisMs: d.endAt, turBitisMs: acik ? null : kapandiMs,
    siradakiAdimMs,
    dip: c ? Math.min(d.low, c.fiyat) : d.low,
    tepe: c ? Math.max(d.high, c.fiyat) : d.high,
    planlar: { flat, paced },
    adimlar: d.adimlar.map((a) => ({
      k: a.k, planMs: a.planMs, zamanMs: a.t, fiyat: a.p, kaynak: a.kaynak, puan: a.puan, gun: a.gun, pay: a.pay,
      aP1x: Math.round(a.aUsd * 100), bP1x: Math.round(a.bUsd * 100), not: a.not, kayit: p14KayittanMi(a.kaynak),
    })),
    nakitTukendiAdim: d.B.dry,
    defterSayaci: { adim: d.adimlar.length, void: d.adimlar.filter((a) => a.not === 'void').length },
    cevrimdisiSatirMs: acik ? (siradakiAdimMs ?? d.endAt) + P14_CEVRIMDISI_GECIKMESI_MS : null,
    fark: c ? paced.net! - flat.net! : null,
    gosterge: c ? p14Gostergesi(d.gunler, c, c.zamanMs, p14Sabitleri(sabitler)) : null,
    grafik: { aralik: grafik, baslangicMs: d.startAt },
    canli: c ? { fiyat: c.fiyat, zamanMs: c.zamanMs } : null,
  });
}

/**
 * S-P14-2b · P14-PLAN d1 K8 · §4 S10: her adım zile TEK kalıcı kayıt (push yok). P06'nın «Slice … bought at …» sözü
 * hızlının almadığı adımda yanlış olurdu → P14 kendi anahtarları: iki plan aldı · yalnız düz aldı · VOID (kayıt yok).
 * Adım 1 oyuncunun START dokunuşu (tur açılışı kancayı çağırmaz); olay `adim:<k>` tur içinde tekil.
 */
export function p14OlayZilleri(onceki: unknown, sonraki: unknown): KalipZilOlayi[] {
  const s = sonraki as P14Durumu | null;
  if (!s?.adimlar) return [];
  const once = (onceki as P14Durumu | null)?.adimlar?.length ?? 0;
  return s.adimlar.slice(once).map((a) => {
    const k = a.k + 1;
    const anahtar = a.not === 'void' ? 'train:p14.olay.adim.void' : a.bUsd > 0 ? 'train:p14.olay.adim.iki' : 'train:p14.olay.adim.duz';
    const degerler: Record<string, CumleDegeri> = { p1: sayi(k), p2: sayi(s.n) };
    if (a.p !== null) degerler.p3 = { tur: 'fiyat', deger: a.p, ondalik: 2 };
    return { olay: `adim:${k}`, anMs: a.t ?? a.planMs, cumle: { anahtar, degerler }, veri: { adim: String(k), toplamAdim: String(s.n) } };
  });
}

/** S-P14-2b · karne (pilot kare 4–5): plan sütunları sonuçtan, başlık farkı defterden, cümle pilotun dallarıyla; `puan` yok. */
export function p14Karnesi(sonuc: Record<string, unknown>): P14Karnesi {
  const r = P14SonucSemasi.parse(sonuc) as unknown as P14Sonucu;
  return sozlesmeyle(P14KarnesiSemasi, {
    plan: sonuc, netP1x: r.netP1x, defterFarki: p14DefterFarki(r), ucuzAdim: r.ucuzAdim, voidAdim: r.voidAdim,
    cumle: p14Cumleleri(r), not: p14KarneNotu(r), puan: null,
  }) as P14Karnesi;
}

const zamanaYaymaEki: KalipEki = {
  // P14-PLAN §6 E4 (a): kip sabitlerden çözülmezse (P06 + P14 karışımı ya da hiçbiri) RangeError → `hazirlik` loglar,
  // ders listede olmaz (404); önizleme/tur ucunda 500 yolu yok. Kip çözülürse tanım iki kipte aynı (sefer = tek tur).
  seferTanimi: (s) => (zamanaYaymaKipi(s), { baslangicP1x: 0, hedefTur: 1, aralik: '-' }),
  // P06 kapanış Z1: kart süresi varsayılan plandan (pilot kare 1 «7 DAYS · 1 SLICE A DAY» = CFG_N × CFG_IV).
  // E4 (b): kart kancası atmaz — sabit okunamazsa null (Home kartı açık seferden kurulurken liste/ana sayfa 500 olmaz).
  kartYayma(s) {
    try {
      // S-P14-2c (K7): P14 kipinde P06'nın «SLICE / PARÇA» sözü yok (`kartAdim`); kip çözülmezse de null (E4 b).
      return p14KipiMi(s) ? null : { parca: tamsayi(s, 'CFG_N'), aralik: metin(s, 'CFG_IV') };
    } catch {
      return null;
    }
  },
  kartAdim(s) {
    try {
      if (!p14KipiMi(s)) return null;
      // Onay 229 notu: kart yalnız kipin aralıklarından (1m · 1h · 1d; `p14Sabitleri` 4h'yi reddeder) — CFG_IV listede değilse null.
      const iv = metin(s, 'CFG_IV');
      return p14Sabitleri(s).araliklar.includes(iv) ? { sayi: tamsayi(s, 'CFG_N'), aralik: iv } : null;
    } catch {
      return null;
    }
  },
  // TS-1b: bırakma canlı fiyat istemez (409 değil); başlatma ister.
  kararCanliFiyatGerekir: (k) => (k as { eylem?: unknown } | null)?.eylem !== 'birak',
  // S-P14-2a: P14 kipi kendi dosyasından (`zamana-yayma-p14.ts`); P06 dalları aynen.
  siradakiOlayMs: (s, dv) => (p14KipiMi(s) ? p14SiradakiOlayMs(dv as P14Durumu) : zamanaYaymaSiradakiOlayMs(dv as ZamanaYaymaDurumu)),
  // S-P14-2b: P14 görünür durum, zil ve karne kendi şemalarıyla; P06 dalları aynen.
  gorunurDurum: (s, tur, canli) =>
    p14KipiMi(s)
      ? p14GorunurDurum(s, tur.durumVerisi as P14Durumu, canli, tur.durum === 'ACIK', tur.kapandiMs ?? null)
      : zamanaYaymaGorunurDurum(tur.durumVerisi as ZamanaYaymaDurumu, canli, tur.durum === 'ACIK', tur.kapandiMs ?? null),
  canliGorunur: true,
  onizleme: (b) => (p14KipiMi(b.sabitler) ? p14Onizlemesi(b) : zamanaYaymaOnizlemesi(b)),
  olayZilleri: (s, onceki, sonraki) => (p14KipiMi(s) ? p14OlayZilleri(onceki, sonraki) : zamanaYaymaOlayZilleri(onceki, sonraki)),
  // S-P14-2a: P14 iç kararı kapanmış günleri taşır (sunucunun ölçümü) — istemciye yalnız oyuncunun seçimi. P06 kararında alan yok.
  kararGorunur: (k) => Object.fromEntries(Object.entries(k).filter(([a]) => a !== 'gunler')),
  // S-P14-2a (KARAR A): P14 turu açılırken kapanmış 1d kapanışlar okunur (istemci veremez); P06 gövdesi aynen geçer.
  async istemciTurAc(b) {
    if (p14KipiMi(b.sabitler)) return p14IstemciTurAc(b);
    return { eylem: 'ac', karar: b.karar };
  },
  karne(s, g) {
    const plan = g.turlar.find(kapandi);
    if (!plan) return null;
    if (p14KipiMi(s)) return p14Karnesi(plan.sonuc as Record<string, unknown>);
    // S-P06 · KARAR 10: cümle plan bitince (pilot kare 5), iki planın gerçek dolumlarından; not = kare 4 sabit satırı.
    // S-P06 d1: başlık farkı + önde olan defterden (`defterFarki`, NET satırlarıyla aynı cent); `plan.fark/onde` pilot kaydı.
    const sonuc = plan.sonuc as unknown as ZamanaYaymaSonucu;
    return { plan: plan.sonuc, netP1x: plan.netP1x, defterFarki: zamanaYaymaDefterFarki(sonuc), cumle: zamanaYaymaCumleleri(sonuc), not: zamanaYaymaKarneNotu(), puan: null };
  },
};

// ─── P07 (likidite) ─────────────────────────────────────────────────────────

/**
 * S-P07 · pilot kare 2 merdiveninin ölçeği (P07:324-330 `LX0=-3, LX1=1, YMAX=20000`; eksen etiketleri `.01 · .1 · 1%`):
 * log x 0,001 %–10 %, doğrusal y 0–20.000 $. Ders sabiti değil, çizimin parçası (pilot birebir).
 */
export const LIKIDITE_MERDIVEN_OLCEGI = { xMinYuzde: 0.001, xMaxYuzde: 10, yMaxUsd: 20000, etiketler: [0.01, 0.1, 1] } as const;

const merdivenX = (d: number) => {
  const { xMinYuzde: a, xMaxYuzde: b } = LIKIDITE_MERDIVEN_OLCEGI;
  return Math.min(1, (Math.log10(Math.max(d, a)) - Math.log10(a)) / (Math.log10(b) - Math.log10(a)));
};
const merdivenY = (usd: number) => Math.min(usd, LIKIDITE_MERDIVEN_OLCEGI.yMaxUsd) / LIKIDITE_MERDIVEN_OLCEGI.yMaxUsd;

/**
 * Pilot `mini()` (P07:327-339) merdiveni: orta fiyatın altındaki alışlar üstten; mesafe > ölçek ucu → dur (uç dahil);
 * her kademede çizgi önce yatay (önceki kümülatif) sonra dikey (bu kademe dahil); kümülatif y tavanını geçince dur.
 */
export function likiditeMerdiveni(b: DefterGirdisi): { kademeler: { mesafeYuzde: number; kumulatifUsd: number }[]; cizgi: { x: number; y: number }[] } {
  const mid = (b.bids[0]![0] + b.asks[0]![0]) / 2;
  const kademeler: { mesafeYuzde: number; kumulatifUsd: number }[] = [];
  const cizgi = [{ x: 0, y: 0 }];
  let cum = 0;
  for (const [p, q] of b.bids) {
    const d = (1 - p / mid) * 100;
    if (d > LIKIDITE_MERDIVEN_OLCEGI.xMaxYuzde) break;
    const x = merdivenX(d);
    cizgi.push({ x, y: merdivenY(cum) });
    cum += p * q;
    cizgi.push({ x, y: merdivenY(cum) });
    kademeler.push({ mesafeYuzde: d, kumulatifUsd: cum });
    if (cum > LIKIDITE_MERDIVEN_OLCEGI.yMaxUsd) break;
  }
  return { kademeler, cizgi };
}

/** S-P07 (a): tur görünür durumu — gösterim sırası; tahminler gösterim sırasıyla (anahtar sırası grup sırasını sızdırmaz). */
export function likiditeGorunurDurum(s: DersSabitleri, dv: LikiditeDurumu): LikiditeGorunurDurum {
  const ls = likiditeSabitleri(s);
  const t = dv.tahminler;
  return LikiditeGorunurDurumSemasi.parse({
    asama: dv.asama,
    sira: dv.sira,
    tahminler: t ? Object.fromEntries(dv.sira.map((sym) => [sym, t[sym]])) : null,
    kilitMs: dv.kilitMs ?? null,
    dolumEnErkenMs: dv.kilitMs === undefined ? null : dv.kilitMs + ls.kilitMs,
    merdiven: ls.merdiven,
  });
}

/**
 * S-P07 (b) · §4 S1: tahmin önizlemesi (sorgusuz; yalnız tahmin aşamasındaki açık turda). Pariteler gösterim
 * sırasında; defter depth-SECIM_LIMIT, YENILEME_TUR_MS'den eski defter kullanılmaz; 24 saat özeti HACIM_YENILEME_MS
 * önbellekli. Alınamayan defter/özet null (+ neden); uydurma ya da eski sayı yok.
 */
export async function likiditeOnizlemesi(b: OnizlemeBaglami): Promise<LikiditeOnizlemeDto> {
  if (Object.keys(b.sorgu).length) throw gecersiz('query: none', { alanlar: Object.keys(b.sorgu) });
  if (!b.acikTur || !b.derinlik || !b.hacim24) throw new RangeError('train: likidite önizlemesi defter bağlamı ister');
  const tur = await b.acikTur();
  const dv = tur?.durumVerisi as LikiditeDurumu | undefined;
  if (!tur || tur.durum !== 'BEKLIYOR' || dv?.asama !== 'tahmin') throw new TrainHatasi('WINDOW_CLOSED', 'No round is waiting for guesses');
  const ls = likiditeSabitleri(b.sabitler);
  const yenilemeMs = tamsayi(b.sabitler, 'YENILEME_TUR_MS');
  const hacimMs = tamsayi(b.sabitler, 'HACIM_YENILEME_MS');
  const { derinlik, hacim24 } = b;
  const pariteler = await Promise.all(
    dv.sira.map(async (sembol) => {
      const [r, h] = await Promise.all([derinlik(sembol, ls.secimLimit, { enErkenMs: b.simdiMs - yenilemeMs }), hacim24(sembol, hacimMs)]);
      const hacim = h.durum === 'VAR' ? { hacimUsd: h.hacim.hacimUsd, degisimYuzde: h.hacim.degisimYuzde, alindiMs: h.hacim.alindiMs } : null;
      if (r.durum !== 'VAR') return { sembol, defter: null, defterYok: r.durum, hacim };
      const d = r.defter;
      if (!d.bids.length || !d.asks.length) return { sembol, defter: null, defterYok: 'BOS' as const, hacim };
      // S-P07 d1 · N2: dolumla aynı biçim kapısı (çapraz defter / sıfır adet → merdiven tanımsız; 500 değil, null + neden).
      if (defterBiciminiDenetle(d)) return { sembol, defter: null, defterYok: 'BOZUK' as const, hacim };
      const alis = d.bids[0]![0];
      const satis = d.asks[0]![0];
      return {
        sembol,
        defter: {
          orta: (alis + satis) / 2, enIyiAlis: alis, enIyiSatis: satis, makasYuzde: (satis / alis - 1) * 100,
          alisKademe: d.bids.length, satisKademe: d.asks.length, ...likiditeMerdiveni(d), alindiMs: d.alindiMs,
        },
        defterYok: null,
        hacim,
      };
    }),
  );
  const O = LIKIDITE_MERDIVEN_OLCEGI;
  return LikiditeOnizlemeDtoSemasi.parse({
    kalip: 'likidite',
    tutar: ls.tutar,
    yenilemeMs,
    olcek: {
      xMinYuzde: O.xMinYuzde, xMaxYuzde: O.xMaxYuzde, yMaxUsd: O.yMaxUsd, tutarY: merdivenY(ls.tutar),
      etiketler: O.etiketler.map((yuzde) => ({ yuzde, x: merdivenX(yuzde) })),
      basamaklar: ls.merdiven.map((yuzde) => ({ yuzde, x: merdivenX(yuzde) })),
    },
    pariteler,
  });
}

/**
 * S-P07 · §4 S7: dolum zili — kilitli tahminler gerçek defterle doldu (oyuncu ekranda olmasa da kayıt; push yok,
 * aksiyon değil). Yalnız `dolum-bekliyor → bitti` ve puanlı (KAPANDI) geçişte; VOID'de zil yok.
 */
export function likiditeOlayZilleri(onceki: unknown, sonraki: unknown): KalipZilOlayi[] {
  const o = onceki as LikiditeDurumu | null;
  const s = sonraki as LikiditeDurumu | null;
  const d = s?.asama === 'bitti' ? s.dolum : undefined;
  if (o?.asama !== 'dolum-bekliyor' || !d) return [];
  return [
    {
      olay: 'dolum',
      anMs: d.ms,
      cumle: { anahtar: 'train:likidite.olay.dolum', degerler: { p1: sayi(d.puan), p2: sayi(d.puanTavani) } },
      veri: { puan: String(d.puan), puanTavani: String(d.puanTavani) },
    },
  ];
}

/** S-P07 (c): karnenin cümlesi = son kapanan turun cümlesi; bir tur sürerken (terminal değil) null. */
export function likiditeKarneCumlesi(s: DersSabitleri, turlar: readonly SeferTurOzeti[]): CumleSatiri[] | null {
  if (turlar.some((t) => !TERMINAL_TUR_DURUMLARI.has(t.durum))) return null;
  const son = [...turlar].reverse().find(kapandi);
  if (!son) return null;
  return likiditeCumleleri(son.sonuc as unknown as LikiditeTurSonucu, likiditeSabitleri(s).kaymaTaban);
}

/** P07 kapanış K1: bir likidite turunun kart süresi (pilot P07:67 «ONE ROUND ~1 MIN» / «BİR TUR ~1 DK»; ders sabiti değil). */
export const LIKIDITE_KART_TUR_DK = 1;

const likiditeEki: KalipEki = {
  seferTanimi(s) {
    const a = likiditeSeferAyari(s);
    return { baslangicP1x: a.baslangicP1x, hedefTur: a.hedefTur, aralik: '-' };
  },
  async istemciTurAc(b) {
    ayristir(OyuncuTurGovdesiSemasi, b.karar, 'round body');
    // Turu sunucu kurar (pariteler gerçek defterden); oyuncu kararı kilitte (`kararVer`).
    return { eylem: 'ac', karar: await likiditeAcisKarari(b.sabitler, b), oyuncuKarari: false };
  },
  istemciKarari: (k) => likiditeKilitKarari(k),
  async kararSonrasi(b) {
    const dv = b.durumVerisi as LikiditeDurumu;
    if (dv.asama !== 'dolum-bekliyor') return;
    const d = await likiditeDolumKarari(b.sabitler, dv, b);
    if ('voidNeden' in d) await b.voidEt(d.voidNeden, {});
    else await b.sunucuKarari(d.karar);
  },
  kopusVoidEdilirMi(s, tur, simdi) {
    const dv = tur.durumVerisi as LikiditeDurumu;
    return dv.asama === 'dolum-bekliyor' && dv.kilitMs !== undefined && simdi > dv.kilitMs + likiditeSabitleri(s).kilitMs + LIKIDITE_ASKI_PAYI_MS;
  },
  gorunurDurum: (s, tur) => likiditeGorunurDurum(s, tur.durumVerisi as LikiditeDurumu),
  kartTurSuresi: () => ({ yaklasikDk: LIKIDITE_KART_TUR_DK }),
  // S-P07 d1: seçim kanıtı (`secim`) adayları GRUP sırasıyla taşır → istemciye yalnız gösterim sırası (`sira`).
  kararGorunur: (k) => ({ sira: k.sira }),
  onizleme: likiditeOnizlemesi,
  olayZilleri: (_s, onceki, sonraki) => likiditeOlayZilleri(onceki, sonraki),
  karne(s, g) {
    const t = g.turlar.filter(kapandi);
    if (!t.length) return null;
    const puan = t.reduce((a, x) => a + Number(x.sonuc!.puan), 0);
    const tavan = t.reduce((a, x) => a + Number(x.sonuc!.puanTavani), 0);
    // Pilotun kendi puanı (PUAN_TAVAN · EP3NEJB4); karne puanı = toplam ÷ tavan × 100.
    return {
      tur: t.length, puanToplam: puan, puanTavani: tavan, netP1x: t.reduce((a, x) => a + x.netP1x!, 0), puan: tavan > 0 ? (100 * puan) / tavan : null,
      cumle: likiditeKarneCumlesi(s, g.turlar),
    };
  },
};

// ─── P08 (tasfiye) ──────────────────────────────────────────────────────────

/** S-P08 · §4 S4: kaldıraç kaydırıcısı sürüklenirken önizleme en çok saniyede 4 (önizleme sınırı bunu taşır). */
export const TASFIYE_ONIZLEME_SANIYEDE = 4;
/** Pilot ilk yön (P08:193 `S.side:'long'`; ders sabiti değil). */
export const TASFIYE_VARSAYILAN_YON = 'long' as const;

/**
 * S-P08 (a): açık pozisyonun görünür durumu. Sabit alanlar durumdan; canlı alanlar sunucunun perp son işlem + mark
 * fiyatından (KARAR 40) — mesafe/bant/uyarı/ara hâl MARK'tan (tetiği ölçen sayı), «şimdi kapatsan» SON İŞLEM'den
 * (oyuncunun kapanış dolumu); ücret ve net kapanışla aynı cent kuralı (`dolumUcretiP1x`, `isaretliP1x`). Canlı yoksa null.
 */
export function tasfiyeGorunurDurum(s: DersSabitleri, d: P08Durum, canli?: CanliFiyat | null): TasfiyeGorunurDurum {
  const c = canli && canli.fiyat > 0 && canli.mark && canli.mark.fiyat > 0 ? { islem: canli.fiyat, mark: canli.mark.fiyat } : null;
  const uyariAtr = sayiSabiti(s, 'UYARI_ATR');
  const veriAtr = sayiSabiti(s, 'MINT_ATR');
  const m = c ? mesafe(d.yon, c.mark, d.tasfiye, d.atr) : null;
  const cikisUcretiP1x = c ? dolumUcretiP1x(c.islem, d.adet, sayiSabiti(s, 'FEE')) : null;
  return TasfiyeGorunurDurumSemasi.parse({
    yon: d.yon, giris: d.giris, adet: d.adet, buyuklukP1x: dolardanP1x(d.buyukluk),
    tasfiyeFiyati: d.tasfiye, kaldirac: d.kaldirac, teminatP1x: dolardanP1x(d.teminat), markAcilis: d.markAcilis,
    uyarildi: d.uyarildi, enYakinAtr: d.enYakinAtr, ogrenildi: ogrenildiMi(d),
    funding: { netP1x: d.fundingNetP1x, teminattanP1x: d.fundingTeminattanP1x, satirlar: d.fundingSatirlari, sonrakiMs: d.sonrakiFundingMs },
    atr: { deger: d.atr, kesik: d.atrKesik },
    olcekAtr: sayiSabiti(s, 'SCALE'),
    esikAtr: { uyari: uyariAtr, veri: veriAtr },
    markFiyat: c ? c.mark : null,
    sonIslem: c ? c.islem : null,
    mesafe: m ? { yuzde: m.pct, atr: m.atr } : null,
    bant: m?.atr == null ? null : m.atr < uyariAtr ? 'zarar' : m.atr < veriAtr ? 'amber' : 'veri',
    uyari: m?.atr == null ? null : m.atr < uyariAtr,
    kzNetP1x: c ? isaretliP1x(brutKz(d.yon, d.giris, d.adet, c.islem)) - d.acilisUcretiP1x - cikisUcretiP1x! + d.fundingNetP1x : null,
    ucretP1x: c ? d.acilisUcretiP1x + cikisUcretiP1x! : null,
    tasfiyeBekliyor: c ? cizgiyeDegdi(d.yon, d.tasfiye, c.mark) : null,
  });
}

/**
 * S-P08 (b): önizleme. Açık pozisyon yokken AÇILIŞ dalı (`?yon&kaldirac&teminat`; verilmeyen ders varsayılanı), varken
 * KALDIRAÇ dalı (`?kaldirac`; kalıbın `kaldiracDegisimiHesapla`sı — kararla aynı fonksiyon). Perp canlı (son işlem +
 * mark) ve ATR (kapanmış MARK saatlik mumları, açılış bağlamıyla aynı) yoksa ilgili alanlar null; uydurma yok.
 */
export async function tasfiyeOnizlemesi(b: OnizlemeBaglami): Promise<TasfiyeOnizlemeDto> {
  const q = TasfiyeOnizlemeSorgusuSemasi.safeParse(b.sorgu);
  if (!q.success) throw gecersiz('query: yon, kaldirac, teminat only', { alanlar: q.error.issues.map((i) => i.path.join('.')) });
  if (!b.acikTur || !b.perpCanli || b.bakiyeP1x === undefined) throw new RangeError('train: tasfiye önizlemesi perp + tur bağlamı ister');
  const s = b.sabitler;
  const sym = metin(s, 'SYM');
  const [tur, c] = await Promise.all([b.acikTur(), b.perpCanli(sym)]);
  const canli = c && c.fiyat > 0 && c.mark && c.mark.fiyat > 0 ? { sonIslem: c.fiyat, mark: c.mark.fiyat } : null;
  if (tur) {
    if (q.data.yon !== undefined || q.data.teminat !== undefined || q.data.kaldirac === undefined) {
      throw gecersiz('query: kaldirac only while a position is open', { alanlar: Object.keys(q.data) });
    }
    const d = tur.durumVerisi as P08Durum;
    const h = kaldiracDegisimiHesapla(s, d, q.data.kaldirac, canli ? canli.mark : null);
    return TasfiyeOnizlemeDtoSemasi.parse({
      kalip: 'tasfiye', dal: 'kaldirac',
      mevcut: { kaldirac: d.kaldirac, teminatP1x: dolardanP1x(d.teminat), tasfiyeFiyati: d.tasfiye },
      istenen: q.data.kaldirac, kaldirac: h.kaldirac, kisildi: h.kisildi, teminatP1x: dolardanP1x(h.teminat), ekTeminatP1x: isaretliP1x(h.ekTeminat),
      tasfiyeFiyati: h.tasfiye, canli, mesafe: h.mesafe ? { yuzde: h.mesafe.pct, atr: h.mesafe.atr } : null, red: h.red,
    });
  }
  const varsayilan = { yon: TASFIYE_VARSAYILAN_YON, kaldirac: tamsayi(s, 'KALDIRAC_VARSAYILAN'), teminat: sayiSabiti(s, 'TEMINAT_VARSAYILAN') };
  const secim = { ...varsayilan, ...q.data };
  tasfiyeKalibi.dogrula(s, { ...secim, baglam: { bakiyeP1x: 0, atrMumlari: [], saatMumu: null } }); // aralık · teminat seçeneği → 400
  const mumlar = await b.kapanmisMumlar(sym, metin(s, 'ATR_ARALIK'), tamsayi(s, 'ATR_LIMIT') - 1);
  let atr: number | null = null;
  try {
    atr = mumlar ? wilderAtr(mumlar, tamsayi(s, 'ATR_N')) : null;
  } catch {
    atr = null;
  }
  const N = secim.teminat * secim.kaldirac;
  const E = canli?.sonIslem ?? null;
  const adet = E === null ? null : N / E;
  const tasfiye = E === null ? null : tasfiyeFiyati(secim.yon, E, secim.kaldirac, sayiSabiti(s, 'MMR'));
  const ucret = E === null ? null : dolumUcretiP1x(E, adet!, sayiSabiti(s, 'FEE'));
  const m = canli && tasfiye !== null ? mesafe(secim.yon, canli.mark, tasfiye, atr) : null;
  return TasfiyeOnizlemeDtoSemasi.parse({
    kalip: 'tasfiye', dal: 'acilis', secim, varsayilan,
    secenekler: { kaldiracMin: tamsayi(s, 'KALDIRAC_MIN'), kaldiracMax: tamsayi(s, 'KALDIRAC_MAX'), kaldiracAdim: tamsayi(s, 'KALDIRAC_ADIM'), teminatlar: teminatSecenekleri(s) },
    bakiyeP1x: b.bakiyeP1x, buyuklukP1x: dolardanP1x(N), canli, atr,
    giris: E, adet, tasfiyeFiyati: tasfiye, acilisUcretiP1x: ucret,
    mesafe: m ? { yuzde: m.pct, atr: m.atr } : null,
    bakiyeYeter: ucret === null ? null : b.bakiyeP1x >= dolardanP1x(secim.teminat) + ucret,
    red: canli && tasfiye !== null ? cizgiyeDegdi(secim.yon, tasfiye, canli.mark) : null,
  });
}

/** S-P08 · §4 S6: funding anı işlendi → zil kaydı (aksiyon değil, push yok); oyuncunun etkisi işaretli (+ aldı, − ödedi). */
export function tasfiyeOlayZilleri(onceki: unknown, sonraki: unknown): KalipZilOlayi[] {
  const o = onceki as P08Durum | null;
  const s = sonraki as P08Durum | null;
  if (!o?.fundingSatirlari || !s?.fundingSatirlari) return [];
  return s.fundingSatirlari.slice(o.fundingSatirlari.length).map((f) => ({
    olay: `funding:${f.anMs}`,
    anMs: f.anMs,
    cumle: { anahtar: 'train:tasfiye.olay.funding', degerler: { p1: para(f.tutarP1x) } },
    veri: { anMs: String(f.anMs), tutarP1x: String(f.tutarP1x) },
  }));
}

/**
 * S-P08 (c): sefer karnesi — kapanan pozisyonlar (VOID sayılmaz), Σ net, bakiye, sefer sonu, öğrenildi (canlı açılış ∧
 * kaldıraç değişti), erken (uyarıdan sonra davrandı), son pozisyonun sonucu; cümle son kapanıştan, pozisyon açıkken null.
 */
export function tasfiyeKarnesi(g: Pick<KarneGirdisi, 'baslangicP1x' | 'turlar'>): Record<string, unknown> | null {
  const kapanan = g.turlar.filter(kapandi);
  if (!kapanan.length) return null;
  const sonuclar = kapanan.map((t) => t.sonuc as Record<string, unknown>);
  const son = sonuclar[sonuclar.length - 1]!;
  const netP1x = kapanan.reduce((a, t) => a + t.netP1x!, 0);
  const acik = g.turlar.some((t) => !TERMINAL_TUR_DURUMLARI.has(t.durum));
  return sozlesmeyle(TasfiyeKarnesiSemasi, {
    pozisyon: kapanan.length, netP1x, bakiyeP1x: g.baslangicP1x + netP1x, seferSonu: son.seferSonu ?? null,
    ogrenildi: sonuclar.some((x) => x.kaldiracDegisti === true && canliAcilisMi(String(x.acilisKaynagi))),
    erken: sonuclar.some((x) => x.erken === true),
    son,
    cumle: acik ? null : tasfiyeCumleleri(son as unknown as TasfiyeCumleGirdisi),
    puan: null,
  });
}

const tasfiyeEki: KalipEki = {
  // KARAR 39: hedefTur null — sefer kalıpla biter (IFLAS · BITTI = canlı açılış ∧ açıkken kaldıraç değişti ∧ kapandı).
  seferTanimi: (s) => ({ baslangicP1x: p08BaslangicP1x(s), hedefTur: null, aralik: metin(s, 'MUM_ARALIK'), sembol: metin(s, 'SYM') }),
  // Y3: tek açık pozisyon — kapıyı motor kilit içinde sorar (mum okunmadan da).
  tekAcikTur: () => 'A position is already open',
  async istemciTurAc(b) {
    const sym = metin(b.sabitler, 'SYM');
    const aralik = metin(b.sabitler, 'ATR_ARALIK');
    const kapanmis = await mumlarYaDaKapali(b, sym, aralik, tamsayi(b.sabitler, 'ATR_LIMIT') - 1);
    const olusan = await b.olusanMum(sym, aralik);
    // Saat başından sonraki ilk MUM_GECIKME_MS'te biten saat henüz "kapanmış" okunmaz (+5 sn kuralı): oluşan saat
    // son kapanmışa bitişik değilse ATR bütün pozisyon boyunca donardı → açılış birkaç saniye sonra (409, sessiz donma yok).
    if (olusan && olusan.openTime !== kapanmis[kapanmis.length - 1]!.closeTime + 1) throw kapali('Hourly candle is settling', { neden: 'SAAT_OTURUYOR', sembol: sym, aralik });
    const baglam = p08Baglami(b.sabitler, b.bakiyeP1x, olusan ? [...kapanmis, olusan] : kapanmis, b.simdiMs);
    return { eylem: 'ac', karar: p08AcisKarari(b.karar, baglam) };
  },
  // Oyuncu yokken çizgiye değdiyse tur zaten tasfiye olmuştur: karardan önce kapanmış 1m MARK mumları + funding anları.
  kararOncesiMumlar: true,
  // KARAR 40/41: USDⓈ-M perp (dolum son işlem, tetik mark, funding gerçek kayıt).
  piyasa: 'usdm-perp',
  siradakiOlayMs: (_s, dv) => (dv as P08Durum).sonrakiFundingMs,
  /** Açık pozisyonun oyuncuya görünen hâli (§3.11: istemci hesaplamaz) — S-P08 (a): canlı perp alanlarıyla. */
  gorunurDurum: (s, tur, canli) => tasfiyeGorunurDurum(s, tur.durumVerisi as P08Durum, canli),
  canliGorunur: true,
  onizleme: tasfiyeOnizlemesi,
  onizlemeDakikaTavani: () => TASFIYE_ONIZLEME_SANIYEDE * 60,
  karne: (_s, g) => tasfiyeKarnesi(g),
  // S-P08 (d): istemciye yalnız oyuncunun seçimi (sunucu bağlamı — bakiye, ATR mumları — DB'de denetim izi olarak kalır).
  kararGorunur: (k) => ({ yon: k.yon, kaldirac: k.kaldirac, teminat: k.teminat }),
  kartBitis: () => 'pozisyon',
  // §4 S6: pozisyonu borsa kapattıysa (tasfiye) zil + push; funding yalnız zil (olay).
  turZiliAksiyon: (sonuc) => sonuc?.kapanis === 'tasfiye',
  olayZilleri: (_s, onceki, sonraki) => tasfiyeOlayZilleri(onceki, sonraki),
};

// ─── P09 · rejim (S-P09-2) ──────────────────────────────────────────────────

const okumalari = (dv: unknown): Okuma[] => (dv as RejimTurDurumu | null)?.okumalar ?? [];

/**
 * P09 olay cümlesi (pilot `toast(z)` :537-543): sonuçlanan okumada `train:p09.olay.<st>[.dogru|.yanlis]`
 * (TREND/YATAY durum satırı + okumanın doğru/yanlış kuyruğu tek cümlede), `{{p1}}` okuma sırası; sürende null.
 */
export function rejimOlayCumlesi(z: Pick<Okuma, 'n' | 'st' | 'rejim'>): CumleSatiri | null {
  const degerler = { p1: sayi(z.n) };
  if (z.st === 'trend' || z.st === 'range') return { anahtar: `train:p09.olay.${z.st}.${rejimDogruMu(z) ? 'dogru' : 'yanlis'}`, degerler };
  if (z.st === 'mixed' || z.st === 'void') return { anahtar: `train:p09.olay.${z.st}`, degerler };
  return null;
}

/**
 * S-P09-2 (e) · `TurDto.gorunurDurum` (pilot kare 1–3): ölçüler kilitte dondurulmuş kayıttan; `konum` yalnız süren okumada
 * ve taze canlı fiyat varken (kaçan aralık dolarken yok: pilot «—»); `sonKonum` yalnız sonuçlanan okumada (`endClose`).
 * `bekliyor` sunucunun saatinden (taze canlı tik): pencere bitti ama son mumu işlenmedi → PUANLANIYOR; kapanmış ≥ 2 mum
 * işlenmedi ve süren okumanın penceresine uzanıyor → KAYIT_BEKLENIYOR. Canlı yoksa saat yok → null.
 */
export function rejimGorunurDurum(sb: ReturnType<typeof rejimSabitleri>, tur: { durumVerisi: unknown; sonIslenenMumMs: number | null }, canli?: CanliFiyat | null): RejimGorunurDurum {
  const zs = [...okumalari(tur.durumVerisi)].sort((a, b) => a.n - b.n);
  const c = canli && canli.sembol === sb.SYM && canli.fiyat > 0 ? canli : null;
  let bekliyor: RejimGorunurDurum['bekliyor'] = null;
  const acik = zs.filter(rejimAcikMi);
  if (c && acik.length) {
    const sonKapanmis = Math.floor(c.zamanMs / sb.IVMS) * sb.IVMS - sb.IVMS;
    const islenen = tur.sonIslenenMumMs ?? Math.min(...acik.map((z) => z.winStart)) - sb.IVMS;
    if (sonKapanmis - islenen >= 2 * sb.IVMS && acik.some((z) => z.winEnd > islenen + sb.IVMS)) bekliyor = 'KAYIT_BEKLENIYOR';
    else if (acik.some((z) => z.winEnd <= c.zamanMs)) bekliyor = 'PUANLANIYOR';
  }
  const baslangic = (ms: number) => ({ '15m': Math.floor(ms / sb.IVMS) * sb.IVMS, '1h': Math.floor(ms / sb.IVMS1) * sb.IVMS1 });
  return RejimGorunurDurumSemasi.parse({
    okumalar: zs.map((z) => ({
      id: z.id, n: z.n, rejim: z.rejim, st: z.st, lockT: z.lockT, lockP: z.lockP, ust: z.ust, alt: z.alt, baslangic: baslangic(z.ilkMumMs), atr: z.atr,
      trendUst: z.ust + sb.AWAY * z.atr, trendAlt: z.alt - sb.AWAY * z.atr, winStart: z.winStart, winEnd: z.winEnd, k: z.k, pencereMum: sb.WIN,
      konum: rejimAcikMi(z) && c && bekliyor !== 'KAYIT_BEKLENIYOR' ? rejimKonumu(z, c.fiyat) : null,
      sonKonum: z.endClose !== undefined && !rejimAcikMi(z) ? rejimKonumu(z, z.endClose) : null,
      sonKapanis: z.sonKapanis ?? null, yukseklikAtr: z.yukseklikAtr, yonPayi: z.yonPayi, sahte: z.sahte,
      resT: z.resT ?? null, endClose: z.endClose ?? null, olay: rejimOlayCumlesi(z),
    })),
    // `serbest` (I-P09a iniş D1, pilot :501 «x OF 3 FREE»): turun boş yuvası = MAXO − turdaki BÜTÜN okumalar; sonuç yer açmaz
    // (sefer = 1 tur, TUR_DOLU modeli) → üç okumada 0.
    sayac: { acik: acik.length, puanlanan: zs.filter(rejimPuanlandiMi).length, dogru: zs.filter((z) => rejimDogruMu(z) === true).length, serbest: Math.max(0, sb.MAXO - zs.length) },
    turYeri: zs.length ? siraninTurYeri(zs[zs.length - 1]!.n, sb.MAXO) : null,
    bekliyor,
    canli: c ? { fiyat: c.fiyat, zamanMs: c.zamanMs } : null,
  });
}

/**
 * S-P09-2 (d) · önizleme: kilitten önce YALNIZ kutunun kenarları, ATR ve zaman (§4 S9 — yükseklik, yön payı, ilk açılış,
 * sahte kırılım yok). Kutu sunucunun son kapanmış mumlarından (tur açılışıyla aynı `sonKapanmisMumlar`); kapı seferin açık
 * turundan. `sonrakiKapanisMs` = sıradaki 15m sınırı + `MUM_GECIKME_MS` (kapanmış mum o an okunur; istemci bir kez tazeler).
 */
export async function rejimOnizlemesi(b: OnizlemeBaglami): Promise<RejimOnizlemeDto> {
  const sb = rejimSabitleri(b.sabitler);
  // NK + 1 = kilidin (`istemciTurAc`) istediği küme: aynı memo anahtarı → kilit Binance'e gitmez (P09 tur hızı). Kutu son BOXN,
  // ATR son NK, kapı kilitten sonraki mumları sayar → NK ile aynı sonuç; doğrulama da son NK + 1'i keser.
  const [mumlar, canli, acikTur] = await Promise.all([b.kapanmisMumlar(sb.SYM, sb.IV, sb.NK + 1), b.canli(sb.SYM), b.acikTur ? b.acikTur() : Promise.resolve(null)]);
  let gecerli: Mum[] | null = null;
  try {
    if (mumlar) gecerli = rejimKalibi.dogrula(b.sabitler, { id: 'onizleme', rejim: 'TREND', kutuSonMumMs: 0, baglam: { mumlar, n: 1 } }).baglam.mumlar;
  } catch (e) {
    if (!(e instanceof TrainHatasi)) throw e; // bozuk/boşluklu kayıt → kutu yok, OFFLINE (uydurma kutu yok)
  }
  const kutu = gecerli ? rejimKutusu(sb, gecerli) : null;
  const atr = gecerli ? wilderAtr(gecerli.slice(-sb.NK), sb.ATRN) : null;
  const kapi = gecerli ? rejimKapisi(sb, okumalari(acikTur?.durumVerisi), gecerli) : null;
  const neden = !canli || !gecerli ? 'OFFLINE' : kapi!.neden;
  const baslangic = (ms: number) => ({ '15m': Math.floor(ms / sb.IVMS) * sb.IVMS, '1h': Math.floor(ms / sb.IVMS1) * sb.IVMS1 });
  return RejimOnizlemeDtoSemasi.parse({
    kalip: 'rejim',
    kutu: kutu ? { ust: kutu.ust, alt: kutu.alt, ilkMumMs: kutu.ilkMumMs, sonMumMs: kutu.sonMumMs, baslangic: baslangic(kutu.ilkMumMs) } : null,
    atr: atr !== null && atr > 0 ? atr : null,
    kilitAcik: neden === null,
    neden,
    kalanMum: neden === 'SPACE' ? kapi!.kalanMum : null,
    sonrakiKilitMs: neden === 'SPACE' ? kapi!.sonrakiKilitMs : null,
    sonrakiKapanisMs: Math.floor(b.simdiMs / sb.IVMS) * sb.IVMS + sb.IVMS + MUM_GECIKME_MS,
    canli: canli ? { fiyat: canli.fiyat, zamanMs: canli.zamanMs } : null,
  });
}

/** Bir yazımın okuma geçişleri (süren → sonuç): her sonuç zile TEK kayıt `rejim:<id>:<st>`; an = sonuç `resT`. */
function rejimGecisleri(onceki: readonly Okuma[], sonraki: readonly Okuma[]): Okuma[] {
  const eski = new Map(onceki.map((z) => [z.id, z.st]));
  return sonraki.filter((z) => z.st !== 'run' && (eski.get(z.id) ?? 'run') !== z.st);
}

const rejimEki: KalipEki = {
  /** KARAR 39: P09 0 · 1 · IV (15m) — tur = sefer, MAXO okuma; başlangıç bakiyesi yok (dolum yok). */
  seferTanimi(s) {
    return { baslangicP1x: 0, hedefTur: 1, aralik: metin(s, 'IV'), sembol: metin(s, 'SYM') };
  },
  /** §4 S4: `MAXO` okuma · pencere `WIN` × `IVMS` (pilot: 16 × 15 dk = 4 sa). */
  kartOkuma: (s) => ({ sayi: tamsayi(s, 'MAXO'), pencereSaat: (tamsayi(s, 'WIN') * tamsayi(s, 'IVMS')) / 3_600_000 }),
  gorunurDurum: (s, tur, canli) => rejimGorunurDurum(rejimSabitleri(s), tur, canli),
  canliGorunur: true,
  onizleme: rejimOnizlemesi,
  /** Kilitten önce turun kapanmış mumları işlenir: açık okuma sayısı (MAXO) ve pencereler güncel (pilot `ready`). */
  kararOncesiMumlar: true,
  /**
   * Oyuncu TREND/YATAY der + ekranda gördüğü kutunun son mumu; sunucu turu seçer (açık tur varsa ona eklenir, yoksa
   * yeni tur — hedefTur 1). Son NK kapanmış 15m mum sunucudan (istemci bağlam gönderemez: strict); okuma kimliği =
   * istemcinin tekrar anahtarı (aynı anahtar no-op).
   */
  async istemciTurAc(b) {
    const g = RejimGovdesiSemasi.safeParse(b.karar);
    if (!g.success) throw gecersiz('Invalid read body', { sorunlar: g.error.issues.map((i) => i.path.join('.')) });
    const sb = rejimSabitleri(b.sabitler);
    const turlar = await b.turlar();
    const id = b.anahtar ?? randomUUID();
    const mumlar = await mumlarYaDaKapali(b, sb.SYM, sb.IV, sb.NK + 1);
    const tumu = turlar.flatMap((t) => okumalari(t.durumVerisi));
    const karar = { id, rejim: g.data.rejim, kutuSonMumMs: g.data.kutuSonMumMs, baglam: { mumlar, n: tumu.length + 1 } };
    const tekrar = turlar.find((t) => okumalari(t.durumVerisi).some((z) => z.id === id));
    if (tekrar) return { eylem: 'karar', turId: tekrar.id, karar }; // aynı okuma: kalıp no-op
    const son = turlar[turlar.length - 1];
    if (son && !TERMINAL_TUR_DURUMLARI.has(son.durum)) return { eylem: 'karar', turId: son.id, karar };
    return { eylem: 'ac', karar, idemKey: `rejim:${b.seferId}:${id}` };
  },
  /**
   * `POST /tur/:id/karar` oyuncuya kapalı: iç karar sunucu bağlamı (mumlar) taşır, istemci veremez (§3.11). Okuma yalnız
   * `POST /sefer/:id/tur`dan (`istemciTurAc` → sunucunun kurduğu karar; o yol bu süzgeçten geçmez, `icKarar`).
   */
  istemciKarari: () => {
    throw gecersiz('Reads lock through the campaign round endpoint');
  },
  /** (f): istemciye yalnız oyuncunun seçimi; kutu ve ölçüler `gorunurDurum`da (bağlam mumları DB'de kanıt). */
  kararGorunur: (k) => ({ rejim: k.rejim }),
  /** (g): ders cümlesi oyuncunun BÜTÜN P09 okumalarından (pilot `S.calls`). */
  dersTurlariGerekir: true,
  karne(s, g) {
    const sb = rejimSabitleri(s);
    const zs = (t: SeferTurOzeti) => okumalari(t.durumVerisi);
    const ders = rejimDersKarnesi(sb, g.dersTurlari.flatMap(zs), g.dersTurlari.filter((t) => zs(t).length).length);
    const tur = rejimTurKarnesi(sb, g.turlar.flatMap(zs));
    // S-P09-4: süre tavanıyla kapanan sefer — rozet SURESI_DOLDU + sebep satırı (sunucu kurar, KARAR 61; seri yok).
    const sure = g.durum === 'SURESI_DOLDU' ? rejimSureSabitleri(s) : null;
    return {
      // Tur numarası = oyuncunun okumalı P09 turları (sefer = 1 tur; açık/bu tur en son açılan).
      tur: sure
        ? { yer: ders.tum.tur, ...tur, rozet: 'SURESI_DOLDU', sureSatiri: { anahtar: 'train:p09.sure.kapandi', degerler: { p1: sayi(tur.okunan), p2: sayi(GUN_SAY(sure.IDLE_CLOSE_MS)) } } }
        : { yer: ders.tum.tur, ...tur },
      ders: { ...ders, cumle: ders.cumle ? rejimCumleleri(ders.cumle) : null },
      puan: null,
    };
  },
  /** (i): her sonuç (doğru · yanlış · KARARSIZ · VOID) zile bir kayıt, push yok (KARAR 138); cümle görünür durumun `olay`ı. */
  olayZilleri(_s, onceki, sonraki) {
    return rejimGecisleri(okumalari(onceki), okumalari(sonraki))
      .sort((a, b) => (a.resT ?? 0) - (b.resT ?? 0) || a.n - b.n)
      .flatMap((z) => {
        const cumle = rejimOlayCumlesi(z);
        return cumle ? [{ olay: `rejim:${z.id}:${z.st}`, cumle, ...(z.resT === undefined ? {} : { anMs: z.resT }), veri: { okumaId: z.id, okumaDurumu: z.st } }] : [];
      });
  },
  /**
   * S-P09-4 (EXPIRE d1 §2.1–2.2): uykuda (okuma var, açık okuma yok) son kilitten IDLE_BELL_MS → tek dönüş zili
   * (olay uyku başına tekil: son kilit anı; yeniden kilit + yeniden uyku = yeni tek zil), IDLE_CLOSE_MS → kapanış
   * (SURESI_DOLDU; olay = kapanışın tek zili). Kapanış anı gelmişse dönüş zili yok.
   */
  sureTavani(s, dv, simdi) {
    const t = rejimSureSabitleri(s);
    const d = rejimSureDurumu(t, okumalari(dv), simdi);
    return sureTavaniOlaylari('rejim', 'p09', 'okunan', t, d && { sonKilitMs: d.sonKilitMs, adet: d.okunan, hatirlat: d.hatirlat, kapat: d.kapat });
  },
};

/** Süre sabiti (ms) → tam gün (cümlenin sayısı; sabitler gün katıdır). */
const GUN_SAY = (ms: number) => Math.round(ms / 86_400_000);

/**
 * S-P09-4 · 4c: süre tavanı olayları, iki kalıba ortak (P09 `rejim:*` · P04 `bolge:*`). Dönüş zili yalnız kapanış
 * anından önce (olay uyku başına tekil: son kilit anı); kapanış olayı kapanışın TEK zili. Cümle `train:<ders>.sure.*`,
 * p1 = öğe sayısı, p2 = gün (zilde kapanışa kalan, kapanışta toplam). `veriAdi` istemcinin `veri` anahtarı.
 */
function sureTavaniOlaylari(onek: string, ders: string, veriAdi: string, t: SureSabitDegerleri, d: YarimTurSuresi | null): { zil: KalipZilOlayi | null; kapanis: KalipZilOlayi | null } | null {
  if (!d || !d.hatirlat) return null;
  const veri = { [veriAdi]: String(d.adet), sonKilitMs: String(d.sonKilitMs) };
  const kapanis = d.kapat
    ? { olay: `${onek}:sureDoldu`, cumle: { anahtar: `train:${ders}.sure.kapandi`, degerler: { p1: sayi(d.adet), p2: sayi(GUN_SAY(t.IDLE_CLOSE_MS)) } }, anMs: d.sonKilitMs + t.IDLE_CLOSE_MS, veri }
    : null;
  const zil = kapanis
    ? null
    : { olay: `${onek}:hatirlat:${d.sonKilitMs}`, cumle: { anahtar: `train:${ders}.sure.hatirlat`, degerler: { p1: sayi(d.adet), p2: sayi(GUN_SAY(t.IDLE_CLOSE_MS - t.IDLE_BELL_MS)) } }, anMs: d.sonKilitMs + t.IDLE_BELL_MS, veri };
  return { zil, kapanis };
}

// ─── P10 · ikili (S-P10-2) ──────────────────────────────────────────────────

const tahminleri = (dv: unknown): IkiliTahmin[] => (dv as IkiliTurDurumu | null)?.tahminler ?? [];
const ciftAdi = (x: Pick<IkiliTahmin, 'a' | 'b'>) => `${x.a} · ${x.b}`;
const eksikCoin = (x: Pick<IkiliTahmin, 'a' | 'b' | 'eksikSeri'>) => (x.eksikSeri === 'a' ? x.a : x.eksikSeri === 'b' ? x.b : ciftAdi(x));
/**
 * Kilit ve önizleme son kapanmış mumları okur: bugünün penceresinde tam NMAX (önizlemeyle aynı memo anahtarı → kilit
 * Binance'e gitmez), k gün eski pencerede NMAX + k (≤ PENCERE_OMRU_GUN; daha eskisi kapıda 409). Süzgeç pencereyi keser.
 */
const ikiliMumSayisi = (sb: IkiliSabitDegerleri, pencereMs: number, simdiMs: number) => sb.NMAX + Math.max(0, (gunSiniriMs(sb, simdiMs) - pencereMs) / sb.IVMS);

/**
 * P10 olay cümlesi (§4 S10): yalnız GECİKMELİ olayda (bekliyor → olculdu/void) — `train:p10.olay.*`, p1 sıra, p2 çift,
 * p3 (void) gelmeyen seri. Anlık ölçümde null (oyuncu ekranda, toast + ses; zil yok).
 */
export function ikiliOlayCumlesi(sb: Pick<IkiliSabitDegerleri, 'BAND'>, x: IkiliTahmin): CumleSatiri | null {
  if (!x.gecikmeli) return null;
  const degerler = { p1: sayi(x.n), p2: metinDegeri(ciftAdi(x)) };
  if (x.st === 'olculdu') return { anahtar: `train:p10.olay.olculdu.${tahminSonucu(sb, x).isabet ? 'isabet' : 'iska'}`, degerler };
  if (x.st === 'void') return { anahtar: 'train:p10.olay.void', degerler: { ...degerler, p3: metinDegeri(eksikCoin(x)) } };
  return null;
}

/** S-P10-2 (f) · `TurDto.gorunurDurum` (pilot kare 1–4). Sayıların hepsi sunucudan (KARAR 61); canlı fiyat önizlemede. */
export function ikiliGorunurDurum(sb: IkiliSabitDegerleri, tur: { durumVerisi: unknown }): IkiliGorunurDurum {
  const xs = [...tahminleri(tur.durumVerisi)].sort((p, q) => p.n - q.n);
  const olc = olculenler(xs);
  const son = xs[xs.length - 1];
  return IkiliGorunurDurumSemasi.parse({
    tahminler: xs.map((x) => ({
      id: x.id, n: x.n, a: x.a, b: x.b, pencereMs: x.pencereMs, kilitMs: x.kilitMs, tahminAdim: x.tahminAdim, tahmin: x.tahmin,
      deneme: x.deneme, st: x.st, olcum: x.st === 'olculdu' ? x.olcum : null, ...tahminSonucu(sb, x),
      eksikSeri: x.st === 'void' ? x.eksikSeri : null, olay: ikiliOlayCumlesi(sb, x),
    })),
    sayac: {
      olculen: olc.length,
      boyu: sb.ROUND,
      isabet: olc.filter((x) => tahminSonucu(sb, x).isabet).length,
      sonCift: son ? { a: son.a, b: son.b } : null,
      sonOlcum: olc.length ? [...olc].sort((p, q) => p.n - q.n)[olc.length - 1]!.olcum!.ort : null,
    },
    turYeri: olc.length ? siraninTurYeri(Math.min(olc.length, sb.ROUND), sb.ROUND) : null,
    canli: null, // iki coinin canlı fiyatı önizlemede (`canli {a, b}`); tur DTO'su tek sembol tazeliği taşımaz
  });
}

/** İki seriyi (ham, kaynaktan) oku: okunamayan seri null (uydurma yok); ağ hatası seriyi «gelmedi» yapar. */
async function ikiliSerileri(oku: (sembol: string) => Promise<Mum[] | null>, a: string, b: string): Promise<[Mum[] | null, Mum[] | null]> {
  const guvenli = (c: string) => oku(ikiliSembol(c)).catch(() => null);
  return Promise.all([guvenli(a), guvenli(b)]);
}

/**
 * S-P10-2 (e) · önizleme: iki normalleştirilmiş çizgi (ilk kapanış = 100) + canlı fiyat; **r, ort, bölge YOK** (§4 S8).
 * `pencereMs` = bugünün UTC gün sınırı (kilit gövdesi bunu taşır). Kilit kapısı açık turdan (BEKLEYEN_VAR · TUR_DOLU);
 * liste dışı / aynı coin 400. İki seri de okunamazsa OFFLINE. Seriler kilitle aynı küme (memo: kilit Binance'e gitmez).
 */
export async function ikiliOnizlemesi(b: OnizlemeBaglami): Promise<IkiliOnizlemeDto> {
  const sb = ikiliSabitleri(b.sabitler);
  const q = IkiliOnizlemeSorgusuSemasi.safeParse(b.sorgu);
  if (!q.success) throw gecersiz('Invalid pair query', { sorunlar: q.error.issues.map((i) => i.path.join('.')) });
  const { a, b: ikinci } = q.data;
  const pencereMs = gunSiniriMs(sb, b.simdiMs);
  const liste = ikiliKapisi(sb, [], { a, b: ikinci, pencereMs, tahminAdim: 0 }, b.simdiMs);
  if (!liste.tamam && (liste.neden === 'LISTE_DISI' || liste.neden === 'AYNI_COIN')) throw ikiliReddi(liste, sb, b.simdiMs);
  const [[hamA, hamB], ca, cb, acikTur] = await Promise.all([
    ikiliSerileri((sym) => b.kapanmisMumlar(sym, sb.IV, ikiliMumSayisi(sb, pencereMs, b.simdiMs)), a, ikinci),
    // K3: üst satır gösterimdir (ölçüme girmez) → seyrek işlem gören JUP/PAXG'de son gerçek işlem (`sonIslem`).
    (b.sonIslem ?? b.canli)(ikiliSembol(a)).catch(() => null),
    (b.sonIslem ?? b.canli)(ikiliSembol(ikinci)).catch(() => null),
    b.acikTur ? b.acikTur() : Promise.resolve(null),
  ]);
  const pa = hamA ? pencereMumlari(sb, hamA, pencereMs) : null;
  const pb = hamB ? pencereMumlari(sb, hamB, pencereMs) : null;
  const eksik = eksikSeri(sb, pa, pb, pencereMs);
  const kapi = ikiliKapisi(sb, tahminleri(acikTur?.durumVerisi), { a, b: ikinci, pencereMs, tahminAdim: 0 }, b.simdiMs);
  const neden = eksik === 'ikisi' ? 'OFFLINE' : kapi.tamam ? null : kapi.neden === 'BEKLEYEN_VAR' || kapi.neden === 'TUR_DOLU' ? kapi.neden : null;
  const nokta = (c: CanliFiyat | null) => (c && c.fiyat > 0 ? { fiyat: c.fiyat, zamanMs: c.zamanMs } : null);
  return IkiliOnizlemeDtoSemasi.parse({
    kalip: 'ikili',
    a,
    b: ikinci,
    pencereMs,
    okunduMs: b.simdiMs,
    seri: eksik ? null : { t: pa!.map((m) => m.openTime), a: normalize(pa!), b: normalize(pb!) },
    eksik,
    kilitAcik: neden === null,
    neden,
    canli: { a: nokta(ca), b: nokta(cb) },
  });
}

const ikiliEki: KalipEki = {
  /** KARAR 39: P10 0 · 1 · "-" — tur = sefer, ROUND ölçülen tahmin; dolum yok (KARAR 3 istisnası), mum hattı yok. */
  seferTanimi() {
    return { baslangicP1x: 0, hedefTur: 1, aralik: '-' };
  },
  /** P10-PLAN §4 S5: sefer = `ROUND` ölçülen tahmin (pilot 5) · günlük kapanış. */
  kartTahmin: (s) => ({ sayi: tamsayi(s, 'ROUND') }),
  gorunurDurum: (s, tur) => ikiliGorunurDurum(ikiliSabitleri(s), tur),
  onizleme: ikiliOnizlemesi,
  /**
   * Oyuncu çift + pencere + sürgü adımını kilitler; sunucu iki seriyi okur ve aynı istekte ölçer (seri yoksa tahmin
   * `bekliyor`). Kapılar seri okumadan ÖNCE de sorulur (geçersiz istek Binance'e gitmez); kalıp aynı kapıyı yazımda
   * yeniden sorar (tur kilidi altında, `kararVer`). Tahmin kimliği = istemcinin tekrar anahtarı (aynı anahtar no-op).
   * Sefer = 1 tur: tur terminalse yeni kilit 400 `TUR_DOLU`.
   */
  async istemciTurAc(b) {
    const g = IkiliKararGovdesiSemasi.safeParse(b.karar);
    if (!g.success) throw gecersiz('Invalid guess body', { sorunlar: g.error.issues.map((i) => i.path.join('.')) });
    const sb = ikiliSabitleri(b.sabitler);
    const turlar = await b.turlar();
    const id = b.anahtar ?? randomUUID();
    const tekrar = turlar.find((t) => tahminleri(t.durumVerisi).some((x) => x.id === id));
    const son = turlar[turlar.length - 1];
    const k = { a: g.data.a, b: g.data.b, pencereMs: g.data.pencereMs, tahminAdim: g.data.tahminAdim, tahmin: tahminDegeri(sb, g.data.tahminAdim) };
    if (tekrar) return { eylem: 'karar', turId: tekrar.id, karar: { id, ...k, baglam: { simdiMs: b.simdiMs, sonuc: { olcum: null, eksik: 'ikisi' } } } }; // aynı tahmin: kalıp no-op
    if (son && TERMINAL_TUR_DURUMLARI.has(son.durum)) throw ikiliReddi({ tamam: false, neden: 'TUR_DOLU' }, sb, b.simdiMs);
    const onKapi = ikiliKapisi(sb, son ? tahminleri(son.durumVerisi) : [], k, b.simdiMs);
    if (!onKapi.tamam) throw ikiliReddi(onKapi, sb, b.simdiMs);
    const [hamA, hamB] = await ikiliSerileri((sym) => b.kapanmisMumlar(sym, sb.IV, ikiliMumSayisi(sb, k.pencereMs, b.simdiMs)), k.a, k.b);
    const karar = { id, ...k, baglam: { simdiMs: b.simdiMs, sonuc: seridenOlc(sb, hamA, hamB, k.pencereMs) } };
    if (son) return { eylem: 'karar', turId: son.id, karar };
    return { eylem: 'ac', karar, idemKey: `ikili:${b.seferId}:${id}` };
  },
  /** `POST /tur/:id/karar` oyuncuya kapalı: iç karar sunucu bağlamı (ölçüm) taşır (§3.11). Kilit yalnız `POST /sefer/:id/tur`dan. */
  istemciKarari: () => {
    throw gecersiz('Guesses lock through the campaign round endpoint');
  },
  /** (f): istemciye yalnız oyuncunun seçimi; ölçüm ve bölge `gorunurDurum`da. */
  kararGorunur: (k) => ({ a: k.a, b: k.b, tahmin: k.tahmin }),
  /** (g): tablo oyuncunun BÜTÜN P10 tahminlerinden (pilot kare 4). */
  dersTurlariGerekir: true,
  karne(s, g) {
    const sb = ikiliSabitleri(s);
    const xs = (t: SeferTurOzeti) => tahminleri(t.durumVerisi);
    const tumu = g.dersTurlari.flatMap(xs);
    const turX = g.turlar.flatMap(xs);
    const tur = ikiliTurKarnesi(sb, turX);
    const olc = olculenler(tumu);
    const isabet = olc.filter((x) => tahminSonucu(sb, x).isabet).length;
    const kapandi = ikiliTurSonu(sb, turX) === 'KAPANDI';
    const sure = g.durum === 'SURESI_DOLDU' ? ikiliSureSabitleri(s) : null;
    const turBolumu = { ...tur, tahminler: ikiliGorunurDurum(sb, { durumVerisi: { tahminler: turX } }).tahminler };
    return {
      tur: sure
        ? { ...turBolumu, rozet: 'SURESI_DOLDU', sureSatiri: { anahtar: 'train:p10.sure.kapandi', degerler: { p1: sayi(tur.olculen), p2: sayi(GUN_SAY(sure.IDLE_CLOSE_MS)) } } }
        : turBolumu,
      ders: {
        tablo: ikiliTablosu(tumu),
        tahminSayisi: olc.length,
        // K10 (I-P10b HIT RATE): isabet SAYISI sunucudan (istemci orandan geri türetmez).
        isabet,
        isabetOrani: olc.length ? isabet / olc.length : null,
        ortFark: olc.length ? olc.reduce((t, x) => t + Math.abs(x.tahmin - x.olcum!.ort), 0) / olc.length : null,
        void: tumu.filter((x) => x.st === 'void').length,
        // Cümle yalnız tur KAPANDI'da (ROUND ölçülen; pilot `done`).
        cumle: kapandi ? ikiliCumleleri({ n: tur.olculen, hits: tur.isabet, lazy: tur.tembel, gap: tur.ortFark!, sh: tur.kisaUzaklik!, kazandi: tur.kazandi }) : null,
      },
      puan: null,
    };
  },
  /** (j): yalnız GECİKMELİ olaylar (bekliyor → olculdu/void) zile bir kayıt; anlık ölçümde zil yok (§4 S10). Push yok (KARAR 138). */
  olayZilleri(s, onceki, sonraki) {
    const sb = ikiliSabitleri(s);
    const eski = new Map(tahminleri(onceki).map((x) => [x.id, x.st]));
    return tahminleri(sonraki)
      .filter((x) => x.gecikmeli && x.st !== 'bekliyor' && eski.get(x.id) === 'bekliyor')
      .sort((p, q) => (p.sonucMs ?? 0) - (q.sonucMs ?? 0) || p.n - q.n)
      .flatMap((x) => {
        const cumle = ikiliOlayCumlesi(sb, x);
        return cumle ? [{ olay: `ikili:${x.id}:${x.st}`, cumle, ...(x.sonucMs === null ? {} : { anMs: x.sonucMs }), veri: { tahminId: x.id, tahminDurumu: x.st } }] : [];
      });
  },
  /**
   * '-' aralıkta kaçan serinin yeniden deneme anı (sözleşme §3, tek arayüz istisnası). Zamanı gelmiş bekleyen tahmin yoksa
   * ağ çağrısı YOK, null. Varsa iki seri `kaynak`tan pencereyle okunur (Binance 1d, startTime = pencere başı) ve adım döner;
   * motor adımı tur kilidi altında, iç durum değişmediyse yazar.
   */
  async bekleyenleriDene(b) {
    const sb = ikiliSabitleri(b.sabitler);
    const x = tahminleri(b.tur.durumVerisi).find((t) => denemeZamani(sb, t, b.simdiMs));
    if (!x || !b.butce.al()) return null; // d1 Z2: tikin deneme tavanı doldu → bu tur sonraki tikte
    const bas = pencereBasiMs(sb, x.pencereMs);
    const [hamA, hamB] = await ikiliSerileri((sym) => b.kaynak.getir(sym, sb.IV, bas, sb.NMAX), x.a, x.b);
    return ikiliDenemeAdimi(sb, { durum: b.tur.durum, durumVerisi: b.tur.durumVerisi as IkiliTurDurumu }, seridenOlc(sb, hamA, hamB, x.pencereMs), b.simdiMs);
  },
  /** d1 Z3: tarama yalnız bekleyen tahmini olan turları okur (jsonb @>). */
  bekleyenSuzgeci: { yol: ['durumVerisi', 'tahminler'], icerir: [{ st: 'bekliyor' }] },
  /** d1 Z6: gecikmeli 5. ölçümün olay zili sonucu söyler → genel tur zili yok (tek zil). */
  olayTurZiliniKarsilar: true,
  /** (h) KARAR 32: seri günü = ROUND'uncu ölçülen tahminin kilit anı (gecikmeli ölçümde de kilit, ölçüm anı değil). */
  turKararAni: (s, dv) => turKararAni(ikiliSabitleri(s), tahminleri(dv)),
  /** KARAR 149: P10 süre yolu ders yayına girene dek kapalı (motor ders durumunu okur). */
  sureYalnizYayinda: true,
  /**
   * (i) Süre tavanı: P09 EXPIRE d1 birebir (son kilitten 7 gün tek dönüş zili · 14 gün SURESI_DOLDU), bekleyen tahmin
   * varken işlemez.
   */
  sureTavani(s, dv, simdi) {
    const t = ikiliSureSabitleri(s);
    const d = ikiliSureDurumu(t, tahminleri(dv), simdi);
    return sureTavaniOlaylari('ikili', 'p10', 'olculen', t, d && { ...d, adet: olculenler(tahminleri(dv)).length });
  },
};

// ─── P15 · sikisma (S-P15-2) ────────────────────────────────────────────────

/**
 * P15-PLAN §3 S-P15-2 · d1 E1/E2 · K2. Piyasa `usdm-perp-islem` (canlı + mumlar perp SON İŞLEM; mark yok).
 * K2 (DENETIM-INIS-SP15-M): `kararOncesiMumlar` TANIMLANMAZ (karar yolu spot mum okurdu) · önizleme/bekleme
 * `b.sonIslem` (spot) ÇAĞIRMAZ; perp canlı motorun `canli`/`perpCanli`sinden. Okumalar enjekte (`P15Okuyuculari`).
 */
export function sikismaEkiKur(o: P15Okuyuculari): KalipEki {
  return {
    seferTanimi(s) {
      const c = cagriSabitleri(s);
      return { baslangicP1x: 0, hedefTur: cagriSeferHedefi(s), aralik: c.aralik };
    },
    piyasa: 'usdm-perp-islem',
    canliSembol: (_s, k) => String((k as { sembol: unknown }).sembol),
    // Çağrıyı sunucu açar (perp aralık kırılımı); oyuncu açamaz.
    sunucuAcar: () => true,
    async istemciTurAc(b) {
      return sikismaTurAcIsle(b.karar);
    },
    // Oyuncu gövdesi katı `{secim}`; rozet/taker yalnız sunucunun iç kararı.
    istemciKarari: sikismaIstemciKarari,
    // Seçim canlı perp fiyatı ister (GİT/TERS dolumu; GEÇ de tazelik kapısından geçer — P03 gibi); iç karar istemez
    // (seçimsiz yazım OFFLINE'a takılmaz, kabul b).
    kararCanliFiyatGerekir: (k) => !sikismaIcKarariMi(k),
    /** d1 E2 a: seçimden sonra aynı istekte akış [kırılım mumu, seçim anı] + taker → `sunucuKarari`. İsteği düşürmez. */
    async kararSonrasi(b) {
      const dv = b.durumVerisi as SikismaDurumu;
      if (dv.akis !== null || dv.secimMs === null) return;
      try {
        const c = cagriSabitleri(b.sabitler);
        await b.sunucuKarari(await p15IcKarari(o, dv, c.aralik, dv.secimMs, Math.max(b.saat(), dv.secimMs)));
      } catch (error) {
        logger.warn('sk.train.p15_karar_sonrasi_failed', { turId: b.turId, error: String((error as Error)?.message ?? error) });
      }
    },
    // Karar penceresinde perp tazeliği koptu → VOID offline (P03 yüklemi; tazelik `usdm-perp-islem` dalından).
    kopusVoidEdilirMi: (_s, tur, simdi, taze) => !taze && sikismaKopusVoidEdilirMi(tur as { durum: typeof tur.durum; durumVerisi: SikismaDurumu }, simdi),
    gorunurDurum: (s, tur) => SikismaGorunurDurumSemasi.parse(sikismaGorunurDurum(s, tur.durumVerisi as SikismaDurumu)),
    async onizleme(b) {
      const c = cagriSabitleri(b.sabitler);
      const n = await p15Nobet(o, c.semboller, c.aralik, c.ivMs, b.simdiMs);
      return SikismaOnizlemeDtoSemasi.parse({ kalip: 'sikisma', akisKapsam: n.akisKapsam });
    },
    /** X20 · S-P15-K: kart satırı — nöbetle aynı pencere (açık mum → şimdi), yalnız kapsam okuması (2 Redis, 1 sn bellek). */
    kartAkisKapsam: (b) => p15KartKapsam(o, cagriSabitleri(b.sabitler).ivMs, b.simdiMs),
    /** P15 nöbeti: P03 ızgarası (aynı aralık kuralı, perp mumları) + akış kısmı + açık çağrının canlı rozeti (1 sn bellek). */
    async bekleme(b) {
      const c = cagriSabitleri(b.sabitler);
      const turlar = b.turlar.filter((t) => t.kalip === 'sikisma');
      const [mumlar, canli] = await Promise.all([Promise.all(c.semboller.map((x) => b.kapanmisMumlar(x, c.aralik, c.n))), Promise.all(c.semboller.map((x) => b.canli(x)))]);
      const satirlar = p03Izleme(b.sabitler, {
        araliklar: Object.fromEntries(c.semboller.map((x, i) => [x, mumlar[i] ? cagriAraligi(b.sabitler, mumlar[i]!) : null])),
        canli: Object.fromEntries(c.semboller.map((x, i) => [x, canli[i]!])),
        turlar: turlar.map((t) => ({
          sembol: t.sembol, durum: t.durum, durumVerisi: t.durumVerisi as unknown as CagriDurumu, kirilimMumMs: (t.karar as SikismaAcilisi).kirilimMumMs,
        })),
        simdiMs: b.simdiMs, tazeMs: b.tazeMs,
      });
      if (!satirlar) return { p15Izleme: null };
      const nobet = await p15Nobet(o, c.semboller, c.aralik, c.ivMs, b.simdiMs);
      const acik = turlar.find((t) => sikismaKopusVoidEdilirMi({ durum: t.durum, durumVerisi: t.durumVerisi as SikismaDurumu }, b.simdiMs));
      let cagriRozeti = null;
      if (acik) {
        const dv = acik.durumVerisi as SikismaDurumu;
        const ic = await p15CanliRozet(o, dv, c.aralik, b.simdiMs); // S-P15-M2 (N3): 1 sn bellek
        cagriRozeti = { sembol: dv.sembol, kirilimMumMs: dv.kirilimMumMs, yon: dv.yon, akis: ic.akis, takerPayi: ic.takerPayi };
      }
      return { p15Izleme: P15IzlemeSemasi.parse({ satirlar, ...nobet, cagriRozeti }) };
    },
    /** Pilot kare 4 + 5: akış × N/TUT/DÖN · seçim × N/NET; cümle sayılan çağrılardan (pilot `counted`), sefer bitince. */
    karne(_s, g) {
      const k = sikismaKarnesi(g.turlar);
      const sayilan = sikismaKarnesi(g.turlar.filter((t) => t.sonuc?.sayilir === true));
      const cumle = g.durum !== 'ACIK' && sayilan.kirilim > 0
        ? p15Cumleleri({ kirilim: sayilan.kirilim, akis: sayilan.akis, secim: { GIT: sayilan.secim.GIT, TERS: sayilan.secim.TERS, GEC: sayilan.secim.GEC }, ucretP1x: sayilan.ucretP1x })
        : null;
      return SikismaKarnesiSemasi.parse({ ...k, cumle, puan: null });
    },
  };
}

/** Üretim eki (gerçek okuyucular). Kart kancası YOK (P14 E4 b: `GET /dersler` atmaz). */
const sikismaEki: KalipEki = sikismaEkiKur(varsayilanP15Okuyuculari());

// ─── P16 · itki (S-P16-0 iskelet) ───────────────────────────────────────────

/**
 * S-P16-2 (P16-PLAN §3 · d1 E1/E2/K4/K7/K10). Sefer `hedefTur` null + kalıbın `seferTamamMi`si (E1 yol a). Çağrıyı sunucu açar
 * (15m kapanışta p16 işi); oyuncu yalnız dört yoldan birini seçer. Önizleme/nöbet okumaları API sürecinde, kapanış başına bir
 * kez (`p16Piyasa`), «bu mum» açık mum okuyucusundan (`openTime` sınamalı, hata → null). Okumalar enjekte (`P16Okuyuculari`).
 */
export function itkiEkiKur(o: P16Okuyuculari): KalipEki {
  // Ş2 (DENETIM-INIS-SP16-2, K3 c): deliğe dayanıklı okuyucu (`o.mumlar`) — `sonKapanmisMumlar` tek delikte bütün diziyi null
  // yapıyordu; artık yalnız deliği içeren itki düşer. Kapanış başına bir okuma, null da bellekte (yük oyuncu sayısından bağımsız).
  const piyasa = (b: { sabitler: DersSabitleri; simdiMs: number }, sym: string) => {
    const c = itkiSabitleri(b.sabitler);
    const hazir = sonHazirMumMs(c.aralik, b.simdiMs);
    return p16Piyasa(c, sym, hazir, () => o.mumlar(sym, c.aralik, hazir - (c.piyasaPenceresi - 1) * c.ivMs, c.piyasaPenceresi));
  };
  /** K10 (plan lafzı): «bu mum» = son KAPANMIŞ mum + IV (duvar saati değil). */
  const acikAn = (c: ItkiSabitleri, p: { sonMumMs: number }) => p.sonMumMs + c.ivMs;
  return {
    seferTanimi(s) {
      const c = itkiSabitleri(s);
      return { baslangicP1x: 0, hedefTur: null, aralik: c.aralik };
    },
    sunucuAcar: () => true,
    async istemciTurAc(b) {
      return itkiTurAcIsle(b.karar);
    },
    istemciKarari: itkiIstemciKarari,
    kopusVoidEdilirMi: (_s, tur, simdi, taze) => !taze && itkiKopusVoidEdilirMi(tur as { durum: typeof tur.durum; durumVerisi: ItkiDurumu }, simdi),
    canliGorunur: true,
    /** `kayitBekleniyor`: sıradaki puan mumu kapanalı `MUM_GECIKME_MS`ten fazla oldu ve işlenmedi (canlı saatle; yoksa false). */
    gorunurDurum: (s, tur, canli) => {
      const t = tur as unknown as { karar: ItkiAcilisi; durumVerisi: ItkiDurumu; durum: typeof tur.durum };
      const c = itkiSabitleri(s);
      const siradakiKapanis = t.karar.itkiMumMs + (t.durumVerisi.sonraki + 2) * c.ivMs;
      const bekliyor = t.durumVerisi.secim !== null && !!canli && canli.zamanMs > siradakiKapanis + MUM_GECIKME_MS;
      return ItkiGorunurDurumSemasi.parse(itkiGorunurDurum(s, t, bekliyor));
    },
    kartItki(s) {
      const c = itkiSabitleri(s);
      return { sayi: c.tur, sembol: c.semboller.length, aralik: c.aralik };
    },
    async onizleme(b) {
      const c = itkiSabitleri(b.sabitler);
      const okumalar = await Promise.all(c.semboller.map((x) => piyasa(b, x)));
      const hepsi = okumalar.every((x) => x !== null);
      const yollar = hepsi
        ? okumalar.reduce((a, x) => { for (const k of Object.keys(a) as (keyof typeof a)[]) a[k] += x!.yollar[k]; return a; }, { DOGRUDAN: 0, GERI_TEST: 0, DINLENME: 0, BASARISIZ: 0, KARARSIZ: 0, bekleyen: 0 })
        : null;
      const son = okumalar.flatMap((x, i) => (x ? x.itkiler.slice(0, 1).map((e) => ({ ...e, sembol: c.semboller[i]! })) : [])).sort((a, z) => z.itkiMumMs - a.itkiMumMs)[0];
      const ilk = okumalar[0];
      const acik = ilk ? await o.acikMum(c.semboller[0]!, c.aralik, acikAn(c, ilk)).catch(() => null) : null;
      return ItkiOnizlemeDtoSemasi.parse({
        kalip: 'itki',
        // Önizleme seferin turlarını görmez → `cagri` false (kart satırı yalnız sembol · yön · saat · yol çizer).
        sonItki: son ? { sembol: son.sembol, mumMs: son.itkiMumMs, yon: son.yon, yol: son.yol, j: son.j, cagri: false } : null,
        buMum: olusanOlcu(acik, ilk?.atr ?? null, ilk?.ortHacim ?? null),
        piyasaYollari: yollar,
        piyasaPayi: yollar ? piyasaPayi(yollar).pay : null,
        piyasaToplam: yollar ? piyasaPayi(yollar).toplam : null,
      });
    },
    /** P16 nöbeti: sembol başına aralık birimi · fiyat · ort. hacim · bu mum · son itkiler ≤ 3 (çağrı açıldı mı). */
    async bekleme(b) {
      const c = itkiSabitleri(b.sabitler);
      const turlar = b.turlar.filter((t) => t.kalip === 'itki').map((t) => t.karar as ItkiAcilisi);
      const satirlar = [];
      for (const sym of c.semboller) {
        const [p, canli] = await Promise.all([piyasa(b, sym), b.canli(sym)]);
        // N4: okunamayan sembol yalnız kendi satırını düşürür (pilot sembol başına çalışır); hepsi düşerse alan null (OFFLINE).
        if (!p || !p.atr || p.ortHacim === null || !canli) continue;
        const acik = await o.acikMum(sym, c.aralik, acikAn(c, p)).catch(() => null);
        satirlar.push({
          sembol: sym, aralikBirim: p.atr, fiyat: canli.fiyat, ortHacim: p.ortHacim, buMum: olusanOlcu(acik, p.atr, p.ortHacim),
          sonItkiler: p.itkiler.slice(0, 3).map((e) => ({ sembol: sym, mumMs: e.itkiMumMs, yon: e.yon, yol: e.yol, j: e.j, cagri: turlar.some((k) => k.sembol === sym && k.itkiMumMs === e.itkiMumMs) })),
        });
      }
      return { p16Izleme: satirlar.length ? P16IzlemeSemasi.parse(satirlar) : null };
    },
    /** Pilot kare 4–5: karne + cümle (sefer bitince); açıkken `turBitmedi`. */
    karne(s, g) {
      const c = itkiSabitleri(s);
      const k = itkiKarnesi(g.turlar);
      const sayilan = g.turlar.map((t) => t.sonuc).filter((r): r is Record<string, unknown> => !!r && r.sayilir === true);
      const sira = ['DOGRUDAN', 'GERI_TEST', 'DINLENME', 'BASARISIZ'] as const;
      const cumle = g.durum === 'ACIK'
        ? p16TurBitmedi(c.tur)
        : sayilan.length
          ? p16Cumleleri({
              sayilan: sayilan.length, puanlanan: k.puanlanan, isabet: k.isabet, tembel: k.tembel, kararsiz: k.kararsiz,
              secilen: sira.map((y) => sayilan.filter((r) => r.secim === y).length).join('/'),
              piyasa: sira.map((y) => sayilan.filter((r) => r.yol === y).length).join('/'),
            })
          : null;
      // X209 (KARAR 149 değer değişimi, üç istemci ölçüldü): sefer AÇIKKEN `kazandi` null — tembel seçim oluşsa da tur bitmedi;
      // istemciler kare 5'i yalnız `kazandi` doluyken (biten sefer) çizer, sürerken «—» + `p16.karne.bos`.
      return ItkiKarnesiSemasi.parse({ ...k, kazandi: g.durum === 'ACIK' ? null : k.kazandi, cumle, puan: null });
    },
  };
}

/** Üretim eki (gerçek okuyucular). */
const itkiEki: KalipEki = itkiEkiKur(varsayilanP16Okuyuculari());

// ─── P17 · kabul-ret (S-P17-2) ──────────────────────────────────────────────

const kabulRetBolgeleri = (dv: unknown): KabulRetBolgesi[] => (dv as KabulRetTurDurumu | null)?.bolgeler ?? [];

/**
 * P17 olay cümlesi (pilot `toast(z)` :589-595; i18n `train:` kataloğu, Onay 248): değdi P04 anahtarıyla AYNI (bayt aynı, d2) ·
 * DÖNDÜ · GEÇTİ · TEPKİSİZ (`p2` = K) · SINANMADI (`p2` = EXPIRE saat) · VOID. «Okuman doğru/yanlış» kuyruğu ayrı anahtar,
 * istemci `dogru`dan ekler (d2 Q5). Bekleyende null.
 */
export function kabulRetOlayCumlesi(z: Pick<KabulRetBolgesi, 'side' | 'n' | 'st' | 'touchP'>, puanMumu: number, expireMs: number): CumleSatiri | null {
  const p1 = { tur: 'metin' as const, deger: `${z.side}${z.n}`, ondalik: 0 };
  switch (z.st) {
    case 'eval': return { anahtar: 'train:p04.olay.degdi', degerler: { p1, p2: { tur: 'fiyat', deger: z.touchP ?? null, ondalik: 0 }, p3: sayi(puanMumu) } };
    case 'held': return { anahtar: 'train:p17.olay.held', degerler: { p1 } };
    case 'broken': return { anahtar: 'train:p17.olay.broken', degerler: { p1 } };
    case 'flat': return { anahtar: 'train:p17.olay.flat', degerler: { p1, p2: sayi(puanMumu) } };
    case 'expired': return { anahtar: 'train:p17.olay.expired', degerler: { p1, p2: sayi(Math.round(expireMs / 3_600_000)) } };
    case 'void': return { anahtar: 'train:p17.olay.void', degerler: { p1 } };
    default: return null;
  }
}

/**
 * P17 görünür durum (S-P17-1 şeması): P04 bölge alanları (aynı ad ve anlam) + okuma · kilit ölçüleri · doğru okuma · olay;
 * `sayac` (Q3) · `atr` (Q2: son kilidin ATR'si, yalnız o ATR'nin saati hâlâ canlı saatken — kapanmış 1h ATR saat içinde
 * değişmez; saat dönünce null, istemci önizlemenin canlı `atr`ını okur) · `kayitBekleniyor` (sıradaki 1m bir dakikadan uzun
 * süredir işlenmedi: işlem kaydı motor tavanında bekliyor). Hesap sunucuda; istemci saymaz (KARAR 61).
 */
export function kabulRetGorunurDurum(
  s: DersSabitleri, d: KabulRetTurDurumu, canli: CanliFiyat | null | undefined, sonIslenenMumMs: number | null, terminal: boolean,
): KabulRetGorunurDurum {
  const sb = kabulRetSabitleri(s);
  const bolgeler = [...d.bolgeler].sort((a, b) => a.n - b.n);
  const son = bolgeler[bolgeler.length - 1];
  const c = canli && canli.sembol === sb.SYM && canli.fiyat > 0 ? canli : null;
  const aktif = bolgeler.filter(kabulRetAktifMi);
  const ilkDakika = bolgeler.length ? Math.floor(Math.min(...bolgeler.map((z) => z.lockT)) / 60_000) * 60_000 : null;
  const siradakiKapanis = sonIslenenMumMs !== null ? sonIslenenMumMs + 2 * 60_000 - 1 : ilkDakika !== null ? ilkDakika + 60_000 - 1 : null;
  const kayitBekleniyor = !terminal && aktif.length > 0 && !!c && siradakiKapanis !== null && c.zamanMs > siradakiKapanis + MUM_GECIKME_MS + 60_000;
  return KabulRetGorunurDurumSemasi.parse({
    bolgeler: bolgeler.map((z) => {
      const ara = c && z.st === 'wait' ? (z.side === 'S' ? c.fiyat - z.y1 : z.y0 - c.fiyat) : null;
      return {
        id: z.id, n: z.n, round: z.round, y0: z.y0, y1: z.y1, side: z.side, st: z.st, okuma: z.okuma,
        ol: { fitil: z.ol.fitil, govde1: z.ol.govde1, govde4: z.ol.govde4, ziyaret: z.ol.ziyaret },
        lockT: z.lockT, bitisMs: z.st === 'wait' ? z.lockT + sb.EXPIRE : null,
        touchT: z.touchT ?? null, resT: z.resT ?? null, closes: z.closes ?? null,
        lockP: z.lockP, touchP: z.touchP ?? null, atr: z.atr, wAtr: z.wAtr, dAtr: z.dAtr, best: z.best ?? null,
        bestAtr: z.best === undefined ? null : z.best / z.atr,
        tutmaEsigi: z.side === 'S' ? z.y1 + sb.AWAY * z.atr : z.y0 - sb.AWAY * z.atr,
        kirilmaKapanisi: z.side === 'S' ? z.y0 : z.y1,
        puanMumu: sb.K,
        uzaklik: ara === null ? null : { fiyat: Math.max(0, ara), atr: Math.max(0, ara) / z.atr },
        dogru: z.dogru,
        olay: kabulRetOlayCumlesi(z, sb.K, sb.EXPIRE),
      };
    }),
    kayitBekleniyor,
    sayac: {
      acik: aktif.length,
      puanlanan: bolgeler.filter((z) => z.st === 'held' || z.st === 'broken' || z.st === 'flat').length,
      dogru: bolgeler.filter((z) => z.dogru === true).length,
      serbest: Math.max(0, BOLGE_KURAL_LITERALLERI.TUR_BOYU.deger - bolgeler.length),
    },
    atr: d.kilitAtr && c && d.kilitAtr.saatMs + sb.IVMS === Math.floor(c.zamanMs / sb.IVMS) * sb.IVMS ? d.kilitAtr.deger : null,
    turYeri: son ? siraninTurYeri(son.n, BOLGE_KURAL_LITERALLERI.TUR_BOYU.deger) : null,
    canli: c ? { fiyat: c.fiyat, zamanMs: c.zamanMs } : null,
  });
}

/**
 * Orkestra 11-07 Q1 · `GET /sefer/:id/onizleme` (P17): kilitten ÖNCE taslak kartı Server'dan — kıstırılmış aralık, taraf,
 * boy/uzaklık (ATR), ret nedeni (kilidin aynı sırası, ZIYARET_YOK dahil) ve kilidin açık olup olmadığı. Kilit sebebi sırası:
 * OFFLINE (canlı yok) → HAZIR_DEGIL (seri kısa/delikli/bayat ya da ATR yok) → TUR_DOLU → MAXZ. Veri yoksa alan null (409 değil).
 */
export async function kabulRetOnizlemesi(b: OnizlemeBaglami): Promise<KabulRetOnizlemeDto> {
  const q = KabulRetOnizlemeSorgusuSemasi.safeParse(b.sorgu);
  if (!q.success) throw gecersiz('query: a, b, dokunus (together) only', { alanlar: q.error.issues.map((i) => i.path.join('.')) });
  const s = kabulRetSabitleri(b.sabitler);
  const [canliHam, m1, m4, acik] = await Promise.all([
    b.canli(s.SYM), b.kapanmisMumlar(s.SYM, s.IV, s.NK), b.kapanmisMumlar(s.SYM, s.IV4, s.NK4), b.acikTur ? b.acikTur() : Promise.resolve(null),
  ]);
  const canli = canliHam && canliHam.fiyat > 0 ? canliHam : null;
  let seri: ReturnType<typeof kabulRetSerileri> | null = null;
  try {
    if (m1 && m4) seri = kabulRetSerileri(s, m1, m4);
  } catch (e) {
    if (!(e instanceof TrainHatasi)) throw e;
  }
  if (seri && canli && !kabulRetTazeMi(s, seri.m1[seri.m1.length - 1]!.openTime, seri.m4[seri.m4.length - 1]!.openTime, canli.zamanMs)) seri = null;
  const zs = acik && !TERMINAL_TUR_DURUMLARI.has(acik.durum) ? kabulRetBolgeleri(acik.durumVerisi) : [];
  const aktif = zs.filter(kabulRetAktifMi).length;
  const serbest = Math.max(0, BOLGE_KURAL_LITERALLERI.TUR_BOYU.deger - zs.length);
  const neden = !canli ? 'OFFLINE' : !seri ? 'HAZIR_DEGIL' : serbest === 0 ? 'TUR_DOLU' : aktif >= s.MAXZ ? 'MAXZ' : null;
  const c = q.data;
  const taslak = c.a !== undefined && c.b !== undefined && canli && seri
    ? (() => {
      const t = kabulRetTaslagi(s, seri.atr, canli.fiyat, { a: c.a, b: c.b, dokunus: c.dokunus === '1' }, aktif, seri.m1, seri.m4);
      return { y0: t.sekil.y0, y1: t.sekil.y1, side: t.side, wAtr: t.wAtr, dAtr: t.dAtr, ret: serbest === 0 ? 'TUR_DOLU' as const : t.neden };
    })()
    : null;
  return KabulRetOnizlemeDtoSemasi.parse({
    kalip: 'kabul-ret', canli: canli ? { fiyat: canli.fiyat, zamanMs: canli.zamanMs } : null, atr: seri ? seri.atr : null,
    kilitAcik: neden === null, neden, serbest, taslak,
    // Kapı `kabulRetSerileri`: `m1.length <= CIZIM_MUM_ESIGI` reddedilir → gereken kapanmış mum eşik + 1.
    ...(neden === 'HAZIR_DEGIL' ? { kilitMum: BOLGE_KURAL_LITERALLERI.CIZIM_MUM_ESIGI.deger + 1 } : {}),
  });
}

const kabulRetEki: KalipEki = {
  seferTanimi(s) {
    const sb = kabulRetSabitleri(s);
    return { baslangicP1x: 0, hedefTur: 1, aralik: sb.IV, sembol: sb.SYM };
  },
  /**
   * d2: kart P04'ün `bolge` alanıyla («IV mum · en çok MAXZ bölge», pilot kare 1 rozetleri; aynı ad aynı şey). Plan ders 6
   * (P14 E4 b): kart kancası ATMAZ — sabit okunamazsa satır yok (`kartBolgesi` null görür; `GET /dersler` düşmez).
   */
  kartBolge: (s) => {
    try {
      return { aralik: metin(s, 'IV'), enCok: tamsayi(s, 'MAXZ') };
    } catch {
      return null as unknown as { aralik: string; enCok: number };
    }
  },
  /** d1 §0 Fiyat yolu: 1m mum açık bir bölgeye ya da dönme eşiğine uzanıyorsa o dakikanın işlem kaydı (pilot `needs`). */
  islemKaydiGerekir: (s, tur, mum) => kabulRetIslemKaydiGerekir(s, tur.durumVerisi as KabulRetTurDurumu, mum),
  gorunurDurum: (s, tur, canli) =>
    kabulRetGorunurDurum(s, tur.durumVerisi as KabulRetTurDurumu, canli, tur.sonIslenenMumMs, TERMINAL_TUR_DURUMLARI.has(tur.durum)),
  canliGorunur: true,
  /** R3-PLAN (c) · §4 S10: her bölge geçişi zile bir kayıt (P04 emsali; tekillik `kabul-ret:<id>:<durum>`, an değme/sonuç). */
  olayZilleri(s, onceki, sonraki) {
    const sb = kabulRetSabitleri(s);
    return bolgeGecisleri(kabulRetBolgeleri(onceki), kabulRetBolgeleri(sonraki)).flatMap(({ bolge: z, st }) => {
      const cumle = kabulRetOlayCumlesi({ ...z, st }, sb.K, sb.EXPIRE);
      const anMs = st === 'eval' ? z.touchT : z.resT;
      return cumle ? [{ olay: `kabul-ret:${z.id}:${st}`, cumle, ...(anMs === undefined ? {} : { anMs }), veri: { bolgeId: z.id, bolgeDurumu: st } }] : [];
    }).sort((a, b) => (a.anMs ?? 0) - (b.anMs ?? 0));
  },
  /** §4 S9: uykuda son kilitten 7 gün tek dönüş zili, 14 gün SURESI_DOLDU (P04 değerleri, `p17` anahtarları). */
  sureTavani(s, dv, simdi) {
    const t = kabulRetSureSabitleri(s);
    return sureTavaniOlaylari('kabul-ret', 'p17', 'adet', t, kabulRetSureDurumu(t, kabulRetBolgeleri(dv), simdi));
  },
  /** KARAR 149: `p17` zil anahtarları yalnız ders `yayinda` iken (P10 emsali; denetimli P17 eski build'e yeni anahtar yollamaz). */
  sureYalnizYayinda: true,
  sureSonucu: (_s, dv) => ({ ...kabulRetTurKarnesi(kabulRetBolgeleri(dv)), bolgeKayitlari: kabulRetBolgeleri(dv) }),
  /**
   * d2: istemci her bölgeyi aynı uçla yollar (`{cizim, okuma}`); sunucu turu seçer (açık tur 3 bölgeden azsa ona eklenir,
   * `eylem: 'karar'`, değilse yeni tur). ATR + kilit ölçüleri kapanmış son NK 1h ve NK4 4h'tan; bölge kimliği = tekrar anahtarı.
   */
  async istemciTurAc(b) {
    const g = KabulRetKarariSemasi.safeParse(b.karar);
    if (!g.success) throw gecersiz('Invalid zone body', { sorunlar: g.error.issues.map((i) => i.path.join('.')) });
    const s = kabulRetSabitleri(b.sabitler);
    const turlar = await b.turlar();
    const id = b.anahtar ?? randomUUID();
    const tekrar = turlar.find((t) => kabulRetBolgeleri(t.durumVerisi).some((z) => z.id === id));
    const sonTur = turlar[turlar.length - 1];
    if (!tekrar && bolgeTurDoluMu({
      sonTurBolgeSayisi: sonTur && !TERMINAL_TUR_DURUMLARI.has(sonTur.durum) ? kabulRetBolgeleri(sonTur.durumVerisi).length : null,
      hedefTur: b.hedefTur, bitenTur: b.bitenTur,
      acikTur: turlar.filter((t) => t.durum === 'BEKLIYOR' || t.durum === 'ACIK').length,
    })) throw kabulRetTurDoluHatasi();
    const [mumlar1h, mumlar4h] = await Promise.all([mumlarYaDaKapali(b, s.SYM, s.IV, s.NK), mumlarYaDaKapali(b, s.SYM, s.IV4, s.NK4)]);
    const tumu = turlar.flatMap((t) => kabulRetBolgeleri(t.durumVerisi));
    const karar = { id, cizim: g.data.cizim, okuma: g.data.okuma, baglam: { mumlar1h, mumlar4h, aktif: tumu.filter(kabulRetAktifMi).length, n: tumu.length + 1 } };
    if (tekrar) return { eylem: 'karar', turId: tekrar.id, karar };
    if (sonTur && !TERMINAL_TUR_DURUMLARI.has(sonTur.durum) && kabulRetBolgeleri(sonTur.durumVerisi).length < BOLGE_KURAL_LITERALLERI.TUR_BOYU.deger) {
      return { eylem: 'karar', turId: sonTur.id, karar };
    }
    return { eylem: 'ac', karar, idemKey: `kabul-ret:${b.seferId}:${id}` };
  },
  /** P04 emsali (541-c): iç karar sunucu bağlamı taşır; oyuncu `POST /tur/:id/karar` ile bölge kilitleyemez. */
  istemciKarari: () => {
    throw gecersiz('Zones are locked via POST /sefer/:id/tur; this round takes no client decision');
  },
  onizleme: kabulRetOnizlemesi,
  /** X58: P04 emsali — `istemciTurAc` bağlamı (`aktif` · `n` · hangi tur) kilit dışında kurulur (`bolgeAnlikImzasi`). */
  anlikImzasi: (turlar) => bolgeAnlikImzasi(turlar, kabulRetBolgeleri),
  /** Ders karnesi bütün seferlerin bölgelerinden (KARAR 147, P04 emsali). */
  dersTurlariGerekir: true,
  karne(s, g) {
    const sb = kabulRetSabitleri(s);
    const zs = (t: SeferTurOzeti) => (Array.isArray(t.sonuc?.bolgeKayitlari) ? (t.sonuc!.bolgeKayitlari as KabulRetBolgesi[]) : kabulRetBolgeleri(t.durumVerisi));
    const turZ = g.turlar.flatMap(zs);
    const dersZ = g.dersTurlari.flatMap(zs);
    const { kapandi, ...tur } = kabulRetTurKarnesi(turZ);
    const ders = kabulRetDersKarnesi(dersZ);
    // X59 (P04 · P09 · P10 emsali, KARAR 61): süre tavanıyla kapanan sefer — sunucunun sebep satırı; «cümle 3 bölgelik turdan
    // sonra gelir» sözü artık doğru değil (sefer bitti) → tur cümlesi yok, yerine sebep satırı.
    const sure = g.durum === 'SURESI_DOLDU' ? kabulRetSureSabitleri(s) : null;
    const sureSatiri = sure ? { anahtar: 'train:p17.sure.kapandi', degerler: { p1: sayi(tur.okunan), p2: sayi(GUN_SAY(sure.IDLE_CLOSE_MS)) } } : null;
    return {
      tur: KabulRetTurKarnesiSemasi.parse({
        ...tur, cumle: kapandi || sureSatiri ? null : p17TurBitmedi(BOLGE_KURAL_LITERALLERI.TUR_BOYU.deger), puan: null, ...(sureSatiri ? { sureSatiri } : {}),
      }),
      ders: KabulRetKarnesiSemasi.parse({ ...ders, cumle: ders.puanlanan >= KABUL_RET_KARNE_ESIGI ? p17Cumleleri(kabulRetCumleGirdisi(sb, dersZ)) : null, puan: null }),
      puan: null,
    };
  },
};

// ─── P18 · akis (S-P18-2) ──────────────────────────────────────────────────

const akisKartlari = (dv: unknown): AkisKarti[] => (dv as AkisTurDurumu | null)?.kartlar ?? [];

/**
 * X63 · P18 olay cümlesi: yalnız SUNUCUNUN kapattığı kart sonuçları (oyuncunun kilidi KİLİTLİ zil değil, ekranda görür).
 * `train:p18.olay.*` — nodata (kayıt tavanı, ölçü yok) · offline (ölçü var ama canlı akış kopuk: çağrı zamanlanamadı /
 * çağrı bayatken bitti) · secilmedi (çağrı canlıyken seçimsiz bitti). p1 kart sırası, p2 sembol.
 */
export function akisOlayCumlesi(k: Pick<AkisKarti, 'n' | 'sym' | 'durum' | 'voidNeden'>): CumleSatiri | null {
  const degerler = { p1: sayi(k.n), p2: metinDegeri(k.sym) };
  if (k.durum === 'SECILMEDI') return { anahtar: 'train:p18.olay.secilmedi', degerler };
  if (k.durum === 'VOID' && k.voidNeden) return { anahtar: `train:p18.olay.${k.voidNeden}`, degerler };
  return null;
}

/** X63: etkin (PENCERE/KAYIT/CAGRI) → SEÇİLMEDİ/VOID geçişi zile bir kayıt (tekil `akis:<n>:<durum>`, an = bitiş), push yok (KARAR 138). */
export function akisOlayZilleri(onceki: unknown, sonraki: unknown): KalipZilOlayi[] {
  const eski = new Map(akisKartlari(onceki).map((k) => [k.n, k.durum]));
  return akisKartlari(sonraki)
    .filter((k) => { const e = eski.get(k.n); return e === 'PENCERE' || e === 'KAYIT' || e === 'CAGRI'; }) // etkin olan (öncekinde yoksa geçiş değil); cümle yalnız terminal sonuçta
    .sort((p, q) => (p.bitisMs ?? 0) - (q.bitisMs ?? 0) || p.n - q.n)
    .flatMap((k) => {
      const cumle = akisOlayCumlesi(k);
      return cumle ? [{ olay: `akis:${k.n}:${k.durum}`, cumle, ...(k.bitisMs === null ? {} : { anMs: k.bitisMs }), veri: { kartN: String(k.n), kartDurumu: k.durum } }] : [];
    });
}
const akisDurumu = (dv: unknown): AkisTurDurumu => ({ kartlar: akisKartlari(dv) });
/** Bu seferin etkin kartlarının pencereleri (hüküm gizliliği: üç sembolde birden). */
const etkinPencereler = (turlar: readonly { durumVerisi: unknown }[]) => new Set(turlar.flatMap((t) => akisKartlari(t.durumVerisi)).filter(akisEtkinMi).map((k) => k.W));
const okumaDizisi = (f: (o: 'H' | 'A' | 'D' | 'B') => number) => (['H', 'A', 'D', 'B'] as const).map(f).join('/');

/**
 * Kartın ölçüsü (kapanış sonrası; S-P18-M okuyucusu): 15m `ATR_LOOK + 1` mum (W'dan önceki ATR dilimi + W) ve W'nin 15 × 1m'si.
 * Okuma eksik / delikli / v = 0 → null (deneme sayılır; tavanda VOID nodata).
 */
async function akisKartOlcusu(c: AkisSabitleri, oku: (s: string, a: string, bas: number, n: number) => Promise<import('./mum.service').FarkMumu[] | null>, k: Pick<AkisKarti, 'sym' | 'W'>) {
  const [m15, m1] = await Promise.all([oku(k.sym, c.aralik, k.W - c.atrLook * c.winMs, c.atrLook + 1), oku(k.sym, '1m', k.W, c.winMs / c.iv1Ms)]);
  if (!m15 || !m1) return null;
  return akisOlc(c, k.W, m15.find((m) => m.acilisMs === k.W) ?? null, m1, akisAtr(c, m15, k.W));
}

/** Piyasa satırı gizlilik süzgecinden geçer mi (d1 E2 + K4): kapanış + DUE_MS ∧ bu seferde W'nin etkin kartı yok. */
const acikSatir = (c: AkisSabitleri, simdiMs: number, etkin: ReadonlySet<number>) => (x: AkisPiyasaSatiri) => akisHukumAcikMi(c, x.W, simdiMs, etkin);

/** X104 (Y8): P18 tik başına ayrı ağ payı = sembol sayısı (aynı pencerede her sembole bir ölçü); K1 N = 50'de son 1 sn P10 sırasıydı. */
export const AKIS_BEKLEYEN_PAYI = 3;

/**
 * S-P18-2 (P18-PLAN §3 · d1 E1/E2/K4/K7). Sefer = 1 tur (`0, 1, '-'`, ikili emsali); oyuncunun iki eylemi de `POST /sefer/:id/tur`
 * (`kart` → ilk kartta `ac`, sonra `karar`; `sec` → `karar`). Kart geçişleri `bekleyenleriDene`de (motor tur durumu ACIK). Canlı
 * tazelik KARTIN sembolünden (kalıbın okuyucusu, `p18.okuma.ts`): turun sembolü ilk kartınkidir. `tekAcikTur` TANIMLANMAZ —
 * kartlar aynı açık tura eklenir; motorun «açık tur varsa ret» kapısı ikinci kartı reddederdi (tek etkin kart kuralı kalıpta, 409).
 */
export function akisEkiKur(o: AkisOkuyuculari): KalipEki {
  /**
   * K1 (orkestra 11-08, Y8 yerine): tik içi ölçü paylaşımı. Ortak bütçenin birimi tik başına AĞ denemesidir; aynı (sembol, W) ölçüsü
   * zaten tek istektir. Aynı tikte (aynı `simdiMs`) aynı (sembol, W)'yi bekleyen kartlar tek hak + tek okumayı paylaşır; anahtar
   * sembol ve W'yi taşır (kart başka sembolün / pencerenin sonucunu alamaz). Okuma null / hata → paylaşan her kart kendi okusaydı
   * nasıl olacaksa öyle (deneme sayılır). Hak alınamazsa bellek yazılmaz (sonraki kart kendi hakkını dener).
   */
  let tikOlcu: { simdiMs: number; olcu: Map<string, Promise<AkisOlcusu | null | 'suruyor'>> } = { simdiMs: -1, olcu: new Map() };
  return {
    seferTanimi(s) {
      akisSabitleri(s); // eksik/bozuk sabit → RangeError (ders listeden düşer, liste düşmez — plan ders 6)
      return { baslangicP1x: 0, hedefTur: 1, aralik: '-' };
    },
    /** Kart `akis`: «6 PENCERE · 3 COIN · 15DK» (`train:p18.kart.sefer`); ATMAZ (`kartAkisi` sarar). */
    kartAkis(s) {
      const c = akisSabitleri(s);
      return { sayi: c.tur, sembolSayisi: c.semboller.length, aralik: c.aralik };
    },
    /** X63: sunucunun kapattığı kart sonuçları (VOID nodata · VOID offline · SEÇİLMEDİ) zile bir kayıt; KİLİTLİ zil değil. */
    olayZilleri: (_s, onceki, sonraki) => akisOlayZilleri(onceki, sonraki),
    gorunurDurum(s, tur) {
      const c = akisSabitleri(s);
      const d = akisDurumu(tur.durumVerisi);
      const sayilan = akisSayilanlar(d.kartlar).length;
      return AkisGorunurDurumSemasi.parse({ ...akisGorunurDurum(c, d), turYeri: sayilan ? siraninTurYeri(sayilan, c.tur) : null });
    },
    /**
     * İki eylem (plan §3 «Pencere ve açılış» · «Seçim»): `kart` — W sunucu saatinden; kartın sembolü çevrimdışıysa 409
     * MARKET_OFFLINE (ara hâl 2); kapı (tek etkin kart · pencere başına tek kart) okumadan önce de sorulur, kalıp kilit altında
     * yeniden sorar. İlk kartın idem anahtarı sembolsüz `p18:<sefer>:<W>`. `sec` — kartın sembolü bayatsa 409 MARKET_OFFLINE
     * (kalıptan önce); süre ve seçim kapısı kilit içindeki anla `kararVer`de.
     */
    async istemciTurAc(b) {
      const g = AkisKarariSemasi.safeParse(b.karar);
      if (!g.success) throw gecersiz('Invalid card body', { sorunlar: g.error.issues.map((i) => i.path.join('.')) });
      const c = akisSabitleri(b.sabitler);
      const turlar = await b.turlar();
      const son = turlar[turlar.length - 1];
      if (son && TERMINAL_TUR_DURUMLARI.has(son.durum)) throw new TrainHatasi('ROUND_CLOSED', 'Round is closed', { durum: son.durum });
      const kartlar = son ? akisKartlari(son.durumVerisi) : [];
      const canliKapisi = async (sym: string) => {
        if (!(await o.canli(sym, b.simdiMs))) throw new TrainHatasi('MARKET_OFFLINE', 'Live price is stale', { sym });
      };
      // Aynı Idempotency-Key (ağ tekrarı): kalıp no-op'u (`akisKartEkle` / `akisSec` anahtarı görür), kapı ve canlı sorulmaz.
      // N1 (DENETIM-INIS-IP18): tekrar AYNI eylemdir — kartın anahtarı yalnız `kart`ı, seçimin anahtarı yalnız `sec`i yutar. Eylemden
      // bağımsız eşleşme, düşen kart isteğinin anahtarıyla gelen seçimi «kart tekrarı» sayıp yutuyordu (ve tersi: kart, seçim tekrarı).
      const tekrar = b.anahtar
        ? kartlar.find((k) => (g.data.islem === 'kart' ? k.anahtar : k.secimAnahtari) === b.anahtar)
        : undefined;
      if (son && tekrar) {
        const karar = g.data.islem === 'kart'
          ? { islem: 'kart' as const, sym: tekrar.sym, W: tekrar.W, kapandi: false, simdiMs: tekrar.acilisMs, anahtar: b.anahtar }
          : { islem: 'sec' as const, okuma: tekrar.secim!, anahtar: b.anahtar };
        return { eylem: 'karar', turId: son.id, karar };
      }
      if (g.data.islem === 'kart') {
        const { W, kapandi } = akisAcilisPenceresi(c, b.simdiMs);
        akisKartKapisi(c, kartlar, g.data.sym, W);
        await canliKapisi(g.data.sym);
        const karar = { islem: 'kart' as const, sym: g.data.sym, W, kapandi, simdiMs: b.simdiMs, anahtar: b.anahtar };
        // İ2 (DENETIM-INIS-SP18-2): idem anahtarı sembolsüz + istemcinin anahtarı. Yalnız `p18:<sefer>:<W>` olsaydı motorun idem ikizi
        // (anlık kapısından ÖNCE) eşzamanlı ikinci karta birincinin turunu 200 ile verirdi; doğrusu anlık kapısından 409 KART_ACIK.
        return son ? { eylem: 'karar', turId: son.id, karar } : { eylem: 'ac', karar, idemKey: `p18:${b.seferId}:${W}:${b.anahtar ?? randomUUID()}` };
      }
      const cagri = kartlar.find((k) => k.durum === 'CAGRI');
      if (!son || !cagri) throw new TrainHatasi('WINDOW_CLOSED', 'No reading call is open', { durum: kartlar.find(akisEtkinMi)?.durum ?? null });
      await canliKapisi(cagri.sym);
      return { eylem: 'karar', turId: son.id, karar: { islem: 'sec' as const, okuma: g.data.okuma, anahtar: b.anahtar } };
    },
    /** `POST /tur/:id/karar` oyuncuya kapalı: iki eylem de `POST /sefer/:id/tur`dan (ikili emsali). */
    istemciKarari: () => {
      throw gecersiz('Cards open and lock through the campaign round endpoint');
    },
    /**
     * İ2 (X58 deseni, P04 · P17 emsali): `istemciTurAc`ın kilit dışında okuduğu anlık = tur kimliği + durumu + kartların n|W|durum
     * dizisi. Kilit altında farklıysa (eşzamanlı ikinci istek) istek taze okumayla kurulur → 409 KART_ACIK (sefer bitti yanılgısı yok).
     */
    anlikImzasi: (turlar) => turlar.map((t) => [t.id, t.durum, ...akisKartlari(t.durumVerisi).map((k) => `${k.n}|${k.W}|${k.durum}`)].join(' ')).join('\n'),
    /** Turun `karar`ı ilk kartın açılışıdır: istemciye sembol + pencere (hüküm yok). */
    kararGorunur: (k) => (k.islem === 'kart' ? { islem: 'kart', sym: k.sym, W: k.W } : { islem: k.islem, okuma: k.okuma }),
    /**
     * Kart geçişleri (tablo): etkin kartın sıradaki işi. `olc` ağa gider (tikin bütçesinden bir hak; bağlamın fark okuyucusu, zaman
     * aşımlı); `canli` / `sure` ağsız. Canlı kartın sembolünden. İş yoksa null (ağ yok). Terminal kart okunmaz (X51 N3).
     */
    async bekleyenleriDene(b) {
      const c = akisSabitleri(b.sabitler);
      const d = akisDurumu(b.tur.durumVerisi);
      const i = d.kartlar.findIndex(akisEtkinMi);
      if (i < 0) return null;
      const k = d.kartlar[i]!;
      const is = akisBekleyenIs(c, k, b.simdiMs, MUM_GECIKME_MS);
      if (!is) return null;
      let olcu: AkisOlcusu | null = null;
      if (is === 'olc') {
        if (tikOlcu.simdiMs !== b.simdiMs) tikOlcu = { simdiMs: b.simdiMs, olcu: new Map() };
        const anahtar = `${k.sym}|${k.W}`;
        let p = tikOlcu.olcu.get(anahtar);
        if (!p) {
          if (!b.butce.al()) return null; // ortak tik tavanı doldu → sonraki tik
          p = akisKartOlcusu(c, b.farkMumlari, k).catch((e): null | 'suruyor' => (e instanceof FarkOkumasiSuruyor ? 'suruyor' : null));
          tikOlcu.olcu.set(anahtar, p);
        }
        const okunan = await p;
        if (okunan === 'suruyor') return null; // X103: okuma sürüyor, deneme yazılmaz; sonraki tikte aynı okuma sorulur
        olcu = okunan;
      }
      const canli = await o.canli(k.sym, b.simdiMs).catch(() => null);
      return akisDenemeAdimi(c, { durum: b.tur.durum, durumVerisi: d }, i, { olcu, canli }, b.simdiMs);
    },
    /** Tarama yalnız etkin kartı olan turları okur (jsonb @>; `etkin` damgası kalıpta). */
    bekleyenSuzgeci: { yol: ['durumVerisi', 'kartlar'], icerir: [{ etkin: true }] },
    bekleyenPayi: AKIS_BEKLEYEN_PAYI,
    /** (i) KARAR 32: seri günü = ROUND'uncu sayılan kartın kilit anı. */
    turKararAni: (s, dv) => akisTurKararAni(akisSabitleri(s), akisDurumu(dv)),
    /** KARAR 149: `p18` zil anahtarları yalnız ders `yayinda` iken. */
    sureYalnizYayinda: true,
    /** Süre tavanı (ikili emsali, P09 EXPIRE d1): son kart bitiminden 7 gün tek dönüş zili · 14 gün SURESI_DOLDU; etkin kart varken işlemez. */
    sureTavani(s, dv, simdi) {
      const t = sureSabitleri(s, 'akis');
      const ks = akisKartlari(dv);
      const d = yarimTurSuresi(t, ks.map((k) => ({ lockT: k.bitisMs ?? k.acilisMs, aktif: akisEtkinMi(k) })), simdi);
      return sureTavaniOlaylari('akis', 'p18', 'sayilan', t, d && { ...d, adet: akisSayilanlar(ks).length });
    },
    sureSonucu: (s, dv) => ({ ...akisTurKarnesi(akisSabitleri(s), akisKartlari(dv)), kartKayitlari: akisKartlari(dv) }),
    /** Piyasa tablosu (`PIYASA_PENCERESI` × 3 sembol), gizlilik kuralıyla; bir sembol okunamazsa null (OFFLINE). */
    async onizleme(b) {
      const c = akisSabitleri(b.sabitler);
      const acik = b.acikTur ? await b.acikTur() : null;
      const etkin = etkinPencereler(acik && !TERMINAL_TUR_DURUMLARI.has(acik.durum) ? [acik] : []);
      const okumalar = await Promise.all(c.semboller.map((x) => akisPiyasa(c, o, x, b.simdiMs)));
      const piyasa = okumalar.every((x) => x !== null) ? okumalar.flatMap((x) => x!.satirlar.filter(acikSatir(c, b.simdiMs, etkin))) : null;
      return AkisOnizlemeDtoSemasi.parse({ kalip: 'akis', piyasa, piyasaPayi: piyasa ? akisPiyasaPayi(piyasa) : null });
    },
    /**
     * P18 nöbeti (pilot kare 2): sembol başına son 60 dk 1m (fiyat çizgisi) + pencere şeritleri (her 15m başında 0) · oluşan pencerenin
     * ATR'si · son 5 pencerenin hükmü (gizlilikle). Y1-a: oluşan dakikanın kısmi noktası AYRI okuyucudan (`o.olusan`, oluşan mum)
     * gelir ve yalnız `olusan`a gider; şerit, mumlar ve hükümler kapanmış-mum okuyucusundan değişmeden kalır.
     */
    async bekleme(b) {
      const c = akisSabitleri(b.sabitler);
      const etkin = etkinPencereler(b.turlar.filter((t) => t.kalip === 'akis' && !TERMINAL_TUR_DURUMLARI.has(t.durum)));
      const satirlar = [];
      for (const sym of c.semboller) {
        const hazir1 = sonHazirMumMs('1m', b.simdiMs);
        const [m1, p, ol] = await Promise.all([
          o.fark(sym, '1m', hazir1 - 59 * c.iv1Ms, 60, b.simdiMs).catch(() => null),
          akisPiyasa(c, o, sym, b.simdiMs),
          o.olusan ? o.olusan(sym, '1m', b.simdiMs).catch(() => null) : Promise.resolve(null),
        ]);
        if (!m1 && !p) continue;
        let toplam = 0;
        const serit = (m1 ?? []).map((m) => {
          if (m.acilisMs % c.winMs === 0) toplam = 0;
          const a = Number(m.takerAlis);
          toplam += a - (Number(m.hacim) - a);
          return { dakikaMs: m.acilisMs, birikimli: toplam };
        });
        satirlar.push({
          sembol: sym,
          atr: p?.atr ?? null,
          mumlar: (m1 ?? []).map((m) => ({ dakikaMs: m.acilisMs, o: Number(m.o), h: Number(m.h), l: Number(m.l), c: Number(m.c) })),
          serit,
          olusan: akisOlusanNoktasi(c, m1 ?? [], ol),
          hukumler: p ? p.satirlar.filter(acikSatir(c, b.simdiMs, etkin)).slice(-5) : [],
          // X223: oluşan pencerenin ölçüsü (pilot `liveWin`); aynı okumalardan, ek ağ isteği yok.
          pencere: akisOlusanPenceresi(c, m1 ?? [], ol, p?.atr ?? null),
        });
      }
      return { p18Izleme: satirlar.length ? P18IzlemeSemasi.parse(satirlar) : null };
    },
    /** T1 (orkestra 11-08 · plan §3 ders 13): ders karnesi oyuncunun bütün P18 seferlerinden (ikili · P17 emsali). */
    dersTurlariGerekir: true,
    /**
     * Pilot kare 5: tur karnesi (tur = sefer) + ders karnesi (bütün seferler) + `puan: null`. Tur cümlesi: açıkken `turBitmedi`,
     * KAPANDI'da sonuç, SURESI_DOLDU'da yok (rozet + süre satırı, İ1). Ders cümlesi sayılan ≥ ROUND olunca (aynı anahtarlar).
     */
    karne(s, g) {
      const c = akisSabitleri(s);
      const kartlar = (t: SeferTurOzeti) => (Array.isArray(t.sonuc?.kartKayitlari) ? (t.sonuc!.kartKayitlari as AkisKarti[]) : akisKartlari(t.durumVerisi));
      const cumleOf = (k: ReturnType<typeof akisTurKarnesi>) => (k.sayilan && k.tembel
        ? p18Cumleleri({ sayilan: k.sayilan, isabet: k.isabet, tembel: k.tembel, secilen: okumaDizisi((x) => k.secim[x].n), piyasa: okumaDizisi((x) => k.piyasa[x]) })
        : null);
      const tk = akisTurKarnesi(c, g.turlar.flatMap(kartlar));
      const tur = g.durum === 'ACIK'
        // X220 (X209 kalıbı · KARAR 149 değer değişimi, üç istemci ölçüldü): sefer AÇIKKEN `kazandi` null — tembel oluşsa da tur
        // bitmedi; iOS/web/RN «ROUND WON» satırını yalnız `kazandi` doluyken çizer.
        ? { ...tk, kazandi: null, cumle: p18TurBitmedi(c.tur), puan: null }
        : g.durum === 'SURESI_DOLDU'
          // İ1 (P10 emsali): süre tavanıyla kapanan tur rozet + süre satırı taşır (anahtar Onay 250'de); tur cümlesi yok.
          ? { ...tk, cumle: null, puan: null, rozet: 'SURESI_DOLDU' as const, sureSatiri: { anahtar: 'train:p18.sure.kapandi', degerler: { p1: sayi(tk.sayilan), p2: sayi(GUN_SAY(sureSabitleri(s, 'akis').IDLE_CLOSE_MS)) } } }
          : { ...tk, cumle: cumleOf(tk), puan: null };
      const dk = akisTurKarnesi(c, g.dersTurlari.flatMap(kartlar));
      const ders = { ...dk, cumle: dk.sayilan >= c.tur ? cumleOf(dk) : null, puan: null, sefer: g.dersTurlari.filter((t) => akisSayilanlar(kartlar(t)).length > 0).length };
      return AkisKarnesiSemasi.parse({ tur, ders, puan: null });
    },
  };
}

/** Üretim eki (gerçek okuyucular). */
const akisEki: KalipEki = akisEkiKur(varsayilanAkisOkuyuculari());

// ─── KAYIT ──────────────────────────────────────────────────────────────────

/** Kalıp → bağları. Kalıp nesnesi değişmez; kayıt onu eklerle birleştirir. */
export const KALIP_BAGLARI: ReadonlyArray<readonly [HerhangiKalip, KalipEki]> = [
  [tpSlKalibi, tpSlEki],
  [sinyalSeferiKalibi, p02Eki],
  [cagriKalibi, cagriEki],
  [bolgeKalibi, bolgeEki],
  [zamanaYaymaKalibi, zamanaYaymaEki],
  [likiditeKalibi, likiditeEki],
  [tasfiyeKalibi, tasfiyeEki],
  [rejimKalibi, rejimEki],
  [ikiliKalibi, ikiliEki],
  [sikismaKalibi, sikismaEki],
  [itkiKalibi, itkiEki],
  [kabulRetKalibi, kabulRetEki],
  [akisKalibi, akisEki],
];

/**
 * Blok 532: ders kartının `sunucuAcar`ı — kalıp ekinin `sunucuAcar(sabitler)`ı; tanımlı değilse false
 * (turu oyuncu açar). İstemci kalıp adından türetmez.
 */
export function sunucuAcarMi(kalip: Pick<KalipEki, 'sunucuAcar'> | null | undefined, sabitler: DersSabitleri): boolean {
  return kalip?.sunucuAcar?.(sabitler) === true;
}

/**
 * P06 kapanış Z1: ders kartının `yayma`sı — kalıp ekinin `kartYayma(sabitler)`ı; tanımlı değilse null.
 * Aralık kartın anahtar kümesinde değilse (`YAYMA_ARALIKLARI`) hata: uydurma ya da anahtarsız süre yok.
 */
export function kartYaymasi(kalip: Pick<KalipEki, 'kartYayma'> | null | undefined, sabitler: DersSabitleri): { parca: number; aralik: YaymaAraligi } | null {
  const y = kalip?.kartYayma?.(sabitler);
  if (!y) return null;
  if (!(YAYMA_ARALIKLARI as readonly string[]).includes(y.aralik)) throw new RangeError(`train: kart yayma aralığı ${y.aralik}`);
  return { parca: y.parca, aralik: y.aralik as YaymaAraligi };
}

/**
 * P09-PLAN §4 S4: ders kartının `okuma`sı — kalıp ekinin `kartOkuma(sabitler)`ı; tanımlı değilse null.
 * İki kart üreticisi (`tur.service` · `ilerleme.service`) bu tek yerden okur. Sayılar tamsayı değilse hata (uydurma saat yok).
 */
export function kartOkumasi(kalip: Pick<KalipEki, 'kartOkuma'> | null | undefined, sabitler: DersSabitleri): { sayi: number; pencereSaat: number } | null {
  const o = kalip?.kartOkuma?.(sabitler);
  if (!o) return null;
  if (!Number.isInteger(o.sayi) || o.sayi < 1 || !Number.isInteger(o.pencereSaat) || o.pencereSaat < 1) throw new RangeError(`train: kart okuma ${o.sayi} · ${o.pencereSaat} sa`);
  return { sayi: o.sayi, pencereSaat: o.pencereSaat };
}

/**
 * S-P04k (Onay 218): ders kartının `bolge`su — kalıp ekinin `kartBolge(sabitler)`ı; tanımlı değilse null. İki kart
 * üreticisi bu tek yerden okur. Aralık gerçek mum aralığı, sayı tamsayı değilse hata (uydurma birim yok).
 */
export function kartBolgesi(kalip: Pick<KalipEki, 'kartBolge'> | null | undefined, sabitler: DersSabitleri): { aralik: string; enCok: number } | null {
  const b = kalip?.kartBolge?.(sabitler);
  if (!b) return null;
  if (aralikMs(b.aralik) === null || !Number.isInteger(b.enCok) || b.enCok < 1) throw new RangeError(`train: kart bölge ${b.aralik} · ${b.enCok}`);
  return { aralik: b.aralik, enCok: b.enCok };
}

/**
 * P10-PLAN §4 S5: ders kartının `tahmin`i — kalıp ekinin `kartTahmin(sabitler)`ı; tanımlı değilse null. İki kart üreticisi
 * (`tur.service` · `ilerleme.service`) bu tek yerden okur. Sayı tamsayı ≥ 1 değilse hata (uydurma sayı yok).
 */
export function kartTahmini(kalip: Pick<KalipEki, 'kartTahmin'> | null | undefined, sabitler: DersSabitleri): { sayi: number } | null {
  const t = kalip?.kartTahmin?.(sabitler);
  if (!t) return null;
  if (!Number.isInteger(t.sayi) || t.sayi < 1) throw new RangeError(`train: kart tahmin ${t.sayi}`);
  return { sayi: t.sayi };
}

/**
 * X20 · S-P15-K: ders kartının `akisKapsam`ı — kalıp ekinin `kartAkisKapsam` kancası; kanca yoksa null (satır yok). İki kart
 * üreticisi bu tek yerden okur. ATMAZ (P14 E4 b): kanca atarsa ya da şekil bozuksa `{olcum: null}` («—»), liste düşmez.
 */
export async function kartAkisKapsami(
  kalip: Pick<KalipEki, 'kartAkisKapsam'> | null | undefined,
  sabitler: DersSabitleri,
  simdiMs: number,
): Promise<KartAkisKapsami | null> {
  if (!kalip?.kartAkisKapsam) return null;
  try {
    const k = await kalip.kartAkisKapsam({ sabitler, simdiMs });
    const p = AkisKapsamSemasi.safeParse(k);
    return { olcum: k !== null && p.success ? p.data : null };
  } catch {
    return { olcum: null };
  }
}

/** S-P12-3: ders kartının `aynaYeri`i — kalıp ekinin `kartAynaYeri(sabitler)`ı; tanımlı değilse null. İki kart üreticisi bu tek yerden okur. */
export function kartAynaYeri(kalip: Pick<KalipEki, 'kartAynaYeri'> | null | undefined, sabitler: DersSabitleri): 'ilerleme' | null {
  const a = kalip?.kartAynaYeri?.(sabitler) ?? null;
  if (a !== null && a !== 'ilerleme') throw new RangeError(`train: kart ayna yeri ${String(a)}`);
  return a;
}

/**
 * S-P16-M (P16-PLAN d1 E1 · kabul a): ders kartının `itki`si — kalıp ekinin `kartItki(sabitler)`ı; tanımlı değilse null.
 * İki kart üreticisi bu tek yerden okur. `GET /dersler` `try`'sız (P14 E4 b): kanca ATARSA ya da sayılar tamsayı ≥ 1 / aralık
 * tanınan mum değilse null döner — kart «—» der, sayı uydurulmaz, liste düşmez.
 */
export function kartItkisi(kalip: Pick<KalipEki, 'kartItki'> | null | undefined, sabitler: DersSabitleri): { sayi: number; sembol: number; aralik: string } | null {
  try {
    const t = kalip?.kartItki?.(sabitler);
    if (!t) return null;
    if (!Number.isInteger(t.sayi) || t.sayi < 1 || !Number.isInteger(t.sembol) || t.sembol < 1 || aralikMs(t.aralik) === null) return null;
    return { sayi: t.sayi, sembol: t.sembol, aralik: t.aralik };
  } catch {
    return null;
  }
}

/**
 * S-P18-2 (P18-PLAN §3 «Uçlar»): ders kartının `akis`ı — kalıp ekinin `kartAkis(sabitler)`ı; tanımlı değilse null. İki kart
 * üreticisi bu tek yerden okur; kanca ATARSA ya da sayılar tamsayı ≥ 1 / aralık tanınan mum değilse null (P14 E4 b, liste düşmez).
 */
export function kartAkisi(kalip: Pick<KalipEki, 'kartAkis'> | null | undefined, sabitler: DersSabitleri): { sayi: number; sembolSayisi: number; aralik: string } | null {
  try {
    const t = kalip?.kartAkis?.(sabitler);
    if (!t) return null;
    if (!Number.isInteger(t.sayi) || t.sayi < 1 || !Number.isInteger(t.sembolSayisi) || t.sembolSayisi < 1 || aralikMs(t.aralik) === null) return null;
    return { sayi: t.sayi, sembolSayisi: t.sembolSayisi, aralik: t.aralik };
  } catch {
    return null;
  }
}

/**
 * P11-PLAN §4 S5 (S-P11-1): ders kartının `mumSecimi`i — kalıp ekinin `kartMumSecimi(sabitler)`ı; tanımlı değilse ya da
 * ders mum seçtirmiyorsa null. İki kart üreticisi bu tek yerden okur. Tur tamsayı ≥ 1, iki aralık da tanınan mum olmalı (uydurma yok).
 */
export function kartMumSecimi(kalip: Pick<KalipEki, 'kartMumSecimi'> | null | undefined, sabitler: DersSabitleri): { tur: number; araliklar: string[] } | null {
  const m = kalip?.kartMumSecimi?.(sabitler);
  if (!m) return null;
  if (!Number.isInteger(m.tur) || m.tur < 1 || m.araliklar.length !== 2 || m.araliklar.some((a) => aralikMs(a) === null)) {
    throw new RangeError(`train: kart mum seçimi ${m.tur} · ${m.araliklar.join(',')}`);
  }
  return { tur: m.tur, araliklar: [...m.araliklar] };
}

/**
 * S-P14-2c (K7): ders kartının `adim`ı — kalıp ekinin `kartAdim(sabitler)`ı; tanımlı değilse ya da null ise null. Aralık kartın
 * anahtar kümesinde değilse (`ADIM_ARALIKLARI`) hata: anahtarsız süre yok.
 */
export function kartAdimi(kalip: Pick<KalipEki, 'kartAdim'> | null | undefined, sabitler: DersSabitleri): { sayi: number; aralik: AdimAraligi } | null {
  const a = kalip?.kartAdim?.(sabitler);
  if (!a) return null;
  if (!Number.isInteger(a.sayi) || a.sayi < 1 || !(ADIM_ARALIKLARI as readonly string[]).includes(a.aralik)) throw new RangeError(`train: kart adım ${a.sayi} · ${a.aralik}`);
  return { sayi: a.sayi, aralik: a.aralik as AdimAraligi };
}

let kayit: readonly KayitliKalip[] | null = null;
/** Ürün kaydı: her kalıp + bağları (TEK yer). Aynı kimlik iki kez → hata. */
export function trainKalipKaydi(): readonly KayitliKalip[] {
  if (kayit) return kayit;
  const gorulen = new Set<string>();
  kayit = KALIP_BAGLARI.map(([k, ek]) => {
    if (gorulen.has(k.id)) throw new RangeError(`train: kalıp iki kez kayıtlı: ${k.id}`);
    gorulen.add(k.id);
    return { ...k, ...ek } as KayitliKalip;
  });
  return kayit;
}
