/**
 * GÜNLÜK SKOR KARNESİ — NÖBET (2026-09-17 · hüküm 21.274 · plan D2/S3)
 *
 * Neyi korur: karnenin METNİ. Sayıları toplayan kabuk prod'a bağlanır ve
 * burada koşturulamaz; ama karnenin DÜRÜSTLÜĞÜ metindedir ve saf çekirdek
 * (`karneMetni`) test edilebilir.
 *
 * Korunan üç yasa — üçü de bu deponun kayıtlı dersleri:
 *   YASA-1  ölçülemeyen şey ADIYLA söylenir (`—` · `%0` · `unranked` YOK)
 *   YASA-2  boş sonuç bir CEVAP değil ARIZA'dır
 *   YASA-3  hediye GELİR DEĞİLDİR; ödeyenden düşülür ve ayrı görünür
 * Ayrıca: her sayı KAYNAĞIYLA basılır (kaynaksız satır = iddia).
 */
// eslint-disable-next-line @typescript-eslint/no-var-requires
const karne = require('../../tools/prod-yaz/gunluk-karne');

type Ratio = {
  numerator: number;
  denominator: number;
  value: number | null;
  readable: boolean;
  note?: string;
};

const r = (num: number, den: number, val: number | null, readable = true): Ratio => ({
  numerator: num,
  denominator: den,
  value: val,
  readable,
});

/** Gerçek raporun şekli; alanlar `funnel.service.ts` FunnelReport'tan. */
function veri(ek: Record<string, unknown> = {}) {
  return {
    tarih: '2026-09-17T00:00:00.000Z',
    gun: 1,
    kutu: { prod: true, telemetri: 4200, kullanici: 131 },
    huni: {
      base: 40,
      excludedSimulators: 3,
      excludedDebugBuilds: 1,
      excludedApple: 2,
      unclassified: { toplam: 9, baseIcinde: 4, tarihsel: 4, bayrakSonrasiAktif: 0, paydaKirliligiYuzde: 10 },
      steps: [],
      numbers: {
        activation: r(23, 40, 57.5),
        payerRate: r(1, 3, 33.3),
        guestWallIkna: r(2, 5, 40),
        guestWallDonusum: r(1, 5, 20),
        arppu: {
          scope: 'ONE_TIME_LIVE_ONLY',
          revenueUsd: 4.99,
          payers: 1,
          value: 4.99,
          purchasesCounted: 1,
          purchasesMissingPrice: 0,
          unpricedAfterColumn: 0,
          sandboxUsd: 0,
          sandboxPurchases: 2,
          unknownLivenessUsd: 0,
          unknownLivenessPurchases: 0,
          unknownLivenessAfterColumn: 0,
          payersAllLiveness: 3,
          readable: true,
        },
        monthTwoRetention: { realAppleSubs: 1, grantOnlySubs: 18, readable: true },
      },
    },
    para: {
      canliAlim: 1,
      canliUsd: 4.99,
      sandboxAlim: 2,
      bilinmeyenAlim: 0,
      bilinmeyenKolonSonrasi: 0,
      fiyatsizAlim: 0,
      fiyatsizKolonSonrasi: 0,
      iadeAdet: 0,
      iadeUsd: 0,
      odeyenCanli: 1,
      hediyeliBasic: 18,
      odeyenHediyeDusulmus: 1,
    },
    esik: { odeyenMinKurulum: 150, aktivasyonMinKurulum: 30, kirlilikTavani: 33 },
    ...ek,
  };
}

describe('GÜNLÜK KARNE NÖBETİ', () => {
  // ───────────────────────────────────────────────────────────────────────
  describe('YASA-1 — ölçülemeyen şey ADIYLA söylenir', () => {
    it('payda yoksa "PAYDA YOK" yazar; %0 ya da — YAZMAZ', () => {
      const cikti = karne.oran(r(0, 0, null));
      expect(cikti).toContain('PAYDA YOK');
      expect(cikti).not.toContain('%');
      expect(cikti).not.toContain('—');
    });

    it('payda eşiğin altındaysa oran BASILMAZ, eşik söylenir', () => {
      const cikti = karne.oran(r(1, 3, 33.3), 150);
      expect(cikti).toContain('EŞİK ALTI');
      expect(cikti).toContain('150');
      expect(cikti).not.toContain('%33');
    });

    it('eşik geçilince oran BASILIR', () => {
      expect(karne.oran(r(30, 200, 15), 150)).toContain('%15.0');
    });

    it('okunur olmayan oran uyarıyla basılır (sessizce doğru görünmez)', () => {
      expect(karne.oran(r(23, 40, 57.5, false))).toContain('OKUNUR DEĞİL');
    });

    it('karnenin HİÇBİR satırında yalın "—" ya da "unranked" geçmez', () => {
      const metin = karne.karneMetni(veri()).join('\n');
      expect(metin).not.toMatch(/\s—\s*$/m);
      expect(metin.toLowerCase()).not.toContain('unranked');
    });

    it('bilinmeyen sayı 0 gibi gösterilmez — "YOK" yazılır', () => {
      expect(karne.sayi(null)).toBe('YOK');
      expect(karne.sayi(undefined)).toBe('YOK');
      expect(karne.usd(null)).toBe('YOK');
      expect(karne.sayi(0)).toBe('0');
    });
  });

  // ───────────────────────────────────────────────────────────────────────
  describe('YASA-2 — boş sonuç bir CEVAP değil ARIZA', () => {
    it('kutu prod ama tüm sayaçlar sıfırsa ARIZA sayılır', () => {
      const bos = veri();
      bos.huni.base = 0;
      bos.para.canliAlim = 0;
      bos.para.sandboxAlim = 0;
      bos.para.bilinmeyenAlim = 0;
      expect(karne.arizaMi(bos)).toBe(true);
    });

    it('tek bir sandbox alımı bile varsa ARIZA DEĞİLDİR (gerçek bir sıfır olabilir)', () => {
      const v = veri();
      v.huni.base = 0;
      v.para.canliAlim = 0;
      v.para.bilinmeyenAlim = 0;
      v.para.sandboxAlim = 1;
      expect(karne.arizaMi(v)).toBe(false);
    });

    it('dolu karne ARIZA değildir', () => {
      expect(karne.arizaMi(veri())).toBe(false);
    });
  });

  // ───────────────────────────────────────────────────────────────────────
  describe('YASA-3 — hediye GELİR DEĞİLDİR', () => {
    it('hediye Temel aboneler ayrı satırda ve "DÜŞÜLDÜ" diyerek görünür', () => {
      const metin = karne.karneMetni(veri()).join('\n');
      expect(metin).toContain('ömür boyu hediye Temel');
      expect(metin).toContain('DÜŞÜLDÜ');
      expect(metin).toContain('hediye düşülmüş ödeyen');
    });

    it('yalnız-grant abonelikler "gelir DEĞİL" etiketiyle basılır', () => {
      expect(karne.karneMetni(veri()).join('\n')).toContain('yalnız-grant abonelik');
      expect(karne.karneMetni(veri()).join('\n')).toMatch(/yalnız-grant abonelik[\s\S]{0,60}gelir DEĞİL/);
    });

    it('sandbox alımı "gelir sayılmaz" etiketiyle basılır', () => {
      expect(karne.karneMetni(veri()).join('\n')).toMatch(/sandbox alım[\s\S]{0,60}gelir sayılmaz/);
    });
  });

  // ───────────────────────────────────────────────────────────────────────
  describe('KAYNAK ZORUNLU — kaynaksız sayı bir İDDİADIR', () => {
    it('her değer satırının altında bir kaynak satırı vardır', () => {
      const satirlar = karne.karneMetni(veri());
      // Seçici DEĞER SATIRINI çapalar: `satir()` etiketi '·' ile doldurur (3+).
      // ⑧'deki not satırları tek '·' taşır — onlar bir sayı iddia etmez.
      const degerli = satirlar.filter((s: string) => /^ {2}.*·{3,}/.test(s));
      expect(degerli.length).toBeGreaterThan(10);
      for (const s of degerli) expect(s).toContain('kaynak:');
    });

    it('ARPPU satırı kapsamını söyler (abonelik dahil DEĞİL)', () => {
      expect(karne.karneMetni(veri()).join('\n')).toContain('ONE_TIME_LIVE_ONLY');
      expect(karne.karneMetni(veri()).join('\n')).toContain('abonelik DAHİL DEĞİL');
    });

    it('karne kendi görmediklerini ADIYLA sayar', () => {
      const metin = karne.karneMetni(veri()).join('\n');
      expect(metin).toContain('BU KARNENİN SÖYLEMEDİKLERİ');
      expect(metin).toContain('App Store kurulum sayısı');
      expect(metin).toContain('TAHSİLAT DEĞİL');
    });
  });

  // ───────────────────────────────────────────────────────────────────────
  describe('PAYDA KİRLİLİĞİ — tavan aşılınca oranlar "temiz" sayılmaz', () => {
    it('tavanın altında uyarı YOKTUR', () => {
      expect(karne.karneMetni(veri()).join('\n')).not.toContain('TAVAN AŞILDI');
    });

    it('tavan aşılınca uyarı basılır', () => {
      const v = veri();
      v.huni.unclassified.paydaKirliligiYuzde = 83;
      expect(karne.karneMetni(v).join('\n')).toContain('TAVAN AŞILDI');
    });
  });

  // ───────────────────────────────────────────────────────────────────────
  describe('KIRIK YAZMA YOLU — tarih artığı ile susan adaptör AYRILIR', () => {
    it('kolondan SONRA doğan canlılıksız satır uyarı üretir', () => {
      const v = veri();
      v.para.bilinmeyenAlim = 5;
      v.para.bilinmeyenKolonSonrasi = 5;
      expect(karne.karneMetni(v).join('\n')).toContain('yazma yolu kırık');
    });

    it('yalnız tarih artığıysa uyarı YOKTUR', () => {
      const v = veri();
      v.para.bilinmeyenAlim = 5;
      v.para.bilinmeyenKolonSonrasi = 0;
      expect(karne.karneMetni(v).join('\n')).not.toContain('yazma yolu kırık');
    });
  });
});
