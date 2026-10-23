/**
 * Blok 417 · Onay 98 §L — Sefer boş hâlinde «günlük» / «daily» düşer (2026-10-23)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * `DENETIM-TR-ONAY-98-SEFER-2026-10-23.md` §L: okuyan göz baytı verdi, yazan Python ile eşitledi
 * (10-22 kuralı: defter 0, yeni okuma yok). Boş hâl genel «tablo» der; slot 2 kendi tanımıyla
 * «günlük tablo» der ve KALIR (§D-1, `sefer.hesap.ts` `enIyiSiralama` günlük).
 *
 *   T1 `bosDurumTr` / `bosDurumEn` = onay 98 baytları (sha256[:12] bd509ec9ddc8 / 050ffc249bb3), NFC, ’ 0, NBSP 0
 *   T2 boş hâlde TR «günlük» 0 · EN «daily» 0
 *   T3 slot 2 `acilisTr` / `acilisEn` «günlük» / «daily» korunur (D-1)
 */
import { createHash } from 'crypto';
import { SEFER_METINLERI, SEFER_SLOTLARI } from '../../src/features/sefer/sefer.icerik';

const sha12 = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex').slice(0, 12);

describe('Blok 417 · onay 98 — Sefer boş hâli «günlük» taşımaz', () => {
  it('T1 onay 98 baytları', () => {
    for (const [v, sha] of [
      [SEFER_METINLERI.bosDurumTr, 'bd509ec9ddc8'],
      [SEFER_METINLERI.bosDurumEn, '050ffc249bb3'],
    ] as const) {
      expect(sha12(v)).toBe(sha);
      expect(v.normalize('NFC')).toBe(v);
      expect(v).not.toMatch(/[’ ]/);
    }
    expect(SEFER_METINLERI.bosDurumTr).toContain("LFA'da");
  });

  it('T2 boş hâlde «günlük» / «daily» 0', () => {
    expect(SEFER_METINLERI.bosDurumTr.toLocaleLowerCase('tr-TR')).not.toContain('günlük');
    expect(SEFER_METINLERI.bosDurumEn.toLowerCase()).not.toContain('daily');
  });

  it('T3 slot 2 «günlük tablo» kalır (D-1)', () => {
    const s2 = SEFER_SLOTLARI.find((s) => s.kod === 'SLOT_2')!;
    expect(s2.acilisTr).toBe('Günlük tablo sana bir kez ödediğinde açılır — 25 ve üstü.');
    expect(s2.acilisEn).toBe('Open once the daily board has paid you — rank 25 or better.');
  });
});
