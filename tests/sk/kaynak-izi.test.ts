/**
 * KAYNAK İZİ NÖBETİ — kayıt, kod kuralı, oyuncu yükü, canlı ölçer
 * (DERSLER KARAR 13, 2026-09-25)
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  K1 — kayıt geçerli JSON, sürüm 2, 183 satır (S5-f: +SZK0XHNC BTC Fall geç bitiş; TS-3 2026-10-02: +6 kodsuz gold kaynağı, ODUL-TABLOSU-NOTU §7; TS-K 2026-10-02: +3 Train sunucu kuralı SZ1YFECZ · SZ1ZSKQ8 · SZXQEVMV; KARAR 48: +EOXH6TD0 P04 koşulu; P08-perp 2026-10-03: +2 FNV27F6M funding · FK0Z4763 perp fiyatı; C-P09 2026-11-02: +EP2GJ9NZ P09 rejim parametreleri; S-P09-4 2026-11-02: +SZDYJYT2 P09 yarım tur süre tavanı; 4c 2026-11-02: +SZGMA4E6 P04 yarım tur süre tavanı; C-P10 2026-11-05: +EP2RQY8R P10 ders sayıları · EPFR14KA P10 türetilmiş parametreler; C-P11 2026-11-06: +EPGP1Q31 P11 ücret ÷ R parametreleri; C-P12 2026-11-06: +EP6642J8 P12 kayıp aynası parametreleri; C-P14 2026-11-06: +EPG8RZZC P14 değerleme hızı parametreleri; C-P15 2026-11-06: +EPHQTNS7 P15 sıkışma parametreleri · FK9NED8F P15 perp sembolleri; C-P16 2026-11-07: +EP0VR6DF P16 itki parametreleri; C-P17 2026-11-07: +EP3Z3395 P17 kabul-ret parametreleri; C-P18 2026-11-07: +EPCXWBM7 P18 akış parametreleri); başlıktaki sayım satırlarla eşit.
 *  K2 — her `kod` kuraldan türer: ÖNEK[kategori] + SHA-256("kaynak-izi/v1|"
 *       + anahtar) ilk 4 bayt büyük uç, >> 2 (üst 30 bit), en anlamlıdan 5'er
 *       bit, alfabe "0123456789ABCDEFGHJKMNPQRSTVWXYZ". Kural BU DOSYADA
 *       bağımsız yazılı; servisin koduna bakmaz.
 *  K3 — `kod` ve `anahtar` tekil (çakışma 0).
 *  K4 — durum ↔ kanıt: DOGRULANDI → url + erişim tarihi · READER_KARARI →
 *       karar satırı · UYUSMUYOR → (url ya da karar satırı) ve balonda
 *       oyunda + gercekte iki dilde.
 *  K5 — balon.kisa en/tr ≤ 140 karakter, "simulat" yok.
 *  K5b — kayıtlı ölçümün oyuncu metni (`canli_olcum.sonuc_dil`) iki dilde (binlik ayırıcı yalnız kayıttaki ham sayıya açılır, Onay 244 E-1)
 *       dolu, EN'de Türkçe harf yok, EN/TR/araştırma `sonuc`unda sayı kümesi aynı.
 *  K6 — oyuncu yükü (`GET /sk/kaynak-izi`) sözleşmedeki alanları taşır,
 *       iç alanları (kullanim, kanit, karar_satiri, anahtar, olgu,
 *       gercek_deger, tur) HİÇBİR derinlikte taşımaz.
 *  K7 — `/canli`: OK yolu (kayıtla aynı / farklı), OFFLINE (hata, HTTP 5xx,
 *       süzgeç yok, GERÇEK 5 sn zaman aşımı), 404 bilinmeyen kod, 400 canlı
 *       ölçeri olmayan kayıt.
 *  K8 — VAKUM: bayrak kapalıyken iki uç da 404; açınca 200.
 *
 * ⚠ GERÇEK AĞ YOK: `fetch` her testten önce "çağrılırsa patla" diye
 *   değiştirilir; her test kendi cevabını açıkça kurar.
 */
import { createHash } from 'crypto';
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import kayit from '../../src/content/sk/kaynak-izi/kayit.json';
import { CANLI_ZAMAN_ASIMI_MS } from '../../src/features/sk/kaynak-izi.service';
import { SK_KAPI_BAYRAGI, SK_KAYNAK_IZI_BAYRAGI } from '../../src/features/sk/sk.service';
import { resetDatabase } from '../utils/resetDatabase';

type Dil = { en: string; tr: string };
type Ham = {
  kod: string;
  anahtar: string;
  kategori: string;
  durum: string;
  kaynak: {
    url: string | null;
    erisim_tarihi: string | null;
    karar_satiri: string | null;
    canli_olcum: { saat_utc: string; sonuc: string; sonuc_dil?: Dil } | null;
  };
  balon: { kisa: Dil; kaynak: Dil; oyunda: Dil | null; gercekte: Dil | null };
  canli?: { olcer: string; sembol: string; uc: string };
};

const DOSYA = kayit as unknown as {
  surum: number;
  kod_kurali: { onekler: Record<string, string> };
  olcum: { kayit: number };
  sayim: Record<string, number>;
  kayitlar: Ham[];
};
const KAYITLAR = DOSYA.kayitlar;
const ALFABE = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const IC_ALANLAR = ['kullanim', 'kanit', 'karar_satiri', 'anahtar', 'olgu', 'gercek_deger', 'tur'];
const CANLI_KOD = 'BA57ZPK3';

function kodTuret(anahtar: string, kategori: string): string {
  const h = createHash('sha256').update('kaynak-izi/v1|' + anahtar).digest();
  const deger = h.readUInt32BE(0) >>> 2;
  let govde = '';
  for (let i = 5; i >= 0; i--) govde += ALFABE[(deger >>> (5 * i)) & 31];
  return DOSYA.kod_kurali.onekler[kategori] + govde;
}

const dolu = (s: unknown) => typeof s === 'string' && s.trim().length > 0;
const ikiDilDolu = (d: Dil | null | undefined) => !!d && dolu(d.en) && dolu(d.tr);

function tumAnahtarlar(x: unknown, birikim = new Set<string>()): Set<string> {
  if (Array.isArray(x)) x.forEach((e) => tumAnahtarlar(e, birikim));
  else if (x && typeof x === 'object') {
    for (const [k, v] of Object.entries(x)) {
      birikim.add(k);
      tumAnahtarlar(v, birikim);
    }
  }
  return birikim;
}

async function bayrak(key: string, enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key },
    update: { enabled },
    create: { key, enabled, rolloutPercent: 100, description: 'test' },
  });
}

/** Binance `exchangeInfo` cevabının ölçerin okuduğu kısmı. */
function exchangeInfo(suzgec: Record<string, unknown> | null) {
  return {
    serverTime: 0,
    symbols: [
      {
        symbol: 'BTCUSDT',
        filters: [
          { filterType: 'PRICE_FILTER', minPrice: '0.01' },
          ...(suzgec ? [{ filterType: 'PERCENT_PRICE_BY_SIDE', ...suzgec }] : []),
        ],
      },
    ],
  };
}

function jsonCevap(govde: unknown, status = 200): Response {
  return new Response(JSON.stringify(govde), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

const KARARLA_AYNI = {
  bidMultiplierUp: '1.2',
  bidMultiplierDown: '0.5',
  askMultiplierUp: '2',
  askMultiplierDown: '0.8',
  avgPriceMins: 5,
};

const gercekFetch = global.fetch;
let fetchSahte: jest.Mock;

describe('KAYNAK İZİ — kayıt', () => {
  it('K1 · geçerli JSON, sürüm 2, 183 satır; başlık sayımı satırlarla eşit', () => {
    expect(DOSYA.surum).toBe(2);
    expect(KAYITLAR.length).toBe(183);
    expect(DOSYA.olcum.kayit).toBe(KAYITLAR.length);
    const sayim: Record<string, number> = {};
    for (const k of KAYITLAR) sayim[k.durum] = (sayim[k.durum] ?? 0) + 1;
    expect(sayim).toEqual(DOSYA.sayim);
    for (const d of Object.keys(sayim)) {
      expect(['DOGRULANDI', 'READER_KARARI', 'UYUSMUYOR', 'DOGRULANAMADI']).toContain(d);
    }
  });

  it('K2 · her kod kuraldan türer (183/183)', () => {
    const yanlis = KAYITLAR.filter((k) => kodTuret(k.anahtar, k.kategori) !== k.kod).map(
      (k) => `${k.kod} ≠ ${kodTuret(k.anahtar, k.kategori)} (${k.anahtar})`,
    );
    expect(yanlis).toEqual([]);
    for (const k of KAYITLAR) expect(k.kod).toMatch(/^[A-Z]{2}[0-9A-HJKMNP-TV-Z]{6}$/);
  });

  it('K2b · VAKUM: kural gerçekten ayırt ediyor (bir harf değişince kod değişir)', () => {
    const k = KAYITLAR[0];
    expect(kodTuret(k.anahtar + 'x', k.kategori)).not.toBe(k.kod);
  });

  it('K3 · kod ve anahtar tekil — çakışma 0', () => {
    const kodlar = KAYITLAR.map((k) => k.kod);
    const anahtarlar = KAYITLAR.map((k) => k.anahtar);
    const govdeler = KAYITLAR.map((k) => k.kod.slice(2));
    expect(kodlar.length - new Set(kodlar).size).toBe(0);
    expect(anahtarlar.length - new Set(anahtarlar).size).toBe(0);
    expect(govdeler.length - new Set(govdeler).size).toBe(0);
  });

  it('K4 · durum ↔ kanıt', () => {
    const ihlal: string[] = [];
    for (const k of KAYITLAR) {
      const { url, erisim_tarihi, karar_satiri } = k.kaynak;
      if (k.durum === 'DOGRULANDI' && !(dolu(url) && /^\d{4}-\d{2}-\d{2}$/.test(erisim_tarihi ?? ''))) {
        ihlal.push(`${k.kod} DOGRULANDI url/erisim_tarihi yok`);
      }
      if (k.durum === 'READER_KARARI' && !dolu(karar_satiri)) {
        ihlal.push(`${k.kod} READER_KARARI karar_satiri yok`);
      }
      if (k.durum === 'UYUSMUYOR') {
        if (!(dolu(url) || dolu(karar_satiri))) ihlal.push(`${k.kod} UYUSMUYOR kaynak yok`);
        if (!ikiDilDolu(k.balon.oyunda)) ihlal.push(`${k.kod} UYUSMUYOR balon.oyunda eksik`);
        if (!ikiDilDolu(k.balon.gercekte)) ihlal.push(`${k.kod} UYUSMUYOR balon.gercekte eksik`);
      }
    }
    expect(ihlal).toEqual([]);
    // VAKUM: her durum gerçekten kayıtta var — boş küme "ihlal yok" demesin.
    for (const d of ['DOGRULANDI', 'READER_KARARI', 'UYUSMUYOR']) {
      expect(KAYITLAR.some((k) => k.durum === d)).toBe(true);
    }
  });

  it('K5 · balon.kisa en/tr ≤ 140 karakter, "simulat" yok', () => {
    const ihlal: string[] = [];
    for (const k of KAYITLAR) {
      for (const dil of ['en', 'tr'] as const) {
        const metin = k.balon.kisa[dil];
        if (!dolu(metin)) ihlal.push(`${k.kod} kisa.${dil} boş`);
        if ([...metin].length > 140) ihlal.push(`${k.kod} kisa.${dil} ${[...metin].length}`);
        if (/simulat/i.test(metin)) ihlal.push(`${k.kod} kisa.${dil} simulat`);
      }
      if (!ikiDilDolu(k.balon.kaynak)) ihlal.push(`${k.kod} balon.kaynak eksik`);
    }
    expect(ihlal).toEqual([]);
  });
});

describe('KAYNAK İZİ — kayıtlı ölçüm iki dilde', () => {
  const SAYI = /\d+(?:\.\d+)?/g;
  const sayilar = (s: string) => [...new Set(s.match(SAYI) ?? [])].sort();
  /** Onay 244 E-1 (C-P18): oyuncu metni binlik ayırıcı taşıyabilir (TR «267.547» · EN «267,547»). Gruplu sayı yalnız
   *  ham hâli kayıtlı ölçümde varsa açılır; «0.325» gibi ondalık, kayıtta «0325» olmadığı için dokunulmadan kalır. */
  const binlikAc = (s: string, dil: 'tr' | 'en', kayitli: string[]) =>
    s.replace(dil === 'tr' ? /\b\d{1,3}(?:\.\d{3})+\b(?!,\d)/g : /\b\d{1,3}(?:,\d{3})+\b(?!\.\d)/g, (m) => {
      const ham = m.replace(/[.,]/g, '');
      return kayitli.includes(ham) ? ham : m;
    });
  const olculen = KAYITLAR.filter((k) => k.kaynak.canli_olcum);

  it('K5b · her canli_olcum iki dilde; EN Türkçe harf taşımaz; sayılar aynı küme', () => {
    // VAKUM: ölçümlü kayıt gerçekten var (bugün 31).
    expect(olculen.length).toBeGreaterThanOrEqual(31);
    const ihlal: string[] = [];
    for (const k of olculen) {
      const c = k.kaynak.canli_olcum!;
      const d = c.sonuc_dil;
      if (!ikiDilDolu(d)) {
        ihlal.push(`${k.kod} sonuc_dil eksik`);
        continue;
      }
      if (/[çğıöşüÇĞÖŞÜİ]/.test(d!.en)) ihlal.push(`${k.kod} EN Türkçe harf: ${d!.en}`);
      const kayitli = sayilar(c.sonuc);
      if (JSON.stringify(sayilar(binlikAc(d!.en, 'en', kayitli))) !== JSON.stringify(kayitli)) ihlal.push(`${k.kod} EN sayı ≠ kayıt`);
      if (JSON.stringify(sayilar(binlikAc(d!.tr, 'tr', kayitli))) !== JSON.stringify(kayitli)) ihlal.push(`${k.kod} TR sayı ≠ kayıt`);
    }
    expect(ihlal).toEqual([]);
  });

  it('K5c · VAKUM: sayı kümesi denetimi gerçekten ayırt ediyor', () => {
    expect(sayilar('bid 0.5–1.2')).not.toEqual(sayilar('bid 0.5–1.3'));
    expect(/[çğıöşüÇĞÖŞÜİ]/.test('anahtarsız 200')).toBe(true);
    // Binlik açma yalnız kayıttaki ham sayıya döner: yanlış sayı ve ondalık yakalanmaya devam eder.
    expect(sayilar(binlikAc('267.547 işlem', 'tr', ['267547']))).toEqual(['267547']);
    expect(sayilar(binlikAc('267,547 trades', 'en', ['267547']))).toEqual(['267547']);
    expect(sayilar(binlikAc('267.548 işlem', 'tr', ['267547']))).not.toEqual(['267547']);
    expect(sayilar(binlikAc('ETH 0.325', 'tr', ['0.325']))).toEqual(['0.325']);
  });
});

describe('KAYNAK İZİ — uçlar', () => {
  beforeAll(async () => {
    await resetDatabase();
    await bayrak(SK_KAPI_BAYRAGI, true);
    await bayrak(SK_KAYNAK_IZI_BAYRAGI, true);
  }, 60_000);

  beforeEach(() => {
    fetchSahte = jest.fn(async () => {
      throw new Error('GERÇEK AĞ YASAK — bu test fetch cevabını kurmadı');
    });
    global.fetch = fetchSahte as unknown as typeof fetch;
  });

  afterEach(() => {
    global.fetch = gercekFetch;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('K6 · GET /sk/kaynak-izi — sözleşme alanları, iç alan YOK', async () => {
    const res = await request(app).get('/sk/kaynak-izi');
    expect(res.status).toBe(200);
    expect(res.body.surum).toBe(2);
    expect(res.body.kayitlar).toHaveLength(183);
    expect(Object.keys(res.body).sort()).toEqual(['kayitlar', 'surum']);

    const anahtarlar = tumAnahtarlar(res.body);
    for (const ic of IC_ALANLAR) expect(anahtarlar.has(ic)).toBe(false);
    // Ölçüm kaydının iç adları da çıkmaz: `sonuc_dil` → `olcum.sonuc` olarak gider.
    for (const ic of ['sonuc_dil', 'endpoint', 'canli_olcum']) expect(anahtarlar.has(ic)).toBe(false);
    // Değer olarak da sızmaz: karar satırı ve kullanım listesi defter yolları taşır.
    const metin = JSON.stringify(res.body);
    expect(metin).not.toContain('~/');
    expect(metin).not.toContain('.claude');

    const beklenen = ['balon', 'belge', 'canli', 'durum', 'gercek_karsilik', 'kategori', 'kod', 'olcum'];
    for (const r of res.body.kayitlar) {
      expect(Object.keys(r).sort()).toEqual(beklenen);
      expect(Object.keys(r.balon).sort()).toEqual(['gercekte', 'kaynak', 'kisa', 'oyunda']);
      expect(typeof r.canli).toBe('boolean');
      if (r.belge) expect(Object.keys(r.belge).sort()).toEqual(['erisim_tarihi', 'url']);
      if (r.olcum) {
        expect(Object.keys(r.olcum).sort()).toEqual(['saat_utc', 'sonuc']);
        expect(Object.keys(r.olcum.sonuc).sort()).toEqual(['en', 'tr']);
      }
      if (r.gercek_karsilik) {
        expect(Object.keys(r.gercek_karsilik).sort()).toEqual(['erisim_tarihi', 'metin', 'url']);
      }
    }

    // Kayıtla alan alan eşleşme (sıra korunur).
    res.body.kayitlar.forEach((r: Record<string, any>, i: number) => {
      const k = KAYITLAR[i] as Ham & { kaynak: Record<string, any>; gercek_karsilik?: any };
      expect(r.kod).toBe(k.kod);
      expect(r.balon).toEqual(k.balon);
      expect(r.belge).toEqual(k.kaynak.url ? { url: k.kaynak.url, erisim_tarihi: k.kaynak.erisim_tarihi } : null);
      expect(r.olcum).toEqual(
        k.kaynak.canli_olcum
          ? { saat_utc: k.kaynak.canli_olcum.saat_utc, sonuc: k.kaynak.canli_olcum.sonuc_dil }
          : null,
      );
      expect(r.canli).toBe(Boolean(k.canli?.olcer));
    });
    const canlilar = res.body.kayitlar.filter((r: { canli: boolean }) => r.canli).map((r: { kod: string }) => r.kod);
    expect(canlilar).toEqual([CANLI_KOD]);
    const gk = res.body.kayitlar.filter((r: { gercek_karsilik: unknown }) => r.gercek_karsilik);
    expect(gk.length).toBeGreaterThanOrEqual(1);
    expect(fetchSahte).not.toHaveBeenCalled();
  });

  it('K7a · /canli OK — kararla aynı değerler → kayitla_ayni true', async () => {
    fetchSahte.mockResolvedValueOnce(jsonCevap(exchangeInfo(KARARLA_AYNI)));
    const once = Date.now();
    const res = await request(app).get(`/sk/kaynak-izi/${CANLI_KOD}/canli`);
    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(['kayitla_ayni', 'kod', 'saat_utc', 'sonuc']);
    expect(res.body.kod).toBe(CANLI_KOD);
    expect(res.body.kayitla_ayni).toBe(true);
    expect(res.body.saat_utc).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
    const an = new Date(res.body.saat_utc.replace(' ', 'T') + 'Z').getTime();
    expect(Math.abs(an - once)).toBeLessThan(5_000);
    expect(res.body.sonuc.en).toContain('bid 0.5–1.2, ask 0.8–2');
    expect(res.body.sonuc.tr).toContain('alış 0,5–1,2, satış 0,8–2');

    // Kayıttaki uca, sinyalle (zaman aşımı) gitti.
    expect(fetchSahte).toHaveBeenCalledTimes(1);
    const [url, secenek] = fetchSahte.mock.calls[0] as [string, { signal?: AbortSignal }];
    expect(url).toBe(KAYITLAR.find((k) => k.kod === CANLI_KOD)!.canli!.uc);
    expect(secenek.signal).toBeInstanceOf(AbortSignal);
    expect(CANLI_ZAMAN_ASIMI_MS).toBe(5_000);
  });

  it('K7b · /canli OK — farklı değer ölçülürse kayitla_ayni false ve sayı ölçüldüğü gibi', async () => {
    fetchSahte.mockResolvedValueOnce(
      jsonCevap(exchangeInfo({ ...KARARLA_AYNI, bidMultiplierDown: '0.2', askMultiplierUp: '5' })),
    );
    const res = await request(app).get(`/sk/kaynak-izi/${CANLI_KOD}/canli`);
    expect(res.status).toBe(200);
    expect(res.body.kayitla_ayni).toBe(false);
    expect(res.body.sonuc.en).toContain('bid 0.2–1.2, ask 0.8–5');
    expect(res.body.sonuc.tr).toContain('alış 0,2–1,2, satış 0,8–5');
  });

  it('K7c · /canli OFFLINE — ağ hatası, HTTP 5xx, süzgeç yok → 503, değer yok', async () => {
    fetchSahte.mockRejectedValueOnce(new TypeError('fetch failed'));
    let res = await request(app).get(`/sk/kaynak-izi/${CANLI_KOD}/canli`);
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ durum: 'OFFLINE' });

    fetchSahte.mockResolvedValueOnce(jsonCevap({ code: -1 }, 502));
    res = await request(app).get(`/sk/kaynak-izi/${CANLI_KOD}/canli`);
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ durum: 'OFFLINE' });

    fetchSahte.mockResolvedValueOnce(jsonCevap(exchangeInfo(null)));
    res = await request(app).get(`/sk/kaynak-izi/${CANLI_KOD}/canli`);
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ durum: 'OFFLINE' });
  });

  it('K7d · /canli OFFLINE — dış uç cevap vermezse 5 sn sonra 503 (gerçek zaman aşımı)', async () => {
    fetchSahte.mockImplementationOnce(
      (_url: string, secenek: { signal: AbortSignal }) =>
        new Promise((_ok, red) => {
          secenek.signal.addEventListener('abort', () => red(secenek.signal.reason));
        }),
    );
    const once = Date.now();
    const res = await request(app).get(`/sk/kaynak-izi/${CANLI_KOD}/canli`);
    const gecen = Date.now() - once;
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ durum: 'OFFLINE' });
    expect(gecen).toBeGreaterThanOrEqual(CANLI_ZAMAN_ASIMI_MS - 100);
    expect(gecen).toBeLessThan(CANLI_ZAMAN_ASIMI_MS + 3_000);
  }, 12_000);

  it('K7e · /canli 404 bilinmeyen kod · 400 canlı ölçeri olmayan kayıt', async () => {
    let res = await request(app).get('/sk/kaynak-izi/ZZ000000/canli');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ hata: 'bilinmeyen kod' });

    const canliOlmayan = KAYITLAR.find((k) => !k.canli)!;
    res = await request(app).get(`/sk/kaynak-izi/${canliOlmayan.kod}/canli`);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ hata: 'canlı ölçüm yok' });
    expect(fetchSahte).not.toHaveBeenCalled();
  });

  it('K8 · VAKUM — bayrak kapalıyken iki uç da 404, açınca 200', async () => {
    await bayrak(SK_KAYNAK_IZI_BAYRAGI, false);
    expect((await request(app).get('/sk/kaynak-izi')).status).toBe(404);
    expect((await request(app).get(`/sk/kaynak-izi/${CANLI_KOD}/canli`)).status).toBe(404);
    await bayrak(SK_KAYNAK_IZI_BAYRAGI, true);
    await bayrak(SK_KAPI_BAYRAGI, false);
    expect((await request(app).get('/sk/kaynak-izi')).status).toBe(404);
    await bayrak(SK_KAPI_BAYRAGI, true);
    expect((await request(app).get('/sk/kaynak-izi')).status).toBe(200);
    expect(fetchSahte).not.toHaveBeenCalled();
  });
});
