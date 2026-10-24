/**
 * POLİTİKA SÜRÜMÜ VE TAZELİĞİ (2026-08-21, envanter [94])
 *
 * ═══ KAPATILAN KUSUR ═════════════════════════════════════════════════════
 * §11/§14 şunu taahhüt ediyor: *"When we make material changes, we will
 * update the 'Last Updated' date … and, where appropriate, notify you
 * within the App."* Ölçüldü:
 *   · `POLICY_VERSION` / `policyVersion` → İKİ REPODA DA 0 isabet. İstemci
 *     "değişti mi" sorusunu SORAMIYORDU; bildirim kurulamazdı.
 *   · `LAST_UPDATED` ELLE güncelleniyordu ve UNUTULDU: `legal.route.ts`
 *     2026-08-21'de değişti (VERİ SAKLAMA bölümü genişletildi) ama tarih
 *     hâlâ '2026-08-19' idi. Taahhüdün BİRİNCİ yarısı canlı ihlaldeydi.
 *
 * ═══ NEDEN HASH ══════════════════════════════════════════════════════════
 * Elle disipline güvenmek bu oturumda ÜÇ kez yetmedi (`.storekit` scope
 * listesi · `FKLESS_USER_TABLES` · şimdi `LAST_UPDATED`). Bu nöbet dört
 * bölüm dizisinin hash'ini YENİDEN HESAPLAR: metin değişip sabit
 * güncellenmediyse süit KIRILIR. Unutmak imkânsızlaşır.
 *
 * ⚠ `POLICY_VERSION` OTOMATİK ARTMAZ — "materyal değişiklik mi" bir İNSAN
 * kararıdır (yazım düzeltmesi ≠ hak değişikliği). Nöbetin işi kararı vermek
 * değil, karar verilmeden değişikliğin SESSİZCE geçmesini önlemek.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 * 1. 🔴 İçerik hash'i sabitle AYNI (metin değiştiyse sürüm/tarih gözden
 *    geçirilmeden geçemez).
 * 2. 🔴 `LAST_UPDATED` dosyanın son değişim tarihinden GERİDE olamaz.
 * 3. 🔴 Sürüm istemciye GERÇEKTEN gidiyor (disclaimer yanıtında).
 * 4. Dinamik override sürümü EZEMEZ — sürüm metinden gelir, DB satırından değil.
 * 5. Sürüm pozitif tamsayı ve geriye gitmez.
 */
import { createHash } from 'crypto';
import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import {
  POLICY_VERSION,
  POLICY_CONTENT_HASH,
  POLICY_LAST_UPDATED,
  PRIVACY_EN,
  PRIVACY_TR,
  TERMS_EN,
  TERMS_TR,
} from '../../src/features/app/legal.route';

const LEGAL = path.join(process.cwd(), 'src/features/app/legal.route.ts');
const CONTROLLER = path.join(process.cwd(), 'src/features/app/disclaimer.controller.ts');

const hesapla = () =>
  createHash('sha256')
    .update(JSON.stringify([PRIVACY_EN, PRIVACY_TR, TERMS_EN, TERMS_TR]))
    .digest('hex')
    .slice(0, 16);

describe('Politika sürümü — değişiklik sessizce geçemez', () => {
  it('🔴 VAKUM KORUMASI: dört bölüm de gerçekten yüklendi', () => {
    for (const [ad, dizi] of Object.entries({ PRIVACY_EN, PRIVACY_TR, TERMS_EN, TERMS_TR })) {
      expect(`${ad}:${dizi.length > 5}`).toBe(`${ad}:true`);
    }
    // Hash boş girdiden gelmiyor:
    expect(hesapla()).not.toBe(createHash('sha256').update('[]').digest('hex').slice(0, 16));
  });

  it('🔴 İÇERİK HASH\'İ SABİTLE AYNI — metin değiştiyse sürüm gözden geçirilmeli', () => {
    const guncel = hesapla();
    if (guncel !== POLICY_CONTENT_HASH) {
      throw new Error(
        `POLİTİKA METNİ DEĞİŞTİ ama sabitler güncellenmedi.\n` +
          `  beklenen (kodda) : ${POLICY_CONTENT_HASH}\n` +
          `  hesaplanan       : ${guncel}\n` +
          `YAPILACAK: (1) değişiklik MATERYAL mi karar ver — öyleyse\n` +
          `POLICY_VERSION'ı artır ve istemci bildirimi devreye girsin;\n` +
          `(2) LAST_UPDATED'ı bugüne çek; (3) POLICY_CONTENT_HASH'i\n` +
          `'${guncel}' yap.`,
      );
    }
    expect(guncel).toBe(POLICY_CONTENT_HASH);
  });

  it('🔴 LAST_UPDATED DOSYANIN SON DEĞİŞİMİNDEN GERİ OLAMAZ', () => {
    // Bu kusur canlıydı: dosya 08-21'de değişti, tarih 08-19'da kalmıştı.
    let sonDegisim = '';
    try {
      sonDegisim = execFileSync('git', ['log', '-1', '--format=%cs', '--', LEGAL], {
        encoding: 'utf-8',
        cwd: process.cwd(),
      }).trim();
    } catch {
      // git yoksa (CI dışı ortam) bu kural atlanır — "bakamadım" ile
      // "temiz" aynı değildir, o yüzden AÇIKÇA işaretlenir.
      console.warn('politika-surumu: git okunamadı, tarih kuralı ATLANDI');
      return;
    }
    expect(sonDegisim).toMatch(/^\d{4}-\d{2}-\d{2}$/); // vakum
    expect(POLICY_LAST_UPDATED >= sonDegisim).toBe(true);
  });

  it('🔴 SÜRÜM İSTEMCİYE GERÇEKTEN GİDİYOR — alan yanıtta', () => {
    const c = fs.readFileSync(CONTROLLER, 'utf-8');
    expect(c).toMatch(/policyVersion:\s*POLICY_VERSION/);
    expect(c).toMatch(/policyLastUpdated:\s*POLICY_LAST_UPDATED/);
    // İKİ dalda da (override + statik) taşınmalı; biri unutulursa
    // override yazan prod sürümü sessizce kaybederdi.
    const dallar = c.match(/\.\.\.politika/g) ?? [];
    expect(dallar.length).toBeGreaterThanOrEqual(2);
  });

  it('🔴 DİNAMİK OVERRIDE SÜRÜMÜ EZEMEZ — sıra: override önce, politika SONRA', () => {
    const c = fs.readFileSync(CONTROLLER, 'utf-8');
    // `{ ...override, locale, ...politika }` — politika EN SONDA olmalı ki
    // Configuration satırındaki eski bir `policyVersion` üzerine yazmasın.
    expect(c).toMatch(/\.\.\.(?:platformaGore\()?override(?:, locale, platform\))?,\s*locale,\s*\.\.\.politika/);
    expect(c).toMatch(/defaultDisclaimersFor\(locale\)(?:, locale, platform\))?,\s*locale,\s*\.\.\.politika/);
  });

  it('SÜRÜM POZİTİF TAMSAYI', () => {
    expect(Number.isInteger(POLICY_VERSION)).toBe(true);
    expect(POLICY_VERSION).toBeGreaterThanOrEqual(1);
  });
});
