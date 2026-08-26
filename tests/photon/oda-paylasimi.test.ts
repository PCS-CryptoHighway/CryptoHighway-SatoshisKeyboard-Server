/**
 * ORTAK ODA MODÜLÜ — M1 · party soyutlaması (2026-08-26)
 *
 * ═══ NE ÇİVİLER ═══════════════════════════════════════════════════════════
 * The Reader: *"party kurulması gerekiyor, hem solo hem co-op olacak, bazen vs
 * olacak… MineRift vb. yeni modüllerde de olacak."*
 *
 * Planın ilk yazımı *"party soyutlaması YAZ"* diyordu. **Ölçüm onu çürüttü:**
 * `Room` modeli zaten oyundan bağımsızdı (`gameId` bir FK, `Game` tablosunda
 * beş kayıt: lfa · minerift · fightarena · mergefall · crypto) ve tam bir oda
 * modülü vardı — ama `photon/minerift/room/` altına gömülü ve servisin içinde
 * `where: { slug: 'minerift' }` HARDCODE.
 *
 * ⇒ Soyutlama vardı; **tek bir satır** onu tek oyuna kilitliyordu.
 *
 * ═══ NEDEN BU TEST, VE NEDEN ŞİMDİ ═══════════════════════════════════════
 * Bir sonraki oyun (FightArena vs · yeni modüller) oda ihtiyacı duyduğunda iki
 * yol var: modülü KOPYALAMAK ya da PAYLAŞMAK. Kopya ucuz görünür ve üçüncü
 * oyunda ÜÇÜNCÜ kopyayı doğurur — bu deponun kayıtlı kusuru (aynı gerçeği iki
 * yerde tutmak; biri düzelir, öbürü sessizce ayrışır).
 *
 * Bu test paylaşımı **yapısal olarak** çiviliyor: oyuna özgü bir oda servisi
 * yeniden doğarsa kırılır.
 *
 * ⚠ SINIR: test modülün PAYLAŞILDIĞINI ölçer, iki oyunun odalarının doğru
 * ÇALIŞTIĞINI değil. Davranış kanıtı iki gerçek istemcinin aynı odaya
 * girmesidir ve o bir cihaz oturumudur.
 */
import fs from 'fs';
import path from 'path';

const KOK = path.resolve(__dirname, '..', '..');
const PHOTON = path.join(KOK, 'src/features/photon');

/** Yorumları düşür — kusuru ANLATAN yorum onu çözmüş sayılmasın. */
function koduAyikla(src: string): string {
  const bloksuz = src.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '));
  return bloksuz
    .split('\n')
    .map(satir => {
      const i = satir.indexOf('//');
      if (i < 0) return satir;
      const once = satir.slice(0, i);
      return (once.match(/'/g) || []).length % 2 === 1 ? satir : once;
    })
    .join('\n');
}

function dosyalar(dizin: string): string[] {
  if (!fs.existsSync(dizin)) return [];
  return fs.readdirSync(dizin, { withFileTypes: true }).flatMap(d =>
    d.isDirectory()
      ? dosyalar(path.join(dizin, d.name))
      : d.name.endsWith('.ts')
        ? [path.join(dizin, d.name)]
        : [],
  );
}

describe('ORTAK ODA MODÜLÜ — M1', () => {
  it('🔴 VAKUM: photon ağacı ve ortak modül gerçekten yerinde', () => {
    // "Bakamadım" ile "temiz" aynı değildir: dizin taşınırsa aşağıdaki her
    // iddia boşluğa bakar ve sessizce yeşil kalır.
    expect(fs.existsSync(path.join(PHOTON, 'room/room.service.ts'))).toBe(true);
    expect(dosyalar(PHOTON).length).toBeGreaterThan(10);
  });

  it('🔴 ODA SERVİSİ TEK — oyuna özgü ikinci bir kopya YOK', () => {
    // Bir oyunun altında kendi `room.service` doğarsa paylaşım bitmiştir.
    const kopyalar = dosyalar(PHOTON)
      .filter(f => /room\.service\.ts$/.test(f))
      .map(f => path.relative(KOK, f));
    expect(kopyalar).toEqual(['src/features/photon/room/room.service.ts']);
  });

  it('🔴 SLUG HARDCODE DEĞİL — servis oyunu PARAMETREDEN okur', () => {
    const kod = koduAyikla(
      fs.readFileSync(path.join(PHOTON, 'room/room.service.ts'), 'utf-8'),
    );
    // Kilidi kuran satırın kendisi: `where: { slug: 'minerift' }`
    expect(kod).not.toMatch(/slug:\s*['"](?:minerift|mergefall|fightarena)['"]/);
    // Ve yerine geçen: parametreden okuma.
    expect(kod).toMatch(/slug:\s*data\.gameSlug/);
  });

  it('🔴 SLUG YOLDAN GELİR, GÖVDEDEN DEĞİL', () => {
    // İstemcinin gönderdiği bir slug, oyuncuyu BAŞKA oyunun odasına sokabilir
    // ve o odayı açan kişi `hostId` kilidini de tüketirdi. Yol neyse oyun odur.
    const ctrl = koduAyikla(
      fs.readFileSync(path.join(PHOTON, 'room/room.controller.ts'), 'utf-8'),
    );
    expect(ctrl).toMatch(/gameSlug:\s*\(req as[^)]*\)\.gameSlug/);
    // Gövdeden okuma YASAK.
    expect(ctrl).not.toMatch(/req\.body[^;\n]*gameSlug/);
  });

  it('🔴 EN AZ İKİ OYUN AYNI MODÜLÜ KULLANIYOR — paylaşım GERÇEK', () => {
    // Tek kullanıcı varsa "paylaşım" bir iddiadır, ölçüm değil.
    const kullananlar = dosyalar(PHOTON)
      .filter(f => /\.route\.ts$/.test(f) && !/photon\/room\//.test(f))
      .filter(f => /roomRouterFor\s*\(/.test(koduAyikla(fs.readFileSync(f, 'utf-8'))))
      .map(f => path.basename(path.dirname(f)));
    expect(kullananlar.sort()).toEqual(['mergefall', 'minerift']);
  });

  it('🔴 MEVCUT YOL KIRILMADI — /photon/minerift/rooms AYNEN duruyor', () => {
    // Taşıma bir yeniden adlandırma DEĞİL bir paylaşımdır; istemci sözleşmesi
    // değişirse bu bir refactor değil bir KIRILMA olur.
    const mr = koduAyikla(
      fs.readFileSync(path.join(PHOTON, 'minerift/minerift.route.ts'), 'utf-8'),
    );
    expect(mr).toMatch(/router\.use\(\s*['"]\/rooms['"]\s*,\s*roomRouterFor\(\s*['"]minerift['"]\s*\)/);
  });
});
