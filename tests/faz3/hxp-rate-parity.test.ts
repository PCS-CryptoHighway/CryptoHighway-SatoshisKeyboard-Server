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
import { iosRepoKoku } from '../../src/test-support/ios-repo';

const IOS_DIR = path.resolve(
  (iosRepoKoku() ?? '/__ios-repo-yok__'),
);
const HXP_VIEW = path.join(IOS_DIR, 'CryptoHighway/View/Main/HighwayPassView.swift');
const BE_SERVICE = path.resolve(process.cwd(), 'src/features/season/season.service.ts');

/**
 * Kaynaktan YORUMLARI ayıklar — **BİR YORUM, KODU TAKLİT EDEBİLİR.**
 * Bu depoda ölçülmüş bir sınıf: bir nöbet sınırını ham metinde arıyordu ve bir
 * yorumun içindeki `app.use(authenticator)` metni sınırı 47 satır kaydırmıştı.
 * `[^:]` koruması `https://` gibi URL'leri kesmemek içindir.
 */
function yorumsuz(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

/**
 * ÇAPA — `XP_CONFIG` bildiriminin KENDİSİ. `\s*:` sondaki iki nokta ZORUNLUDUR:
 * çıplak `indexOf('const XP_CONFIG')` bir ÖN-EK eşleşmesidir ve `XP_CONFIG_V2`
 * gibi bir FORK'u da yakalar (ölçüldü — aşağıya bak).
 */
const XP_CONFIG_CAPA = /(?:export\s+)?const\s+XP_CONFIG\s*:/;

/**
 * `XP_CONFIG` gövdesini KAYNAK METİNDEN ayıklar. SAF fonksiyon (girdi string) —
 * böylece aşağıdaki vakum çapası onu SENTETİK girdiyle sınayabilir.
 *
 * ═══ 🔴 İKİ VAKUM ÖLÇÜLDÜ VE BURADA KAPATILDI (2026-08-22) ════════════════
 * Eski gövde şuydu:
 *     const blok = src.slice(src.indexOf('const XP_CONFIG'));
 *     const govde = blok.slice(0, blok.indexOf('};'));
 *
 *  (1) ÖN-EK TUZAĞI — ÖLÇÜLDÜ: `XP_CONFIG` → `XP_CONFIG_V2` yeniden
 *      adlandırıldı ve süit **3/3 YEŞİL** kaldı. Çünkü `'const XP_CONFIG_V2'`
 *      metni `'const XP_CONFIG'` alt-dizisini İÇERİR; indexOf memnuniyetle
 *      eşleşti. Yani bir tablo çatallanması (migration'ın tam olarak aldığı
 *      biçim) nöbetin altından sessizce geçebiliyordu.
 *
 *  (2) `all([])` TUZAĞI — ÖLÇÜLDÜ: sembol tamamen kaldırılınca (`HXP_TABLE`)
 *      indexOf -1 döndü, `slice(-1)` son KARAKTERİ verdi, ayıklama BOŞ dizi
 *      üretti. İlk iki test kızardı ama üçüncüsü ("sunucudaki HER metriğin
 *      ekranda bir satırı var") **YEŞİL GEÇTİ**: boş kümede "eşleşmeyen yok".
 *      Hiçbir şeye bakmadan "0 sorun" demek bu deponun imzalı hata sınıfıdır.
 *
 * Artık ikisi de GÜRÜLTÜLÜ istisnadır — sessiz yeşil imkânsız.
 */
function ayikla(kaynak: string): Array<{ metric: string; xp: number; cap: number }> {
  const src = yorumsuz(kaynak);
  const m = XP_CONFIG_CAPA.exec(src);
  if (!m) {
    throw new Error(
      '[hxp-parity] ÇAPA BULUNAMADI: kaynakta `const XP_CONFIG:` bildirimi yok. ' +
        'Tablo taşındı/yeniden adlandırıldıysa BU ÇAPAYI GÜNCELLE — testi ' +
        'atlatma. (Sessizce geçmek, oranların ayrışmasını görünmez kılar.)',
    );
  }
  const blok = src.slice(m.index);
  const sonu = blok.indexOf('};');
  if (sonu < 0) {
    throw new Error('[hxp-parity] `XP_CONFIG` bloğunun sonu (`};`) bulunamadı — biçim değişti.');
  }
  const satirlar = [...blok.slice(0, sonu).matchAll(
    /(\w+):\s*\{\s*xp:\s*(\d+),\s*dailyCap:\s*(\d+)\s*\}/g,
  )].map(r => ({ metric: r[1], xp: Number(r[2]), cap: Number(r[3]) }));
  if (satirlar.length === 0) {
    throw new Error(
      '[hxp-parity] `XP_CONFIG` bulundu ama SIFIR satır ayıklandı — regex bayat. ' +
        'BOŞ SONUÇ "sorun yok" DEĞİLDİR.',
    );
  }
  return satirlar;
}

/** `XP_CONFIG` bloğunu KAYNAKTAN okur — değeri değil, DOSYAYA YAZILANI ölçer. */
function sunucuOranlari(): Array<{ metric: string; xp: number; cap: number }> {
  return ayikla(fs.readFileSync(BE_SERVICE, 'utf-8'));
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

/**
 * VAKUM ÇAPASI — dedektörün ÇALIŞTIĞINI kanıtlar, GÜNÜN DURUMUNU değil.
 * Girdiler SENTETİKTİR: bugünkü metrik adlarından/oranlarından hiç bahsetmez,
 * bu yüzden `XP_CONFIG` yarın tamamen değişse de bu blok aynen geçer. Bir
 * kapının kendi kurulumuna çapalanması bu depoda bir kez düzeltmeyi
 * CEZALANDIRMIŞTI (`expect(MOUNT_KONUMU).toBe(-1)`); o hata tekrarlanmaz.
 */
describe('hxp-parity ayıklayıcısı — vakum çapası (sentetik girdi)', () => {
  const SAHTE = [
    'export const XP_CONFIG: Record<string, { xp: number; dailyCap: number }> = {',
    '  ALFA: { xp: 7, dailyCap: 3 },',
    '  BETA: { xp: 9, dailyCap: 4 },',
    '};',
  ].join('\n');

  it('geçerli bloğu okur', () => {
    expect(ayikla(SAHTE)).toEqual([
      { metric: 'ALFA', xp: 7, cap: 3 },
      { metric: 'BETA', xp: 9, cap: 4 },
    ]);
  });

  it('🔴 ÖN-EK TUZAĞI — `XP_CONFIG_V2` fork\'u ÇAPAYI KARŞILAMAZ (eskiden geçiyordu)', () => {
    // Bu tam olarak ölçülen sessiz-yeşil senaryosudur: çıplak
    // indexOf('const XP_CONFIG') bu metni de eşleştiriyordu.
    expect(() => ayikla(SAHTE.replace('XP_CONFIG', 'XP_CONFIG_V2'))).toThrow(/ÇAPA BULUNAMADI/);
  });

  it('🔴 SEMBOL YOKSA GÜRÜLTÜ — boş sonuç "sorun yok" değildir (`all([])`)', () => {
    expect(() => ayikla('export const HXP_TABLE: X = {\n  ALFA: { xp: 7, dailyCap: 3 },\n};')).toThrow(
      /ÇAPA BULUNAMADI/,
    );
    expect(() => ayikla('// tablo yok\nconst baska = 1;')).toThrow(/ÇAPA BULUNAMADI/);
  });

  it('🔴 YORUM KODU TAKLİT EDEMEZ — sahte bildirim yorumdaysa GERÇEK blok okunur', () => {
    const tuzak =
      '/* eski hâli: const XP_CONFIG: R = { SAHTE: { xp: 999, dailyCap: 999 } }; */\n' +
      '// const XP_CONFIG: R = { DIGER: { xp: 111, dailyCap: 111 } };\n' +
      SAHTE;
    expect(ayikla(tuzak)).toEqual([
      { metric: 'ALFA', xp: 7, cap: 3 },
      { metric: 'BETA', xp: 9, cap: 4 },
    ]);
  });

  it('bildirim bulunur ama gövde ayıklanamazsa SESSİZ GEÇMEZ', () => {
    expect(() => ayikla('const XP_CONFIG: R = {\n  ALFA: { xp: yanlis, dailyCap: 3 },\n};')).toThrow(
      /SIFIR satır/,
    );
  });
});

describe('HXP oranı — iOS ekranı ↔ sunucu XP_CONFIG', () => {
  it('sunucu tarafı okunabiliyor ve BEŞ metrik taşıyor', () => {
    const be = sunucuOranlari();
    // Vakum koruması: regex bozulursa test SESSİZCE geçmesin.
    expect(be.length).toBeGreaterThanOrEqual(5);
    expect(be.map(r => r.metric)).toEqual(
      expect.arrayContaining(['LOGIN', 'OMEGATSU_COMPLETE', 'LFA_DROP', 'TRADE_COMPLETE']),
    );
  });

  // ═══ 2026-09-10 — TABLO SÖKÜLDÜ, İDDİA DEĞİŞTİ ═══════════════════════════
  // iOS `hxpSources` artık elle yazılı bir tablo DEĞİL: satırlar sunucunun
  // `dailyQuota` alanından gelir (HighwayPassView "ELLE YAZILI TABLO SÖKÜLDÜ —
  // CANLI SAYAÇ GELDİ"). Eski parite iddiası ("ekrandaki sayılar sunucuyla aynı")
  // artık 0 satırla KIRMIZI kalıyordu — ve sunucu süiti pre-push'ta koşmadığı
  // için bu sessizdi. İki yeni iddia aynı kusuru (iki gerçek · gizli satır)
  // yeni mimaride yakalar:
  it('🔴 KURAL TEK YERDE — iOS ekranda SAYI yazmaz, sunucunun `dailyQuota`sını OKUR', () => {
    if (!iosVar) {
      console.warn(`[hxp-parity] ATLANDI — iOS deposu bulunamadı: ${HXP_VIEW}\n  Bu bir "0 sorun" DEĞİLDİR.`);
      return;
    }
    const src = fs.readFileSync(HXP_VIEW, 'utf-8');
    const ios = iosOranlari(src);
    // Elle yazılı `xp: N, dailyCap: M` çifti GERİ DÖNERSE iki gerçek yeniden doğar.
    expect({ elleYaziliCift: ios.map(r => `${r.xp}/${r.cap}`) }).toEqual({ elleYaziliCift: [] });
    // Ve satırlar gerçekten sunucudan okunuyor (vakum: tablo silinip yerine hiçbir şey konmamış olabilirdi).
    expect(yorumsuz(src)).toMatch(/dailyQuota/);
    expect(yorumsuz(src)).toMatch(/private var hxpSources/);
  });

  it('sunucudaki HER metriğin ekranda bir SUNUM satırı var (eksik case = çizilmeyen satır = gizli kazanım yolu)', () => {
    if (!iosVar) {
      console.warn('[hxp-parity] ATLANDI — iOS deposu yok. Bu bir "0 sorun" DEĞİLDİR.');
      return;
    }
    const src = yorumsuz(fs.readFileSync(HXP_VIEW, 'utf-8'));
    const be = sunucuOranlari();
    expect(be.length).toBeGreaterThanOrEqual(5);
    // iOS: "Bilinmeyen bir metrik adı gelirse satır ÇİZİLMEZ" — yani case'i olmayan
    // metrik sessizce kaybolur. Sunucunun ödediği her metriğin bir case'i OLMALI.
    const ekranaYazilmayan = be.filter(r => !new RegExp(`case\\s+"${r.metric}"\\s*:`).test(src));
    expect({ ekranaYazilmayan: ekranaYazilmayan.map(r => r.metric) }).toEqual({ ekranaYazilmayan: [] });
  });
});
