/**
 * KÖKEN MÜHRÜ — İÇERİK NÖBETİ (indeks:21.6, tür: item-ailesi). Yasalar:
 *
 *   Y1  KANALSIZ AİLE YOK      — her aile ≥1 kanal taşır, her kanal kafeste KAZANIMDIR
 *   Y2  AİLESİZ KANAL YOK      — canlı kanal defterinin her satırını bir aile taşır
 *   Y3  ÖLÇÜM ÇAPASI CANLI     — ailelerin ölçütü KAYNAKTA gerçekten duruyor
 *   Y4  MİSLÎ YIĞINA MÜHÜR YOK — sarf/para ailesinde iz DB'de olsa da künyede basılmaz
 *   Y5  İKİ DİL AYRIDIR        — kazanılan brandGold, satın alınan NÖTR ve damgasız
 *   Y6  AŞAĞILAMA YOK          — satın alınan için küçültücü sözlük yasak
 *   Y7  SAHTE ACİLİYET YOK     — geri sayım / "son şans" sözlüğü yasak
 *   Y8  MÜHÜR SATILMAZ         — teklif şekli taşıyan cümle yok, ürün adı çivili
 *   Y9  GÜÇ TEK EKSENDE        — kıyasta güç iddiası YALNIZ `level`de
 *   Y10 KUŞANMA UCU TAŞIR      — equip DTO üç ekseni GERÇEKTEN gönderiyor
 *   Y11 SEVİYE TABLOSU UYUŞUR  — bildirilen rütbe seviyeleri işçinin tablosuyla aynı
 *   Y12 FAIL-CLOSED            — tanınmayan iz mühür BASTIRMAZ
 *   Y13 KAFES TEK YERDE        — bildirim kafes listesini YENİDEN YAZMAZ, ithal eder
 *   Y14 GÖRÜNMEZ KANAL YAZILI  — iz yazan ama ROZET GÖSTERMEYEN kanal ADIYLA
 *                                bildirilir; küme değişince nöbet kırmızı yanar
 *
 * ⚠ KAPSAM SINIRI AÇIKÇA (kapsamadığını bilmek kapsadığını sanmaktan iyidir):
 * Y3 · Y10 · Y11 METİN ÇİVİSİDİR — kaynağı okur ve değerin orada GEÇTİĞİNİ
 * sayar. Bir metin çivisi "çalışıyor mu" sorusuna cevap VERMEZ
 * ([[feedback_varlik_sorgusu_kordur]]); yakaladığı şey, alanın/değerin
 * kaynaktan SESSİZCE KAYBOLMASIDIR — bu defterin en olası çürüme biçimi tam
 * olarak odur (üç eksen bir kez zaten böyle düşmüştü). Kanalların gerçekten
 * satır yazdığını DB ile sınayan nöbetler ayrıdır:
 *   tests/user/kazanim-kafesi.test.ts · tests/user/regalia-provenance.test.ts
 */
import fs from 'fs';
import path from 'path';
import { KAZANIM_SIRASI, kazanilmisMi } from '../../src/features/user/item/kazanim';
import { MUHUR_KANALLARI, MUHUR_DAMGASI } from '../../src/features/user/item/kazanim-muhru';
import { DOKTRIN_RELIK_ONEKLERI } from '../../src/features/lfa/relik-onekleri';
import {
  AILE_DEFTERI,
  TESLIM_SEVIYELERI,
  YIGIN_GERCEGI,
  KIYAS_EKSENLERI,
  KUSANMA_ZORUNLU_ALANLAR,
  GORSEL_DIL,
  SATIS_YASAGI,
  HAREKET_SOZLESMESI,
  UX_SOZLESMESI,
  KOPYALANMAYANLAR,
  aileSinifi,
  aileTanimi,
  kunyeGorunumu,
  aileDefteriAcigi,
  GORUNMEZ_KANALLAR,
  gorunmezKanallar,
} from '../../src/content/koken-muhru/koken-muhru.icerik';

const KOK = path.resolve(__dirname, '..', '..');
const oku = (p: string) => fs.readFileSync(path.join(KOK, p), 'utf8');

const SERVIS = 'src/features/user/item/user.item.service.ts';
const TIPLER = 'src/features/user/item/user.item.types.ts';
const DROP = 'src/features/lfa/lfa.drop.ts';
const RANK_ISCI = 'src/workers/lfa-leaderboard-reward.worker.ts';
const ETKINLIK = 'src/features/reward/early-user-reward.service.ts';

/** Oyuncunun GÖRDÜĞÜ tüm metinler — yasaklı sözlükler bunlarda aranır. */
const oyuncuMetinleri: string[] = [
  ...AILE_DEFTERI.flatMap(a => [a.lore, a.loreTR, a.ad]),
  YIGIN_GERCEGI.birlesikEN, YIGIN_GERCEGI.birlesikTR,
  YIGIN_GERCEGI.ayrikEN, YIGIN_GERCEGI.ayrikTR,
  ...KIYAS_EKSENLERI.flatMap(e => [e.baslikEN, e.baslikTR]),
  UX_SOZLESMESI.bosDurumEN, UX_SOZLESMESI.bosDurumTR,
  UX_SOZLESMESI.voiceOverKalibiEN, UX_SOZLESMESI.voiceOverKalibiTR,
  UX_SOZLESMESI.voiceOverMuhursuzEN,
];

// ═══════════════════════════════════════════════════════════════════════════
// VAKUM — boş taramanın "hepsi temiz" demesi engellenir
// ═══════════════════════════════════════════════════════════════════════════
describe('VAKUM — sayılar taban altına düşemez', () => {
  it('aile defteri · seviye tablosu · metin havuzu boş DEĞİL', () => {
    // [[feedback_vakum_basari]]: 0 kalem bulan bir tarama her yasayı "geçer".
    expect(AILE_DEFTERI.length).toBe(4);
    expect(TESLIM_SEVIYELERI.length).toBeGreaterThanOrEqual(10);
    expect(oyuncuMetinleri.length).toBeGreaterThanOrEqual(18);
    expect(KOPYALANMAYANLAR.length).toBeGreaterThanOrEqual(5);
    expect(MUHUR_KANALLARI.length).toBeGreaterThanOrEqual(3);
    for (const m of oyuncuMetinleri) expect(m.trim().length).toBeGreaterThan(0);
  });

  it('okunan kaynak dosyalar gerçekten DOLU', () => {
    for (const p of [SERVIS, TIPLER, DROP, RANK_ISCI, ETKINLIK]) {
      expect(oku(p).length).toBeGreaterThan(500);
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('Y1 KANALSIZ AİLE YOK', () => {
  it('her aile en az bir kanal taşır', () => {
    for (const a of AILE_DEFTERI) {
      expect(a.kanallar.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('bildirilen her kanal kafeste VAR ve KAZANIMDIR', () => {
    // Uydurulmuş bir kanal adı ("EARNED_SHOP" gibi) burada yanar.
    expect(aileDefteriAcigi().kafesDisiKanal).toEqual([]);
    for (const a of AILE_DEFTERI) {
      for (const k of a.kanallar) {
        expect(KAZANIM_SIRASI).toContain(k);
        expect(kazanilmisMi(k)).toBe(true);
      }
    }
  });

  it('ulaşmayan her kanal için SEBEP yazılmıştır (sessiz boşluk yok)', () => {
    const canli = new Set(MUHUR_KANALLARI.map(k => k.kanal as string));
    for (const a of AILE_DEFTERI) {
      const tasinan = new Set<string>(a.kanallar as readonly string[]);
      for (const k of canli) {
        if (tasinan.has(k)) continue;
        // Taşımıyorsa NİYE taşımadığı yazılı olmalı.
        expect(Object.keys(a.ulasmayan)).toContain(k);
        expect(a.ulasmayan[k].trim().length).toBeGreaterThan(20);
      }
    }
  });
});

describe('Y2 AİLESİZ KANAL YOK', () => {
  it('canlı kanal defterinin her satırını en az bir aile taşır', () => {
    expect(aileDefteriAcigi().ailesizKanal).toEqual([]);
  });
});

describe('Y3 ÖLÇÜM ÇAPASI CANLI', () => {
  it('relik önekleri kaynakta duruyor ve drop havuzunu DIŞLIYOR', () => {
    const drop = oku(DROP);
    expect(DOKTRIN_RELIK_ONEKLERI.length).toBeGreaterThanOrEqual(3);
    expect(drop).toContain('RELIK_DISLAMA');
    expect(drop).toContain('NOT: RELIK_DISLAMA');
    // Relik ailesi DROP taşımamalı — kaynak dışlıyorsa bildirim de dışlar.
    const relik = aileTanimi('DOKTRIN_RELIGI');
    expect(relik.kanallar).not.toContain('EARNED_DROP');
    expect(relik.kanallar).toContain('EARNED_RANK');
  });

  it('etkinlik üçlüsünün üç kodu da kaynakta geçiyor', () => {
    const ev = oku(ETKINLIK);
    for (const kod of ['FIRE_MASTER', 'KEYBOARD', 'REFINE_MASTER']) {
      expect(ev).toContain(kod);
      expect(aileSinifi(kod, false)).toBe('ETKINLIK_UCLUSU');
    }
    expect(ev).toContain('EARNED_EVENT');
  });

  it('temel sarf kodları kaynakta BASIC_CONSUMABLE_CODES olarak duruyor', () => {
    const drop = oku(DROP);
    expect(drop).toContain('BASIC_CONSUMABLE_CODES');
    for (const kod of ['GOLD', 'REFINEMENT_BOOST_SCROLL', 'REFINEMENT_COPY_SCROLL']) {
      expect(drop).toContain(kod);
      expect(aileSinifi(kod, true)).toBe('SARF_VE_PARA');
    }
  });

  it('sınıflandırma sırası doğru: relik öneki sarf/etkinlik kodundan ÖNCE', () => {
    // Bir relik consumable olsa bile relik kalır (kimlik nesnesi).
    expect(aileSinifi('BUSHIDO_KATANA', true)).toBe('DOKTRIN_RELIGI');
    expect(aileSinifi('TEMPEST_SIGIL', false)).toBe('DOKTRIN_RELIGI');
    // Tanınmayan kuşanılabilir → çalışan teçhizat.
    expect(aileSinifi('SOME_GEAR', false)).toBe('KUSANILABILIR');
    // Tanınmayan sarf → sarf ailesi (mühür gösterilmez).
    expect(aileSinifi('SOME_POTION', true)).toBe('SARF_VE_PARA');
  });
});

describe('Y4 MİSLÎ YIĞINA MÜHÜR BASILMAZ', () => {
  it('sarf/para ailesinde EARNED_* iz olsa BİLE künyede mühür yok', () => {
    // DB'de iz GERÇEKTEN var: resolveBasicDrop `EARNED_DROP` yazıyor.
    // Künye yine de basmaz — mislî yığın kopya başına kanıt taşıyamaz.
    for (const iz of ['EARNED_DROP', 'EARNED_RANK', 'EARNED_EVENT']) {
      const g = kunyeGorunumu('GOLD', true, iz, 'LFA düşüşü · Basic');
      expect(g.muhur).toBe(false);
      expect(g.damga).toBeNull();
      expect(g.kaynak).toBeNull();
      expect(g.gizlemeSebebi).toBeTruthy();
    }
  });

  it('gizleme sebebi DÜRÜST ve gerekçeli (boş/geçiştirme değil)', () => {
    const sarf = aileTanimi('SARF_VE_PARA');
    expect(sarf.muhurGosterilir).toBe(false);
    expect(sarf.gizlemeSebebi!.length).toBeGreaterThan(80);
    // Sebep, ölçülmüş gerçeği anmalı: yığın birleşir + ödeme rayı var.
    expect(sarf.gizlemeSebebi!.toLowerCase()).toContain('yığın');
  });

  it('mühür gösteren ailelerde kazanılmış iz GERÇEKTEN mühür basar', () => {
    // KONTROL ucu: Y4 her şeyi susturmuyor.
    const g = kunyeGorunumu('KEYBOARD', false, 'EARNED_RANK', 'Sıralama · Primal');
    expect(g.muhur).toBe(true);
    expect(g.damga).toBe(MUHUR_DAMGASI);
    expect(g.kaynak).toBe('Sıralama · Primal');
  });
});

describe('Y5 İKİ DİL AYRIDIR', () => {
  it('kazanılan brandGold ve damgalı; satın alınan nötr ve damgasız', () => {
    expect(GORSEL_DIL.kazanilmis.token).toBe('brandGold');
    expect(GORSEL_DIL.kazanilmis.damga).toBe(MUHUR_DAMGASI);
    expect(GORSEL_DIL.satinAlinmis.damga).toBeNull();
    expect(GORSEL_DIL.satinAlinmis.token).not.toBe(GORSEL_DIL.kazanilmis.token);
  });

  it('satın alınan izlerin HİÇBİRİ künyede damga almaz', () => {
    const satinAlinanlar = KAZANIM_SIRASI.filter(k => !kazanilmisMi(k));
    expect(satinAlinanlar.length).toBeGreaterThanOrEqual(4); // vakum
    for (const iz of satinAlinanlar) {
      const g = kunyeGorunumu('KEYBOARD', false, iz, 'Kervandan alındı');
      expect(g.muhur).toBe(false);
      expect(g.damga).toBeNull();
      // Sahte kanıt yok: mühürsüz satır kaynak etiketi TAŞIYAMAZ.
      expect(g.kaynak).toBeNull();
    }
  });

  it('mühürsüz satırda VoiceOver kökeni HİÇ okumaz', () => {
    expect(UX_SOZLESMESI.voiceOverMuhursuzEN).not.toMatch(/proven|origin|bought|purchase/i);
  });
});

describe('Y6 AŞAĞILAMA YOK', () => {
  it('küçültücü sözlük hiçbir oyuncu metninde geçmez', () => {
    expect(GORSEL_DIL.yasakliAsagilama.length).toBeGreaterThanOrEqual(8); // vakum
    for (const metin of oyuncuMetinleri) {
      for (const kelime of GORSEL_DIL.yasakliAsagilama) {
        expect(metin.toLowerCase()).not.toContain(kelime.toLowerCase());
      }
    }
  });
});

describe('Y7 SAHTE ACİLİYET YOK', () => {
  it('geri sayım / son şans sözlüğü hiçbir oyuncu metninde geçmez', () => {
    expect(UX_SOZLESMESI.yasakliAciliyet.length).toBeGreaterThanOrEqual(6); // vakum
    for (const metin of oyuncuMetinleri) {
      for (const kelime of UX_SOZLESMESI.yasakliAciliyet) {
        expect(metin.toLowerCase()).not.toContain(kelime.toLowerCase());
      }
    }
  });
});

describe('Y8 MÜHÜR SATILMAZ', () => {
  it('satış yasağı açık ve doğmayacak ürünler adıyla çivili', () => {
    expect(SATIS_YASAGI.satilirMi).toBe(false);
    expect(SATIS_YASAGI.dogmayacakUrunler.length).toBeGreaterThanOrEqual(4);
    expect(SATIS_YASAGI.gerekce.length).toBeGreaterThan(60);
  });

  it('oyuncu metinlerinde TEKLİF ŞEKLİ yok', () => {
    // Kök değil TEKLİF ŞEKLİ aranır: "satın al" kökü yasağın kendisinde de
    // geçer ("satın alınmaz") ve kök arayan bir nöbet kendi doktrinini yakar.
    const teklif = [/\bbuy now\b/i, /\bunlock for\b/i, /\bsatın alın\b/i, /\b\d+\s*(P1X|GOLD)\b/i];
    for (const metin of oyuncuMetinleri) {
      for (const kalip of teklif) expect(metin).not.toMatch(kalip);
    }
  });
});

describe('Y9 GÜÇ TEK EKSENDE', () => {
  it('kıyasta güç iddiası YALNIZ level ekseninde', () => {
    const gucluler = KIYAS_EKSENLERI.filter(e => e.gucIddiasi);
    expect(gucluler.length).toBe(1);
    expect(gucluler[0].alan).toBe('level');
    // Köken ve kaynak GEÇMİŞ söyler, güç söylemez.
    expect(KIYAS_EKSENLERI.find(e => e.alan === 'acquisition')!.gucIddiasi).toBe(false);
    expect(KIYAS_EKSENLERI.find(e => e.alan === 'sourceLabel')!.gucIddiasi).toBe(false);
  });
});

describe('Y10 KUŞANMA UCU ÜÇ EKSENİ TAŞIR', () => {
  it('equip DTO tipi üç alanı BEYAN ediyor', () => {
    const tipler = oku(TIPLER);
    const blok = tipler.slice(tipler.indexOf('interface EquippedGameItemView'));
    expect(blok.length).toBeGreaterThan(100); // vakum: blok gerçekten bulundu
    for (const alan of KUSANMA_ZORUNLU_ALANLAR) {
      expect(blok).toContain(`${alan}:`);
    }
  });

  it('getEquippedGameItems üç alanı GERÇEKTEN gönderiyor', () => {
    const servis = oku(SERVIS);
    const bas = servis.indexOf('export async function getEquippedGameItems');
    expect(bas).toBeGreaterThan(-1); // vakum: fonksiyon var
    const son = servis.indexOf('export async function equipUserItem');
    expect(son).toBeGreaterThan(bas);
    const govde = servis.slice(bas, son);
    // Alanlar ELLE seçilen map'te olmalı — düşerlerse kıyas körleşir.
    expect(govde).toContain('acquisition: userItem.acquisition');
    expect(govde).toContain('sourceLabel: userItem.sourceLabel');
    expect(govde).toMatch(/level:\s*userItem\.level/);
  });
});

describe('Y11 SEVİYE TABLOSU KAYNAKLA UYUŞUR', () => {
  it('bildirilen rütbe seviyeleri işçinin REWARD_TABLE değerleriyle aynı', () => {
    const isci = oku(RANK_ISCI);
    // Kaynaktan ÇIKAR, elle ikinci liste yazma (kural iki yerde durursa
    // mutasyon yeşil kalır: [[feedback_mutasyon_yesil_kalirsa]]).
    const kaynak = new Map<string, number>();
    const kalip = /tierName:\s*"([A-Za-z]+)"\s*,\s*level:\s*(\d+)/g;
    let m: RegExpExecArray | null;
    while ((m = kalip.exec(isci)) !== null) kaynak.set(m[1], Number(m[2]));
    expect(kaynak.size).toBeGreaterThanOrEqual(5); // vakum: regex gerçekten yakaladı

    const bildirilen = TESLIM_SEVIYELERI.filter(s => s.kanal === 'EARNED_RANK');
    expect(bildirilen.length).toBe(kaynak.size);
    for (const satir of bildirilen) {
      const kademe = satir.kademe.split(' ')[0]; // "Primal (rütbe 1)" → "Primal"
      expect(kaynak.has(kademe)).toBe(true);
      expect(satir.seviye).toBe(kaynak.get(kademe));
    }
  });

  it('seviye farkı AYRI SATIR demek — yığın gerçeği şemayı doğru anlatıyor', () => {
    const sema = oku('prisma/schema.prisma');
    expect(sema).toContain('@@unique([userId, itemId, level]');
    // Birleşen hâl ile ayrık hâl AYRI cümlelerdir; biri ötekinin yerine geçmez.
    expect(YIGIN_GERCEGI.birlesikEN).not.toBe(YIGIN_GERCEGI.ayrikEN);
    expect(YIGIN_GERCEGI.birlesikTR.length).toBeGreaterThan(20);
    expect(YIGIN_GERCEGI.ayrikTR.length).toBeGreaterThan(20);
  });
});

describe('Y12 FAIL-CLOSED', () => {
  it('tanınmayan iz mühür BASTIRMAZ', () => {
    const g = kunyeGorunumu('KEYBOARD', false, 'EARNED_FROM_NOWHERE', 'uydurma');
    expect(g.muhur).toBe(false);
    expect(g.damga).toBeNull();
  });

  it('UNKNOWN iz ne mühür ne kaynak gösterir', () => {
    const g = kunyeGorunumu('KEYBOARD', false, 'UNKNOWN', 'göçten kalma');
    expect(g.muhur).toBe(false);
    expect(g.kaynak).toBeNull();
  });
});

describe('Y13 KAFES TEK YERDE', () => {
  it('bildirim kafes değerlerini YENİDEN TANIMLAMAZ, ithal eder', () => {
    const bildirim = oku('src/content/koken-muhru/koken-muhru.icerik.ts');
    expect(bildirim).toContain("from '../../features/user/item/kazanim'");
    // Kendi `KAZANIM_SIRASI`sını kurmak kuralı ikiye bölerdi.
    expect(bildirim).not.toMatch(/export\s+const\s+KAZANIM_SIRASI/);
    expect(bildirim).not.toMatch(/export\s+const\s+MUHUR_DAMGASI/);
  });
});

describe('HAREKET + UX sözleşmesi', () => {
  it('mühür hareket etmez: 0 ms, repeatForever yok, dürüst Reduce Motion hâli', () => {
    expect(HAREKET_SOZLESMESI.ekMaliyetMs).toBe(0);
    expect(HAREKET_SOZLESMESI.gecisYolu).toBe('RDLMotion.honest');
    expect(HAREKET_SOZLESMESI.reduceMotion.length).toBeGreaterThan(10);
    expect(HAREKET_SOZLESMESI.parkEdilen.durum).toBe('PARK-OLCUM');
  });

  it('bildirimde Reduce Motion kapısını atlayan doğrudan animasyon YOK', () => {
    const bildirim = oku('src/content/koken-muhru/koken-muhru.icerik.ts');
    // Yorum kodu taklit eder: yasaklı çağrı biçimi ÖRNEK olarak bile
    // "kullanılabilir" gibi durmamalı — burada yalnız YASAK olarak anılır.
    const kacaklar = bildirim.match(/withAnimation\(\.easeInOut/g) ?? [];
    expect(kacaklar.length).toBeLessThanOrEqual(1); // yalnız yasağı anlatan tek anış
  });

  it('mühür dokunulabilir değil ⇒ VoiceOver DÜĞME demez', () => {
    expect(UX_SOZLESMESI.dokunulabilirMi).toBe(false);
    expect(UX_SOZLESMESI.voiceOverRolu).toBe('text');
    expect(UX_SOZLESMESI.hedefAlaniPt).toBeGreaterThanOrEqual(44);
  });

  it('boş durum kanıt uydurmaz ve özür dilemez', () => {
    expect(UX_SOZLESMESI.bosDurumEN.length).toBeGreaterThan(15);
    expect(UX_SOZLESMESI.bosDurumTR.length).toBeGreaterThan(15);
    expect(UX_SOZLESMESI.bosDurumEN.toLowerCase()).not.toContain('sorry');
    expect(UX_SOZLESMESI.bosDurumTR.toLowerCase()).not.toContain('üzgün');
  });

  it('her yüzey ≤2 dokunuşta ulaşılır', () => {
    expect(UX_SOZLESMESI.yuzeyler.length).toBeGreaterThanOrEqual(2);
    for (const y of UX_SOZLESMESI.yuzeyler) {
      expect(y.dokunus).toBeGreaterThanOrEqual(1);
      expect(y.dokunus).toBeLessThanOrEqual(2);
    }
  });
});

describe('Y14 GÖRÜNMEZ KANAL YAZILI', () => {
  it('iz yazan ama rozet göstermeyen her kanal ADIYLA bildirilmiştir', () => {
    // 🔴 NİYE BU YASA VAR: 2026-09-12'de `EARNED_QUEST` ve `EARNED_SEASON`
    //    doğdu ve "kazanım izi bağlandı" cümlesi yazıldı. Cümle DOĞRU — iz
    //    gerçekten yazılıyor — ama ölçüm şunu söyledi: iki kanalın ödediği HER
    //    ŞEY mislî yığına düşüyor ve o aile mührü GÖSTERMİYOR. Yani oyuncu o
    //    gün yeni bir rozet GÖRMEDİ. Sessiz bırakılsa, doğru bir cümle yanlış
    //    bir zafere dönüşürdü ([[feedback_var_olmak_anlamli_degil]]).
    expect(gorunmezKanallar().sort()).toEqual(Object.keys(GORUNMEZ_KANALLAR).sort());
  });

  it('her görünmez kanalın SEBEBİ yazılı ve kısa değil', () => {
    for (const [kanal, sebep] of Object.entries(GORUNMEZ_KANALLAR)) {
      expect({ kanal, uzunluk: sebep.trim().length > 60 }).toEqual({ kanal, uzunluk: true });
    }
  });

  it('VAKUM: bildirim boş küme ile kendini doğrulayamaz', () => {
    // Bugün ölçülen gerçek: EN AZ bir görünmez kanal VAR. Sıfıra düşerse bu
    // ya gerçek bir iyileşmedir (rozet görünür oldu) ya da hesap bozulmuştur;
    // ikisi de ELLE karar ister — `every([])` sessizce yeşil dönemez.
    expect(gorunmezKanallar().length).toBeGreaterThanOrEqual(1);
    expect(Object.keys(GORUNMEZ_KANALLAR).length).toBeGreaterThanOrEqual(1);
  });

  it('görünmez kanal, mührü GÖSTEREN bir aileye ulaşıyor olamaz', () => {
    for (const kanal of gorunmezKanallar()) {
      const gosteren = AILE_DEFTERI.filter(
        a => a.muhurGosterilir && (a.kanallar as readonly string[]).includes(kanal),
      );
      expect({ kanal, gosterenSayisi: gosteren.length }).toEqual({ kanal, gosterenSayisi: 0 });
    }
  });
});

describe('KOPYALANMAYANLAR gerekçeli', () => {
  it('her kalem NE + NİYE taşır', () => {
    for (const k of KOPYALANMAYANLAR) {
      expect(k.ne.trim().length).toBeGreaterThan(10);
      expect(k.niye.trim().length).toBeGreaterThan(30);
    }
  });
});
