/**
 * KAYNAK İZİ — oyundaki her sayının nereden geldiği (DERSLER KARAR 13, 2026-09-25)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Kayıt `src/content/sk/kaynak-izi/kayit.json`dadır (araştırma kopyası
 * `icerik/kaynak-izi/kayit.json`, sürüm 2 — bayt bayt aynı kopyalandı).
 * Ürün evi sunucudur: iOS kaydı buradan okur, kendi kopyasını tutmaz.
 *
 * ═══ OYUNCU YÜKÜ İÇ ALANI TAŞIMAZ ═════════════════════════════════════════
 * Kayıt, araştırmanın iç alanlarını da tutar: `kullanim` (dosya:satır
 * listesi), `kanit`, `karar_satiri` (defter yolu), `anahtar`, `olgu`,
 * `gercek_deger`, `tur`. Bunlar denetim içindir; oyuncuya gitmez. Yük
 * ALAN ALAN KURULUR (kopyala-sil değil): kayda yeni bir iç alan eklendiğinde
 * "silmeyi unuttum" diye sızamaz — yalnız burada adı yazılan alan çıkar.
 *
 * ═══ CANLI ÖLÇÜM UYDURULMAZ ═══════════════════════════════════════════════
 * `/sk/kaynak-izi/:kod/canli` kayıttaki uca GERÇEKTEN gider. Ölçer bir izin
 * listesidir (bugün tek: `binance_percent_price_by_side`); kayıtta başka ad
 * yazıyorsa ölçülmez. Uç 5 sn içinde cevap vermez, hata verir ya da süzgeç
 * cevapta yoksa sonuç `null` döner ve HTTP katmanı bunu OFFLINE'a çevirir.
 * Önbellek, varsayılan değer, "son bilinen" yok: sayı ya ölçüldü ya yok.
 */
import logger from '../../core/config/logger';
import kayitDosyasi from '../../content/sk/kaynak-izi/kayit.json';

export interface IkiDil {
  en: string;
  tr: string;
}

export type KaynakDurumu = 'DOGRULANDI' | 'READER_KARARI' | 'UYUSMUYOR' | 'DOGRULANAMADI';

/** Kayıttaki bir satır — iç alanlar dahil (yalnız sunucu içi). */
export interface HamKayit {
  kod: string;
  anahtar: string;
  kategori: string;
  tur: string;
  durum: KaynakDurumu;
  olgu: string;
  gercek_deger: string | null;
  kaynak: {
    ad: string;
    url: string | null;
    erisim_tarihi: string | null;
    /** `sonuc` araştırma kaydıdır (dokunulmaz); oyuncuya `sonuc_dil` gider. */
    canli_olcum: { endpoint: string; saat_utc: string; sonuc: string; sonuc_dil: IkiDil } | null;
    karar_satiri: string | null;
  };
  kanit: string;
  kullanim: unknown[];
  balon: { kisa: IkiDil; kaynak: IkiDil; oyunda: IkiDil | null; gercekte: IkiDil | null };
  canli?: { olcer: string; sembol: string; uc: string };
  gercek_karsilik?: {
    olgu: string;
    durum: string;
    url: string | null;
    erisim_tarihi: string | null;
    metin: IkiDil;
  };
}

export interface HamKayitDosyasi {
  surum: number;
  kod_kurali: { onekler: Record<string, string> };
  kayitlar: HamKayit[];
}

/** Oyuncuya giden satır — `API.md` sözleşmesi, alan alan. */
export interface OyuncuKaydi {
  kod: string;
  kategori: string;
  durum: KaynakDurumu;
  balon: { kisa: IkiDil; kaynak: IkiDil; oyunda: IkiDil | null; gercekte: IkiDil | null };
  belge: { url: string; erisim_tarihi: string | null } | null;
  olcum: { saat_utc: string; sonuc: IkiDil } | null;
  gercek_karsilik: { url: string | null; erisim_tarihi: string | null; metin: IkiDil } | null;
  canli: boolean;
}

export interface OyuncuYuku {
  surum: number;
  kayitlar: OyuncuKaydi[];
}

export const KAYIT: HamKayitDosyasi = kayitDosyasi as unknown as HamKayitDosyasi;

const iki = (d: IkiDil): IkiDil => ({ en: d.en, tr: d.tr });

export function oyuncuKaydi(k: HamKayit): OyuncuKaydi {
  const kaynak = k.kaynak;
  const gk = k.gercek_karsilik;
  return {
    kod: k.kod,
    kategori: k.kategori,
    durum: k.durum,
    balon: {
      kisa: iki(k.balon.kisa),
      kaynak: iki(k.balon.kaynak),
      oyunda: k.balon.oyunda ? iki(k.balon.oyunda) : null,
      gercekte: k.balon.gercekte ? iki(k.balon.gercekte) : null,
    },
    belge: kaynak.url ? { url: kaynak.url, erisim_tarihi: kaynak.erisim_tarihi } : null,
    olcum: kaynak.canli_olcum
      ? { saat_utc: kaynak.canli_olcum.saat_utc, sonuc: iki(kaynak.canli_olcum.sonuc_dil) }
      : null,
    gercek_karsilik: gk ? { url: gk.url, erisim_tarihi: gk.erisim_tarihi, metin: iki(gk.metin) } : null,
    canli: Boolean(k.canli?.olcer),
  };
}

/** `GET /sk/kaynak-izi` gövdesi. Kayıt modül yüklenirken bir kez okunur. */
const YUK: OyuncuYuku = {
  surum: KAYIT.surum,
  kayitlar: KAYIT.kayitlar.map(oyuncuKaydi),
};

export function oyuncuYuku(): OyuncuYuku {
  return YUK;
}

export function kayitBul(kod: string): HamKayit | undefined {
  return KAYIT.kayitlar.find((k) => k.kod === kod);
}

// ═══ CANLI ÖLÇER ══════════════════════════════════════════════════════════

/** Dış uç bu süre içinde cevap vermezse ölçüm yok sayılır (OFFLINE). */
export const CANLI_ZAMAN_ASIMI_MS = 5_000;

export interface CanliSonuc {
  kod: string;
  /** Cevabın geldiği an, UTC, `YYYY-MM-DD HH:MM:SS`. */
  saat_utc: string;
  sonuc: IkiDil;
  kayitla_ayni: boolean;
}

/**
 * Binance spot `PERCENT_PRICE_BY_SIDE` — kayıttaki karar değerleri
 * (plan §0.4 h.31 KARAR): alış 0,5–1,2 · satış 0,8–2.
 */
const H31_KARARI = { bidDown: 0.5, bidUp: 1.2, askDown: 0.8, askUp: 2 } as const;

/** Ölçerin gidebileceği kamu uç kökleri (Binance, anahtarsız GET). */
const BINANCE_KOKLERI = ['https://data-api.binance.vision/', 'https://api.binance.com/'];

const sayi = (v: unknown): number | null => {
  const n = typeof v === 'string' || typeof v === 'number' ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
};

const trSayi = (n: number) => String(n).replace('.', ',');

function utcSaat(d: Date): string {
  return d.toISOString().replace('T', ' ').slice(0, 19);
}

async function binancePercentPriceBySide(k: HamKayit): Promise<CanliSonuc | null> {
  const uc = k.canli?.uc ?? '';
  if (!BINANCE_KOKLERI.some((kok) => uc.startsWith(kok))) {
    logger.warn('sk.kaynakIzi.canli.ucIzinsiz', { kod: k.kod });
    return null;
  }
  const cevap = await fetch(uc, { signal: AbortSignal.timeout(CANLI_ZAMAN_ASIMI_MS) });
  if (!cevap.ok) {
    logger.warn('sk.kaynakIzi.canli.http', { kod: k.kod, status: cevap.status });
    return null;
  }
  const govde = (await cevap.json()) as {
    symbols?: Array<{ symbol?: string; filters?: Array<Record<string, unknown>> }>;
  };
  const sembol = govde.symbols?.find((s) => s.symbol === k.canli?.sembol);
  const suzgec = sembol?.filters?.find((f) => f.filterType === 'PERCENT_PRICE_BY_SIDE');
  if (!suzgec) {
    logger.warn('sk.kaynakIzi.canli.suzgecYok', { kod: k.kod });
    return null;
  }
  const bidDown = sayi(suzgec.bidMultiplierDown);
  const bidUp = sayi(suzgec.bidMultiplierUp);
  const askDown = sayi(suzgec.askMultiplierDown);
  const askUp = sayi(suzgec.askMultiplierUp);
  const dakika = sayi(suzgec.avgPriceMins);
  if (bidDown === null || bidUp === null || askDown === null || askUp === null) {
    logger.warn('sk.kaynakIzi.canli.suzgecEksik', { kod: k.kod });
    return null;
  }
  const an = utcSaat(new Date());
  const ayni =
    bidDown === H31_KARARI.bidDown &&
    bidUp === H31_KARARI.bidUp &&
    askDown === H31_KARARI.askDown &&
    askUp === H31_KARARI.askUp;

  const dk = dakika === null ? '' : `, avgPriceMins ${dakika}`;
  const karar = H31_KARARI;
  const en =
    `bid ${bidDown}–${bidUp}, ask ${askDown}–${askUp}${dk} ` +
    (ayni
      ? '(same as the recorded decision)'
      : `(differs from the recorded decision: bid ${karar.bidDown}–${karar.bidUp}, ask ${karar.askDown}–${karar.askUp})`);
  const tr =
    `alış ${trSayi(bidDown)}–${trSayi(bidUp)}, satış ${trSayi(askDown)}–${trSayi(askUp)}${dk} ` +
    (ayni
      ? '(kayıttaki kararla aynı)'
      : `(kayıttaki karardan farklı: alış ${trSayi(karar.bidDown)}–${trSayi(karar.bidUp)}, satış ${trSayi(karar.askDown)}–${trSayi(karar.askUp)})`);

  return { kod: k.kod, saat_utc: an, sonuc: { en, tr }, kayitla_ayni: ayni };
}

/** İzin listesi: kayıtta başka ölçer adı yazıyorsa ölçülmez. */
const OLCERLER: Record<string, (k: HamKayit) => Promise<CanliSonuc | null>> = {
  binance_percent_price_by_side: binancePercentPriceBySide,
};

export type CanliCevap =
  | { tur: 'BILINMEYEN' }
  | { tur: 'CANLI_YOK' }
  | { tur: 'OFFLINE' }
  | { tur: 'OLCULDU'; sonuc: CanliSonuc };

export async function canliOlc(kod: string): Promise<CanliCevap> {
  const k = kayitBul(kod);
  if (!k) return { tur: 'BILINMEYEN' };
  const olcer = k.canli?.olcer ? OLCERLER[k.canli.olcer] : undefined;
  if (!olcer) return { tur: 'CANLI_YOK' };
  try {
    const sonuc = await olcer(k);
    return sonuc ? { tur: 'OLCULDU', sonuc } : { tur: 'OFFLINE' };
  } catch (error) {
    logger.warn('sk.kaynakIzi.canli.hata', {
      kod,
      error: String((error as Error)?.message ?? error),
    });
    return { tur: 'OFFLINE' };
  }
}
