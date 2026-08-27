/**
 * RIFT MOTORU — SAF ÇEKİRDEK (2026-08-27)
 *
 * ═══ ÇİVİLENEN YASA ════════════════════════════════════════════════════
 * **DERİNLİK ÖDÜLÜ ÇARPMAZ — ERİŞİM KAZANDIRIR.**
 *
 * Bir tur önce `mine`ın ödeme satırı saniyede `base × N³` üretiyordu
 * (ölçüldü: N=3'te 27×). Kural oradan çıktı: gelir EYLEMİ izler.
 * Derinliği bir çarpana bağlamak aynı musluğu ikinci kez açardı —
 * bu sefer "ilerleme" adıyla. Bu süit onu yapısal olarak engeller.
 */
import {
  derinlikHesapla,
  kademeAcilabilirMi,
} from '../../src/features/photon/rift/rift.engine';
import { DIRENC_TABANI, direnc } from '../../src/features/photon/rift/rift.config';

describe('rift motoru — derinlik', () => {
  it('🔴 VAKUM: sıfır madencilik derinlik 1', () => {
    const s = derinlikHesapla(0);
    expect(s.derinlik).toBe(1);
    expect(s.anahtarlar).toEqual([]);
  });

  it('🔴 DİRENÇ ARTAR — her kademe bir öncekinden pahalı', () => {
    // ⚠ Sabit yazılmıyor: kuralın KENDİSİ ölçülüyor. `DIRENC_TABANI`
    // değişse de bu iddia doğru kalmalı.
    for (let d = 1; d < 30; d++) {
      expect(direnc(d + 1)).toBeGreaterThan(direnc(d));
    }
  });

  it('🔴 EŞİK TAM SINIRDA — bir eksik ilerletmez, tam sayı ilerletir', () => {
    const g = direnc(1);
    expect(derinlikHesapla(g - 1).derinlik).toBe(1);
    expect(derinlikHesapla(g).derinlik).toBe(2);
  });

  it('🔴 TÜRETİLMİŞ, BİRİKTİRİLMİŞ DEĞİL — aynı toplam DAİMA aynı derinlik', () => {
    // Artımlı bir sayaç olsaydı bir kayıp yazım derinliği kalıcı bozardı.
    for (const t of [0, 7, 10, 31, 450, 3000]) {
      expect(derinlikHesapla(t).derinlik).toBe(derinlikHesapla(t).derinlik);
    }
  });

  it('🔴 KAPALI FORMLA UYUŞUR — 1..D toplamı TABAN × D(D-1)/2', () => {
    for (const D of [2, 5, 10, 25]) {
      const gerekli = (DIRENC_TABANI * D * (D - 1)) / 2;
      expect(derinlikHesapla(gerekli).derinlik).toBe(D);
      expect(derinlikHesapla(gerekli - 1).derinlik).toBe(D - 1);
    }
  });

  it('🔴 ANAHTAR DERİNLİKTE DÜŞER — 10 → TIER_2, 25 → TIER_3', () => {
    const d10 = (DIRENC_TABANI * 10 * 9) / 2;
    const d25 = (DIRENC_TABANI * 25 * 24) / 2;
    expect(derinlikHesapla(d10 - 1).anahtarlar).toEqual([]);
    expect(derinlikHesapla(d10).anahtarlar).toEqual(['TIER_2']);
    expect(derinlikHesapla(d25).anahtarlar).toEqual(['TIER_2', 'TIER_3']);
  });

  it('🔴 CO-OP DERİNLİĞİ HIZLANDIRIR — havuzlanmış girdi, ama motor bunu BİLMEZ', () => {
    // Dört oyuncunun 100'er madenciliği = 400 havuz. Motor kimin yaptığını
    // sormaz — co-op'un tek karşılığı budur ve GELİRE dokunmaz.
    expect(derinlikHesapla(400).derinlik).toBe(derinlikHesapla(400).derinlik);
    expect(derinlikHesapla(400).derinlik).toBeGreaterThan(derinlikHesapla(100).derinlik);
  });

  it('🔴 BOZUK GİRDİ KİLİTLEMEZ', () => {
    expect(derinlikHesapla(-5).derinlik).toBe(1);
    expect(derinlikHesapla(1.9).derinlik).toBe(1);
    expect(derinlikHesapla(Number.MAX_SAFE_INTEGER).derinlik).toBeLessThanOrEqual(10_000);
  });

  /**
   * 🔴 BU TEST BİR MUTASYONUN YEŞİL KALMASIYLA DOĞDU.
   *
   * `Math.max(0, Math.floor(...))` kelepçesini söken mutasyon süiti YEŞİL
   * bıraktı. Teşhis ([[feedback_mutasyon_yesil_kalirsa]] sebep-1): kural
   * İKİ YERDE yazılıydı — kelepçe ve döngünün `<` karşılaştırması, test
   * ettiğim girdiler için AYNI sonucu veriyordu (-5 ve 1.9 zaten ilk
   * eşiğin altında, döngü hiç dönmüyor).
   *
   * Kelepçenin gerçekten ayrıştığı yer başka: eşiği AŞAN kesirli girdi.
   * Kelepçesiz `sonrakineKalan` KESİRLİ çıkar ve istemciye "sonrakine
   * 19,1 madencilik" diye gider — sayı gibi görünen bir saçmalık.
   */
  it('🔴 KALAN DAİMA TAM SAYI — kesirli girdi kesirli sayı SIZDIRAMAZ', () => {
    for (const t of [10.9, 31.4, 450.5]) {
      const s = derinlikHesapla(t);
      expect(Number.isInteger(s.sonrakineKalan)).toBe(true);
      expect(Number.isInteger(s.derinlik)).toBe(true);
    }
  });
});

describe('rift motoru — kademe kapısı', () => {
  it('🔴 TIER_1 HERKESE AÇIK, ÜSTÜ ANAHTAR İSTER', () => {
    expect(kademeAcilabilirMi('TIER_1', [])).toBe(true);
    expect(kademeAcilabilirMi('TIER_2', [])).toBe(false);
    expect(kademeAcilabilirMi('TIER_2', ['TIER_2'])).toBe(true);
    expect(kademeAcilabilirMi('TIER_3', ['TIER_2'])).toBe(false);
    expect(kademeAcilabilirMi('TIER_3', ['TIER_2', 'TIER_3'])).toBe(true);
  });

  it('🔴 BİLİNMEYEN KADEME REDDEDİLİR — sessizce TIER_1e DÜŞMEZ', () => {
    // Sessiz düşüş, yanlış bir dizeyi "başarı" gibi gösterirdi ve oyuncu
    // neden TIER_2de olmadığını hiç öğrenemezdi.
    expect(kademeAcilabilirMi('TIER_9', ['TIER_2', 'TIER_3'])).toBe(false);
    expect(kademeAcilabilirMi('', ['TIER_2'])).toBe(false);
  });
});
