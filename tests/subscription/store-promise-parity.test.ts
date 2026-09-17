/**
 * MAĞAZA SÖZÜ ↔ SUNUCU GERÇEĞİ — PARİTE NÖBETİ (2026-08-17).
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * Bu deponun en pahalı hata sınıfı: **mağaza bir şey der, sunucu başkasını
 * verir.** İki kez oldu ve ikisi de para yüzeyindeydi:
 *   · `eb34e8e` — Ultimate 10M → 250K yapıldı, mağazanın YEDİ yüzeyi 10M
 *     demeye devam etti → katalogdaki en pahalı ürün 40× yanlış beyan edildi.
 *   · 2026-08-17 — MERDİVEN DEĞİŞİMİ: Gold ladder'ı düz hizmete çevrildi
 *     (Basic 1.500 · Premium 4.000 · Pro 22.500 · Ultimate 225.000) ve sayı
 *     ON BİR yüzeyde birden yazılı — biri atlansa mağaza kendi içinde çelişir.
 *
 * 🔴 VE BU DOSYA BİR HATAMI DA KAYDEDER (kayda geçer, tekrarlanmasın diye):
 * ilk yazımında aylık vaadi `ok1`den okudum ve mağazanın "dört kademede de
 * yalan söylediği" sonucuna vardım. YANLIŞTI. Kartı besleyen alan
 * `everyMonth: [em1, em2]` — aylık satırı **`em1`**dir ve sunucuyla BİREBİR
 * uyumluydu; `ok1` yalnız "YOU OWN THESE — renews your stock" başlığı
 * altındaki gevşek özet. Dahası `subs.pro.desc` azalan koliyi ZATEN açıkça
 * beyan ediyordu: *"Month two returns to Standard — that line is below,
 * unhidden."* Yalan YOKTU; EKSİK OKUMA vardı. O okumaya dayanarak sunucuda
 * yaptığım item/master değişiklikleri geri alındı; yalnız Gold merdiveni
 * (yazılı kurala dayanan bilinçli karar) kaldı.
 *
 * Her ikisinde de kusur "birinin yanlış yazması" değil, **iki gerçeğin
 * birbirine BAKMAMASIYDI**. Bu nöbet o bakışı zorunlu kılar: mağaza metnini
 * (`Localizable.strings`) ve grant tablosunu (`tier-grant.config.ts`) YAN
 * YANA okur; ayrışırlarsa süit kırılır.
 *
 * ═══ ⚠ ÇAPRAZ DEPO — VE SESSİZ ATLAMA YASAĞI ═════════════════════════════
 * Mağaza metni iOS deposunda. O depo yoksa test ATLANIR **ama ATLADIĞINI
 * SÖYLER** — sessiz geçiş, bu oturumda bir kez vakum test olarak yakalandı
 * (`catalog-prices-coverage` başlığındaki kayıt). Kapı "0 sorun" derken
 * aslında hiçbir şeye bakmamış olamaz.
 */
import fs from 'fs';
import path from 'path';
import { iosRepoKoku } from '../../src/test-support/ios-repo';
import { TIER_GRANTS } from '../../src/features/subscription/grant/tier-grant.config';
/* `computeLevel` = ödenmiş kademe KURTARMA EŞİĞİNİN tek canlı tüketicisi.
 * Neden sabitin kendisini değil de bu fonksiyonu import ediyoruz: gerekçe
 * dosyanın SONUNDAKİ "STREAK VAADİ ↔ SUNUCU SABİTİ" bloğunda yazılı. */
import { computeLevel } from '../../src/features/mission/mission.progress.service';

const IOS_STRINGS = path.resolve(
  (iosRepoKoku() ?? '/__ios-repo-yok__'),
  'CryptoHighway/Localization/en.lproj/Localizable.strings',
);

const varMi = fs.existsSync(IOS_STRINGS);

/**
 * 🔴 ÜÇÜNCÜ YÜZEY — ASC ÜRÜN METİN BELGESİ (2026-09-17 · hüküm 21.275).
 *
 * Bu nöbet iki yüzeyi karşılaştırıyordu: iOS metni ↔ sunucu grant'ı. Ama vaadin
 * ÜÇÜNCÜ bir yüzeyi daha var ve o, oyuncunun PARA ÖDEMEDEN ÖNCE gördüğü yer:
 * App Store ürün açıklaması. O metin `docs/asc-product-metadata.md`den ASC'ye
 * ELLE kopyalanıyor — yani belge bir "doküman" değil, mağaza metninin KAYNAĞI.
 *
 * ÖLÇÜLDÜ (2026-09-17): belge 2026-08-12'de donmuştu ve 08-17'deki merdiven
 * değişimini almamıştı. Dört kademenin SEKİZ vaadi de (iki dilde 16 satır)
 * yanlıştı; en ağırı Ultimate: belge 10.000.000 Gold diyordu, sunucu 225.000
 * veriyor — 44×. Canlıya çıkmamıştı (08-17'de abonelik açıklamaları sayısız
 * kısa metinlerle değiştirilmişti) ama bu ŞANSTI: belgeden kopyalayan ilk
 * insan yanlış beyanı mağazaya taşırdı.
 *
 * Kapı bu yüzden belgeyi de okur. Belge yoksa test ATLANMAZ — KIRILIR: bu
 * dosya bu depoda yaşar, yokluğu bir ortam farkı değil bir kayıptır.
 */
const ASC_BELGESI = path.resolve(__dirname, '../../docs/asc-product-metadata.md');
const ascMetin = fs.readFileSync(ASC_BELGESI, 'utf-8');

const metin = varMi ? fs.readFileSync(IOS_STRINGS, 'utf-8') : '';

/** `"anahtar" = "değer";` satırından değeri okur. */
function anahtar(k: string): string | null {
  const m = new RegExp(`"${k.replace(/\./g, '\\.')}"\\s*=\\s*"([^"]*)"`).exec(metin);
  return m ? m[1] : null;
}

/**
 * Bir cümledeki TÜM tam sayılar — binlik ayracı DİLE GÖRE verilir.
 *
 * 2026-08-22'de eklendi. Kusur şuydu: `subs.premium.desc` gibi SERBEST CÜMLE
 * içinde geçen sayısal vaatlerde "ilkini al" yetmiyor — cümleye ikinci bir
 * sayı girdiği gün kapı sessizce YANLIŞ sayıyı ölçmeye başlar
 * ([[feedback-satir-referansi-curur]]'un metin hâli: konum çürür, anlam kalır).
 * Bu yüzden okuyucu artık HEPSİNİ döndürür; çağıran ya ilkini ister
 * (`sayi`/`trSayi`) ya da "bu cümlede TEK sayı olmalı" diye çivileyebilir.
 *
 * ⚠ Ayraç DİLE göre: EN "1,400" ile TR "1.400" AYNI sayıdır; ayraç yanlış
 * verilirse tek sayı İKİYE bölünür ve kapı OLMAYAN bir ayrışma uydurur.
 */
function tumSayilar(s: string, binlikAyrac: ',' | '.'): number[] {
  const kacis = binlikAyrac === '.' ? '\\.' : ',';
  const eslesme = s.match(new RegExp(`\\d[\\d${kacis}]*`, 'g')) ?? [];
  return eslesme.map(x => Number(x.replace(new RegExp(kacis, 'g'), '')));
}

/** Metindeki ilk sayıyı (1,000 / 10,000,000) tam sayıya çevirir. */
function sayi(s: string): number | null {
  const hepsi = tumSayilar(s, ',');
  return hepsi.length > 0 ? hepsi[0] : null;
}

const KADEMELER = [
  { seviye: 1 as const, ad: 'basic' },
  { seviye: 2 as const, ad: 'premium' },
  { seviye: 3 as const, ad: 'pro' },
  { seviye: 4 as const, ad: 'ultimate' },
];

describe('Mağaza sözü ↔ sunucu gerçeği', () => {
  it('iOS mağaza metni BULUNDU (yoksa aşağıdakiler atlanır — sessizce değil)', () => {
    if (!varMi) {
      console.warn(
        `⚠ ATLANDI: iOS mağaza metni bulunamadı → ${IOS_STRINGS}\n` +
          '  Bu testler ÇALIŞMADI. CHW_IOS_DIR ile yol verilebilir.',
      );
    }
    expect(true).toBe(true);
  });

  describe.each(KADEMELER)('$ad', ({ seviye, ad }) => {
    it('İLK AY: mağazanın söylediği Gold = sunucunun verdiği Gold', () => {
      if (!varMi) return;
      const s = anahtar(`subs.${ad}.fp1`);
      expect(s).not.toBeNull();
      expect(sayi(s!)).toBe(TIER_GRANTS[seviye].firstGrant.gold);
    });

    // 🔴 AYLIĞIN GERÇEK ANAHTARI `em1` — VE BU BİR DÜZELTMEDİR (2026-08-17).
    //
    // Bu nöbetin ilk yazımı aylık vaadi `ok1`den okuyordu ve o YANLIŞTI:
    // `PurchaseScreen` kartı `everyMonth: [em1, em2]` diye besliyor — yani
    // aylık satırı **`em1`**dir. `ok1` ise "YOU OWN THESE — renews your
    // stock" başlığı altındaki GEVŞEK ÖZETtir.
    //
    // Yanlış okumanın bedeli somuttu: mağazanın "yalan söylediği" sonucuna
    // vardım ve sunucuyu ona göre değiştirdim. Oysa `em1` sunucuyla BİREBİR
    // uyumluydu ve `subs.pro.desc` azalan koliyi zaten AÇIKÇA beyan ediyordu
    // ("Month two returns to Standard — that line is below, unhidden").
    // Yalan yoktu; EKSİK OKUMA vardı.
    //
    // Nöbet bu yüzden ARTIK İKİSİNİ DE okur: `em1` (aylık gerçeği) ve `ok1`
    // (özet). İkisi ayrışırsa da kırılır — çünkü aynı kartta iki farklı sayı
    // söylemek, tek yanlış sayı söylemek kadar zararlıdır.
    it('YENİLEME: `em1` (aylık satırı) = sunucunun aylık Gold\'u', () => {
      if (!varMi) return;
      const s = anahtar(`subs.${ad}.em1`);
      expect(s).not.toBeNull();
      expect(sayi(s!)).toBe(TIER_GRANTS[seviye].monthly.gold);
    });

    it('ÖZET `ok1`, `em1` ile AYNI sayıyı söyler (kart içi çelişki yok)', () => {
      if (!varMi) return;
      const ok = anahtar(`subs.${ad}.ok1`);
      const em = anahtar(`subs.${ad}.em1`);
      expect(ok).not.toBeNull();
      expect(em).not.toBeNull();
      expect(sayi(ok!)).toBe(sayi(em!));
    });
  });

  // ⚠ AYLIK İÇERİĞİN anahtarı `em2`dir (`ok1` DEĞİL). Bu üç test ilk yazımda
  // `ok1`e bakıyordu ve o gevşek özet yüzünden sunucudan olmayan şeyler
  // istiyordu; `em2`ye çevrildi — yani mağazanın AYLIK için gerçekten
  // söylediği cümleye.
  it('ULTIMATE aylık: `em2` "Paragon +0" der → sunucu seviye 10 verir', () => {
    if (!varMi) return;
    const s = (anahtar('subs.ultimate.em2') ?? '').toLowerCase();
    expect(s).toContain('paragon');
    const seviyeler = TIER_GRANTS[4].monthly.equipment.map(e => e.level);
    expect(seviyeler.length).toBeGreaterThan(0);
    expect(Math.min(...seviyeler)).toBeGreaterThanOrEqual(10);
  });

  it('PRO aylık: `em2` "at +0" der → sunucu seviye 0 verir (Paragon DEĞİL)', () => {
    if (!varMi) return;
    const s = (anahtar('subs.pro.em2') ?? '').toLowerCase();
    expect(s).toContain('+0');
    expect(s).not.toContain('paragon');
    // Yön ÇİFT TARAFLI: fazla vermek de sözü bozar (mağaza Standard diyorsa
    // Paragon vermek, kartı yalancı yapar — ters yönde de olsa).
    const seviyeler = TIER_GRANTS[3].monthly.equipment.map(e => e.level);
    expect(Math.max(...seviyeler)).toBe(0);
  });

  it('BASIC aylık: `em2` yalnız SCROLL der → sunucu item VERMEZ', () => {
    if (!varMi) return;
    const s = (anahtar('subs.basic.em2') ?? '').toLowerCase();
    expect(s).toContain('scroll');
    expect(s).not.toContain('item');
    expect(TIER_GRANTS[1].monthly.equipment.length).toBe(0);
    // Scroll sayıları da mağazanın söylediğiyle aynı olmalı.
    expect(TIER_GRANTS[1].monthly.boostScrolls).toBe(2);
    expect(TIER_GRANTS[1].monthly.copyScrolls).toBe(1);
  });

  it('YAZILI KURAL: 2. ay 1. aydan KÖTÜ olamaz (Gold)', () => {
    // Plan: "bir aboneliğin 2. ayı ya 1. ayla AYNI olur (düz hizmet) ya bir
    // parkuru SIFIRLAR (sezon)". Azalan koli o kuralın tersiydi ve churn'ün
    // garantili şekli. Bu iddia iOS deposu OLMADAN da ölçülebilir.
    for (const { seviye, ad } of KADEMELER) {
      const g = TIER_GRANTS[seviye];
      expect(
        g.monthly.gold >= g.firstGrant.gold ? true : `${ad}: ${g.monthly.gold} < ${g.firstGrant.gold}`,
      ).toBe(true);
    }
  });

  it('P1X HİÇBİR KADEMEDE SATILMAZ (üçüncü savunma katmanı)', () => {
    for (const { seviye } of KADEMELER) {
      expect(TIER_GRANTS[seviye].firstGrant.p1x).toBe('0');
      expect(TIER_GRANTS[seviye].monthly.p1x).toBe('0');
    }
  });
});

/**
 * ═══ MASTER + SCROLL EKSENLERİ (2026-08-20 · GEREK-1247 ölçümünden doğdu) ══
 *
 * 🔴 İDDİA ÇÜRÜDÜ, AMA ÖLÇÜM DAHA İYİSİNİ BULDU.
 * Doğrulama turu "aylık grant, ilk-ay grant'ı ile item/master ekseninde
 * EŞİTLENMEMİŞ" dedi. Ölçüt YANLIŞ: kademe farkı BİLİNÇLİ ve mağaza metni
 * bunu DOĞRU söylüyor (`ultimate.em3` = "APS + Fire Master", "all Masters"
 * DEĞİL). Yani ortada kırık bir söz yok — [[feedback-ham-sayi-yaniltir]].
 *
 * AMA ölçüm şunu buldu: bu dosyada `masters` kelimesi **HİÇ geçmiyordu**.
 * Yani `TIER_GRANTS[*].monthly.masters` değiştirilse mağaza eski vaadi
 * söylemeye devam eder ve **HİÇBİR ŞEY KIRILMAZDI** — `eb34e8e`'nin birebir
 * sınıfı (yedi yüzey 10M derken sunucu 250K veriyordu, katalogdaki en pahalı
 * ürün 40× yanlış beyan edildi). İddianın ÖNERDİĞİ düzeltme bu boşluğa
 * doğrudan düşerdi.
 *
 * ⚠ ANAHTAR İNDEKSİNE BAĞLANMAZ: master satırı Pro'da `em3`, Premium'da
 * HİÇ YOK. Kartın BÜTÜNÜ okunur — çünkü oyuncuya verilen söz kartın
 * kendisidir, tek bir anahtar değil. İndekse bağlamak, bir satır eklendiği
 * gün kapıyı sessizce başka bir cümleye bakar hâle getirirdi.
 */

/** Bir kademenin em1..em6 satırlarını birleştirir — kart = tek söz. */
function kartMetni(ad: string): string {
  return [1, 2, 3, 4, 5, 6]
    .map(i => anahtar(`subs.${ad}.em${i}`))
    .filter((s): s is string => s !== null)
    .join(' · ');
}

/** Mağaza dilindeki master adı → sunucu itemCode'u. */
const MASTER_SOZLUGU: Array<{ desen: RegExp; kod: string }> = [
  { desen: /\bAPS\b/i, kod: 'APS_MASTER' },
  { desen: /\bFire\b/i, kod: 'FIRE_MASTER' },
  { desen: /\bOmegatsu\b/i, kod: 'OMEGATSU_MASTER' },
  { desen: /\bUltimate Master\b/i, kod: 'ULTIMATE_MASTER' },
  { desen: /\bRefine\b/i, kod: 'REFINE_MASTER' },
  { desen: /\bAtack\b|\bAttack\b/i, kod: 'ATACK_MASTER' },
];

/** Kartta ADI GEÇEN master'lar — yalnız "Master" kelimesini taşıyan parçadan. */
function kartinVaatEttigiMasterlar(ad: string): Set<string> {
  const parcalar = kartMetni(ad)
    .split('·')
    .filter(p => /master/i.test(p));
  const bulunan = new Set<string>();
  for (const p of parcalar) {
    for (const { desen, kod } of MASTER_SOZLUGU) if (desen.test(p)) bulunan.add(kod);
  }
  return bulunan;
}

describe('Mağaza sözü ↔ sunucu gerçeği — MASTER ekseni', () => {
  it('nöbet gerçekten okuyor — vakum koruması', () => {
    if (!varMi) {
      console.warn('⚠ ATLANDI: iOS metni yok. Bu bir "0 ihlal" DEĞİLDİR.');
      return;
    }
    // Kartlar boş dönerse aşağıdaki her test anlamsızca yeşil kalırdı.
    expect(kartMetni('ultimate').length).toBeGreaterThan(20);
    expect(kartinVaatEttigiMasterlar('ultimate').size).toBeGreaterThan(0);
    // Sözlük gerçekten eşliyor mu (desen körse eşleşme hep boş çıkar).
    expect(kartinVaatEttigiMasterlar('pro')).toEqual(new Set(['APS_MASTER']));
  });

  KADEMELER.forEach(({ seviye, ad }) => {
    it(`${ad.toUpperCase()} aylık: kartın saydığı master'lar = sunucunun verdikleri`, () => {
      if (!varMi) return;
      const vaat = kartinVaatEttigiMasterlar(ad);
      const verilen = new Set(TIER_GRANTS[seviye].monthly.masters.map(m => m.itemCode));
      // Yön ÇİFT TARAFLI (bu dosyanın kendi doktrini): eksik vermek sözü
      // BOZAR; fazla vermek de kademe farkını yalan yapar — üst kademe
      // "sende bu var" derken alt kademe de veriyorsa kart yalan söylüyordur.
      expect({ kademe: ad, vaat: [...vaat].sort(), verilen: [...verilen].sort() }).toMatchObject({
        vaat: [...verilen].sort(),
      });
    });
  });

  it('ULTIMATE master seviyesi: kart "Paragon" diyorsa sunucu ≥10 verir', () => {
    if (!varMi) return;
    const parca = kartMetni('ultimate')
      .split('·')
      .find(p => /master/i.test(p))!;
    expect(parca.toLowerCase()).toContain('paragon');
    const seviyeler = TIER_GRANTS[4].monthly.masters.map(m => m.level);
    expect(seviyeler.length).toBeGreaterThan(0);
    expect(Math.min(...seviyeler)).toBeGreaterThanOrEqual(10);
  });

  it('PRO master seviyesi: kart "+0" der, "Paragon" DEMEZ → sunucu 0 verir', () => {
    if (!varMi) return;
    const parca = kartMetni('pro')
      .split('·')
      .find(p => /master/i.test(p))!;
    expect(parca.toLowerCase()).not.toContain('paragon');
    const seviyeler = TIER_GRANTS[3].monthly.masters.map(m => m.level);
    expect(Math.max(...seviyeler)).toBe(0);
  });
});

describe('Mağaza sözü ↔ sunucu gerçeği — SCROLL ekseni', () => {
  /** "15x Boost Scroll + 10x Copy Scroll" → {boost:15, copy:10} */
  function kartinVaatEttigiScrollar(ad: string): { boost: number; copy: number } | null {
    const parca = kartMetni(ad)
      .split('·')
      .find(p => /boost scroll/i.test(p));
    if (!parca) return null;
    const b = /(\d+)\s*x?\s*Boost/i.exec(parca);
    const c = /(\d+)\s*x?\s*Copy/i.exec(parca);
    return b && c ? { boost: Number(b[1]), copy: Number(c[1]) } : null;
  }

  it('nöbet gerçekten ayrıştırıyor — vakum koruması', () => {
    if (!varMi) return;
    // Dört kademenin DÖRDÜ de bir scroll satırı taşımalı; biri kaybolursa
    // aşağıdaki döngü onu sessizce atlar ve kapı hiçbir şey ölçmemiş olur.
    KADEMELER.forEach(({ ad }) => expect(kartinVaatEttigiScrollar(ad)).not.toBeNull());
    expect(kartinVaatEttigiScrollar('ultimate')).toEqual({ boost: 15, copy: 10 });
  });

  KADEMELER.forEach(({ seviye, ad }) => {
    it(`${ad.toUpperCase()} aylık: kartın yazdığı scroll sayıları = sunucunun verdiği`, () => {
      if (!varMi) return;
      const vaat = kartinVaatEttigiScrollar(ad);
      if (!vaat) throw new Error(`${ad}: scroll satırı bulunamadı (üstteki vakum testi de düşmeli)`);
      expect({
        kademe: ad,
        boost: TIER_GRANTS[seviye].monthly.boostScrolls,
        copy: TIER_GRANTS[seviye].monthly.copyScrolls,
      }).toMatchObject({ boost: vaat.boost, copy: vaat.copy });
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
/**
 * ÖĞRETİ EKRANI VE KARŞILAŞTIRMA ŞERİDİ — AYNI PARİTE, KAPSANMAYAN İKİ YÜZEY
 * (2026-08-22)
 *
 * Yukarıdaki bloklar `subs.*` mağaza KARTLARINI çiviliyordu. Ama aynı sayı
 * iki yerde daha yazılı ve İKİSİ DE KAPSAM DIŞIYDI — ölçüldü, 8 satırın 7'si
 * sunucudan sapıyordu:
 *
 *   SubscriptionTutorialView (`subsTut.*`)      satın alma ÖNCESİ okunan öğreti
 *     Basic   1,000 / 200      ← sunucu 1.500 / 1.500
 *     Premium 10,000 / 2,000   ← sunucu 4.000 / 4.000
 *     Pro     100,000 / 10,000 ← sunucu 22.500 / 22.500
 *     Ultimate 225K ✅ / 1M ❌ ← sunucu 225.000 / 225.000
 *
 *   SubscriptionCompareStrip (SABİT KODLU)      SATIN ALMA EKRANININ KENDİSİ
 *     ["1K","10K","100K","10M"] ve ["200","2K","10K","1M"]
 *
 * 🔴 VE İKİNCİ SATIR BİR ANLATI TAŞIYORDU: "2. ay çok daha az" — azalan koli.
 * O anlatı config'te ARTIK YOK: DÖRT kademede de `monthly.gold ===
 * firstGrant.gold`. Yani metin, kaldırılmış bir ekonomiyi anlatıyordu.
 *
 * Sapma yalnız Gold'daydı; teçhizat/master satırları doğruydu ve onlara
 * DOKUNULMADI. Ultimate içeriği DONMUŞ bir Reader kararıdır (K1) — içerik
 * değişmedi, METİN o kararın kodda yazılı hâline hizalandı.
 */
const IOS_KOK = path.resolve(
  (iosRepoKoku() ?? '/__ios-repo-yok__'),
);
const TR_STRINGS = path.join(IOS_KOK, 'CryptoHighway/Localization/tr.lproj/Localizable.strings');
const SERIT = path.join(
  IOS_KOK,
  'CryptoHighway/NewComponents/Purchase/SubscriptionCompareStrip.swift',
);

/** `1.5K` / `225K` / `4K` / `1M` gibi kısa biçimi tam sayıya çevirir. */
function kisaSayi(s: string): number | null {
  const m = /^([\d.]+)\s*([KM])?$/.exec(s.trim());
  if (!m) return null;
  const taban = Number(m[1]);
  if (!Number.isFinite(taban)) return null;
  return m[2] === 'M' ? taban * 1_000_000 : m[2] === 'K' ? taban * 1_000 : taban;
}

/** TR binlik ayracı NOKTADIR — `sayi()` virgüle göre okur, o yüzden ayrı çağrı. */
function trSayi(s: string): number | null {
  const hepsi = tumSayilar(s, '.');
  return hepsi.length > 0 ? hepsi[0] : null;
}

/* ⚠ TR OKUYUCUSU MODÜL SEVİYESİNE ÇIKARILDI (2026-08-22).
 *
 * Kusur: `trVarMi`/`trMetin`/`trAnahtar` yalnız "Öğreti ekranı" describe'ının
 * KAPANIŞINDA yaşıyordu — dosyanın geri kalanı TR'yi hiç okuyamıyordu. Aşağıda
 * TR okuması gereken İKİNCİ bir blok doğunca (streak vaadi) tek çıkış yolu aynı
 * üç satırı KOPYALAMAK olurdu; bu deponun yazılı dersi ("dört kopya kaçınılmaz
 * olarak dört farklı gerçeğe ayrışır") tam olarak bunu yasaklıyor.
 *
 * Yol, regex ve davranış AYNEN korundu; değişen tek şey KAPSAM. */
const trVarMi = fs.existsSync(TR_STRINGS);
const trMetin = trVarMi ? fs.readFileSync(TR_STRINGS, 'utf-8') : '';
const trAnahtar = (k: string): string | null => {
  const m = new RegExp(`"${k.replace(/\./g, '\\.')}"\\s*=\\s*"([^"]*)"`).exec(trMetin);
  return m ? m[1] : null;
};

describe('Öğreti ekranı ↔ sunucu gerçeği (subsTut.*)', () => {

  it('🔴 VAKUM KORUMASI: iki dil dosyası da bulundu ve kısa-sayı çözücü çalışıyor', () => {
    if (!varMi || !trVarMi) {
      console.warn('⚠ ATLANDI: iOS dil dosyaları bulunamadı — aşağısı ÇALIŞMADI.');
    }
    expect(kisaSayi('1.5K')).toBe(1500);
    expect(kisaSayi('225K')).toBe(225000);
    expect(kisaSayi('10M')).toBe(10_000_000);
    expect(trSayi('22.500 Gold')).toBe(22500);
    // Çözücü her şeye sayı demiyor:
    expect(kisaSayi('Paragon')).toBeNull();
  });

  describe.each(KADEMELER)('$ad', ({ seviye, ad }) => {
    it('ÖĞRETİ İLK-TESLİM Gold satırı = TIER_GRANTS firstGrant.gold (EN + TR)', () => {
      if (!varMi || !trVarMi) return;
      const en = anahtar(`subsTut.${ad}.f1`);
      const tr = trAnahtar(`subsTut.${ad}.f1`);
      expect(en).not.toBeNull();
      expect(tr).not.toBeNull();
      expect(sayi(en!)).toBe(TIER_GRANTS[seviye].firstGrant.gold);
      expect(trSayi(tr!)).toBe(TIER_GRANTS[seviye].firstGrant.gold);
    });

    it('ÖĞRETİ AYLIK Gold satırı = TIER_GRANTS monthly.gold (EN + TR)', () => {
      if (!varMi || !trVarMi) return;
      const en = anahtar(`subsTut.${ad}.m1`);
      const tr = trAnahtar(`subsTut.${ad}.m1`);
      expect(en).not.toBeNull();
      expect(tr).not.toBeNull();
      expect(sayi(en!)).toBe(TIER_GRANTS[seviye].monthly.gold);
      expect(trSayi(tr!)).toBe(TIER_GRANTS[seviye].monthly.gold);
    });
  });
});

describe('Karşılaştırma şeridi ↔ sunucu gerçeği (SABİT KODLU hücreler)', () => {
  const seritVarMi = fs.existsSync(SERIT);
  const kod = seritVarMi ? fs.readFileSync(SERIT, 'utf-8') : '';

  /** `values: ["a","b","c","d"]` dizisini `label` çapasından sonra okur. */
  function satir(çapa: string): string[] | null {
    const i = kod.indexOf(çapa);
    if (i < 0) return null;
    const m = /values:\s*\[([^\]]*)\]/.exec(kod.slice(i, i + 400));
    if (!m) return null;
    return m[1].split(',').map(x => x.trim().replace(/^"|"$/g, ''));
  }

  it('🔴 VAKUM KORUMASI: şerit dosyası bulundu ve satırlar ayrıştırıldı', () => {
    if (!seritVarMi) {
      console.warn(`⚠ ATLANDI: şerit bulunamadı → ${SERIT}`);
      return;
    }
    expect(satir('purchase.compare.firstDrop')).toHaveLength(4);
    expect(satir('purchase.compare.month2Gold')).toHaveLength(4);
    // Ayrıştırıcı gerçekten okuyor mu — teçhizat satırı sayı DEĞİL:
    expect(satir('purchase.compare.firstGear')).not.toBeNull();
  });

  it('🔴 İLK-TESLİM satırı DÖRT kademede de TIER_GRANTS ile aynı', () => {
    if (!seritVarMi) return;
    const v = satir('purchase.compare.firstDrop')!;
    for (const [i, { seviye }] of KADEMELER.entries()) {
      expect(kisaSayi(v[i])).toBe(TIER_GRANTS[seviye].firstGrant.gold);
    }
  });

  it('🔴 AYLIK satırı DÖRT kademede de TIER_GRANTS ile aynı', () => {
    if (!seritVarMi) return;
    const v = satir('purchase.compare.month2Gold')!;
    for (const [i, { seviye }] of KADEMELER.entries()) {
      expect(kisaSayi(v[i])).toBe(TIER_GRANTS[seviye].monthly.gold);
    }
  });

  it('🔴 "AZALAN KOLİ" ANLATISI KODDA YOK — aylık = ilk teslim (dört kademede)', () => {
    // Metinler bir zamanlar "2. ay çok daha az" diyordu. O ekonomi kaldırılmış;
    // bu kural, metnin kaldırılmış bir ekonomiyi yeniden anlatmasını önler.
    for (const { seviye } of KADEMELER) {
      expect(TIER_GRANTS[seviye].monthly.gold).toBe(TIER_GRANTS[seviye].firstGrant.gold);
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────
/**
 * STREAK VAADİ ↔ SUNUCU SABİTİ — "14 GÜN" İKİ DİLDE SABİT YAZILI (2026-08-22)
 *
 * ═══ KUSUR NEYDİ, NASIL GÖRÜNÜYORDU ══════════════════════════════════════
 * `subs.premium.desc` iki dilde de bir SAYI taahhüt ediyor:
 *   EN  "…What it does not hand over is the streak — that is still 14 days at
 *        the wheel."
 *   TR  "…Teslim etmediği şey streak — o hâlâ direksiyonda 14 gün."
 * Sunucuda bu sayının kaynağı `mission.progress.service.ts` içindeki
 * `PAID_TIER_RECOVERY_STREAK` (bugün 14): `computeLevel`, ödemiş bir oyuncunun
 * kademesini ancak bu kadar günlük streak'ten SONRA geri veriyor.
 *
 * Kusurun ŞEKLİ — ve neden görünmüyordu: bu dosya mağazanın numerik vaatlerini
 * altı ayrı eksende çiviliyor, ama okuduğu anahtar kümesi TAM OLARAK şu:
 * `subs.{ad}.{fp1,em1,ok1,em2..em6}` + `subsTut.{ad}.{f1,m1}` + şeridin sabit
 * hücreleri. `subs.premium.desc` bu kümede SIFIR isabet. Yani sunucudaki eşik
 * 14→21 yapılsa süitin tamamı YEŞİL kalır ve mağaza AYNI ANDA İKİ DİLDE yalan
 * söyler — `eb34e8e`'nin birebir sınıfı (yedi yüzey 10M derken sunucu 250K
 * veriyordu; katalogdaki en pahalı ürün 40× yanlış beyan edilmişti).
 * Ölçüldü: EN+TR'de "14 gün/14 days" iddiası TEK yüzeyde — ikizi yok.
 *
 * ═══ NEDEN "SABİTİ IMPORT ET" DEĞİL, "DAVRANIŞTAN TÜRET" ═════════════════
 * İki sebep, ikincisi daha ağır:
 *
 * (1) `PAID_TIER_RECOVERY_STREAK` **export EDİLMİYOR** — ölçüldü:
 *     `grep -n 'export.*PAID_TIER_RECOVERY_STREAK' src/…` → 0 isabet
 *     (tanım: `const PAID_TIER_RECOVERY_STREAK = 14;`, `export` YOK).
 *
 * (2) Export edilse BİLE sabiti doğrudan okumak KAPIYI ZAYIFLATIRDI: sabit
 *     14'te kalıp `computeLevel` başka bir eşiğe geçtiği gün — ya da o iki
 *     `if` satırı silindiği gün — böyle bir test YEŞİL kalırdı.
 *     [[feedback-var-olmak-anlamli-degil]]: bir sayının dosyada VAR OLMASI,
 *     oyuncunun çarptığı duvar olduğu anlamına gelmez.
 *
 * Bu yüzden eşik, EXPORT EDİLEN ve SAF olan `computeLevel`den TÜRETİLİR:
 * mağazanın vaat ettiği gün sayısı, oyuncunun GERÇEKTEN yaşadığı eşikle
 * karşılaştırılır. `computeLevel` importu derleyici tarafından doğrulanır
 * (ts-jest'te `diagnostics` AÇIK) — sembol kaybolursa süit derlenmez.
 */

/**
 * Ödenmiş kademenin KURTARMA EŞİĞİ — davranıştan türetilir, beyandan değil.
 *
 * `computeLevel` kademeyi İKİ ayrı yoldan verebiliyor:
 *   (a) ÜCRETLİ kurtarma  → `paidTier === 2|3 && streak >= PAID_TIER_RECOVERY_STREAK`
 *   (b) ÜCRETSİZ merdiven → `streak >= STREAK_LEVEL_2` (316) / `STREAK_LEVEL_3` (640)
 *
 * Eşik = paidTier 2'nin kademesini KAZANDIĞI ama AYNI streak'te paidTier 0'ın
 * kazanamadığı EN KÜÇÜK gün. İki yolu birbirinden yalnız bu FARK ayırır;
 * sadece "2 döndü mü" diye bakan bir tarama, 316'dan sonra ücretsiz merdiveni
 * ücretli kurtarma sanardı ve mağaza metnini yanlış sayıya çivilerdi.
 */
function odenmisKademeKurtarmaEsigi(): number | null {
  // Üst sınır ücretsiz merdivenin ötesinde (640) — eşik oraya taşınsa bile
  // bulunur; bulunamazsa `null` döner ve vakum testi bunu KIRMIZIYA çevirir.
  for (let gun = 0; gun <= 1000; gun++) {
    const odenmis = computeLevel({ currentStreak: gun, paidTier: 2 });
    const ucretsiz = computeLevel({ currentStreak: gun, paidTier: 0 });
    if (odenmis === 2 && ucretsiz !== 2) return gun;
  }
  return null;
}

describe('Streak vaadi ↔ sunucu sabiti (subs.premium.desc)', () => {
  const esik = odenmisKademeKurtarmaEsigi();

  /* ⚠ ÇAPRAZ DEPO — VE "ATLADIM" İLE "GEÇTİM" AYNI ŞEKLE SAHİP OLAMAZ.
   *
   * Bu dosyanın üst bloklarında atlama `if (!varMi) return;` ile yapılıyor ve
   * o desenin bilinen zayıflığı şu: jest raporunda test **"passed"** görünür.
   * Yani iOS deposu yokken kapı "43 passed" diye bağırır — [[feedback-vakum-
   * basari]]'nin tam tarifi (aracın başarısızlığı başarısıyla aynı şekilde).
   * Bu blok bu yüzden `it.skip`e geçiyor: koşmadıysa rapor "skipped" der. */
  const dilVar = varMi && trVarMi;
  const dilIt = dilVar ? it : it.skip;

  it('🔴 VAKUM: eşik gerçekten ÖLÇÜLDÜ ve gerçekten bir EŞİK', () => {
    // "Bulunamadı" ile "sorun yok" ayrılır: null dönerse aşağıdaki dil
    // testlerinin kıyaslayacak sayısı olmaz ve sessizce anlamsızlaşırlardı.
    expect(esik).not.toBeNull();
    // 0 bir eşik DEĞİLDİR — kapı kapı olmaz.
    expect(esik!).toBeGreaterThan(0);
    // BASAMAK GERÇEKTEN VAR MI: bir gün öncesi kademeyi VERMEMELİ, tam
    // gününde VERMELİ. (Bu olmadan tarama, hep-2-döndüren bir fonksiyonda
    // 0 bulup "eşik ölçüldü" derdi.)
    expect(computeLevel({ currentStreak: esik! - 1, paidTier: 2 })).not.toBe(2);
    expect(computeLevel({ currentStreak: esik!, paidTier: 2 })).toBe(2);
    // Sabit TEK: Pro (paidTier 3) aynı eşiği paylaşır. Biri kayarsa mağaza
    // metni hangi kademeyi anlattığını kaybeder.
    expect(computeLevel({ currentStreak: esik! - 1, paidTier: 3 })).not.toBe(3);
    expect(computeLevel({ currentStreak: esik!, paidTier: 3 })).toBe(3);
  });

  it('🔴 VAKUM: sayı okuyucusu dile göre gerçekten ayrışıyor', () => {
    // Ayraç körse EN/TR'den biri sessizce ikiye bölünür ve kapı olmayan bir
    // ayrışma uydurur. Çözücü ayrıca her şeye "sayı" DEMEMELİ.
    expect(tumSayilar('1,400 gün ve 3 ay', ',')).toEqual([1400, 3]);
    expect(tumSayilar('1.400 gün ve 3 ay', '.')).toEqual([1400, 3]);
    expect(tumSayilar('sayı yok', ',')).toEqual([]);
  });

  it('iOS mağaza metni BULUNDU (yoksa aşağısı ATLANIR — "passed" DEĞİL)', () => {
    if (!dilVar) {
      console.warn(
        `⚠ ATLANDI: iOS dil dosyaları bulunamadı → ${IOS_STRINGS} · ${TR_STRINGS}\n` +
          '  Streak vaadi iddiaları KOŞMADI. Bu bir "0 ihlal" DEĞİLDİR.',
      );
    }
    expect(true).toBe(true);
  });

  /* EN + TR LOCK-STEP: ikisi AYNI blokta okunur. Tek dili çivilemek, öbür
   * dilin sessizce yalanlaşmasına izin verir — [[feedback-ikiz-ekran]]. */
  const DILLER = [
    { dil: 'EN', oku: anahtar, ayrac: ',' as const },
    { dil: 'TR', oku: trAnahtar, ayrac: '.' as const },
  ];

  describe.each(DILLER)('$dil', ({ dil, oku, ayrac }) => {
    dilIt('`subs.premium.desc` streak sayısı = sunucunun KURTARMA EŞİĞİ', () => {
      const cumle = oku('subs.premium.desc');
      expect({ dil, cumle }).not.toMatchObject({ cumle: null });

      // Cümlenin doğru cümle olduğu ANLAMLA çapalanır (konumla değil):
      // numerik vaat "streak" iddiasının içinde yaşıyor.
      expect(cumle!.toLowerCase()).toContain('streak');

      const sayilar = tumSayilar(cumle!, ayrac);
      // TEK numerik iddia: ikinci bir sayı girerse hangisinin streak olduğu
      // belirsizleşir ve "ilkini al" kuralı sessizce yanlış sayıyı ölçmeye
      // başlar. O gün bu kapı kırılsın ve bir insan baksın.
      expect({ dil, cumle, sayilar, sunucuEsigi: esik }).toMatchObject({ sayilar: [esik] });
    });
  });
});

/* ═══════════════════════════════════════════════════════════════════════════
 * ASC BELGESİ ↔ SUNUCU GERÇEĞİ — ÜÇÜNCÜ YÜZEY (2026-09-17 · hüküm 21.275)
 *
 * Yasa: belgedeki her Gold vaadi, sunucunun O KADEMEDE gerçekten verdiği
 * sayıya eşit olmak zorunda. Kademe başına iki vaat var (ilk ay · sonraki
 * aylar) ve iki dil (EN binlik ',' · TR binlik '.') — dördü de lock-step
 * okunur, çünkü tek dili çivilemek öbürünün sessizce yalanlaşmasına izin
 * verir ([[feedback_ikiz_ekran]]).
 * ═══════════════════════════════════════════════════════════════════════ */
describe('ASC BELGESİ ↔ sunucu gerçeği (üçüncü yüzey)', () => {
  /** Bir ürün bloğunun gövdesi: `## N. \`<ürün id>\`` başlığından sonrakine kadar. */
  function urunGovdesi(urunId: string): string {
    const bas = ascMetin.indexOf('`' + urunId + '`');
    expect({ urunId, bulundu: bas >= 0 }).toEqual({ urunId, bulundu: true });
    const kalan = ascMetin.slice(bas);
    const son = kalan.indexOf('\n## ', 1);
    return son === -1 ? kalan : kalan.slice(0, son);
  }

  /**
   * Bir dil bölümündeki "ilk ay" ve "sonraki aylar" Gold sayıları.
   * Çapa BAŞLIK METNİDİR (konum değil): başlık değişirse kapı kırılır ve bir
   * insan bakar — sessizce yanlış satırı ölçmeye başlamaz.
   */
  function goldVaatleri(govde: string, ilkBaslik: string, aylikBaslik: string, ayrac: ',' | '.'): {
    ilk: number | null;
    aylik: number | null;
  } {
    const oku = (baslik: string): number | null => {
      const i = govde.indexOf(baslik);
      if (i < 0) return null;
      const satirlar = govde.slice(i).split('\n').slice(1, 4);
      const goldSatiri = satirlar.find(l => l.includes('Gold'));
      if (!goldSatiri) return null;
      const s = tumSayilar(goldSatiri, ayrac);
      return s.length > 0 ? s[0] : null;
    };
    return { ilk: oku(ilkBaslik), aylik: oku(aylikBaslik) };
  }

  const URUNLER = [
    { seviye: 1 as const, id: 'com.cryptohighway.sub.basic' },
    { seviye: 2 as const, id: 'com.cryptohighway.sub.premium' },
    { seviye: 3 as const, id: 'com.cryptohighway.sub.pro' },
    { seviye: 4 as const, id: 'com.cryptohighway.sub.ultimate' },
  ];

  it('belge OKUNDU — vakum kapısı (boş dosya "ihlal yok" sayılmaz)', () => {
    expect(ascMetin.length).toBeGreaterThan(2000);
    expect(ascMetin).toContain('com.cryptohighway.sub.ultimate');
  });

  describe.each(URUNLER)('$id', ({ seviye, id }) => {
    it('EN: belgenin söylediği Gold = sunucunun verdiği Gold (ilk ay + aylık)', () => {
      const g = urunGovdesi(id);
      const v = goldVaatleri(g, 'First month:', 'Every month after:', ',');
      expect({ id, ...v }).toEqual({
        id,
        ilk: TIER_GRANTS[seviye].firstGrant.gold,
        aylik: TIER_GRANTS[seviye].monthly.gold,
      });
    });

    it('TR: belgenin söylediği Gold = sunucunun verdiği Gold (ilk ay + aylık)', () => {
      const g = urunGovdesi(id);
      const v = goldVaatleri(g, 'İlk ay:', 'Sonraki her ay:', '.');
      expect({ id, ...v }).toEqual({
        id,
        ilk: TIER_GRANTS[seviye].firstGrant.gold,
        aylik: TIER_GRANTS[seviye].monthly.gold,
      });
    });
  });

  it('belge TEK KAYNAĞI adıyla söyler — buradan kopyalayan nereye bakacağını bilir', () => {
    expect(ascMetin).toContain('TIER_GRANTS');
    expect(ascMetin).toContain('store-promise-parity');
  });
});
