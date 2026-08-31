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

  /**
   * 🪞 BU İDDİA BAYATLADI VE KENDİ KAPISI YAKALADI (aynı gün): sınır 35'ten
   * 140'a çıkınca (4 parmak × tek-parmak tavanı) `currentAps > 35` deseni
   * kayboldu ve test kırıldı. Kayıt güncellendi — kapının İŞİ değişmedi,
   * ÖLÇTÜĞÜ SAYI değişti ([[feedback_satir_referansi_curur]]: bulguyu
   * SEMBOLLE çapala, sabitle değil).
   */
  it('🔒 BİYOLOJİK SINIR KAPISI DURUYOR — anti-cheat kaldırılmadı', () => {
    expect(REDIS).toMatch(/currentAps > APS_TAVANI/);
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

  /**
   * 🪞 BU İKİ NÖBET BİR KEZ YANLIŞ YERİ ÖLÇTÜ — ve GEVŞETİLMEDİ, DAHA
   * DOĞRU YAPILDI (2026-08-31).
   *
   * Çapaları `SOCKET.indexOf('if (isFlagged) {')` idi: dosyadaki **İLK**
   * eşleşme. AC-1 sebep okumasını eklerken araya ikinci bir
   * `if (isFlagged) {` girdi ve pencere **kaydı** — nöbet artık düşürme
   * bloğuna değil sebep-okuma bloğuna bakıyordu. Kırmızı yandı ama
   * DAVRANIŞ SAĞLAMDI: kural yerinde duruyordu, ölçen yer kaymıştı.
   *
   * ⇒ Çapa ARTIK DESENE DEĞİL, KURALIN KENDİ SEMBOLÜNE bağlı: bloğu
   * `sRem('lfa:flagged_users'...)` çağrısından geriye doğru buluyoruz —
   * o çağrı düşürmenin TA KENDİSİDİR ve başka bir yere taşınamaz
   * ([[feedback_satir_referansi_curur]]: bulguyu SEMBOLLE çapala, konumla
   * değil). Yeni bir `if (isFlagged)` bloğu eklenmesi artık bu nöbeti
   * kaydıramaz.
   */
  const dusurmeBlogu = (): string => {
    // Düşürmenin sembolü: `sRem`. Bloğu ONDAN türet.
    const cagri = SOCKET.indexOf("sRem('lfa:flagged_users', userId)");
    if (cagri < 0) return ''; // vakum: çağrı yoksa blok da yok
    // Bloğun başı: bu çağrıdan ÖNCEKİ son `if (isFlagged) {`.
    const bas = SOCKET.lastIndexOf('if (isFlagged) {', cagri);
    return bas < 0 ? '' : SOCKET.slice(bas, cagri + 700);
  };

  it('🔴 VAKUM — düşürme bloğu GERÇEKTEN bulunuyor (boş küme hüküm veremez)', () => {
    expect(dusurmeBlogu().length).toBeGreaterThan(100);
  });

  it('🔴 DÜŞÜRME ŞARTA BAĞLI — af değil ÖLÇÜM', () => {
    const blok = dusurmeBlogu();
    // Yalnız jitter sayacı SIFIRSA düşer.
    expect(blok).toMatch(/flatline_streak/);
    expect(blok).toMatch(/flatline === 0/);
  });

  it('🔒 DÜŞEN FLAG`LE BU KOŞU DA SAYILIR — ceza bir tur daha taşınmaz', () => {
    expect(dusurmeBlogu()).toContain('isFlagged = false');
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

/**
 * 🥇 ④ BİYOLOJİK SINIR DÖRT PARMAĞA GÖRE — ve SEBEP kaydediliyor.
 *
 * 🔴 The Reader: *"onu 35×4 yap artık, 4 multiple touch kabul ediyoruz
 * biliyorsun. 140 olmalı. Belki de o yüzden yedim — ya da emin misin
 * sebebini çözdüğüne? **Emin misin?**"*
 *
 * 🪞 VE HAYIR, EMİN DEĞİLDİM — İTİRAZ ÜÇ KUSUR AÇTI:
 *
 * **(a) SINIR TEK PARMAĞIN SINIRIYDI.** `LFAMultiTouchSurface` başlığı açıkça
 *   yazıyor: *"4 parmak aynı anda tap atarsa 4 ayrı onTap callback"*. Yani
 *   `isMultipleTouchEnabled` ile DESTEKLENEN bir oynayış, anti-cheat
 *   tarafından insan-dışı sayılıyordu.
 *
 * **(b) BENİM TEŞHİSİM KÖR BİR ÇIKARIMDI.** *"peak_aps 11, sınır 35, demek ki
 *   APS kapısı değil"* demiştim. Ama `peak_aps` YALNIZ Omegatsu fazında
 *   güncelleniyor; APS kapısı ise KOŞULSUZ çalışıyor. Faz DIŞINDA sınırı aşan
 *   bir oyuncu flaglenir ve `peak_aps` düşük kalır ⇒ o sayı kapının
 *   tetiklenmediğini **kanıtlamıyordu**.
 *
 * **(c) VE SEBEP HİÇ KAYDEDİLMİYORDU.** İki kapı da sessizce `sAdd`
 *   çağırıyordu; hangi kuralın tetiklediği hiçbir yere yazılmıyordu. Bu
 *   yüzden *"neden did not count?"* sorusuna bir HİPOTEZ ile cevap verdim ve
 *   onu ölçüm gibi sundum ([[feedback_vakum_basari]]).
 */
describe('ANTI-CHEAT · ④ sınır dört parmağa göre, sebep kayıtlı', () => {
  const fs2 = require('fs') as typeof import('fs');
  const path2 = require('path') as typeof import('path');
  const KAYNAK = fs2.readFileSync(
    path2.resolve(__dirname, '..', '..', 'src/features/lfa/lfa.redis.ts'),
    'utf-8',
  );

  it('🔴 TAVAN 140 — ve TÜRETİLMİŞ, elle yazılmış bir sayı DEĞİL', () => {
    expect(KAYNAK).toMatch(/BIYOLOJIK_TAVAN_TEK_PARMAK = 35/);
    expect(KAYNAK).toMatch(/DESTEKLENEN_PARMAK = 4/);
    expect(KAYNAK).toMatch(/APS_TAVANI = BIYOLOJIK_TAVAN_TEK_PARMAK \* DESTEKLENEN_PARMAK/);
  });

  it('🔴 ESKİ TEK-PARMAK SINIRI GERİ GELEMEZ', () => {
    expect(KAYNAK).not.toMatch(/currentAps > 35\b/);
    expect(KAYNAK).toMatch(/currentAps > APS_TAVANI/);
  });

  /**
   * 🔴 CEZA UYGULANIYORSA GEREKÇESİ DE YAZILMALIDIR. Bu satırların yokluğu,
   * *"neden did not count?"* sorusunu CEVAPLANAMAZ kılmıştı.
   */
  it('🔴 HER İKİ KAPI DA SEBEBİ LOGLAR — ceza sessiz olamaz', () => {
    const loglar = KAYNAK.match(/logger\.warn\("lfa\.flag\.kondu"/g) ?? [];
    expect(loglar.length).toBe(2);
    expect(KAYNAK).toContain('kapi: "APS_TAVANI"');
    expect(KAYNAK).toContain('kapi: "JITTER"');
  });

  it('🔒 LOG AYIRT EDİCİ VERİ TAŞIR — hangi ölçü, hangi eşik', () => {
    const bas = KAYNAK.indexOf('kapi: "APS_TAVANI"');
    expect(bas).toBeGreaterThan(-1); // vakum
    const blok = KAYNAK.slice(bas - 200, bas + 300);
    expect(blok).toContain('currentAps');
    expect(blok).toContain('tavan');
    // Faz durumu da yazılır: `peak_aps`in kör noktası bir daha teşhisi
    // yanıltmasın diye.
    expect(blok).toContain('isOmegatsuActive');
  });
});
