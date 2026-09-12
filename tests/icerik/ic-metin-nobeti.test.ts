import fs from 'fs';
import path from 'path';

/**
 * İÇ METİN NÖBETİ — geliştirici sözlüğü oyuncunun ekranına gidemez.
 *
 * ═══ NİYE VAR — CANLIDA BULUNDU ═══════════════════════════════════════════
 * 2026-09-12, ÖDÜLLER ekranı simülatörde açıldı (`karne/probe/rewards.png`)
 * ve oyuncunun gördüğü kart şunu yazıyordu:
 *
 *     New User Daily Starter
 *     Daily onboarding reward campaign for development environment.
 *
 * "for development environment" bir İÇ NOTTUR. Tohumdan (`src/seed/start.ts`)
 * veritabanına yazılmış, oradan uca, oradan ekrana gelmiş — ve CANLIDA:
 * bu deponun kendi göç künyeleri prod'da o kampanyada **17 katılım kaydı**
 * ölçmüş.
 *
 * ⚠ HİÇBİR NÖBET BUNU GÖRMÜYORDU çünkü hepsi metnin VARLIĞINI ölçüyor,
 *   KİME YAZILDIĞINI değil. Bir cümlenin doğru olması yetmez; DOĞRU KİŞİYE
 *   yazılmış olması gerekir.
 *
 * ═══ YASA ═════════════════════════════════════════════════════════════════
 * Y1 · Oyuncuya giden alanlarda (`description` · `name` · `title` · `label` ·
 *      `subtitle` · `body` · `enMetin` · `trMetin` · `message`) geliştirici
 *      sözlüğü geçemez.
 * Y2 · VAKUM — tarama en az `EN_AZ_DOSYA` dosya ve `EN_AZ_ALAN` alan
 *      görmeden yeşil diyemez. Sıfır alan bir başarı değil bir körlüktür.
 *
 * ⚠ KAPSAM YORUMLARI AYIKLAR: bu dosyanın kendi künyesi yasak sözcükleri
 *   ADIYLA anıyor; ayıklamayan bir nöbet kendi gerekçesini ihlal sanardı
 *   (aynı ders `kayit_salonu_icerik_guard` YASA-4'te ölçüldü).
 */

const KOK = path.resolve(__dirname, '../../src');

const ALANLAR = [
  'description', 'name', 'title', 'label', 'subtitle', 'body',
  'enMetin', 'trMetin', 'message',
];

const SOZLUK = [
  'development environment', 'dev environment', 'for development', 'for testing',
  'test only', 'placeholder', 'lorem', 'dummy', 'sample text', 'todo', 'fixme',
  'geliştirme ortamı', 'test amaçlı',
];

const EN_AZ_DOSYA = 200;
const EN_AZ_ALAN = 300;

function tsDosyalari(dizin: string): string[] {
  const out: string[] = [];
  for (const ad of fs.readdirSync(dizin)) {
    const tam = path.join(dizin, ad);
    const st = fs.statSync(tam);
    if (st.isDirectory()) out.push(...tsDosyalari(tam));
    else if (ad.endsWith('.ts')) out.push(tam);
  }
  return out;
}

/** Yorum ayıklanmış satır — yorum kodu taklit eder. */
function kod(satir: string): string {
  return satir.split('//')[0];
}

describe('İÇ METİN NÖBETİ — geliştirici sözlüğü oyuncuya gitmez', () => {
  const dosyalar = tsDosyalari(KOK);
  const alanDeseni = new RegExp(`\\b(${ALANLAR.join('|')})\\s*:\\s*'([^']{4,})'`);
  const alanDeseni2 = new RegExp(`\\b(${ALANLAR.join('|')})\\s*:\\s*"([^"]{4,})"`);

  let gorulenAlan = 0;
  const ihlal: string[] = [];

  beforeAll(() => {
    for (const dosya of dosyalar) {
      const satirlar = fs.readFileSync(dosya, 'utf-8').split('\n');
      satirlar.forEach((ham, i) => {
        const satir = kod(ham);
        for (const d of [alanDeseni, alanDeseni2]) {
          const m = d.exec(satir);
          if (!m) continue;
          gorulenAlan += 1;
          const deger = m[2].toLowerCase();
          const kelime = SOZLUK.find(k => deger.includes(k));
          if (kelime) {
            ihlal.push(
              `${path.relative(KOK, dosya)}:${i + 1} · ${m[1]} · « ${kelime} » → ${m[2].slice(0, 70)}`,
            );
          }
        }
      });
    }
  });

  it('🔴 Y2 VAKUM — tarama gerçekten dosya ve alan gördü', () => {
    expect(dosyalar.length).toBeGreaterThanOrEqual(EN_AZ_DOSYA);
    expect(gorulenAlan).toBeGreaterThanOrEqual(EN_AZ_ALAN);
  });

  it('🔴 Y1 — oyuncu metninde geliştirici sözlüğü YOK', () => {
    expect(ihlal).toEqual([]);
  });
});
