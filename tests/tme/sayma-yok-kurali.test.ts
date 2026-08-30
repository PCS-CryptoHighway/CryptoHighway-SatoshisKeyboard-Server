/**
 * 🥇 KURAL 6 — "SAYMA YOK": çabanın ORTASINDA geri sayım sorulmaz.
 *
 * ═══ THE READER'IN KENDİ CÜMLESİ ═════════════════════════════════════════
 * Şınav doktrininin 6. kuralı birebir: **"SAYMA YOK, GÖRSEL ÖLÇEKLENDİRME
 * VAR — performans sırasında sayı yok; SAYI ZİHNİ LİMİTİN ALTINDA TUTAN
 * ÇIPADIR, feedback SONRA gelir."** ([[user_sinav_cekme_doktrini]])
 *
 * Yani *"4 kaldı"* bir yardım değil bir **TAVANDIR**: oyuncuya bitişin nerede
 * olduğunu söyler ve zihni oraya demirler. T10 ile doğrudan çelişir
 * ([[user_zorluk_gece_bekcisi]]): zorluk bir SİNYALSE, sinyali kısan her çıpa
 * öğretiyi bozar.
 *
 * ═══ VE BU HÜKÜM YENİ DEĞİL — MÜHÜRLÜYDÜ AMA UYGULANMAMIŞTI ══════════════
 * `Doctrine/TME_STREAK_DESIGN_V5.md:976` (hakem turu) karara bağlamış:
 *   `HOW DO YOU FINISH 4 MORE?`      ✘ REDDEDİLDİ
 *   `HOW DO YOU FINISH THE SITTING?` ✔ ONAYLANDI
 * §1009 tablosu da (satır 1016) onaylı biçimi yazıyor. **Kod o turda
 * güncellenmemiş** — hüküm tasarımda kalmış, oyuncuya HİÇ ULAŞMAMIŞ.
 * Bu nöbet o boşluğun bir daha doğmasını engeller: mühür bir YORUM değil,
 * bir KAPI olur ([[feedback_hatirlamak_mekanizma_degil]]).
 *
 * ═══ İNCE AYRIM — SAYI HER YERDE YASAK DEĞİL ═════════════════════════════
 * `HOW DO YOU PAY 12?` hakem tarafından **ONAYLANDI** çünkü borç bir GEÇMİŞ
 * OLGUSUDUR ("ne biriktirdin"), çabanın ortasındaki geri sayım değil.
 * Bu test o istisnayı da ÇİVİLER: kör bir "hiç sayı olmasın" kuralı, onaylı
 * satırı sessizce öldürürdü.
 *
 * ⚠ KAPSAM SINIRI: bu nöbet `askLine`ı ölçer. Kart durumu (`18 TO GO`,
 * tasarım §7) YASAK DEĞİLDİR — yasak olan DURUM değil, SORUNUN içine gömülen
 * geri sayımdır.
 */
import fs from 'fs';
import path from 'path';

const KAYNAK = path.join(process.cwd(), 'src/features/tme/tme.service.ts');

/** Yorumları söker — bir kural YORUMDA geçtiği için nöbet yeşil kalamaz. */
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

/**
 * `ASK_LINES` GÖVDESİ — yalnız bu blok ölçülür.
 *
 * ⚠ Blok `const ASK_LINES`den değil, `= {`DEN SONRA başlar. Sebep ölçüldü:
 * bildirimin kendisi `Record<TmeAskLineKind, (ctx: { debt: number;
 * remaining: number }) => string>` yazıyor ve naif bir `\bdebt:` taraması
 * TİP İMZASINI eşleştirip satır gövdesi sanıyordu — nöbet bunu ilk koşuda
 * yakaladı. Bir deseni dosyada saymak, onu DOĞRU KAPSAMDA saymak değildir
 * ([[feedback_ham_sayi_yaniltir]]).
 */
function askBloku(): string {
  const bildirim = kod.indexOf('const ASK_LINES');
  expect(bildirim).toBeGreaterThan(-1); // vakum: bildirim gerçekten bulundu
  const bas = kod.indexOf('= {', bildirim);
  expect(bas).toBeGreaterThan(bildirim); // vakum: gövde açılışı bulundu
  const son = kod.indexOf('\n};', bas);
  expect(son).toBeGreaterThan(bas); // vakum: blok kapanışı bulundu
  return kod.slice(bas + 3, son);
}

/** Bir satırın gövdesini adıyla çeker (ör. `plan`). */
function satir(ad: string): string {
  const blok = askBloku();
  const re = new RegExp(`\\b${ad}:\\s*[^\\n]*`);
  const m = blok.match(re);
  expect(m).not.toBeNull(); // vakum: satır gerçekten var
  return m![0];
}

const TUM_SATIRLAR = ['slipping', 'debt', 'plan', 'shape', 'stand', 'extra', 'crest'];

describe('KURAL 6 — çabanın ortasında SAYMA YOK', () => {
  // 🔴 VAKUM İLK: yedi satırın yedisi de gerçekten bulunuyor mu? Bulunamıyorsa
  // aşağıdaki iddialar BOŞLUĞA bakar ve nöbet yalancı yeşil olur.
  it('VAKUM — yedi ask satırının yedisi de bulunuyor', () => {
    for (const ad of TUM_SATIRLAR) expect(satir(ad).length).toBeGreaterThan(ad.length + 5);
  });

  it('🔴 plan satırı GERİ SAYIM taşımaz — ne rakam ne interpolasyon', () => {
    const s = satir('plan');
    expect(s).not.toMatch(/\d/);
    expect(s).not.toContain('${');
    // Ve hakemin ONAYLADIĞI biçim: bitiş "kalan"la değil, OTURMAYLA sorulur.
    expect(s).toContain('HOW DO YOU FINISH THE SITTING?');
  });

  it('🔴 borç satırı sayıyı KORUR — geçmiş olgusu geri sayım değildir', () => {
    const s = satir('debt');
    // Kör bir "hiç sayı olmasın" kuralı hakemin ONAYLADIĞI satırı öldürürdü.
    expect(s).toContain('${c.debt}');
  });

  it('her ask satırı HOW ile başlar (mühürlü değişmez)', () => {
    for (const ad of TUM_SATIRLAR) {
      const s = satir(ad);
      expect(s).toMatch(/'HOW |`HOW /);
    }
  });

  it('çaba-ortası satırların HİÇBİRİ rakam taşımaz (borç HARİÇ)', () => {
    for (const ad of TUM_SATIRLAR) {
      if (ad === 'debt') continue; // onaylı istisna, yukarıda ayrıca çivili
      expect(satir(ad)).not.toMatch(/\d/);
    }
  });
});
