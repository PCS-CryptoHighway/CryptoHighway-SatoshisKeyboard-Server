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

  it('AÇIK KALEM varken exit 0 DÖNMEZ — kapı ayrı kod taşır', () => {
    // Kaynak çivisi: başarı ve "açık kalem var" AYNI çıkış kodunu taşımamalı,
    // yoksa CI ikisini ayırt edemez.
    const src = fs.readFileSync(path.join(KOK, 'scripts/asc-submission-kapsami.ts'), 'utf-8');
    expect(src).toContain('process.exit(kirmizi === 0 ? 0 : 2)');
  });
});
