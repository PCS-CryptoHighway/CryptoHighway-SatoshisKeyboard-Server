import fs from 'fs';
import path from 'path';
import { sebepKodunuCoz, FLAG_SEBEP_KEY, FLAG_SEBEP_TTL_SN } from '../../src/features/lfa/lfa.flag-sebep';

/**
 * 🔴 AC-1 · "SEBEBİNİ AÇIKLA BANA NEDEN DID NOT COUNT?"
 *
 * The Reader (canlı şikâyet, 2026-08-31): *"baksana ben chain tamamladım,
 * omegatsu attım, LFA leaderboard'da görünmüyorum, hem de buraya yazmışsın,
 * **did not count for ranking** yazmışsın, sebebini açıkla bana neden did
 * not count?"*
 *
 * ═══ O SORU SORULDUĞUNDA SİSTEMDE CEVABI YOKTU ══════════════════════════
 * İki anti-cheat kapısı da sessizce `sAdd` çağırıyordu. Ben bir hipotez
 * kurup onu ölçüm gibi sundum ve Reader *"emin misin?"* diye sordu —
 * **emin değildim, haklıydı** ([[feedback_vakum_basari]]: ölçülemeyen şey
 * hakkında hüküm verilmez).
 *
 * Sebep önce **loga** taşındı (`lfa.flag.kondu`). Ama log OPERATÖRÜN
 * aracıdır. Bu nöbet, sebebin **oyuncuya** ulaştığını çiviler.
 *
 * ═══ NEDEN SAF MODÜL — ve bu bir ders ═══════════════════════════════════
 * Sözleşme sabitleri `PrismaClient`/`redis` import eden bir modülde
 * yaşasaydı bu nöbet jest'i asardı (bu oturumda bir kez yaşandı: kendi
 * testim 12 dakika 0% CPU'da asılı kaldı ve **deploy'un test kapısını da
 * kilitledi**). Veri ile davranış AYRILIR.
 */
describe('AC-1 · flag sebebi — sözleşme ve daraltma', () => {
  const KAYNAK_REDIS = fs.readFileSync(
    path.resolve(__dirname, '..', '..', 'src/features/lfa/lfa.redis.ts'),
    'utf-8',
  );
  const KAYNAK_SOCKET = fs.readFileSync(
    path.resolve(__dirname, '..', '..', 'src/features/lfa/lfa.socket.ts'),
    'utf-8',
  );

  // ── VAKUM ÖNCE: kaynaklar GERÇEKTEN okundu mu ────────────────────────
  it('🔴 VAKUM — kaynak dosyalar boş değil (boş küme hüküm veremez)', () => {
    expect(KAYNAK_REDIS.length).toBeGreaterThan(2000);
    expect(KAYNAK_SOCKET.length).toBeGreaterThan(2000);
  });

  it('🔴 HER İKİ KAPI DA SEBEBİ YAZAR — ceza sessiz konamaz', () => {
    // Kapı sayısı ile sebep yazımı sayısı EŞİT olmalı: biri eklenip
    // diğeri unutulursa oyuncu "sayılmadı" görür, sebebi göremez.
    const kapilar = KAYNAK_REDIS.match(/sAdd\("lfa:flagged_users", userId\)/g) ?? [];
    const sebepler = KAYNAK_REDIS.match(/FLAG_SEBEP_KEY\(userId\)/g) ?? [];
    expect(kapilar.length).toBe(2);
    expect(sebepler.length).toBe(2);
  });

  it('🔴 İKİ KAPI İKİ FARKLI KOD ÜRETİR — tek kod hiçbir şey öğretmez', () => {
    expect(KAYNAK_REDIS).toContain('"PACE"');
    expect(KAYNAK_REDIS).toContain('"CADENCE"');
    // Ve kodlar DOĞRU kapıya bağlı: APS tavanı → PACE, jitter → CADENCE.
    const apsBlok = KAYNAK_REDIS.slice(
      KAYNAK_REDIS.indexOf('if (currentAps > APS_TAVANI)'),
      KAYNAK_REDIS.indexOf('if (currentAps > APS_TAVANI)') + 400,
    );
    expect(apsBlok).toContain('"PACE"');
    const jitterBlok = KAYNAK_REDIS.slice(
      KAYNAK_REDIS.indexOf('if (flatlineStreak > 100)'),
      KAYNAK_REDIS.indexOf('if (flatlineStreak > 100)') + 400,
    );
    expect(jitterBlok).toContain('"CADENCE"');
  });

  /**
   * 🔒 EN SERT KISIT: ölçünün KENDİSİ istemciye gitmez. Eşik (140), varyans
   * penceresi (8 ms) ve üst üste sayaç (100) sözleşmeye girerse kapı
   * atlatılabilir hâle gelir. Bir cezanın GÖRÜNMESİ gerekir; ÖLÇÜSÜNÜN
   * görünmesi gerekmez.
   */
  it('🔒 SÖZLEŞME ÖLÇÜ TAŞIMAZ — eşik/varyans/sayaç istemciye gitmez', () => {
    const yukBas = KAYNAK_SOCKET.indexOf('ranked: !isFlagged');
    expect(yukBas).toBeGreaterThan(-1); // vakum
    const yuk = KAYNAK_SOCKET.slice(yukBas, yukBas + 1400);
    expect(yuk).toContain('rankedReason');
    // Ham ölçü adlarından HİÇBİRİ yükte geçmez.
    for (const olcu of ['APS_TAVANI', 'jitterMs', 'flatlineStreak', 'JITTER_ESIGI_MS']) {
      expect(yuk).not.toContain(olcu);
    }
  });

  it('🔴 SAYILAN KOŞUDA ALAN HİÇ DOĞMAZ — null bile değil, YOK', () => {
    // `...(flagSebebi ? { rankedReason } : {})` deseni: `ranked: true` iken
    // alanın VARLIĞI bile yanlış soru sordurur.
    expect(KAYNAK_SOCKET).toMatch(/\.\.\.\(flagSebebi \? \{ rankedReason: flagSebebi \} : \{\}\)/);
  });

  it('🔴 FLAG DÜŞÜNCE SEBEP DE DÜŞER — bayat gerekçe gösterilemez', () => {
    const temizBas = KAYNAK_SOCKET.indexOf("sRem('lfa:flagged_users', userId)");
    expect(temizBas).toBeGreaterThan(-1); // vakum
    const temizBlok = KAYNAK_SOCKET.slice(temizBas, temizBas + 700);
    expect(temizBlok).toContain('del(FLAG_SEBEP_KEY(userId))');
    expect(temizBlok).toContain('flagSebebi = null');
  });

  /**
   * 🔴 `as` KULLANILMAZ — bir cast denetlemez, SUSTURUR
   * ([[feedback_cast_iddiadir]]: canlı 500 üretti). Redis dış girdidir:
   * eski sürüm, elle yazım ya da bozuk anahtar beklenmeyen bir değer
   * döndürebilir ve o değer sözleşmeye uydurma bir kod olarak geçemez.
   */
  it('🔴 DARALTMA GERÇEK — beklenmeyen değer null döner, geçmez', () => {
    expect(sebepKodunuCoz('PACE')).toBe('PACE');
    expect(sebepKodunuCoz('CADENCE')).toBe('CADENCE');
    // Dış dünyanın gönderebileceği her şey:
    expect(sebepKodunuCoz(null)).toBeNull();
    expect(sebepKodunuCoz(undefined)).toBeNull();
    expect(sebepKodunuCoz('')).toBeNull();
    expect(sebepKodunuCoz('pace')).toBeNull(); // küçük harf ≠ sözleşme
    expect(sebepKodunuCoz('SPEED')).toBeNull(); // eski/uydurma kod
    expect(sebepKodunuCoz(42)).toBeNull();
    expect(sebepKodunuCoz({ kod: 'PACE' })).toBeNull();
  });

  it('🔒 OKUMA YOLU DARALTMADAN GEÇER — ham değer doğrudan yüke konamaz', () => {
    const okumaBas = KAYNAK_SOCKET.indexOf('FLAG_SEBEP_KEY(userId)');
    expect(okumaBas).toBeGreaterThan(-1); // vakum
    const okumaBlok = KAYNAK_SOCKET.slice(okumaBas - 300, okumaBas + 200);
    expect(okumaBlok).toContain('sebepKodunuCoz');
  });

  it('🔒 ANAHTAR TEK YERDE TANIMLI — iki modül elle yazarsa sessizce ayrışır', () => {
    // Ham anahtar dizesi YALNIZ sözleşme modülünde yaşar.
    expect(KAYNAK_REDIS).not.toContain('lfa:flag_reason:');
    expect(KAYNAK_SOCKET).not.toContain('lfa:flag_reason:');
    expect(FLAG_SEBEP_KEY('u1')).toBe('lfa:flag_reason:u1');
  });

  it('🔒 SEBEP ESKİR — TTL var ve bir sıralama döneminden uzun', () => {
    // Sebep bir SUÇLAMA değil bir DURUM; durum eskir. Ve `sRem` bir sebeple
    // kaçırılırsa sistem kendi kendini toparlar.
    expect(FLAG_SEBEP_TTL_SN).toBeGreaterThanOrEqual(7 * 24 * 60 * 60);
    expect(KAYNAK_REDIS).toContain('EX: FLAG_SEBEP_TTL_SN');
  });
});
