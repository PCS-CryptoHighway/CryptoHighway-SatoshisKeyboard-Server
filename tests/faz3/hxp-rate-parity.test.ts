/**
 * HXP KAZANIM ORANI — İKİ DEPO PARİTE NÖBETİ (2026-08-20).
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * Anayasa çıkarımının doğrulama turu buldu (GEREK-1249), koda karşı ölçüldü:
 * Highway Pass ekranındaki "HXP nereden kazanılır" tablosu iOS'ta **ELLE
 * YAZILI** ve sunucudaki `XP_CONFIG`in birebir kopyası:
 *
 *   iOS  `View/Main/HighwayPassView.swift` → `hxpSources`
 *        LOGIN 100/1 · OMEGATSU 20/50 · LFA_DROP 30/30 · TRADE 40/25 · FIGHT 25/10
 *   BE   `src/features/season/season.service.ts` → `XP_CONFIG`
 *        LOGIN 100/1 · OMEGATSU 20/50 · LFA_DROP 30/30 · TRADE 40/25 · FIGHT 25/10
 *
 * BUGÜN TUTUYORLAR — yani oyuncu yanlış bir şey görmüyor. Kusur bu değil.
 * Kusur şu: **iki gerçek birbirine BAKMIYOR.** Sunucudaki bir sayı değişirse
 * ekran eski sayıyı basmaya devam eder ve HİÇBİR ŞEY KIRILMAZ. API o değerleri
 * hiç döndürmüyor (`season home` yanıtında `earnRates`/`dailyCap` alanı yok),
 * yani ekran onları türetemez de — kopya yapısal olarak zorunlu.
 *
 * Bu deponun en pahalı hata sınıfı tam olarak budur ve İKİ KEZ yaşandı:
 *   · `eb34e8e` — Ultimate 10M → 250K yapıldı, mağaza yedi yüzeyde 10M demeye
 *     devam etti: kataloğun en pahalı ürünü 40× yanlış beyan edildi.
 *   · 2026-08-17 — abonelik kademe vaatleri dört kademede birden ayrıştı.
 * İkisinde de kusur "birinin yanlış yazması" değil, iki tarafın birbirine
 * bakmamasıydı. Emsal nöbet: `tests/subscription/store-promise-parity.test.ts`.
 *
 * ⚠ NEDEN "CANLI İHLAL" DEĞİL: doğrulama ajanı bunu "bugün ihlalde" diye
 * işaretlemişti; ölçüm bunu DARALTTI — değerler eşleşiyor, oyuncuya yanlış
 * sayı gösterilmiyor. Kayıtlı hüküm: **kural yapısal olarak korumasız, ama
 * bugün oyuncu-görünür kusur YOK.** Bu dosya o korumasızlığı kapatır.
 *
 * ═══ ⚠ ÇAPRAZ DEPO — SESSİZ ATLAMA YASAĞI ════════════════════════════════
 * iOS deposu yoksa test ATLANIR **ama atladığını SÖYLER**. Kapı "0 sorun"
 * derken hiçbir şeye bakmamış olamaz — bu depoda bir kez vakum test yakalandı.
 */
import fs from 'fs';
import path from 'path';

const IOS_DIR = path.resolve(
  process.env.CHW_IOS_DIR ?? path.join(process.cwd(), '../../CryptoHighwayIOS'),
);
const HXP_VIEW = path.join(IOS_DIR, 'CryptoHighway/View/Main/HighwayPassView.swift');
const BE_SERVICE = path.resolve(process.cwd(), 'src/features/season/season.service.ts');

/** `XP_CONFIG` bloğunu KAYNAKTAN okur — import etmez, çünkü alan `export` değil. */
function sunucuOranlari(): Array<{ metric: string; xp: number; cap: number }> {
  const src = fs.readFileSync(BE_SERVICE, 'utf-8');
  const blok = src.slice(src.indexOf('const XP_CONFIG'));
  const govde = blok.slice(0, blok.indexOf('};'));
  return [...govde.matchAll(/(\w+):\s*\{\s*xp:\s*(\d+),\s*dailyCap:\s*(\d+)\s*\}/g)].map(m => ({
    metric: m[1],
    xp: Number(m[2]),
    cap: Number(m[3]),
  }));
}

/** iOS `hxpSources` içindeki `xp: N, dailyCap: M` çiftlerini sırayla okur. */
function iosOranlari(src: string): Array<{ xp: number; cap: number }> {
  const i = src.indexOf('private var hxpSources');
  if (i < 0) return [];
  // Blok sonu: bir sonraki `private ` tanımı ya da dosya sonu.
  const kalan = src.slice(i + 20);
  const son = kalan.search(/\n {4}private (var|func|struct) /);
  const govde = son > 0 ? kalan.slice(0, son) : kalan;
  return [...govde.matchAll(/xp:\s*(\d+),\s*dailyCap:\s*(\d+)/g)].map(m => ({
    xp: Number(m[1]),
    cap: Number(m[2]),
  }));
}

const iosVar = fs.existsSync(HXP_VIEW);

describe('HXP oranı — iOS ekranı ↔ sunucu XP_CONFIG', () => {
  it('sunucu tarafı okunabiliyor ve BEŞ metrik taşıyor', () => {
    const be = sunucuOranlari();
    // Vakum koruması: regex bozulursa test SESSİZCE geçmesin.
    expect(be.length).toBeGreaterThanOrEqual(5);
    expect(be.map(r => r.metric)).toEqual(
      expect.arrayContaining(['LOGIN', 'OMEGATSU_COMPLETE', 'LFA_DROP', 'TRADE_COMPLETE']),
    );
  });

  it('🔴 EKRANDAKİ ORANLAR SUNUCUYLA AYNI — ayrışırsa oyuncuya yalan söylenir', () => {
    if (!iosVar) {
      // Sessiz atlama YASAK — atladığını SÖYLER.
      console.warn(
        `[hxp-parity] ATLANDI — iOS deposu bulunamadı: ${HXP_VIEW}\n` +
          `  Bu bir "0 sorun" DEĞİLDİR. CHW_IOS_DIR ile yolu ver.`,
      );
      return;
    }
    const src = fs.readFileSync(HXP_VIEW, 'utf-8');
    const ios = iosOranlari(src);
    const be = sunucuOranlari();

    // Ekran FIGHTARENA satırını flag'e bağlı ekliyor olabilir → alt küme kabul,
    // ama gösterilen HER satır sunucuda BİREBİR karşılık bulmalı.
    expect(ios.length).toBeGreaterThanOrEqual(4);

    const beCiftleri = new Set(be.map(r => `${r.xp}/${r.cap}`));
    const eslesmeyen = ios.filter(r => !beCiftleri.has(`${r.xp}/${r.cap}`));

    expect({
      ekranda: ios.map(r => `${r.xp}/${r.cap}`),
      sunucuda: be.map(r => `${r.metric}=${r.xp}/${r.cap}`),
      eslesmeyen: eslesmeyen.map(r => `${r.xp}/${r.cap}`),
    }).toMatchObject({ eslesmeyen: [] });
  });

  it('sunucudaki HER metriğin ekranda bir satırı var (eksik satır = gizli kazanım yolu)', () => {
    if (!iosVar) {
      console.warn('[hxp-parity] ATLANDI — iOS deposu yok. Bu bir "0 sorun" DEĞİLDİR.');
      return;
    }
    const ios = iosOranlari(fs.readFileSync(HXP_VIEW, 'utf-8'));
    const be = sunucuOranlari();
    const iosCiftleri = new Set(ios.map(r => `${r.xp}/${r.cap}`));
    // Oyuncunun HXP kazandığı bir yol ekranda hiç yazmıyorsa, ekran eksik
    // konuşuyor demektir — "nereden kazanılır" tablosunun tek işi bu.
    const ekranaYazilmayan = be.filter(r => !iosCiftleri.has(`${r.xp}/${r.cap}`));
    expect({ ekranaYazilmayan: ekranaYazilmayan.map(r => r.metric) }).toMatchObject({
      ekranaYazilmayan: [],
    });
  });
});
