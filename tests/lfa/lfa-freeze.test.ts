import * as fs from 'fs';
import * as path from 'path';

import { LFA_CONFIG } from '../../src/features/lfa/lfa.config';

/**
 * LFA DONUKLUK ÇİVİSİ — sabitleri OKUR, mekaniği ÇALIŞTIRMAZ.
 *
 * ═══ KAPATILAN KUSUR ══════════════════════════════════════════════════════
 * Külliyatın en çok tekrarlanan doktrin kuralı **"LFA MEKANİKLERİ DONUK"**tur.
 * 2026-08-22'de tek tek ölçüldü: kuralın kapsadığı yedi sabit grubundan
 * **yalnız BİRİ** çiviliydi.
 *
 *   | sabit                            | 2026-08-22 öncesi durumu                |
 *   |---|---|
 *   | `OMEGATSU_PHASE_MS` = 3700       | ✅ `onegetsu-cost-mirror.test.ts` çiviliyor |
 *   | `DECAY_WINDOW_MS` = 1900         | ❌ hiçbir testte GEÇMİYOR                |
 *   | `ACTIONS.Onegetsu` {1,10,10}     | ❌ değeri hiç sınanmıyor                 |
 *   | `BASE_DROP_RATES` (5 oran)       | ❌ yalnız ADI aranıyor (aşağıya bak)     |
 *   | `DROP_BONUS_SCALAR` = "0.000001" | ❌ sıfır isabet                          |
 *   | `TIER_LEVEL_MAP` (5 seviye)      | ❌ `src` dışında hiç geçmiyor            |
 *   | `scoreBN += 1n` (ham tap skoru)  | ❌ testlerde sıfır isabet                |
 *
 * Yani altı sabit grubu bugün **sessizce kayabilirdi**: kimse kırmızı görmezdi.
 *
 * 🔴 EN SİNSİ HÂL — AD SINAMAK DEĞER SINAMAK DEĞİLDİR.
 * Repoda `BASE_DROP_RATES` için hâlihazırda iki kapı vardı:
 *
 *     tests/lfa/onegetsu-ucret-telafisi.test.ts →  expect(cfg).toMatch(/BASE_DROP_RATES/)
 *     tests/lfa/drop-teslim-kaniti.test.ts      →  expect(cfg).toMatch(/BASE_DROP_RATES/)
 *
 * Bu desen **ADIN VARLIĞINI** sınar, DEĞERİ değil. Primal 0.00009 → 0.0001
 * yapılsa (drop oranı %11 artar) ikisi de YEŞİL kalır. "Kapı var" demek ile
 * "kapı ölçüyor" demek aynı şekle sahipti. Bu dosyadaki her karşılaştırma
 * bu yüzden DEĞER-DEĞER'dir; hiçbir yerde `toMatch(/AD/)` yoktur.
 *
 * ═══ SINIR — BU TEST MEKANİĞİ ÇALIŞTIRMAZ ═════════════════════════════════
 * Doktrin donmuş davranışa dokunmayı yasaklıyor. Bir "kapı" bahanesiyle
 * `processAction`/`resolveDrop`/waterfall çağırmak, tam olarak yasağın
 * kapattığı şeydir: davranışı çalıştıran test, davranışı DEĞİŞTİRME baskısı
 * üretir (mock, seed, sıfırlama, "test için" ufak esneme). Burada tek yapılan
 * SABİTİ OKUMAK — DB yok, Redis yok, socket yok, `jest.mock` yok.
 *
 * ⚠ `jest.mock` KULLANILMAZ — bilerek. `tests/tme/tme.wiring.test.ts`
 * `LFA_CONFIG: { OMEGATSU_PHASE_MS: 0 }` ile bu modülü mock'luyor. Freeze
 * testi mock'lanmış bir modülü ölçseydi kendi kurulumunu ölçerdi: 0'ı 0'a
 * eşitleyip yeşil kalırdı. Bu dosya GERÇEK `lfa.config.ts`i import eder.
 *
 * ⚠ Export EDİLMEYEN sabitler (`TIER_LEVEL_MAP`, `scoreBN += 1n`) KAYNAK
 * METNİ olarak okunur. Alternatif "sırf test görsün diye export et" olurdu —
 * testin uğruna üretim yüzeyi açmak. Emsal: `onegetsu-cost-mirror.test.ts`
 * `ONEGETSU_P1X_COST` için aynı yolu seçmiş.
 *
 * 🔴 BU TEST KIRILIRSA YAPILACAK ŞEY, TESTİ GÜNCELLEMEK DEĞİLDİR.
 *    Kırmızı, donmuş bir sabitin kaydığını söylüyor. Önce KAYMANIN kasıtlı
 *    olup olmadığı karara bağlanır; kasıtlıysa iOS aynası (`LFACost.swift`,
 *    `LFAStore.swift`) ve `tools/numbers/lfa_sabit_aynasi_guard.py` ile
 *    BİRLİKTE güncellenir. Sırayı ters çevirmek, aynayı bayat bırakıp kapıyı
 *    yeşile boyamaktır.
 */

// ═══ ALTIN DEĞER TABLOSU ═════════════════════════════════════════════════
// Her sabit ADIYLA yazılır. Tipler bilerek GENİŞ (`number`/`string`) — `as
// const` literal tipiyle karşılaştırmak, mutasyonda assertion yerine TİP
// hatası ürettirir; kırmızı yine kırmızıdır ama sebebi okunmaz olur.

/** `LFA_CONFIG.DECAY_WINDOW_MS` — Ultimate/Omegatsu zincir penceresi (ms). */
const ALTIN_DECAY_WINDOW_MS: number = 1900;

/** `LFA_CONFIG.OMEGATSU_PHASE_MS` — boss fazı süresi (ms). */
const ALTIN_OMEGATSU_PHASE_MS: number = 3700;

/** `LFA_CONFIG.ACTIONS` — çıplak LFA Core matematiği (item YOK). */
const ALTIN_ACTIONS: Record<string, { aps: number; damage: number; combo: number }> = {
  Normal: { aps: 1, damage: 1, combo: 1 },
  Dash: { aps: 3, damage: 3, combo: 3 },
  Onegetsu: { aps: 1, damage: 10, combo: 10 },
  Ultimate: { aps: 1, damage: 2, combo: 2 },
  Omegatsu: { aps: 1, damage: 0, combo: 0 },
  Passive: { aps: 1, damage: 1, combo: 1 },
};

/** `LFA_CONFIG.BASE_DROP_RATES` — waterfall taban yüzdeleri. */
const ALTIN_BASE_DROP_RATES: Record<string, number> = {
  Primal: 0.00009,
  Ancient: 0.0009,
  Paragon: 0.0099,
  Normal: 0.0999,
  Basic: 1.0,
};

/** `LFA_CONFIG.DROP_BONUS_SCALAR` — combo başına +%0.0001, string ölçek. */
const ALTIN_DROP_BONUS_SCALAR: string = '0.000001';

/** `TIER_LEVEL_MAP` (src/features/lfa/lfa.drop.ts) — tier → item seviyesi. */
const ALTIN_TIER_LEVEL_MAP: Record<string, number> = {
  Primal: 11010,
  Ancient: 1010,
  Paragon: 10,
  Normal: 0,
  Basic: 0,
};

/**
 * `scoreBN` (src/features/lfa/lfa.redis.ts) — leaderboard skoru = Omegatsu
 * fazında yapılan HAM tap sayısı. Combo/damage çarpanı YOK: tap başına TAM 1.
 * (Bkz. [[project-lfacore-score-truth]] — "sıralama ÇİĞ APS".)
 */
const ALTIN_SCORE_ARTISI: string = 'scoreBN += 1n';
/** Aynı dosyadaki faz-başı sıfırlaması — artışla KARIŞTIRILMAMALI. */
const ALTIN_SCORE_RESET: string = 'scoreBN = 0n';

// ═══ KAYNAK METNİ OKUYUCULARI ════════════════════════════════════════════

const SRC = path.join(__dirname, '..', '..', 'src', 'features', 'lfa');

function kaynakOku(dosya: string): string {
  const p = path.join(SRC, dosya);
  // 🔴 VAKUM: "dosya yok" ile "değer uyuyor" aynı şekle sahip olmamalı.
  // `readFileSync` zaten fırlatır; burada mesajı OKUNUR yapıyoruz.
  if (!fs.existsSync(p)) {
    throw new Error(`ÖLÇÜLEMEDİ: ${p} yok — sabit denetlenemedi (yeşil DEĞİL).`);
  }
  return fs.readFileSync(p, 'utf8');
}

/**
 * Yorumları ayıklar. Yorumda geçen bir literal ("// scoreBN += 1n") kapıyı
 * sahte yeşile boyayabilirdi — bu dosyanın kendi başlığı bile o metni
 * içeriyor, yani tehlike varsayımsal değil.
 * `//` yalnız satırdaki tırnak sayısı ÇİFT iken kesilir (URL/string içindeki
 * `//` korunur).
 */
function yorumlariAyikla(src: string): string {
  const blokSuz = src.replace(/\/\*[\s\S]*?\*\//g, '');
  return blokSuz
    .split('\n')
    .map((satir) => {
      const i = satir.indexOf('//');
      if (i < 0) return satir;
      const once = satir.slice(0, i);
      const tekTirnak = (once.match(/"/g) ?? []).length + (once.match(/'/g) ?? []).length;
      return tekTirnak % 2 === 1 ? satir : once;
    })
    .join('\n');
}

/** Boşlukları tekilleştirir — biçimlendirici (prettier) kaymasına dayanıklı. */
const sadelestir = (s: string): string => s.replace(/\s+/g, ' ').trim();

describe('LFA DONUKLUK ÇİVİSİ — sabitler (mekanik ÇALIŞTIRILMAZ)', () => {
  it('DEDEKTÖR SAĞLAM: yorum ayıklayıcı gerçekten ayıklıyor', () => {
    // 🔴 Bu, kapının KENDİ körlüğünü ölçen tek testtir. Ayıklayıcı bozulursa
    // aşağıdaki iki kaynak-metin testi yorumdaki literali "kod" sayar ve
    // sonsuza dek yeşil kalır.
    expect(sadelestir(yorumlariAyikla('const a = 1; // scoreBN += 1n'))).toBe('const a = 1;');
    expect(sadelestir(yorumlariAyikla('/* scoreBN += 1n */ const b = 2;'))).toBe('const b = 2;');
    expect(sadelestir(yorumlariAyikla('const u = "http://a//b";'))).toBe('const u = "http://a//b";');
  });

  it('LFA_CONFIG.DECAY_WINDOW_MS = 1900', () => {
    // ⚠ Bu sabitin sunucuda TÜKETİCİSİ YOK (2026-08-22 ölçümü:
    // `grep -rn DECAY_WINDOW_MS src/` yalnız tanımın kendisini döndürüyor).
    // Anlamı tamamen İSTEMCİ AYNASI olmasından geliyor: `LFAStore.swift`
    // zincir pencerelerini `DispatchQueue.main.asyncAfter(.now() + 1.9)` ile
    // kuruyor. Yani burada 1900'ü çivilemek TEK BAŞINA yetmez — eşleşmeyi
    // `tools/numbers/lfa_sabit_aynasi_guard.py` ölçer.
    const okunan: number = LFA_CONFIG.DECAY_WINDOW_MS;
    expect(okunan).toBe(ALTIN_DECAY_WINDOW_MS);
  });

  it('LFA_CONFIG.OMEGATSU_PHASE_MS = 3700', () => {
    const okunan: number = LFA_CONFIG.OMEGATSU_PHASE_MS;
    expect(okunan).toBe(ALTIN_OMEGATSU_PHASE_MS);
  });

  it('LFA_CONFIG.ACTIONS — altı action, aps/damage/combo üçlüleri AYNEN', () => {
    // Tablonun TAMAMI karşılaştırılır: eklenen/silinen bir action da kırar.
    // Onegetsu {aps:1, damage:10, combo:10} — iOS `localCombo + 10` aynası.
    const okunan: Record<string, { aps: number; damage: number; combo: number }> =
      LFA_CONFIG.ACTIONS;
    expect(okunan).toEqual(ALTIN_ACTIONS);
    expect(Object.keys(okunan).length).toBe(6);
  });

  it('LFA_CONFIG.ACTIONS.Onegetsu.combo = 10 VE .damage = 10 (iOS `+ 10` aynası)', () => {
    // Ayrı test: tablo bütünüyle yukarıda çivili ama Onegetsu'nun İKİ ayrı
    // deponun paylaştığı tek sayı olması onu ayrıca ADIYLA görünür kılmalı.
    const combo: number = LFA_CONFIG.ACTIONS.Onegetsu.combo;
    const damage: number = LFA_CONFIG.ACTIONS.Onegetsu.damage;
    expect(combo).toBe(ALTIN_ACTIONS.Onegetsu.combo);
    expect(damage).toBe(ALTIN_ACTIONS.Onegetsu.damage);
  });

  it('LFA_CONFIG.BASE_DROP_RATES — beş oranın DEĞERİ (ADI değil)', () => {
    // Bu satır, repodaki `toMatch(/BASE_DROP_RATES/)` desenlerinin
    // yakalayamadığı mutasyonu yakalar: Primal 0.00009 → 0.0001.
    const okunan: Record<string, number> = LFA_CONFIG.BASE_DROP_RATES;
    expect(okunan).toEqual(ALTIN_BASE_DROP_RATES);
    expect(Object.keys(okunan).length).toBe(5);
  });

  it('LFA_CONFIG.DROP_BONUS_SCALAR = "0.000001" (STRING kalmalı)', () => {
    const okunan: string = LFA_CONFIG.DROP_BONUS_SCALAR;
    expect(okunan).toBe(ALTIN_DROP_BONUS_SCALAR);
    // Tip de sözleşmenin parçası: number'a dönerse ölçek sessizce yuvarlanır
    // ([[feedback-olcek-sessiz-yuvarlar]]).
    expect(typeof okunan).toBe('string');
  });

  it('TIER_LEVEL_MAP (lfa.drop.ts) — beş tier seviyesi AYNEN', () => {
    const kod = yorumlariAyikla(kaynakOku('lfa.drop.ts'));
    const m = kod.match(/const\s+TIER_LEVEL_MAP\b[^=]*=\s*\{([\s\S]*?)\}/);
    // 🔴 VAKUM: eşleşme yoksa `okunan` boş kalır ve `toEqual({})` bile
    // yanlışlıkla anlamlı görünebilir. Önce eşleşmenin VARLIĞI sınanır.
    expect(m).not.toBeNull();

    const govde = m![1];
    const ciftler = govde.match(/(\w+)\s*:\s*-?\d+/g) ?? [];
    // 🔴 VAKUM: sıfır çift = "hiçbir şey ölçmedim". Boş liste her
    // karşılaştırmayı geçirir ([[feedback-vakum-basari]] `all([])`).
    expect(ciftler.length).toBeGreaterThan(0);

    const okunan: Record<string, number> = {};
    for (const c of ciftler) {
      const p = c.split(':');
      okunan[p[0].trim()] = Number(p[1].trim());
    }
    expect(okunan).toEqual(ALTIN_TIER_LEVEL_MAP);
    expect(Object.keys(okunan).length).toBe(5);
  });

  it('scoreBN += 1n (lfa.redis.ts) — faz içi HAM tap başına TAM 1', () => {
    const kod = yorumlariAyikla(kaynakOku('lfa.redis.ts'));

    // ÖZEL DİKKAT: `+=` (artış) ile `=` (faz-başı reset) AYRI regex'lerle
    // okunur. `scoreBN\s*=` deseni `scoreBN += 1n`i EŞLEŞTİRMEZ (`\s*` sonrası
    // `=` beklenirken `+` gelir) ve `let scoreBN = BigInt(...)`i de eşleştirmez
    // (`\d+n` beklenirken `BigInt` gelir). İki literal ayrı ayrı doğrulanır.
    const artislar = (kod.match(/scoreBN\s*\+=\s*\d+n/g) ?? []).map(sadelestir);
    // Liste karşılaştırması hem DEĞERİ hem SAYIYI çiviler: ikinci bir artış
    // satırı eklense (çift sayım) bu test kırılır.
    expect(artislar).toEqual([ALTIN_SCORE_ARTISI]);

    const resetler = (kod.match(/scoreBN\s*=\s*\d+n/g) ?? []).map(sadelestir);
    expect(resetler).toEqual([ALTIN_SCORE_RESET]);
  });

  it('ENVANTER: yedi sabit grubunun yedisi de bu dosyada ADIYLA çivili', () => {
    // 🔴 Bu test bir SAYIM DEĞİL, KAPSAM BEYANIDIR. Yukarıdaki testlerden biri
    // silinirse jest sessizce daha az test koşar ve "0 failed" der
    // ([[feedback-vakum-basari]] — tsc hatası süiti sessizce küçültür).
    // Burada beklenen grup adları kendi dosyamızın METNİNDEN okunur, yani
    // bir grubun testi silinince adı da gider ve bu kapı kırılır.
    const kendiMetni = fs.readFileSync(__filename, 'utf8');
    const gruplar = [
      'DECAY_WINDOW_MS',
      'OMEGATSU_PHASE_MS',
      'ACTIONS',
      'BASE_DROP_RATES',
      'DROP_BONUS_SCALAR',
      'TIER_LEVEL_MAP',
      'scoreBN',
    ];
    const eksik = gruplar.filter((g) => !new RegExp(`it\\('[^']*${g}`).test(kendiMetni));
    expect(eksik).toEqual([]);
    expect(gruplar.length).toBe(7);
  });
});
