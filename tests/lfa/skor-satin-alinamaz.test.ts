import { readFileSync } from 'fs';
import { resolve } from 'path';
import redisClient from '../../src/core/config/redis';
import { initLFAState, processBiologicalInput, purgeLfaState } from '../../src/features/lfa/lfa.redis';

/**
 * 🔴 SKOR SATIN ALINAMAZ — PARA ETİĞİ NÖBETİ (20.11 · 2026-09-06, HAT ㊴).
 *
 * ═══ NİYE VAR ════════════════════════════════════════════════════════════
 * `CLAUDE.md` para etiği maddesi tartışmaya kapalı: **skor satın alınamaz**
 * (kardeşleri: pay-to-win yapısal imkânsız · P1X satılmaz · sahte kıtlık yok).
 * ÖLÇÜM (2026-09-06): yasa BUGÜN yapısal olarak duruyor — ve kuralı kodun
 * kendi yorumu yazıyor: *"Leaderboard skoru = Omegatsu fazında (3.7s)
 * kullanıcının parmakla yaptığı RAW tap sayısı. Combo/damage çarpanı YOK:
 * Dash bir tap (combo +3 ama skor +1). Excluded: Ultimate, Omegatsu, Passive."*
 * Yani skor FAZA BAĞLI bir çiğ vuruş sayacıdır; combo/item/streak/passive
 * P1X'e ve combo'ya gider, SKORA DEĞİL.
 *
 * ⚠ İLK YAZIMIMDA BU KURALI YANLIŞ VARSAYDIM ("skor her tapta +1") ve testim
 * BENİ YAKALADI: faz dışında skor 0 kalıyordu. Kod haklıydı, varsayım
 * yanlıştı — düzeltilen test, mekaniğin GERÇEK hâlini çiviler.
 *
 * AMA HİÇBİR ŞEY BUNU ÇİVİLEMİYORDU. Yani biri bir gün `scoreBN += 1n` yerine
 * `scoreBN += comboMultiplier` yazsa, sıralama SATIN ALINABİLİR hâle gelir ve
 * TEK BİR TEST BİLE KIRILMAZDI. Bir yasanın kod tarafından tesadüfen
 * sağlanması, o yasanın korunduğu anlamına gelmez.
 *
 * ═══ NE ÇİVİLER ══════════════════════════════════════════════════════════
 * Aynı sayıda vuruş, SATIN ALINABİLİR HER AVANTAJ açıkken ve kapalıyken
 * AYNI skoru üretir. Test avantajların işe yaradığını (combo'yu büyüttüğünü)
 * ayrıca doğrular — yoksa "her şey 0" diye yeşil kalan bir vakum olurdu.
 *
 * ⚠ LFA MEKANİĞİ DEĞİŞMEZ: bu dosya hiçbir formülü/eşiği değiştirmez, yalnız
 * skorun GİRDİLERİNİ sınar (DONUK mekanik kuralı korunur).
 */

const SADE = 'test-skor-etik-sade';
const ZENGIN = 'test-skor-etik-zengin';
const VURUS = 12;

/**
 * FAZ İÇİNDE, hiçbir satın alınabilir avantaj YOK.
 * `isOmegatsuActive: true` ŞART — skor yalnız fazda sayılır; faz dışı bir
 * karşılaştırma "0 = 0" olur ve hiçbir şey kanıtlamaz.
 */
const sadeTap = (uid: string) =>
  processBiologicalInput(uid, '1', '1', true, false, 'Normal');

/**
 * Oyunun verebileceği HER avantaj açık: yüksek combo girdisi, FIRE item
 * (stack cap'iyle), Omegatsu pasifi, streak, PRISM_REFRACTOR faz çarpanı ve
 * OMEGATSU_MASTER item çarpanı.
 */
const zenginTap = (uid: string) =>
  processBiologicalInput(uid, '5000', '1', true, true, 'Normal', 730, 11010, 9, 50);

/** Faz DIŞI vuruş — skor sayacının kapsamını çivilemek için. */
const fazDisiTap = (uid: string) =>
  processBiologicalInput(uid, '5000', '1', false, true, 'Normal', 730, 11010, 9, 50);

describe('20.11 — SKOR SATIN ALINAMAZ (sıralama çiğ vuruş sayar)', () => {
  beforeAll(async () => {
    if (!redisClient.isOpen) await redisClient.connect();
  });

  beforeEach(async () => {
    for (const uid of [SADE, ZENGIN]) {
      await purgeLfaState(uid);
      await initLFAState(uid);
    }
  });

  afterAll(async () => {
    for (const uid of [SADE, ZENGIN]) await purgeLfaState(uid);
  });

  it('🔴 VAKUM: avantajlar GERÇEKTEN çalışıyor (combo ayrışıyor)', async () => {
    let sade = null;
    let zengin = null;
    for (let i = 0; i < VURUS; i += 1) {
      sade = await sadeTap(SADE);
      zengin = await zenginTap(ZENGIN);
    }
    // Bu olmadan aşağıdaki "skor aynı" iddiası, avantajların hiç
    // uygulanmadığı bir dünyada da yeşil kalırdı — yani hiçbir şey kanıtlamazdı.
    expect(BigInt(zengin!.combo)).toBeGreaterThan(BigInt(sade!.combo));
  }, 30000);

  it('🔴 AYNI VURUŞ SAYISI → AYNI SKOR (avantajlar skoru KIPIRDATMAZ)', async () => {
    let sade = null;
    let zengin = null;
    for (let i = 0; i < VURUS; i += 1) {
      sade = await sadeTap(SADE);
      zengin = await zenginTap(ZENGIN);
    }
    expect(zengin!.score).toBe(sade!.score);
  }, 30000);

  it('skor FAZDAKİ VURUŞ SAYISIDIR — çiğ, çarpansız', async () => {
    let son = null;
    for (let i = 0; i < VURUS; i += 1) son = await zenginTap(ZENGIN);
    // En zengin oyuncuda bile skor = fazda atılan vuruş sayısı.
    expect(son!.score).toBe(String(VURUS));
  }, 30000);

  it('🔴 FAZ DIŞI vuruş SKOR ÜRETMEZ — en zengin oyuncu bile', async () => {
    // Kapsam çivisi: "satın alınamaz" iddiası, skorun NE ZAMAN sayıldığını da
    // sabitlemeden eksik kalır. Faz dışında para da emek de skor üretmez.
    let son = null;
    for (let i = 0; i < VURUS; i += 1) son = await fazDisiTap(ZENGIN);
    expect(son!.score).toBe('0');
  }, 30000);

  it('🔴 SIRALAMAYA GİDEN DEĞER de aynı alandır (ara katman çarpan ekleyemez)', () => {
    // `lfa.socket` sıralamayı `finalState.score` ile günceller — yani yukarıda
    // sınanan alanın TA KENDİSİ. Araya bir çarpan sokulursa bu çivi kırılır.
    const soket = readFileSync(
      resolve(__dirname, '../../src/features/lfa/lfa.socket.ts'),
      'utf8',
    )
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n')
      .filter(l => !l.trim().startsWith('//'))
      .join('\n');
    expect(soket).toContain('updateRank(userId, finalState.score, finalState.peak_aps)');
  });

  it('🔴 SKOR ARTIŞI ÇARPANSIZDIR (kaynak metni: `scoreBN += 1n`)', () => {
    const kaynak = readFileSync(
      resolve(__dirname, '../../src/features/lfa/lfa.redis.ts'),
      'utf8',
    )
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n')
      .filter(l => !l.trim().startsWith('//'))
      .join('\n');
    // VAKUM: dosya gerçekten skoru yazıyor mu.
    expect(kaynak).toContain('scoreBN');
    // Tek artış noktası ve ÇARPANSIZ.
    const artislar = kaynak.match(/scoreBN\s*\+=\s*[^;]+;/g) ?? [];
    expect(artislar).toEqual(['scoreBN += 1n;']);
  });
});
