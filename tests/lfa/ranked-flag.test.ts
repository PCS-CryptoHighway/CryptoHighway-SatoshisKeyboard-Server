/**
 * SESSİZ CEZA — flagli koşu sayılmıyordu ve oyuncu bunu bilmiyordu (2026-08-21)
 *
 * ═══ KAPATILAN KUSUR ═════════════════════════════════════════════════════
 * `lfa.socket.ts` bir koşunun sonunda `sIsMember('lfa:flagged_users', userId)`
 * soruyor. Flagli oyuncuda:
 *   · skor sıralamaya EKLENMEZ
 *   · streak İLERLEMEZ
 *   · ama drop ve gameplay ödülü DEVAM EDER
 * Sonucun oyuncuya ulaşan hiçbir izi yoktu: `isFlagged` yalnız `logger.warn`a
 * gidiyordu, `omegatsuPayload`da karşılığı YOKTU.
 *
 * PROD ÖLÇÜMÜ: `lfa:flagged_users` üye sayısı **1** — ceza CANLI. Şu an bir
 * oyuncu, koşusunun sayılmadığını bilmeden oynuyor ve "sıralamada neden yokum"
 * sorusunun cevabı hiçbir ekranda yok.
 *
 * Turnusol T4 DÜRÜST: oyuncunun YANLIŞ BİLMEKTEN zarar göreceği bir durum
 * gizlenemez.
 *
 * ═══ ANTI-CHEAT KALDIRILMIYOR, DÜRÜSTLEŞİYOR ═══════════════════════════
 * Flag mekanizması aynen çalışır. Değişen tek şey oyuncunun durumu
 * ÖĞRENEBİLMESİ. Bir cezanın caydırıcı olması için GÖRÜNMESİ gerekir;
 * görünmeyen ceza yalnız güveni aşındırır.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 * 1. 🔴 `omegatsuPayload` `ranked` alanı TAŞIR.
 * 2. 🔴 `ranked` DOĞRUDAN `isFlagged`in tersidir — ara bir varsayılana
 *    (`?? true`) düşerse ceza yine görünmez olur.
 * 3. Payload TEK nesnedir: Redis'e yazılan ile sokete gönderilen AYNI —
 *    yeniden bağlanan oyuncu farklı bir gerçek görmez.
 * 4. Flag dalı hâlâ skor/streak'i kesiyor (ceza kaldırılmadı).
 */
import fs from 'fs';
import path from 'path';

const KAYNAK = path.join(process.cwd(), 'src/features/lfa/lfa.socket.ts');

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

const ham = fs.readFileSync(KAYNAK, 'utf-8');
const kod = koduAyikla(ham);

describe('Flagli koşu — oyuncu durumu ÖĞRENEBİLİR', () => {
  it('🔴 VAKUM KORUMASI: kaynak okundu ve yorum sökücü kör değil', () => {
    expect(ham.length).toBeGreaterThan(3000);
    expect(kod).toMatch(/omegatsuPayload/);
    expect(kod).toMatch(/lfa:flagged_users/);
    // Yorumda geçen bir alan "var" sayılmamalı:
    expect(koduAyikla('// ranked: true')).not.toMatch(/ranked/);
  });

  it('🔴 PAYLOAD `ranked` ALANI TAŞIR', () => {
    const bas = kod.indexOf('const omegatsuPayload = {');
    expect(bas).toBeGreaterThan(-1);
    const blok = kod.slice(bas, kod.indexOf('};', bas));
    expect(blok.length).toBeGreaterThan(100); // vakum: blok gerçekten bulundu
    expect(blok).toMatch(/ranked:/);
  });

  it('🔴 `ranked` DOĞRUDAN `isFlagged`in TERSİ — varsayılana düşmez', () => {
    // `ranked: x ?? true` gibi bir yazım cezayı yine görünmez yapardı:
    // flag okunamadığında sessizce "sayıldı" derdi.
    const bas = kod.indexOf('const omegatsuPayload = {');
    const blok = kod.slice(bas, kod.indexOf('};', bas));
    expect(blok).toMatch(/ranked:\s*!isFlagged\s*,/);
    expect(blok).not.toMatch(/ranked:[^,]*\?\?/);
  });

  it('PAYLOAD TEK NESNE — Redis\'e yazılan ile sokete giden AYNI', () => {
    // İki ayrı nesne olsaydı, yeniden bağlanan oyuncu farklı bir gerçek
    // görebilirdi (biri `ranked` taşır, diğeri taşımaz).
    const kayit = kod.indexOf('JSON.stringify(omegatsuPayload)');
    const gonderim = kod.indexOf('payload: omegatsuPayload');
    expect(kayit).toBeGreaterThan(-1);
    expect(gonderim).toBeGreaterThan(-1);
  });

  it('🔴 CEZA KALDIRILMADI — flag dalı hâlâ skor/streak kesiyor', () => {
    // Bu kalem DÜRÜSTLÜK kalemidir, anti-cheat gevşetmesi DEĞİL.
    // `isFlagged` hâlâ okunuyor ve akışı dallandırıyor.
    expect(kod).toMatch(/sIsMember\('lfa:flagged_users',\s*userId\)/);
    expect(kod).toMatch(/if\s*\(isFlagged\)/);
    // Ve streak alanları flagli koşuda undefined kalıyor:
    expect(kod).toMatch(/recordActivityOutcome\?\.currentStreak/);
  });
});
