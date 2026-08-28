import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';

/**
 * ASC KAPSAM NÖBETİNİN KENDİ KAPISI (2026-08-28).
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * Bu depoda bir ölçüm aracı **üç kez** ölçemediği hâlde `exit 0` döndürdü ve
 * CI'da "temiz" diye okundu (`mail-deliverability-check`in kayıtlı dersi:
 * *"ölçemeyen bir kapı başarı kodu döndüremez"*).
 *
 * `asc-submission-kapsami` submission'ın en pahalı sessiz ölümünü ölçüyor:
 * ürünler `READY_TO_SUBMIT` görünürken gönderime İLİŞTİRİLMEMİŞ olabilir.
 * Eğer bu araç yetkisizken de `exit 0` dönerse, tam da ölçmesi gereken
 * riski GİZLER.
 *
 * ⚠ KAPSAM DÜRÜSTLÜĞÜ: bu nöbet ASC'ye BAĞLANMAZ (ağ ve sır ister). Yalnız
 * *"ölçemediğinde susmuyor mu"* sorusunu cevaplar — aracın ASC'ye karşı
 * doğru cevap verdiğini KANITLAMAZ.
 *
 * MUTASYON: `process.exit(1)` → `process.exit(0)` ⇒ bu test kırılır.
 */

const KOK = path.resolve(__dirname, '..', '..');

describe('asc-submission-kapsami — ölçemezse SUSMAZ', () => {
  it('yetki yokken exit 1 döner (ölçemeyen kapı başarı kodu döndüremez)', () => {
    let kod = 0;
    try {
      execFileSync('npx', ['tsx', 'scripts/asc-submission-kapsami.ts'], {
        cwd: KOK,
        // ⚠ Sır ADLARI bilerek BOŞ: aracın yetkisiz hâli ölçülüyor.
        env: { ...process.env, ASC_KEY_ID: '', ASC_ISSUER_ID: '' },
        stdio: 'pipe',
      });
    } catch (e) {
      kod = (e as { status?: number }).status ?? -1;
    }
    // 0 dönerse araç, ölçemediği bir şeyi "temiz" diye raporluyor demektir.
    expect(kod).toBe(1);
  }, 120000);

  it('asc-review-notu-hizala: yetki yokken exit 1 (aynı sınıf, aynı kural)', () => {
    let kod = 0;
    try {
      execFileSync('npx', ['tsx', 'scripts/asc-review-notu-hizala.ts'], {
        cwd: KOK,
        env: { ...process.env, ASC_KEY_ID: '', ASC_ISSUER_ID: '' },
        stdio: 'pipe',
      });
    } catch (e) {
      kod = (e as { status?: number }).status ?? -1;
    }
    expect(kod).toBe(1);
  }, 120000);

  it('🔴 YAZMA ARACI VARSAYILAN OLARAK YAZMAZ — ALLOW_WRITE kapısı', () => {
    // Bu araç Apple'ın sistemine PATCH atar. Varsayılanı yazmak olsaydı, bir
    // ölçüm koşusu dış dünyayı sessizce değiştirirdi. Kapı kaynakta çivili:
    // hem bayrağın kendisi, hem de yazımdan ÖNCE dönen erken çıkış.
    const src = fs.readFileSync(path.join(KOK, 'scripts/asc-review-notu-hizala.ts'), 'utf-8');
    expect(src).toContain("process.env.ALLOW_WRITE === '1'");
    // Yazım kapalıyken PATCH'e ULAŞILMADAN çıkılır.
    const yazKapali = src.indexOf('if (!yaz) {');
    const ilkPatch = src.indexOf("'PATCH'");
    expect(yazKapali).toBeGreaterThan(0);
    expect(yazKapali).toBeLessThan(ilkPatch);
  });

  it('GERİ ALMA DEĞERİ yazımdan ÖNCE basılır — geri dönüş yolu bırakılır', () => {
    const src = fs.readFileSync(path.join(KOK, 'scripts/asc-review-notu-hizala.ts'), 'utf-8');
    const geriAlma = src.indexOf('GERİ ALMA DEĞERLERİ');
    const ilkPatch = src.indexOf("'PATCH'");
    // Dış dünyaya yazan bir araç, yazdığı şeyin eski hâlini ÖNCE kaydetmeli.
    expect(geriAlma).toBeGreaterThan(0);
    expect(geriAlma).toBeLessThan(ilkPatch);
  });

  it('AÇIK KALEM varken exit 0 DÖNMEZ — kapı ayrı kod taşır', () => {
    // Kaynak çivisi: başarı ve "açık kalem var" AYNI çıkış kodunu taşımamalı,
    // yoksa CI ikisini ayırt edemez.
    const src = fs.readFileSync(path.join(KOK, 'scripts/asc-submission-kapsami.ts'), 'utf-8');
    expect(src).toContain('process.exit(kirmizi === 0 ? 0 : 2)');
  });
});
