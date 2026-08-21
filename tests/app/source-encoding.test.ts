/**
 * KAYNAK KODLAMA VE HATA MESAJI DİLİ (2026-08-21)
 *
 * ═══ KAPATTIĞI KUSUR ═════════════════════════════════════════════════════
 * `src/features/caravan/item/caravan.item.rules.ts` **UTF-8 DEĞİLDİ** —
 * windows-1254 kodlanmıştı. `tsc` kaynağı UTF-8 varsayar, yani içindeki iki
 * Türkçe dize DERLENMİŞ ÇIKTIDA BOZUK duruyordu. `dist/`ten okundu:
 *
 *   HttpError(409, 'Bu item + storeProduct i�in �ak��an tarih aral��� var')
 *   HttpError(409, 'G�ncelleme mevcut pencereyle �ak���yor')
 *
 * Ve bu mesaj İSTEMCİYE GİDİYOR: `error.ts` middleware'i
 * `res.status(...).json({ message: httpError.message })` yazıyor. Yani 409
 * alan taraf, okunamayan bir gövde alıyordu.
 *
 * ═══ NEDEN GÖRÜNMEDİ ═════════════════════════════════════════════════════
 * Hiçbir mevcut kapı bunu göremezdi: `tsc` şikâyet etmez (bozuk bayt geçerli
 * bir dize literalidir), testler bu yolu koşmuyordu, `strings_doctor` yalnız
 * iOS `.strings` dosyalarına bakar. **Kusur derleyicinin ve tüm nöbetlerin
 * kör noktasındaydı** — 1.587 metin dosyasından tam 1'i.
 *
 * ═══ İKİNCİ BULGU — AYNI DOSYA, AYNI İKİ SATIR ══════════════════════════
 * Ölçüldü: repodaki **471** `HttpError` mesajının **469'u İngilizce**,
 * **2'si Türkçe** — ve o ikisi tam olarak bu bozuk dosyadaki satırlar.
 * Yani dosya hem kodlama hem dil bakımından tek başına bir ada.
 * Hüküm (skill yetkisi, §4.10.E soru-3 = copy/dil → SKILL karar verir):
 * **kanonik dil İngilizcedir**; iki mesaj çevrildi. Gerekçe `13-esikler`:
 * *"tutarsızlık, metin çalışırken bile güveni aşağı çeker."*
 * ⚠ Bu, backend i18n borcunu KAPATMAZ (o ayrı bir PR ailesi, §4.12.D) —
 * yalnız tek-dilli kalmayı çiviler.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 * 1. 🔴 `src/` altındaki HER `.ts` dosyası UTF-8 olarak çözülebilir olmalı.
 * 2. `HttpError` mesajları tek dilde (İngilizce) — TR diakritiği taşıyan
 *    mesaj sürüme girmez.
 * 3. Kapı boş kümede yeşil kalamaz (vakum koruması).
 */
import fs from 'fs';
import path from 'path';

const SRC = path.join(process.cwd(), 'src');

/** `src/` altındaki tüm `.ts` dosyaları. */
function kaynakDosyalar(): string[] {
  const sonuc: string[] = [];
  const gez = (dizin: string) => {
    for (const girdi of fs.readdirSync(dizin, { withFileTypes: true })) {
      const tam = path.join(dizin, girdi.name);
      if (girdi.isDirectory()) gez(tam);
      else if (girdi.name.endsWith('.ts')) sonuc.push(tam);
    }
  };
  gez(SRC);
  return sonuc;
}

/**
 * Bayt dizisi geçerli UTF-8 mi?
 *
 * `Buffer.toString('utf8')` bozuk baytı SESSİZCE U+FFFD'ye çevirir — yani
 * "hata yok" der ve kusuru gizler. Bu tam olarak bu deponun kayıtlı
 * "vakum başarısı" sınıfıdır: aracın BAŞARISIZLIĞI başarısıyla aynı şekle
 * sahiptir. Bu yüzden karar `TextDecoder({ fatal: true })` ile verilir.
 */
function utf8mi(b: Buffer): boolean {
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(b);
    return true;
  } catch {
    return false;
  }
}

const TR_DIAKRITIK = /[çğıöşüÇĞİÖŞÜ]/;
const HTTP_ERROR_MESAJ = /HttpError\s*\(\s*\d{3}\s*,\s*['"`]([^'"`]{4,160})/g;

const dosyalar = kaynakDosyalar();

describe('Kaynak kodlama — derleyicinin göremediği kusur', () => {
  it('🔴 VAKUM KORUMASI: kaynak GERÇEKTEN tarandı ve dedektör kör değil', () => {
    expect(dosyalar.length).toBeGreaterThan(300);

    // Dedektör pozitifi görüyor:
    expect(utf8mi(Buffer.from('çakışan tarih aralığı', 'utf-8'))).toBe(true);
    // ...ve negatifi de. Bu bayt dizisi windows-1254'te 'çakışan'dır,
    // UTF-8'de GEÇERSİZDİR — kusurun birebir şekli.
    expect(utf8mi(Buffer.from([0xe7, 0x61, 0x6b, 0x31, 0xfe]))).toBe(false);
  });

  it('🔴 src/ altındaki HER .ts dosyası UTF-8 — tsc bunu SÖYLEMEZ', () => {
    const bozuk = dosyalar.filter(f => !utf8mi(fs.readFileSync(f))).map(f => path.relative(SRC, f));
    expect({
      bozuk,
      neden:
        'tsc kaynağı UTF-8 varsayar; başka kodlamada yazılmış dizeler DERLENMİŞ ' +
        'ÇIKTIDA bozuk çıkar ve `error.ts` onları istemciye json ile gönderir. ' +
        'Derleyici şikâyet etmez — kusur tüm nöbetlerin kör noktasındadır.',
    }).toMatchObject({ bozuk: [] });
  });
});

describe('Hata mesajı dili — tek dil, ada yok', () => {
  const mesajlar: { dosya: string; mesaj: string }[] = [];
  for (const f of dosyalar) {
    const b = fs.readFileSync(f);
    if (!utf8mi(b)) continue; // üstteki kapı zaten kırılır; burada çift raporlama olmasın
    const t = b.toString('utf-8');
    for (const m of t.matchAll(HTTP_ERROR_MESAJ)) {
      mesajlar.push({ dosya: path.relative(SRC, f), mesaj: m[1] });
    }
  }

  it('🔴 VAKUM KORUMASI: mesajlar GERÇEKTEN toplandı', () => {
    // Regex kırılırsa aşağıdaki kapı boş kümede yeşil kalırdı.
    expect(mesajlar.length).toBeGreaterThan(300);
  });

  it('HttpError mesajları İngilizce — 469\'a karşı 2 idi, ada kapandı', () => {
    const turkce = mesajlar
      .filter(m => TR_DIAKRITIK.test(m.mesaj))
      .map(m => `${m.dosya}: “${m.mesaj}”`);
    expect({
      turkce,
      neden:
        'Bu mesajlar `res.json({ message })` ile İSTEMCİYE gider. Repodaki ' +
        '471 mesajın 469\'u İngilizce; tek tük TR ada tutarsızlık üretir ' +
        've backend i18n altyapısı YOK (§4.12.D). Çeviri hattı kurulunca ' +
        'bu kapı o hatta devredilir — o güne kadar tek dil.',
    }).toMatchObject({ turkce: [] });
  });
});
