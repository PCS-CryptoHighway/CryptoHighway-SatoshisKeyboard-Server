/**
 * ═══════════════════════════════════════════════════════════════════════════
 * ÇETELE KASASI NÖBETİ — sekiz yasa (2026-09-11)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Bu nöbet `src/features/tally/` kasasını çivileler. Yasalar ADLIDIR; her
 * biri kendi mutasyonuyla kırılır.
 *
 *  YASA-T1  AYNA ≡ KAYNAK        sunucu katalogu iOS bildirimiyle BİREBİR
 *                                (düğüm eşikleri · sigil kimlikleri · vuruş
 *                                değerleri · tavan)
 *  YASA-T2  NİŞAN PARA ÖDEMEZ    servis `deltaP1x` HİÇ geçmez, `deltaGold`
 *                                yalnız 0; SKU/paket/jeton sözcüğü yok
 *  YASA-T3  NİŞAN ITEM DEĞİLDİR  kasa `Item`/`UserItem` YARATMAZ; nişan bir
 *                                kayıttır (yoksa ensureTradePairForItem ona
 *                                GOLD çifti açar ve kanıt satın alınabilir olur)
 *  YASA-T4  ÇETELE DÜŞMEZ        vuruş izi KALICI anahtarla yazılır; saf
 *                                türev YASAK (userItem.delete izi silerdi)
 *  YASA-T5  EŞİK SUNUCUDA        çekim eşiği serviste doğrulanır; istemciden
 *                                gelen `knot` tip DARALTMASINDAN geçer
 *  YASA-T6  SATIN ALINAN YAZMAZ  relic/hat yalnız `EARNED_*` ile sayılır;
 *                                consumable relic değil (`kazanim.ts →
 *                                relicSayilirMi`, KARAR 126 c, Blok 413)
 *  YASA-T7  LFA DONUK            kasa combo/drop/tier/quantum OKUMAZ
 *  YASA-T8  KANAL BAYRAKSIZ      rota bir `*_ENABLED` arkasına saklanmaz
 *
 * ⚠ VARLIK SORGUSU KÖRDÜR: hiçbir yasa "sembol dosyada geçiyor mu" demez;
 *   yorumlar AYIKLANIR ve roller ayrı sayılır.
 */

import { iosKokuYolu } from '../../src/core/ios-koku';
import * as fs from 'fs';
import * as path from 'path';

import {
  DUGUMLER,
  TAVAN,
  YALDIZ_VURUSU,
  RELIC_VURUSU,
  HAT_VURUSU,
  ZINCIR_BASAMAKLARI,
  vurusDegeri,
  dugumBul,
  nisanAnahtari,
  vurusAnahtari,
} from '../../src/features/tally/tally.katalogu';

const KOK = path.resolve(__dirname, '../..');

/**
 * iOS bildiriminin yolu ADAYLARDAN bulunur, TEK yol VARSAYILMAZ: bu depo
 * hem ana kopyadan hem worktree'den koşuyor ve sabit bir `../../../..`
 * ikisinden birinde yanlış. Yanlış yol "dosya yok" der ve yasa sessizce
 * ölçülemez hâle gelirdi.
 */
const IOS_ADAYLARI = [
  iosKokuYolu(), // #411: ortak sıra; eski ev dizini kopyası çıktı
  path.resolve(KOK, '../../../../CryptoHighwayIOS'),
  path.resolve(KOK, '../../../../../CryptoHighwayIOS'),
  path.resolve(KOK, '../../CryptoHighwayIOS'),
];
const IOS_JSON =
  IOS_ADAYLARI.map(k =>
    path.join(k, 'ContentPacks/toplama-hatti/toplama-hatti-icerik.json'),
  ).find(y => fs.existsSync(y)) ?? '';

/** Yorumları ayıkla — yorum kodu taklit eder. */
function yorumsuz(s: string): string {
  return s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ');
}

const SERVIS = yorumsuz(
  fs.readFileSync(path.join(KOK, 'src/features/tally/tally.service.ts'), 'utf8'),
);
const KONTROLCU = yorumsuz(
  fs.readFileSync(path.join(KOK, 'src/features/tally/tally.controller.ts'), 'utf8'),
);
const ROTA = yorumsuz(fs.readFileSync(path.join(KOK, 'src/features/tally/tally.route.ts'), 'utf8'));

describe('ÇETELE KASASI — sekiz yasa', () => {
  // ── VAKUM: kaynaklar gerçekten okunuyor mu ───────────────────────────
  it('VAKUM · servis ve kontrolcü BOŞ değil', () => {
    expect(SERVIS.length).toBeGreaterThan(2000);
    expect(KONTROLCU.length).toBeGreaterThan(300);
    expect(DUGUMLER.length).toBe(8);
  });

  it('YASA-T1 · AYNA ≡ KAYNAK — iOS bildirimi ile birebir', () => {
    // iOS deposu yoksa yasa ÖLÇÜLEMEZ: sessizce geçmek yerine söyler.
    expect(fs.existsSync(IOS_JSON)).toBe(true);
    const ios = JSON.parse(fs.readFileSync(IOS_JSON, 'utf8'));

    expect(DUGUMLER.map(d => d.esik)).toEqual(ios.dugumler.map((d: any) => d.esik));
    expect(DUGUMLER.map(d => d.sigilId)).toEqual(ios.dugumler.map((d: any) => d.sigil));

    const aile = (id: string) => ios.aileler.find((a: any) => a.id === id);
    expect(ZINCIR_BASAMAKLARI.map(b => [b.esik, b.vurus])).toEqual(
      aile('chain').basamaklar.map((b: any) => [b.esik, b.vurus]),
    );
    expect(YALDIZ_VURUSU).toBe(aile('gild').vurus_her);
    expect(RELIC_VURUSU).toBe(aile('relic').vurus_her);
    expect(HAT_VURUSU).toBe(aile('line').vurus_her);
  });

  it('YASA-T2 · NİŞAN PARA ÖDEMEZ — deltaP1x yok, deltaGold yalnız 0', () => {
    expect(SERVIS).not.toMatch(/deltaP1x/);
    const goldlar = SERVIS.match(/deltaGold:\s*([^,\n]+)/g) ?? [];
    expect(goldlar.length).toBeGreaterThan(0);
    for (const g of goldlar) expect(g).toMatch(/deltaGold:\s*0\b/);
    for (const yasak of ['sku', 'price', 'purchase', 'paket', 'jeton']) {
      expect(SERVIS.toLowerCase()).not.toContain(yasak);
    }
  });

  it('YASA-T3 · NİŞAN ITEM DEĞİLDİR — kasa Item/UserItem YARATMAZ', () => {
    expect(SERVIS).not.toMatch(/userItem\.create/);
    expect(SERVIS).not.toMatch(/item\.create/);
    expect(SERVIS).not.toMatch(/ensureTradePairForItem/);
  });

  it('YASA-T4 · ÇETELE DÜŞMEZ — iz KALICI anahtarla yazılır', () => {
    // Toplam saf türevden DEĞİL, yazılı izlerden sayılır.
    expect(SERVIS).toMatch(/izleriOku/);
    expect(SERVIS).toMatch(/reduce\(\(t, o\) => t \+ o\.strokes, 0\)/);
    expect(vurusAnahtari('u1', 'relic', 'X')).toBe('tally:u1:relic:X');
    expect(nisanAnahtari('u1', 3)).toBe('sigil:u1:3');
  });

  it('YASA-T5 · EŞİK SUNUCUDA — çekim eşiği serviste, knot daraltılır', () => {
    expect(SERVIS).toMatch(/okuma\.strokes < kayit\.esik/);
    expect(SERVIS).toMatch(/TALLY_KNOT_NOT_REACHED/);
    // `as` denetlemez SUSTURUR: kontrolcü tip daraltması yapar.
    expect(KONTROLCU).toMatch(/Number\.isInteger/);
    expect(dugumBul(99)).toBeUndefined();
  });

  it('YASA-T6 · SATIN ALINAN YAZMAZ — yalnız EARNED_* ve consumable değil, kural tek kaynaktan', () => {
    // KARAR 126 c (Blok 413): kural `kazanim.ts`te durur; servis kopya yazmaz,
    // ithal eder ve relic kapısında ÇAĞIRIR (varlık ≠ rol).
    expect(SERVIS).toMatch(/import\s*\{[^}]*\brelicSayilirMi\b[^}]*\}\s*from\s*'\.\.\/user\/item\/kazanim'/);
    expect(SERVIS).toMatch(/relicSayilirMi\(e\.acquisition,\s*e\.item\.consumable\)/);
    expect(SERVIS).not.toMatch(/startsWith\('EARNED_'\)/);
    expect(SERVIS).not.toMatch(/function\s+kazanilmisMi\b/);
    // Bilinmeyen aile vuruş uydurmaz.
    expect(vurusDegeri('chain', '7')).toBe(0);
    expect(vurusDegeri('relic', 'ANY')).toBe(RELIC_VURUSU);
  });

  it('YASA-T7 · LFA DONUK — kasa combo/drop/tier/quantum okumaz', () => {
    for (const yasak of ['combo', 'resolveTieredDrop', 'quantum', 'peakAps']) {
      expect(SERVIS.toLowerCase()).not.toContain(yasak.toLowerCase());
    }
  });

  it('YASA-T8 · KANAL BAYRAKSIZ — rota bir *_ENABLED arkasına saklanmaz', () => {
    expect(ROTA).not.toMatch(/_ENABLED/);
    const app = yorumsuz(fs.readFileSync(path.join(KOK, 'src/app.ts'), 'utf8'));
    expect(app).toMatch(/app\.use\('\/tally', tallyRouter\)/);
  });

  it('TAVAN 1000 ve son düğüm oraya oturur', () => {
    expect(TAVAN).toBe(1000);
    expect(DUGUMLER[DUGUMLER.length - 1].esik).toBe(TAVAN);
  });
});
