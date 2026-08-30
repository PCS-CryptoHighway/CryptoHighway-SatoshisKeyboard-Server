/**
 * 🥇 T10 · ZORLUK BEKÇİDİR — ve oyunun sustuğu yer kapandı.
 *
 * ═══ THE READER'IN CÜMLESİ (2026-08-30, birebir) ═════════════════════════
 * *"zor geliyor ağır geliyor motive kalmakta zorlanıyorum … **bu işe
 * yarayacağı anlamına gelir**"* ve *"**zorluk istediğim şeyin gece bekçisi
 * gibi, istediğim şeyi diğerlerinden koruyan tek şey zorluk**"*
 * ([[user_zorluk_gece_bekcisi]] · `HUKUM-DEFTERI § T10`).
 *
 * ═══ VE READER BENİ BURADA DÜZELTTİ ══════════════════════════════════════
 * Bu öğretiyi alıp ona *"hangi kazanımla göstereyim: zincir mi streak mi
 * sıralama mı?"* diye **dört şıklı bir menü** sordum. Cevabı:
 * *"her dediğimi keskin olarak sınırlandırma … I am The Reader of True Mind,
 * I do not limit."* — ve o beş yer alternatif DEĞİL, zincirin beş yüzü:
 * LFA=aksiyon · omegatsu/laser=odak · streak=eğitim · zincir=olay ·
 * sıralama=rekabet. Zorluk **hepsinde zaten bekçilik yapıyor**; eksik olan
 * koruma değil, korumanın **GÖRÜNMEZLİĞİYDİ**.
 * ⇒ Kendi anayasamı çiğnemiştim: *"Sözleri sınır değil AÇIDIR"*.
 *
 * ═══ NEDEN `namingLine`, NEDEN YENİ BİR YÜZEY DEĞİL ══════════════════════
 * `askLine` mühürlü (yüzeyde TAM BİR TANE, hep `HOW`). `namingLine` ise
 * tasarımın adlandırma sesidir: *"deneyimden SONRA isimlendirir · günde en
 * fazla 1 · motivasyon dili YASAK · yalnız soru, sayı ve gerçek"* (V5 §1042).
 * Havuzu zaten T10'un BİRİNCİ yarısını konuşuyor. Eksik olan İKİNCİ yarıydı.
 *
 * 🔴 ÖLÇÜLEN DELİK: zincirin beş koşulu da geçilince `namingLine` **null**
 * kalıyordu — yani oyuncu her şeyi doğru yaptığı, zorluğu TUTTUĞU anda oyun
 * **susuyordu**. Bekçiliğin yeri tam orası.
 */
import fs from 'fs';
import path from 'path';

const KAYNAK = path.join(process.cwd(), 'src/features/tme/tme.service.ts');

/** Yorumları söker — kural YORUMDA geçtiği için nöbet yeşil kalamaz. */
function koduAyikla(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map(l => {
      const i = l.indexOf('//');
      if (i < 0) return l;
      const once = l.slice(0, i);
      return (once.match(/'/g) ?? []).length % 2 === 1 ? l : once;
    })
    .join('\n');
}

const kod = koduAyikla(fs.readFileSync(KAYNAK, 'utf-8'));

/** `namingLine` zincirinin gövdesi. */
function zincir(): string {
  const bas = kod.indexOf('let namingLine');
  expect(bas).toBeGreaterThan(-1); // vakum: zincir gerçekten bulundu
  const son = kod.indexOf('return {', bas);
  expect(son).toBeGreaterThan(bas); // vakum: zincir sonu bulundu
  return kod.slice(bas, son);
}

const SINYAL = 'It was heavy. Heavy is what working feels like.';
const BEKCI = 'You still hold it. Difficulty is what keeps it yours.';

describe('T10 · zorluk bekçidir', () => {
  it('VAKUM — namingLine zinciri okunuyor ve landed satırları taşıyor', () => {
    const z = zincir();
    expect(z).toContain('A debt is a debt.');
    expect(z).toContain('Momentum resets. Wanting does not.');
  });

  it('🔴 SİNYAL satırı var — ağırlık bir uyarı değil, çalıştığının okuması', () => {
    expect(zincir()).toContain(SINYAL);
  });

  it('🔴 BEKÇİ satırı var — oyunun sustuğu yer kapandı', () => {
    expect(zincir()).toContain(BEKCI);
  });

  /**
   * 🔴 SIRA BİR DAVRANIŞTIR, BİR TERCİH DEĞİL.
   * `debt > 0` genel hâl; `debt > 0 && planMet` ondan DAHA ÖZEL. Genel satır
   * önce gelirse özel olan HİÇ görünmez — kural iki yerdeyse biri ölür
   * ([[feedback_mutasyon_yesil_kalirsa]]).
   */
  it('🔴 SİNYAL satırı, genel borç satırından ÖNCE gelir', () => {
    const z = zincir();
    // 🔴 VARLIK ÖNCE — bu iddia bir MUTASYONLA yakalandı: satır SÖKÜLÜNCE
    // `indexOf` -1 döner ve `-1 < n` DOĞRUDUR, yani sıra testi satır HİÇ
    // YOKKEN de yeşil kalıyordu. Bir sıralama iddiası, sıralanan şeylerin
    // var olduğunu ÖNCE kanıtlamalıdır ([[feedback_vakum_basari]]).
    expect(z).toContain(SINYAL);
    expect(z).toContain('A debt is a debt.');
    expect(z.indexOf(SINYAL)).toBeLessThan(z.indexOf('A debt is a debt.'));
  });

  it('BEKÇİ satırı zincirin SONUNDA — landed satırların hiçbirini gölgelemez', () => {
    const z = zincir();
    expect(z).toContain(BEKCI); // varlık önce (aynı vakum sınıfı)
    for (const landed of [
      'The work was done. The day was not.',
      'You divided it into nine. Now you gather it in one.',
      'Nine sittings. The gaps taught you to recover.',
      'A debt is a debt.',
      'Momentum resets. Wanting does not.',
    ]) {
      expect(z).toContain(landed);
      expect(z.indexOf(BEKCI)).toBeGreaterThan(z.indexOf(landed));
    }
  });

  /**
   * 🔒 MÜHÜRLÜ DİL — V5 §1042: *"Motivasyon dili YASAK. 'You can do it',
   * 'Great job', ünlem işareti yok. Yalnız soru, sayı ve gerçek."*
   * ⚠ Ve Kural 6 (SAYMA YOK): adlandırma satırı geri sayım taşımaz.
   *
   * 🔴 BU TEST BİR MUTASYONLA DÜZELTİLDİ. İlk yazımda dil kurallarını testin
   * KENDİ SABİTLERİNE (`SINYAL`/`BEKCI`) uyguluyordu — yani kaynağa değil,
   * kendi kopyasına bakıyordu. Kaynaktaki satır *"Great job! Keep going, you
   * can do it!"* ile değiştirildiğinde bu iddia **yeşil kaldı**: sabitler
   * değişmemişti. Bir dil kuralı, dilin YAŞADIĞI yerden okunmalıdır
   * ([[feedback_vakum_basari]]).
   */
  it('🔒 KAYNAKTAKİ her adlandırma satırı mühürlü dile uyar', () => {
    const z = zincir();
    // Zincirdeki gerçek metinler — testin kopyası değil, kodun kendisi.
    const satirlar = [...z.matchAll(/namingLine\s*=\s*'([^']+)'/g)].map(m => m[1]);
    expect(satirlar.length).toBeGreaterThanOrEqual(7); // vakum: 5 landed + 2 yeni
    expect(satirlar).toContain(SINYAL);
    expect(satirlar).toContain(BEKCI);

    for (const s of satirlar) {
      expect(s).not.toMatch(/!/);
      expect(s).not.toMatch(/\d/);
      expect(s).not.toMatch(/\b(great|amazing|awesome|well done|you can do|keep going)\b/i);
    }
    // İki cümle grameri YALNIZ yeni satırlar için: landed havuzda tek cümlelik
    // satır da var ("A debt is a debt.") ve o mühürlü — kural genişletilmez.
    for (const s of [SINYAL, BEKCI]) {
      expect(s.split('.').filter(Boolean).length).toBe(2);
    }
  });
});
