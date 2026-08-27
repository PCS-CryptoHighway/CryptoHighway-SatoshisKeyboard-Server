/**
 * PHOTON BİRİNCİ-TARAF YOLU (2026-08-28)
 *
 * ═══ BU DOSYANIN ÇİVİLEDİĞİ DÖRT İDDİA ═══════════════════════════════════
 *
 * 1. 🔴 **GİZLİ ANAHTAR IPA'YA GÖMÜLMEZ.** API anahtarı bir ENTEGRASYON
 *    kimliğidir; native uygulamaya gömmek onu herkese vermektir — ve o
 *    anahtar `mine` ucunu, yani **P1X BASAN** yolu açar. Birinci-taraf yolda
 *    yetki kullanıcı kimliğidir.
 * 2. 🔴 **SINIR KALDIRILMADI, TAŞINDI.** Frekans musluğu bu oturumda
 *    kapatıldı; birinci-taraf yolu onu yeniden AÇAMAZ. Sınır kullanıcı
 *    başına ve **türetilmiş**: `60_000 / MINE_COOLDOWN_MS × 2`.
 * 3. 🔴 **KİMLİKSİZ İSTEK 401.** Ne anahtar ne kullanıcı ⇒ geçiş yok.
 * 4. 🔴 **ÜÇÜNCÜ-TARAF YOLU DEĞİŞMEDİ.** Anahtar varsa eski yol koşar
 *    (scope + kendi hız sınırı).
 */
import {
  BIRINCI_TARAF_DAKIKA_SINIRI,
  validateApiKey,
} from '../../src/features/photon/photon.middleware';
import { MINE_COOLDOWN_MS } from '../../src/features/photon/room/room.config';
import { hizSiniriUygula, type PaylasikSayac } from '../../src/features/photon/photon.ratelimit';

/** Middleware'i doğrudan koştur. */
async function gec(
  headers: Record<string, string>,
  uid?: string,
): Promise<{ ok: boolean; status?: number }> {
  const mw = validateApiKey(['minerift:room:create'], 'minerift');
  const req = { headers, user: uid ? { uid } : undefined } as never;
  return new Promise(resolve => {
    void mw(req, {} as never, (e?: unknown) => {
      if (!e) return resolve({ ok: true });
      resolve({ ok: false, status: (e as { statusCode?: number }).statusCode });
    });
  });
}

describe('photon birinci-taraf yolu', () => {
  it('🔴 SINIR TÜRETİLMİŞ: madencilik frekansının TAM İKİ KATI', () => {
    // ⚠ Sayı elle yazılmadı; kaynağından yeniden hesaplanıyor. Elle yazsaydım
    // `MINE_COOLDOWN_MS` değiştiğinde bu test sessizce bayatlardı.
    expect(BIRINCI_TARAF_DAKIKA_SINIRI).toBe((60_000 / MINE_COOLDOWN_MS) * 2);
    // Ve SIFIR OLAMAZ: sıfır "sınır yok" demek ve bu uç P1X BASIYOR.
    expect(BIRINCI_TARAF_DAKIKA_SINIRI).toBeGreaterThan(0);
  });

  it('🔴 VAKUM: anahtarsız ama KİMLİKLİ istek GEÇER', async () => {
    expect(await gec({}, 'user-abc')).toEqual({ ok: true });
  });

  it('🔴 KİMLİKSİZ İSTEK 401 — ne anahtar ne kullanıcı', async () => {
    const r = await gec({});
    expect(r.ok).toBe(false);
    expect(r.status).toBe(401);
  });

  it('🔴 SINIR KULLANICI BAŞINA UYGULANIR — ve gerçekten 429 verir', async () => {
    let n = 0;
    // Sayacı enjekte ederek ölç: Redis'e bağımlı olmayan, deterministik yol.
    for (let i = 0; i < BIRINCI_TARAF_DAKIKA_SINIRI + 5; i++) {
      const r = await gec({}, 'user-sinir');
      if (!r.ok && r.status === 429) n++;
    }
    // ⚠ Test ortamında Redis kapalı olabilir; yedek sayaç süreç-içidir ve
    // aynı pencerede sayar. En az BİR ret gelmeli — gelmiyorsa sınır hiç
    // uygulanmıyordur.
    expect(n).toBeGreaterThan(0);
  });

  it('🔴 AD ALANI AYRI: kullanıcı sayacı API anahtarı sayacıyla ÇAKIŞMAZ', async () => {
    const kutu = new Map<string, number>();
    const sayac: PaylasikSayac = {
      artir: async (k: string) => {
        kutu.set(k, (kutu.get(k) ?? 0) + 1);
        return kutu.get(k)!;
      },
      sureAyarla: async () => undefined,
      kaynak: 'test' as never,
    } as never;
    await hizSiniriUygula('ayni-id', 10, 0, sayac, 'apikey');
    await hizSiniriUygula('ayni-id', 10, 0, sayac, 'user');
    // AYNI id, İKİ ayrı sayaç — çakışsaydı tek anahtar 2 olurdu.
    const anahtarlar = [...kutu.keys()];
    expect(anahtarlar).toHaveLength(2);
    expect(anahtarlar.every(k => kutu.get(k) === 1)).toBe(true);
    expect(anahtarlar.some(k => k.startsWith('apikey:'))).toBe(true);
    expect(anahtarlar.some(k => k.startsWith('user:'))).toBe(true);
  });

  /**
   * 🔴 KAYNAK ÇİVİSİ — VE BİR MUTASYONLA DOĞDU.
   *
   * "Middleware ad alanını `apikey`e çevir" mutasyonu YEŞİL kaldı: yukarıdaki
   * ad-alanı testi `hizSiniriUygula`yı DOĞRUDAN çağırıyor, yani middleware'in
   * HANGİ ad alanını seçtiğine hiç ulaşmıyor
   * (`feedback_mutasyon_yesil_kalirsa` · sebep 3).
   *
   * ⚠ DÜRÜST SINIR: davranışla ölçmek sayacı middleware'e enjekte etmeyi
   * gerektirirdi — üretim imzasını yalnız test için genişletmek. Bunun yerine
   * SEÇİMİN KENDİSİ çivileniyor ve bunun bir kanıt değil REGRESYON KAPISI
   * olduğu yazılıyor (emsal: `clash mac.test.ts § KAYNAK ÇİVİSİ`).
   */
  it('🔴 KAYNAK ÇİVİSİ: middleware KULLANICI ad alanını geçirir', () => {
    const ham = require('fs').readFileSync(
      require('path').join(__dirname, '../../src/features/photon/photon.middleware.ts'),
      'utf8',
    ) as string;
    // Yorumlar ayıklanır — yorum kodu taklit eder (bugün dört kez yaşandı).
    const govde = ham
      .split('\n')
      .filter(l => !/^\s*(\/\/|\*|\/\*)/.test(l))
      .join('\n');
    // ⚠ PENCERE, TEMBEL EŞLEŞME DEĞİL: ilk yazımım `[\s\S]*?\)` kullanıyordu
    // ve İLK parantezde duruyordu — o da `Date.now()`ün parantezi. Yani çivi
    // kendi hedefine hiç ulaşmıyordu ve M0'da bile kırmızıydı.
    const i = govde.indexOf('hizSiniriUygula(\n          userId,');
    expect(i).toBeGreaterThan(-1);
    const cagri = govde.slice(i, i + 220);
    expect(cagri).toContain("'user'");
    expect(cagri).not.toContain("'apikey'");
  });

  it('🔴 ÜÇÜNCÜ-TARAF YOLU DEĞİŞMEDİ: geçersiz anahtar HÂLÂ 401', async () => {
    // Anahtar VARSA birinci-taraf dalı hiç çalışmaz; DB'de olmayan anahtar 401.
    const r = await gec({ 'x-api-key-minerift': 'olmayan-anahtar' }, 'user-abc');
    expect(r.ok).toBe(false);
    expect(r.status).toBe(401);
  });
});
