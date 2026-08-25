/**
 * ÖDÜL OLAYLARI — TANIMLI HER OLAYIN BİR YAYINCISI OLMALI (2026-08-25)
 *
 * ═══ KAPATILAN KUSUR ═════════════════════════════════════════════════════
 * `reward.service.ts` üç olayı göreve eşliyordu:
 *     SIGNAL_APPLIED → APPLY_SIGNAL_ONCE
 *     ORDER_CREATED  → CREATE_ORDER_AT_LEAST_N
 *     USER_LOGIN     → LOGIN_ONCE
 * ve **yalnız birincisi yayınlanıyordu**. Diğer ikisi kodda hiçbir yerden
 * `sendRewardEvent` almıyordu.
 *
 * PROD SONUCU: `New User Daily Starter` (7 gün · 70 ödül) kampanyasında
 * **17 katılımcı** vardı ve **tamamlanmış gün 0 · claim 0**. Kampanyanın
 * 1. ve 2. günü YAPISAL OLARAK tamamlanamıyordu — oyuncu ne yaparsa yapsın.
 *
 * ⚠ KUSURUN SINIFI: eşleme tablosu DOĞRU görünüyordu. Kod okuyan biri üç
 * olayın da çalıştığını sanırdı; eksik olan tablo değil, **yayıncıydı**.
 * Ve sessizdi: eksik olayın imzası "oyuncu henüz yapmadı" ile aynıydı
 * ([[feedback_vakum_basari]]).
 *
 * ═══ NE ÇİVİLER ══════════════════════════════════════════════════════════
 * `EVENT_TO_TASK_TYPE`in HER anahtarı için kaynak ağacında en az bir
 * `sendRewardEvent({ type: '<OLAY>' … })` çağrısı bulunmalı.
 *
 * ⚠ KAPSAM SINIRI (yazılı): bu test yayıncının VARLIĞINI ölçer, DOĞRU YERDE
 * olduğunu değil. "Giriş" olayının günlük dönüş claim'inde durması bir
 * tasarım kararıdır (her HTTP isteğinde yayınlamak kuyruğu boğardı) ve onu
 * bir test değil, o dosyadaki gerekçe savunur.
 */
import fs from 'fs';
import path from 'path';

const KOK = path.resolve(__dirname, '../../src');

/** Kaynak ağacındaki tüm .ts dosyaları (yorumlar DAHİL — aşağıya bak). */
function tsDosyalari(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) tsDosyalari(p, out);
    else if (e.name.endsWith('.ts')) out.push(p);
  }
  return out;
}

/**
 * Yorumları söker.
 * 🔴 ŞART: yorumlu tarama bu testi YALANCI yapardı — bir olayın adı, onu
 * "kaldırdık çünkü…" diye anlatan bir yorumda geçtiği anda test yeşil kalır.
 * Aynı kusur bu depoda `ios_sozlesme_guard`da bir kez yaşandı ve M2
 * mutasyonu tam oradan kaçmıştı.
 */
const yorumsuz = (k: string) =>
  k.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[;,)\s])\/\/[^\n]*/g, '$1');

describe('ödül olayları → yayıncı sözleşmesi', () => {
  const dosyalar = tsDosyalari(KOK);
  const govde = dosyalar.map(p => yorumsuz(fs.readFileSync(p, 'utf8'))).join('\n');

  // Eşleme tablosunu KAYNAKTAN oku — elle liste tutmak, tablo büyüdüğünde
  // sessizce eskir (bu deponun "sözlük elle yazılmaz" dersi).
  const kaynak = fs.readFileSync(
    path.join(KOK, 'features/reward/reward.service.ts'),
    'utf8',
  );
  const blok = kaynak.split('EVENT_TO_TASK_TYPE')[1]?.split('};')[0] ?? '';
  const olaylar = [...blok.matchAll(/^\s*([A-Z_]+)\s*:/gm)].map(m => m[1]);

  it('🔴 VAKUM KORUMASI: eşleme tablosu okunabildi', () => {
    expect(olaylar.length).toBeGreaterThanOrEqual(3);
    expect(govde.length).toBeGreaterThan(200_000);
  });

  it.each(olaylar.map(o => [o]))(
    '🔴 %s olayının bir YAYINCISI var',
    (olay: string) => {
      const desen = new RegExp(
        `sendRewardEvent\\(\\s*\\{[^}]*type\\s*:\\s*['"\`]${olay}['"\`]`,
      );
      expect(govde).toMatch(desen);
    },
  );
});
