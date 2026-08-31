import fs from 'fs';
import path from 'path';

/**
 * 🔴 D-7 + D-8 · YAZMA VERİSİ AÇIK LİSTE OLMALIDIR — YAYILIM DEĞİL
 *
 * Rapor 08 §3 iki ayrı kalem veriyordu; ikisi de **aynı sınıf**:
 *
 *   · `editOrder`   — `data: { ...data as Record<string, unknown> }`
 *   · `updateRole`  — `data: data` (`id` dahil her alan)
 *
 * ═══ NEDEN AĞIR ═════════════════════════════════════════════════════════
 * `editOrder` şemadan ölçüldü: yayılım `status`u (**ödemeden FILLED**),
 * `userId`i (**başkasının emrini almak**), `energyP1x`/`baseEnergy`i
 * (**bedava kaldıraç**) ve `filledPrice`/`fee`yi yazılabilir kılıyordu.
 * Rotada `validator` de yok.
 *
 * ⚠ BUGÜN MARUZİYET SIFIR (controller `{}` geçiyor) — ama bu bir DOLU
 * SİLAHTIR: `req.body`yi geçirmek isteyen ilk "iyileştirme" yukarıdaki her
 * kapıyı AYNI ANDA açar ve hiçbir test kırılmaz.
 *
 * 🪞 VE `updateRole` İÇİN DOĞRU DESEN AYNI DEPODA YAZILIYDI
 * (`permission.service.ts:37` → `const { id, ...updateData } = data`).
 * İki kardeş servis aynı işi iki farklı biçimde yapıyordu
 * ([[feedback_ikiz_ekran]]).
 */
describe('YAZMA VERİSİ · açık liste, yayılım değil', () => {
  const oku = (p: string) =>
    fs.readFileSync(path.resolve(__dirname, '..', '..', p), 'utf-8');

  /** Yorumlar ayıklanır ([[feedback_yorum_kodu_taklit_eder]]). */
  const yorumsuz = (metin: string) =>
    metin
      .split('\n')
      .filter(s => {
        const t = s.trim();
        return !t.startsWith('//') && !t.startsWith('*') && !t.startsWith('/*');
      })
      .join('\n');

  const DEPLOY = yorumsuz(oku('src/features/leverage/deployment/deployment.service.ts'));
  const ROLE = yorumsuz(oku('src/features/role/role.service.ts'));
  const PERM = yorumsuz(oku('src/features/permission/permission.service.ts'));

  it('🔴 VAKUM — üç kaynak da okundu ve gövdeleri duruyor', () => {
    expect(DEPLOY).toContain('editOrder');
    expect(ROLE).toContain('updateRole');
    expect(PERM).toContain('updatePermission');
  });

  // ── D-7 · editOrder ────────────────────────────────────────────────
  it('🔴 `editOrder` İMZASI `unknown` DEĞİL — kapı KOMUTTA', () => {
    expect(DEPLOY).toMatch(/editOrder = async \([^)]*data: EditOrderCommand/s);
    expect(DEPLOY).not.toMatch(/editOrder = async \([^)]*data: unknown/s);
  });

  it('🔴 `editOrder` YAYILIM YAPMAZ — `as Record` YOK', () => {
    const bas = DEPLOY.indexOf('editOrder = async');
    expect(bas).toBeGreaterThan(-1); // vakum
    const govde = DEPLOY.slice(bas, DEPLOY.indexOf('publisher', bas));
    expect(govde).not.toContain('as Record<string, unknown>');
    expect(govde).not.toMatch(/\.\.\.data/);
  });

  it('🔒 `editOrder` ALANLARI TEK TEK YAZAR ve fiyatı DOĞRULAR', () => {
    const bas = DEPLOY.indexOf('editOrder = async');
    const govde = DEPLOY.slice(bas, DEPLOY.indexOf('publisher', bas));
    expect(govde).toContain('const yazilacak');
    expect(govde).toContain('data: yazilacak');
    // Dış girdi sayıya çevrilmeden yazılamaz; geçersiz/negatif reddedilir.
    expect(govde).toContain('Number.isFinite');
    expect(govde).toMatch(/p <= 0/);
  });

  /**
   * 🔒 EN SERT İDDİA: tehlikeli kolonların ADI bile yazma yolunda geçemez.
   * Biri elle eklenirse burası kırmızı yanar ve gerekçe SORULUR.
   */
  it('🔒 TEHLİKELİ KOLONLAR YAZMA YOLUNDA GEÇMEZ', () => {
    const bas = DEPLOY.indexOf('editOrder = async');
    const govde = DEPLOY.slice(bas, DEPLOY.indexOf('publisher', bas));
    for (const kolon of ['status:', 'userId:', 'energyP1x', 'baseEnergy', 'filledPrice', 'powerMultiplier']) {
      // `where` içindeki `status`/`userId` MEŞRU — yalnız `yazilacak`
      // nesnesine bakıyoruz.
      const yazmaBas = govde.indexOf('const yazilacak');
      const yazma = govde.slice(yazmaBas, govde.indexOf('updateManyAndReturn', yazmaBas));
      expect(yazma).not.toContain(kolon);
    }
  });

  // ── D-8 · updateRole ───────────────────────────────────────────────
  it('🔴 `updateRole` `id`yi GÜNCELLEME VERİSİNE koymaz', () => {
    const bas = ROLE.indexOf('updateRole = async');
    expect(bas).toBeGreaterThan(-1); // vakum
    const govde = ROLE.slice(bas, ROLE.indexOf('logger.info', bas));
    expect(govde).toContain('const { id, ...updateData } = data');
    expect(govde).toContain('data: updateData');
    expect(govde).not.toMatch(/data:\s*data\b/);
  });

  /**
   * 🔒 İKİZ HİZASI: iki kardeş servis AYNI deseni kullanır.
   * Biri değişip diğeri kalırsa ayrışma sessizce geri gelir.
   */
  it('🔒 KARDEŞ SERVİS AYNI DESENDE — ayrışma geri gelemez', () => {
    expect(PERM).toContain('const { id, ...updateData } = data');
    expect(ROLE).toContain('const { id, ...updateData } = data');
  });
});
