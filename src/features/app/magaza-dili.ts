/**
 * MAĞAZA METNİ — YASAKLI DİL (indeks 11.11, 2026-09-07)
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * Uygulama İNCELEMEDE ve mağaza metnini denetleyen tek nöbet SAPMA ölçüyordu
 * (repo spec'i ↔ canlı sayfa aynı mı). Hiçbiri metnin NE DEDİĞİNE bakmıyordu:
 * `yasakli|banned|forbidden` araması DÖRT KÖKTE SIFIR isabet.
 *
 * Bu oyun bir TİCARET SİMÜLATÖRÜ. Mağaza metninde "kazan" · "getiri" ·
 * "garanti" · "bahis" gibi bir kelime, Apple için 2.3.1 (yanıltıcı metadata)
 * ve 3.1.x kapısıdır; bizim için ise anayasanın *"para etiği ihlal edilemez"*
 * satırının ta kendisi. İkisi aynı cümlede buluşur: **sahtelik churn'dür.**
 *
 * ═══ NİYE SADECE LİSTE DEĞİL — İKİ SINIF ════════════════════════════════
 *  · MUTLAK  → metinde geçmesi TEK BAŞINA ihlaldir ("guaranteed returns",
 *              "kumar", "bahis"): hiçbir bağlamda meşru değil.
 *  · BAĞLAMLI→ tek başına masum ama SİMÜLASYON İŞARETİ olmadan yanıltıcı
 *              ("kazanç", "profit", "invest"): metinde `simulated`/`sanal`
 *              gibi bir çerçeve varsa geçer, yoksa ihlaldir.
 * Tek listeye sıkıştırmak ikisini de bozardı: mutlak olanı gevşetir,
 * bağlamlıyı yanlış alarma çevirirdi — ve yanlış alarm veren nöbet bir hafta
 * içinde kapatılır.
 *
 * ⚠ DÜRÜST SINIR: bu bir SÖZLÜK nöbetidir, anlam çözümlemesi değil. Yeni bir
 * ifade görülürse listeye EKLENİR; liste "her ihlali yakalar" İDDİA ETMEZ.
 * İddia ettiği tek şey: bilinen ifadeler SESSİZCE geçemez.
 */

/** Hiçbir bağlamda meşru olmayan ifadeler. */
export const MUTLAK_YASAK: readonly string[] = [
  'guaranteed return',
  'guaranteed profit',
  'guaranteed income',
  'risk-free',
  'risk free',
  'get rich',
  'gambling',
  'casino',
  'betting',
  'garantili getiri',
  'garantili kazanç',
  'risksiz',
  'kumar',
  'bahis',
  'zengin ol',
];

/**
 * Tek başına masum, SİMÜLASYON ÇERÇEVESİ olmadan yanıltıcı ifadeler.
 * (Oyunun adı "Trade Sim Game" — çerçeve zaten var; bu liste onun
 *  KAYBOLMASINI yakalar, varlığını değil.)
 */
export const BAGLAMLI_YASAK: readonly string[] = [
  'real money',
  'gerçek para',
  'invest',
  'yatırım',
  'earn money',
  'para kazan',
];

/** Metni "bu bir simülasyon" diye çerçeveleyen işaretler. */
export const SIMULASYON_ISARETLERI: readonly string[] = [
  'simulat', // simulator · simulated · simulation
  'simül', // simülasyon · simülatör
  'sanal',
  'virtual',
  'paper trading',
  'sim game',
  'oyun',
  'game',
];

export interface DilBulgusu {
  locale: string;
  alan: string;
  ifade: string;
  sinif: 'MUTLAK' | 'BAGLAMLI';
  /** Neden ihlal — mesaj kuralı ANLATIR, yalnız "yasak" demez. */
  neden: string;
}

const kucuk = (s: string) => s.toLocaleLowerCase('tr-TR') + ' ' + s.toLowerCase();

/** Bu metin kendini simülasyon olarak çerçeveliyor mu? */
export const simulasyonCercevesiVar = (metin: string): boolean => {
  const m = kucuk(metin);
  return SIMULASYON_ISARETLERI.some(i => m.includes(i));
};

/**
 * Tek bir alanı denetler. `cerceveMetni` alanın DEĞERLENDİRİLECEĞİ bağlamdır
 * (ör. aynı locale'in `name`i): "invest" kelimesi "Trade Sim Game" başlığının
 * altında yanıltıcı DEĞİLDİR, çıplak bir alt başlıkta yanıltıcıdır.
 */
export function alaniDenetle(
  locale: string,
  alan: string,
  deger: string,
  cerceveMetni = '',
): DilBulgusu[] {
  const out: DilBulgusu[] = [];
  const m = kucuk(deger);
  for (const ifade of MUTLAK_YASAK) {
    if (m.includes(ifade)) {
      out.push({
        locale,
        alan,
        ifade,
        sinif: 'MUTLAK',
        neden:
          `"${ifade}" hiçbir bağlamda meşru değil: Apple 2.3.1 (yanıltıcı ` +
          'metadata) ve oyunun kendi para etiği — kazanç vaadi yoktur.',
      });
    }
  }
  const cerceveli = simulasyonCercevesiVar(deger + ' ' + cerceveMetni);
  if (!cerceveli) {
    for (const ifade of BAGLAMLI_YASAK) {
      if (m.includes(ifade)) {
        out.push({
          locale,
          alan,
          ifade,
          sinif: 'BAGLAMLI',
          neden:
            `"${ifade}" tek başına masum ama bu alanda SİMÜLASYON ÇERÇEVESİ ` +
            'yok — okuyan gerçek para kazancı anlayabilir.',
        });
      }
    }
  }
  return out;
}

/** Bir locale haritasının tamamını denetler. */
export function magazaDiliniDenetle(harita: Record<string, Record<string, string>>): DilBulgusu[] {
  const out: DilBulgusu[] = [];
  for (const [locale, alanlar] of Object.entries(harita)) {
    const cerceve = Object.values(alanlar).join(' ');
    for (const [alan, deger] of Object.entries(alanlar)) {
      if (typeof deger !== 'string') continue;
      out.push(...alaniDenetle(locale, alan, deger, cerceve));
    }
  }
  return out;
}
