/**
 * 🥇 ÖDÜL HABERİ — "bir hakkı vermek onu teslim etmek değildir" (2026-08-31).
 *
 * ═══ NEDEN VAR — CANLI ŞİKÂYET ════════════════════════════════════════════
 * The Reader: *"ödülleri de gelmiyor, ne ödül alacaklarını bile bilmiyorlar;
 * ödül geldi diye bildirim geliyor, ne ödül geldiğini göstermiyor."*
 *
 * 🔬 ÖLÇÜM GERÇEĞİ DAHA KÖTÜ BULDU — ve iddiamı da düzeltti:
 *  · LFA'da ödül **VERİLİYOR** (prod logu: 3 oyuncuya kademeli item) ama
 *    `lfa-leaderboard-reward.worker.ts`te `sendNotification` **0 isabet**
 *    veriyordu ⇒ oyuncunun envanterine oyunun en pahalı nesnesi giriyor ve
 *    **kimse ona bir şey söylemiyor**.
 *  · Diğer tahtalarda bildirim VARDI ama gövdesi *"you received a reward"*
 *    diyordu — `tier.rewards` tam o satırda **elde** olduğu hâlde.
 *
 * ⇒ Bu bir teslim kusuru değil bir **HABER** kusuru; ve kanalı olmayan içerik
 * ölüdür ([[feedback_icerik_kazanimla_gelir]]).
 *
 * ═══ NE ÇİVİLER ═══════════════════════════════════════════════════════════
 * ① Her iki ödül yolu da bildirim GÖNDERİR (LFA + ortak servis).
 * ② Bildirim ödülün ADINI, SIRAYI ve KADEMEYİ taşır.
 * ③ Şablon GERÇEKTEN VAR — yoksa `notification.service` `if (!template)
 *    return` ile **sessizce düşürür** (bu tam olarak bir kez yaşandı ve
 *    `CUSTOM` şablonu o yüzden eklenmiş; yorumu hâlâ dosyada).
 * ④ Şablon EN+TR lock-step ve `titleOverride` ile EZİLMEZ (tek dile hapsolmaz).
 */
import fs from 'fs';
import path from 'path';
import { odulOzeti, odulItemKodlari } from '../../src/features/leaderboard/reward/odul-ozeti';
import { NOTIFICATION_TEMPLATES } from '../../src/seed/notification-templates.data';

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

const WORKER = kodu_ayikla(oku('src/workers/lfa-leaderboard-reward.worker.ts'));
const SERVIS = kodu_ayikla(oku('src/features/leaderboard/reward/leaderboard.reward.service.ts'));

// ⚠ ANAHTAR MEVCUT OLANDIR, YENİSİ DEĞİL.
//
// 🪞 İlk yazımda "LEADERBOARD_REWARD" diye YENİ bir şablon ekledim. Ölçüm
// "leaderboard_reward"ın ZATEN VAR olduğunu gösterdi — üstelik doğru
// yazılmıştı; yalnız hiç kimse ÇAĞIRMIYORDU (servis 'CUSTOM' gönderiyordu,
// LFA worker'ı hiç bildirim atmıyordu).
//
// İki şablon aynı işi yapsaydı bir gün ayrışırlardı
// ([[feedback_muhur_kapsami_tiptir]]). ⇒ Kopya silindi, MEVCUT olan
// düzeltildi. Ders: bir şey eklemeden önce VAR MI diye bak
// ([[feedback_yokluk_iddiasi]]).
const SABLON = 'leaderboard_reward';

describe('ÖDÜL HABERİ · şablon', () => {
  it('🔴 VAKUM: şablon listesi gerçekten okundu', () => {
    expect(NOTIFICATION_TEMPLATES.length).toBeGreaterThan(20);
  });

  /**
   * 🔴 EN PAHALI KUSUR BURADA SAKLI: `notification.service` şablonu
   * KOŞULSUZ arar ve bulamazsa **`return`** eder — hata atmaz, log dışında
   * hiçbir iz bırakmaz. Yani şablonsuz bir `templateKey` göndermek,
   * bildirimi HİÇ GÖNDERMEMEKLE aynı şeydir ve iki hâl AYIRT EDİLEMEZ.
   */
  it('🔴 ŞABLON VAR — yoksa bildirim SESSİZCE düşerdi', () => {
    const t = NOTIFICATION_TEMPLATES.find(x => x.key === SABLON);
    expect(t).toBeDefined();
  });

  it('🔴 ÜÇ DEĞİŞKENİ DE TAŞIR — ad · sıra · kademe', () => {
    const t = NOTIFICATION_TEMPLATES.find(x => x.key === SABLON)!;
    for (const v of t.variants) {
      const metin = `${v.title} ${v.body}`;
      expect(metin).toContain('{{itemName}}'); // NE kazandın
      expect(metin).toContain('{{rank}}'); // KAÇINCI oldun
      expect(metin).toContain('{{tierName}}'); // hangi KADEME
    }
  });

  it('🔒 EN+TR LOCK-STEP — biri varsa diğeri de var', () => {
    const t = NOTIFICATION_TEMPLATES.find(x => x.key === SABLON)!;
    const diller = t.variants.map(v => v.locale).sort();
    expect(diller).toEqual(['en-US', 'tr-TR']);
  });

  it('🔴 HABER BİR YERE GÖTÜRÜR — `deepLink` var (çıkmaz bildirim yok)', () => {
    const t = NOTIFICATION_TEMPLATES.find(x => x.key === SABLON)!;
    expect(t.deepLink).toBeTruthy();
  });
});

describe('ÖDÜL HABERİ · iki yolun ikisi de konuşur', () => {
  it('🔴 LFA YOLU BİLDİRİM GÖNDERİR (eskiden 0 isabetti)', () => {
    expect(WORKER).toContain('sendNotificationEvent');
    expect(WORKER).toContain(SABLON);
  });

  it('🔴 LFA YOLU ÖDÜLÜN ADINI TAŞIR — `grantRewardItem` NE verdiğini döner', () => {
    // Fonksiyon artık `boolean` değil: ad/tier/level döner, çağıran onu basar.
    expect(WORKER).toMatch(/Promise<VerilenOdul \| null>/);
    expect(WORKER).toMatch(/itemName:\s*verilen\.ad/);
    expect(WORKER).toMatch(/rank:\s*String\(rank\)/);
  });

  it('🔴 ORTAK SERVİS ÖDÜLÜ ÖZETLER — `tier.rewards` artık gövdeye giriyor, ADIYLA (F25.14)', () => {
    expect(SERVIS).toContain(SABLON);
    // 09-04 gerçek bildirim: "#1-1 · APS_MASTER is in your inventory." — kod
    // basılıyordu. Artık ad haritasıyla; haritasız çağrı geri gelmez.
    // KARAR 52 (h): iki dilli yerel haritası — cihaz kendi dilini okur.
    expect(SERVIS).toMatch(/itemName:\s*odulOzetiYerel\(tier\.rewards,\s*adlar\)/);
    expect(SERVIS).not.toMatch(/itemName:\s*odulOzeti(Yerel)?\(tier\.rewards\)/);
    expect(SERVIS).toMatch(/const adlar = await itemAdlari\(/);
    // Ve eski hâl geri gelemez: "received a reward" cümlesi SÖKÜLDÜ.
    expect(SERVIS).not.toContain('received a reward');
  });

  /**
   * ⚠ `titleOverride` şablonun locale render'ını EZER ve bildirimi TEK DİLE
   * hapseder. Ödül yollarında YASAK — F3.1: anlatım metni [Ç], çevrilir.
   */
  it('🔒 OVERRIDE İLE TEK DİLE HAPSEDİLMEZ', () => {
    for (const [ad, src] of [['worker', WORKER], ['servis', SERVIS]] as const) {
      const blok = src.slice(src.indexOf(SABLON) - 400, src.indexOf(SABLON) + 600);
      expect(`${ad}:${blok.includes('titleOverride')}`).toBe(`${ad}:false`);
      expect(`${ad}:${blok.includes('bodyOverride')}`).toBe(`${ad}:false`);
    }
  });
});

describe('ÖDÜL HABERİ · `odulOzeti` — ödülü okunur kılan tek nokta', () => {
  it('🔴 ITEM · GOLD · P1X üçünü de adıyla yazar', () => {
    expect(odulOzeti([{ type: 'ITEM', amount: 1, itemCode: 'APS_MASTER' }], 'tr')).toBe('APS_MASTER');
    expect(odulOzeti([{ type: 'ITEM', amount: 3, itemCode: 'APS_MASTER' }], 'tr')).toBe('3× APS_MASTER');
    expect(odulOzeti([{ type: 'GOLD', amount: 500 }], 'tr')).toBe('500 Gold');
    expect(odulOzeti([{ type: 'PCS', amount: 250 }], 'tr')).toBe('$2,50');
    expect(odulOzeti([{ type: 'PCS', amount: 250 }], 'en')).toBe('$2.50');
  });

  it('🔴 ÇOKLU ÖDÜL BİRLEŞTİRİLİR — biri yutulmaz', () => {
    const s = odulOzeti([
      { type: 'ITEM', amount: 1, itemCode: 'APS_MASTER' },
      { type: 'GOLD', amount: 500 },
    ], 'tr');
    expect(s).toContain('APS_MASTER');
    expect(s).toContain('500 Gold');
  });

  /**
   * 🔴 VAKUM KORUMASI: bilinmeyen bir tip SESSİZCE DÜŞÜRÜLSEYDİ, bildirim
   * tam da düzelttiğimiz hâline — "ödül var ama adı yok" — geri dönerdi.
   */
  it('🔒 BİLİNMEYEN TİP YUTULMAZ, YAZILIR', () => {
    const s = odulOzeti([{ type: 'YENI_TIP', amount: 2 }], 'tr');
    expect(s).toContain('YENI_TIP');
    expect(s).not.toBe('');
  });

  it('🔒 BOŞ/BOZUK ÖDÜL SESSİZ KALMAZ — operasyon görsün', () => {
    expect(odulOzeti([], 'tr')).toBe('ÖDÜL TANIMSIZ');
    expect(odulOzeti(null, 'tr')).toBe('ÖDÜL TANIMSIZ');
    expect(odulOzeti(undefined, 'tr')).toBe('ÖDÜL TANIMSIZ');
    // KARAR 52 (h): EN oyuncu EN okur — tek satırda iki dil yok.
    expect(odulOzeti([], 'en')).toBe('REWARD UNDEFINED');
    expect(odulOzeti([{ type: 'YENI_TIP' }], 'en')).toBe('YENI_TIP');
    expect(odulOzeti([{}], 'en')).toBe('UNKNOWN');
    expect(odulOzeti([{}], 'tr')).toBe('BİLİNMEYEN');
  });

  /**
   * 🔴 F25.14 (2026-09-04): ilk gerçek bildirim "#1-1 · APS_MASTER is in your
   * inventory." dedi — iç kod, nesnenin adı değil. Ad haritası varsa AD basılır;
   * haritada olmayan kod SESSİZCE boş kalmaz, kod basılır (görünür kalır).
   */
  it('🔴 AD HARİTASI VARSA `Item.name` basılır, kod değil', () => {
    const adlar = new Map([['APS_MASTER', 'APS Master']]);
    expect(odulOzeti([{ type: 'ITEM', amount: 1, itemCode: 'APS_MASTER' }], 'tr', adlar)).toBe('APS Master');
    expect(odulOzeti([{ type: 'ITEM', amount: 3, itemCode: 'APS_MASTER' }], 'tr', adlar)).toBe('3× APS Master');
    // Kod artık ÇIKTIDA GÖRÜNMEZ.
    expect(odulOzeti([{ type: 'ITEM', amount: 1, itemCode: 'APS_MASTER' }], 'tr', adlar)).not.toContain('APS_MASTER');
  });

  it('🔒 HARİTADA OLMAYAN KOD YUTULMAZ — kod basılır, boş bırakılmaz', () => {
    const adlar = new Map([['BASKA', 'Başka']]);
    const s = odulOzeti([{ type: 'ITEM', amount: 1, itemCode: 'APS_MASTER' }], 'tr', adlar);
    expect(s).toBe('APS_MASTER');
    // Boş ad da "yok" sayılır — boş dize basılmaz.
    expect(odulOzeti([{ type: 'ITEM', amount: 1, itemCode: 'X' }], 'tr', new Map([['X', '   ']]))).toBe('X');
  });

  it('🔴 `odulItemKodlari` yalnız ITEM kodlarını, tekil toplar', () => {
    expect(
      odulItemKodlari([
        { type: 'ITEM', amount: 1, itemCode: 'APS_MASTER' },
        { type: 'GOLD', amount: 300 },
        { type: 'ITEM', amount: 2, itemCode: 'APS_MASTER' },
        { type: 'ITEM', amount: 1, itemCode: 'KEYBOARD' },
      ]),
    ).toEqual(['APS_MASTER', 'KEYBOARD']);
    expect(odulItemKodlari(null)).toEqual([]);
  });
});
