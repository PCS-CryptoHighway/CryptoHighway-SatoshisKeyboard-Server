/**
 * F25.13 — DÖNEM ADI YERELE GÖRE (2026-09-04).
 *
 * Ölçüldü: ilk gerçek "🏆" bildirimi *"🏆 DAILY · RANK 1"* diye çıktı; Türkçe
 * cihazda da başlıkta İngilizce kelime olacaktı. Sebep göndericilerdeydi:
 * ortak servis `periodType` enum'unu, LFA worker'ı `'Daily'` literalini tek
 * dilde basıyordu. Çözüm şablonda değil DEĞİŞKENDE: `{{period}}` yuvası
 * korunur, değer yerel haritasıdır.
 *
 * NE ÇİVİLER:
 *  ① Üç dönemin TR ve EN karşılığı ayrı ve doğru (TR'ye EN sızmaz).
 *  ② Bilinmeyen dönem SESSİZCE boş kalmaz — ham değer yazılır.
 *  ③ İki gönderici de (servis + LFA worker) haritayı geçer, ham dize değil.
 */
import fs from 'fs';
import path from 'path';
import { periyotEtiketi } from '../../src/features/leaderboard/reward/periyot-etiketi';

const KOK = path.resolve(__dirname, '..', '..');
const oku = (rel: string) => fs.readFileSync(path.join(KOK, rel), 'utf-8');

function kodu_ayikla(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '))
    .split('\n')
    .map(l => {
      const i = l.indexOf('//');
      if (i < 0) return l;
      const once = l.slice(0, i);
      return (once.match(/'/g) ?? []).length % 2 === 1 ? l : once;
    })
    .join('\n');
}

describe('F25.13 · periyotEtiketi', () => {
  it('🔴 üç dönem, iki dil — TR Türkçe, EN İngilizce', () => {
    expect(periyotEtiketi('DAILY')).toEqual({ 'tr-TR': 'GÜNLÜK', 'en-US': 'DAILY' });
    expect(periyotEtiketi('WEEKLY')).toEqual({ 'tr-TR': 'HAFTALIK', 'en-US': 'WEEKLY' });
    expect(periyotEtiketi('MONTHLY')).toEqual({ 'tr-TR': 'AYLIK', 'en-US': 'MONTHLY' });
  });

  it('🔴 TR değerine İngilizce SIZMAZ (mutasyon çivisi)', () => {
    for (const p of ['DAILY', 'WEEKLY', 'MONTHLY'] as const) {
      const tr = periyotEtiketi(p)['tr-TR'];
      expect(tr).not.toMatch(/^(DAILY|WEEKLY|MONTHLY|Daily|Weekly|Monthly)$/);
      expect(tr).not.toBe(periyotEtiketi(p)['en-US']);
    }
  });

  it('🔒 bilinmeyen dönem SESSİZCE boş kalmaz — ham değer her dilde', () => {
    const e = periyotEtiketi('YEARLY');
    expect(e['tr-TR']).toBe('YEARLY');
    expect(e['en-US']).toBe('YEARLY');
  });
});

describe('F25.13 · iki gönderici de haritayı geçer', () => {
  const SERVIS = kodu_ayikla(oku('src/features/leaderboard/reward/leaderboard.reward.service.ts'));
  const WORKER = kodu_ayikla(oku('src/workers/lfa-leaderboard-reward.worker.ts'));

  it('🔴 VAKUM: iki kaynak okundu', () => {
    expect(SERVIS.length).toBeGreaterThan(2000);
    expect(WORKER.length).toBeGreaterThan(2000);
  });

  it('🔴 ortak servis: `period: periyotEtiketi(periodType)` — enum ham geçmez', () => {
    expect(SERVIS).toMatch(/period:\s*periyotEtiketi\(periodType\)/);
    expect(SERVIS).not.toMatch(/period:\s*periodType\s*,/);
  });

  it("🔴 LFA worker: `period: periyotEtiketi(periodType)` — `'Daily'` literali data'ya girmez", () => {
    expect(WORKER).toMatch(/period:\s*periyotEtiketi\(periodType\)/);
    // `data: { … period, … }` kısayolu (ham dize) ARTIK YOK.
    const bas = WORKER.indexOf("templateKey: 'leaderboard_reward'");
    expect(bas).toBeGreaterThan(-1); // vakum
    const blok = WORKER.slice(bas, bas + 400);
    expect(blok).not.toMatch(/\n\s*period,\s*\n/);
  });
});
