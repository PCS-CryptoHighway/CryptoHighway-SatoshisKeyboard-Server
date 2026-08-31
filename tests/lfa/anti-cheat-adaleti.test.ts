/**
 * 🥇 ANTI-CHEAT ADALETİ — "neden did not count?" (2026-08-31).
 *
 * ═══ NEDEN VAR — CANLI ŞİKÂYET ════════════════════════════════════════════
 * The Reader ekran görüntüsüyle sordu: *"ben chain tamamladım, Omegatsu attım,
 * LFA leaderboard'da görünmüyorum — hem de buraya `DID NOT COUNT FOR RANKING`
 * yazmışsın. Sebebini açıkla bana, neden did not count?"*
 *
 * 🔬 PROD ÖLÇÜMÜ SEBEBİ BULDU: The Reader'ın **İKİ hesabı da** anti-cheat
 * flag'i yemişti (`ilkusta` ve `decision`). Ama ölçüleri temizdi:
 * `peak_aps` 11 ve 6 — biyolojik sınır **35**. Yani suçlama YANLIŞTI ve
 * cezanın çıkışı YOKTU.
 *
 * ═══ ÜÇ AYRI KUSUR ═══════════════════════════════════════════════════════
 * **① ÖLÇÜ SABİT TEMPOYU MAKRO SANIYORDU.** Eski kural `currentAps ===
 *    lastAps` sayıyordu; `currentAps` son 1000 ms'deki tap SAYISIDIR. Saniyede
 *    3 tap atan biri için o sayı hep 3'tür ⇒ sayaç HER aksiyonda artar ⇒
 *    ~100 aksiyonda (dört Omegatsu fazı) FLAG.
 *    🔴 İki kat ters: **sabit tempo bu oyunun ÖĞRETTİĞİ şeydir**, ve **yavaş
 *    oyuncu daha kolay** flaglenirdi (küçük sayılarda varyans azdır).
 *    ⇒ Yeni ölçü **ARALIK JİTTER'ı**: makronun imzası APS'in eşitliği değil,
 *    vuruşlar arası aralığın oynamamasıdır.
 *
 * **② CEZA KALICIYDI.** `sAdd` vardı, `sRem` kodun HİÇBİR yerinde yoktu. Tek
 *    çıkış elle koşulan bir script — varlığı (`unflag-lfa-user.ts`) bu kusurun
 *    daha önce de yaşandığının kanıtı.
 *    ⇒ Temiz koşu flag'i DÜŞÜRÜR. Bir af değil bir ölçüm: gerçek makro temiz
 *    koşu üretemez, jitter imzası her pencerede yeniden yakalanır.
 *
 * **③ SEBEP SÖYLENMİYORDU.** Ekran *"did not count"* diyor, neden ve çıkış
 *    yolu yok. Görünmeyen ceza caydırmaz, yalnız güveni aşındırır.
 *
 * ⚠ ANTI-CHEAT ZAYIFLAMADI, DARALDI: kaba bir temsile (saniyelik sayı) bakan
 * ölçü, makronun KENDİ imzasına bakan ölçüyle değişti.
 */
import fs from 'fs';
import path from 'path';

const KOK = path.resolve(__dirname, '..', '..');
const oku = (rel: string) => fs.readFileSync(path.join(KOK, rel), 'utf-8');

function kodu_ayikla(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '))
    .split('\n')
    .map(l => {
      const i = l.indexOf('//');
      if (i < 0) return l;
      const once = l.slice(0, i);
      return (once.match(/'/g) ?? []).length % 2 === 1 ? l : once;
    })
    .join('\n');
}

const REDIS = kodu_ayikla(oku('src/features/lfa/lfa.redis.ts'));
const SOCKET = kodu_ayikla(oku('src/features/lfa/lfa.socket.ts'));

describe('ANTI-CHEAT · ① ölçü sabit tempoyu suçlamaz', () => {
  it('🔴 VAKUM: kaynaklar okundu', () => {
    expect(REDIS.length).toBeGreaterThan(10_000);
    expect(SOCKET.length).toBeGreaterThan(10_000);
  });

  /**
   * 🔴 BU TESTİN ÖLÇTÜĞÜ ŞEY BİR ADALET KURALI: sayaç, tap SAYISININ
   * eşitliğine bakarsa sabit tempoda oynayan herkes suçlanır.
   */
  it('🔴 SAYAÇ `currentAps === lastAps` İLE ARTMAZ — sabit tempo suç değil', () => {
    expect(REDIS).not.toMatch(/if \(currentAps === lastAps\)\s*\{\s*flatlineStreak \+= 1/);
  });

  it('🔴 ÖLÇÜ ARALIK JİTTER`I — makronun KENDİ imzası', () => {
    expect(REDIS).toContain('jitterMs');
    // Aralıklar `apsHistory` zaman damgalarından türetiliyor.
    expect(REDIS).toMatch(/apsHistory\[i\] - apsHistory\[i - 1\]/);
    expect(REDIS).toContain('JITTER_ESIGI_MS');
  });

  /**
   * 🔒 ÖLÇÜLEMEYEN HÜKÜM VERMEZ. Üç aralıktan az örnekle "makro" demek,
   * boş kümeye hüküm vermektir ([[feedback_vakum_basari]]).
   */
  it('🔒 YETERSİZ ÖRNEKTE SAYAÇ ARTMAZ — "bakamadım" suçlama değildir', () => {
    expect(REDIS).toContain('MIN_ORNEK');
    expect(REDIS).toMatch(/jitterMs = -1/); // ölçülemedi işareti
    expect(REDIS).toMatch(/jitterMs >= 0 && jitterMs < JITTER_ESIGI_MS/);
  });

  it('🔒 BİYOLOJİK SINIR KAPISI DURUYOR — anti-cheat kaldırılmadı', () => {
    expect(REDIS).toMatch(/currentAps > 35/);
    expect(REDIS).toMatch(/flatlineStreak > 100/);
    // İki kapı da hâlâ flag ekliyor.
    expect((REDIS.match(/sAdd\("lfa:flagged_users", userId\)/g) ?? []).length).toBe(2);
  });
});

describe('ANTI-CHEAT · ② ceza kalıcı olamaz', () => {
  /**
   * 🔴 EN AĞIR KUSUR BUYDU: `sAdd` vardı, `sRem` YOKTU. Bir kez işaretlenen
   * oyuncu SONSUZA DEK sıralamadan ve streak'ten dışlanıyordu — ve bunu
   * kendi başına düzeltmesinin hiçbir yolu yoktu.
   */
  it('🔴 TEMİZ KOŞU FLAG`İ DÜŞÜRÜR — kod artık `sRem` çağırıyor', () => {
    expect(SOCKET).toMatch(/sRem\('lfa:flagged_users', userId\)/);
  });

  it('🔴 DÜŞÜRME ŞARTA BAĞLI — af değil ÖLÇÜM', () => {
    const bas = SOCKET.indexOf('if (isFlagged) {');
    expect(bas).toBeGreaterThan(-1); // vakum
    const blok = SOCKET.slice(bas, bas + 700);
    // Yalnız jitter sayacı SIFIRSA düşer.
    expect(blok).toMatch(/flatline_streak/);
    expect(blok).toMatch(/flatline === 0/);
  });

  it('🔒 DÜŞEN FLAG`LE BU KOŞU DA SAYILIR — ceza bir tur daha taşınmaz', () => {
    const bas = SOCKET.indexOf('if (isFlagged) {');
    const blok = SOCKET.slice(bas, bas + 700);
    expect(blok).toContain('isFlagged = false');
  });

  it('🔒 VE DÜŞÜŞ İZ BIRAKIR — sessiz af olmaz', () => {
    expect(SOCKET).toContain('lfa.flag.temiz_kosuyla_dustu');
  });
});

describe('ANTI-CHEAT · ③ oyuncu durumunu ÖĞRENEBİLİR', () => {
  it('🔴 SONUÇ YÜKÜ `ranked` TAŞIR — "sayıldı mı" görünür', () => {
    expect(SOCKET).toMatch(/ranked:\s*!isFlagged/);
  });
});
