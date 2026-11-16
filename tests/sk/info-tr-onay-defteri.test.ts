/**
 * ⓘ TR ONAY DEFTERİ · Blok 241 eki (2026-10-15; orkestra KARARI — DERSLER KARAR 81'in ⓘ uzantısı)
 *
 * i18n'in `index.json › i18n.onaysiz.tr` defteri vardı; ⓘ'nin yoktu, onaysız TR
 * listesi yalnız DURUM düzyazısındaydı (Blok 241). Artık kalıcı dosya:
 * `src/content/sk/info-tr-onay.json`
 *   · `onaysiz.tr` = [`katalog:anahtar.alan[indeks]`…] — yazılmış ama başka göz
 *     okumamış TR ⓘ alanları. Onay bir satırı listeden ÇIKARMAKTIR (okuyan).
 *   · `muhur.tr` = { alan yolu: sha256(TR değeri) ilk 12 hane } — her TR ⓘ alanı.
 *     Değer değişince mühür tutmaz → 🔴. Yazan `node tools/sk-icerik/info-tr-onay.mjs
 *     --yaz` koşar: değişen/yeni alanın mührü yenilenir ve alan `onaysiz.tr`ye girer.
 *     Böylece deftere girmemiş TR ⓘ değişikliği inmez.
 *
 *   N1 defter biçimi: her onaysız girdi biçime uyar, katalogda VAR, yinelenmez
 *   N2 mühür kapsamı = katalogdaki TR ⓘ alanları (eksik de fazla da yok)
 *   N3 her alanın değeri mührüyle aynı (deftere girmeden değişen TR 🔴)
 *   N4 Blok 241 eki durumu: onay 14'ün 15 ONAY'ı listede yok; 2 DÜZELT + strike
 *      ikinci başlangıç yolu listede ve metinleri §A ile bayt bayt
 *   N5 araç `--denetle` aynı hükmü verir (rc 0)
 *   N6 onay 20 (`DENETIM-TR-ONAY-20-SERVER-2026-10-15.md` §A, 517c5f9c): defterin 10 alanının 10'u ONAY →
 *      listede yok, mühürleri yerinde (onay = okuyanın satırı listeden çıkarması; mühür değişmez)
 *   N7 onay 25 (`DENETIM-TR-ONAY-25-SERVER-2026-10-15.md` §A, 6874463d): 241 eki 3'ün 4 alanı 4/4 ONAY →
 *      listede yok, mühürleri yerinde ve değerleri §A ile bayt bayt (onaydan sonra değişen N3 ile 🔴)
 *   N8 onay 32 (`DENETIM-TR-ONAY-32-SERVER-2026-10-15.md` §A, 62ece10c): Blok 289'un 7 realize alanından 6'sı ONAY →
 *      listede yok, mühür = değer; #7 `manip.board.prototip` DÜZELT bayt bayt uygulandı; onay 37
 *      (`DENETIM-TR-ONAY-37-SERVER-2026-10-15.md`, 0ed4a289) o baytı ONAY'ladı → listede yok, defter 0
 *   N9 Blok 321 (KARAR 110 L3): `overlay.dropmult.nedir` «DÜŞÜŞ KİLİTLİ» + `manip.board` nedir · nasil[1] · prototip
 *      «sonuçlanmış» yeniden yazıldı → `--yaz` dördünü listeye koydu (yazan onaylamaz; sonraki onay okuması);
 *      onay 41 (`DENETIM-TR-ONAY-41-SERVER-WEB-2026-10-15.md` §A, c3c6ef87) dördünü de ONAY'ladı → defter 0;
 *      Blok 335 (KARAR 104 b) `ch.item.offers` nedir · nasil[1] + onay 45 D-5 `transparency.buyback` nedir · nasil[1] ·
 *      `wallet.keys` nasil[3] yazdı; onay 48 (`DENETIM-TR-ONAY-48-SERVER-RN-2026-10-15.md`, başka göz) 5/5 ONAY → defter 0
 *  N10 onay 57 (`DENETIM-TR-ONAY-57-2026-10-16.md` §A.1, 198b39e0, başka göz; KARAR 81 c): Blok 352 + eki'nin
 *      10 TR alanı (KARAR 114 a LASER) 10/10 ONAY → listede yok, mühür = değer (onaydan sonra değişen N3 ile 🔴)
 */
import { execFileSync } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { SOZ_374_INFO_ONAYSIZ } from './soz-374.defter';

const KOK = path.resolve(__dirname, '../..');
const TR_DIR = path.join(KOK, 'src/content/sk/info-tr');
const DEFTER = path.join(KOK, 'src/content/sk/info-tr-onay.json');
const ALANLAR = ['baslik', 'nedir', 'nasil', 'prototip', 'dengeler'] as const;
const BICIM = /^[a-z0-9]+:[A-Za-z0-9_.-]+\.(baslik|nedir|nasil|prototip|dengeler)(\[\d+\])?$/;

const muhur = (s: string) => crypto.createHash('sha256').update(s, 'utf8').digest('hex').slice(0, 12);

function katalog(): Map<string, string> {
  const m = new Map<string, string>();
  for (const f of fs.readdirSync(TR_DIR).filter((x) => x.endsWith('.icerik.tr.json')).sort()) {
    const g = f.replace('.icerik.tr.json', '');
    const sayfalar = JSON.parse(fs.readFileSync(path.join(TR_DIR, f), 'utf8')).sayfalar as Record<string, Record<string, unknown>>;
    for (const [k, s] of Object.entries(sayfalar)) {
      for (const a of ALANLAR) {
        const v = s[a];
        if (typeof v === 'string') m.set(`${g}:${k}.${a}`, v);
        else if (Array.isArray(v)) v.forEach((x, i) => m.set(`${g}:${k}.${a}[${i}]`, String(x)));
      }
    }
  }
  return m;
}

/** Onay 20 §A #1–#10 — 517c5f9c'deki `onaysiz.tr`nin tamamı, hepsi ONAY. */
const ONAY_20 = [
  'agent:agent.realtx.nasil[3]', 'arcade:arcade.board.prototip', 'arcade:arcade.history.nasil[2]',
  'arcade:arcade.history.prototip', 'arcade:arcade.streak.prototip', 'bar:bar.trial.prototip',
  'boards:boards.play.prototip', 'lfa:lfa.focus.nasil[1]', 'strike:strike.trial.prototip',
  'train:train.ders.p02.nasil[4]',
];

/** Onay 25 §A #1–#4 — 6874463d'deki `onaysiz.tr`nin tamamı (241 eki 3, KARAR 103), hepsi ONAY. */
const ONAY_25: ReadonlyArray<readonly [string, string]> = [
  ['ch:ch.activity.market.baslik', 'Pro İşlem · Blockchain'],
  ['ch:ch.item.offers.nasil[0]', 'İşlemler: satıştaki her eşya, en ucuz satış fiyatı ve kaç tane listelendiğiyle.'],
  ['mf:mf.speed.dengeler[0]', 'Çöküşte kutu en hızlı dolar, tam da oyuncuların en yoğun olduğu anda.'],
  ['terminal:terminal.costs.nasil[4]', 'Yeni oyuncuları batıran yön tahmini değil; hiç görmedikleri maliyetlerdir.'],
];

/** Onay 32 §A #1–#6 — Blok 289 realize alanları, ONAY. */
const ONAY_32 = [
  'ch:ch.pro.actions.nasil[2]', 'ch:ch.pro.actions.nasil[3]', 'ch:ch.activity.streak.nasil[0]',
  'overlay:overlay.realize.baslik', 'overlay:overlay.realize.nedir', 'overlay:overlay.realize.nasil[0]',
];

/** Onay 57 §A.1 #1–#10 — 198b39e0'daki `onaysiz.tr`nin tamamı (Blok 352 + eki, KARAR 114 a), hepsi ONAY. */
const ONAY_57 = [
  'ch:ch.activity.modules.nasil[1]', 'lfa:lfa.board.nasil[0]', 'lfa:lfa.board.nasil[3]', 'lfa:lfa.drops.nasil[0]',
  'lfa:lfa.drops.nasil[3]', 'lfa:lfa.grade.nasil[0]', 'lfa:lfa.page.nasil[0]', 'lfa:lfa.page.prototip',
  'lfa:lfa.powers.nedir', 'lfa:lfa.reflex.baslik',
];

const defter = () => JSON.parse(fs.readFileSync(DEFTER, 'utf8')) as { onaysiz: { tr: string[] }; muhur: { tr: Record<string, string> } };

describe('ⓘ TR onay defteri (Blok 241 eki)', () => {
  test('N0 defter dosyası var', () => {
    expect(fs.existsSync(DEFTER)).toBe(true);
  });

  test('N1 onaysız girdiler biçimde, katalogda var, yinelenmez', () => {
    const k = katalog();
    const liste = defter().onaysiz.tr;
    expect(new Set(liste).size).toBe(liste.length);
    for (const y of liste) {
      expect(y).toMatch(BICIM);
      expect(k.has(y)).toBe(true);
    }
  });

  test('N2 mühür kapsamı = katalogdaki TR ⓘ alanları', () => {
    const k = [...katalog().keys()].sort();
    const m = Object.keys(defter().muhur.tr).sort();
    expect(m.filter((y) => !k.includes(y))).toEqual([]);
    expect(k.filter((y) => !m.includes(y))).toEqual([]);
  });

  test('N3 her TR ⓘ değeri mührüyle aynı (deftere girmeden değişen 🔴)', () => {
    const m = defter().muhur.tr;
    const bozuk = [...katalog()].filter(([y, v]) => m[y] !== muhur(v)).map(([y]) => y);
    expect(bozuk).toEqual([]);
  });

  test('N4 onay 14 uygulandı: 15 ONAY çıktı; 2 DÜZELT + strike ikinci yol metinleri §A (onay 20\'de ONAY → N6)', () => {
    const liste = defter().onaysiz.tr;
    for (const y of [
      'strike:strike.trial.nasil[3]', 'terminal:terminal.equip.prototip', 'terminal:terminal.leaderboard.nasil[1]',
      'arena:arena.page.nasil[1]', 'arena:arena.page.nasil[2]', 'lfa:lfa.page.nasil[4]',
      'overlay:overlay.trialunlock.nasil[1]', 'overlay:overlay.trialunlock.prototip', 'overlay:overlay.trialend.nasil[0]',
      'overlay:overlay.trialend.prototip', 'arena:arena.page.dengeler[0]', 'arena:arena.duel.nasil[0]',
      'lfa:lfa.focus.dengeler[0]', 'terminal:terminal.leverage.prototip',
    ]) expect(liste).not.toContain(y);
    const k = katalog();
    // Blok 438-S (KARAR 123 a): «o strike için» → «o vuruş için»; onay 14'ün okuduğu bayt tarihçe.
    expect(k.get('bar:bar.trial.prototip')).toBe(
      "First Strike, Paragon +30'u yalnız o vuruş için ödünç verir. 30 dakikalık deneme oyun sunucusunun saatiyle işler: bağlı bir hesap uyanışı bitirince ya da uyanıştan sonra bağlanınca başlar; yalnız oyun sunucusu denemeyi senin için açtıysa.",
    );
    expect(k.get('lfa:lfa.focus.nasil[1]')).toBe(
      "Tek batarya besler: kaldıracın 1x'i başına 1 gold, H2O yok. Seans, kuşandığın klavyenin kaldıracıyla işlem yapar, kaldıraç seans başlarken sabitlenir; oyun sunucusu klavyeleri senin için açmadıysa seanslar 1x işlem yapar, yani 1 gold.",
    );
    // (3) ikinci başlangıç yolu — bar.trial kalıbı, EN + TR
    expect(k.get('strike:strike.trial.prototip')).toMatch(/uyanışı bitirince ya da uyanıştan sonra bağlanınca başlar; yalnız oyun sunucusu denemeyi senin için açtıysa\.$/);
    const en = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/info/strike.icerik.json'), 'utf8')).sayfalar['strike.trial'].prototip;
    expect(en).toMatch(/finishes the awakening, or connects after it, and only once the game server has switched the trial on for you\.$/);
  });

  test('N6 onay 20: 10/10 ONAY listeden çıktı, mühürleri yerinde', () => {
    const d = defter();
    for (const y of ONAY_20) {
      // Blok 438-S: `bar.trial.prototip` yeni bayt aldı; onay 106 o baytı ONAY'ladı → yine listede yok
      expect(d.onaysiz.tr).not.toContain(y);
      expect(d.muhur.tr[y]).toMatch(/^[0-9a-f]{12}$/);
    }
  });

  test('N7 onay 25: 4/4 ONAY listeden çıktı, mühürleri yerinde, değerler §A bayt bayt', () => {
    const d = defter();
    const k = katalog();
    for (const [y, v] of ONAY_25) {
      expect(d.onaysiz.tr).not.toContain(y);
      expect(k.get(y)).toBe(v);
      expect(d.muhur.tr[y]).toBe(muhur(v));
    }
  });

  test('N8 onay 32 + 37: 6/6 ONAY + #7 DÜZELT baytı onay 37 ile ONAY → hepsi listede yok, mühür = değer', () => {
    const d = defter();
    const k = katalog();
    for (const y of ONAY_32) {
      expect(d.onaysiz.tr).not.toContain(y);
      expect(d.muhur.tr[y]).toBe(muhur(k.get(y)!));
    }
    // #7 manip.board.prototip: onay 37'nin ONAY'ladığı bayt Blok 321 (KARAR 110 c) ile yeniden yazıldı → N9
    expect(d.muhur.tr['manip:manip.board.prototip']).toBe(muhur(k.get('manip:manip.board.prototip')!));
  });

  test('N9 Blok 321 + onay 41: KARAR 110 yeni 4 TR alanı ONAY → listede yok, defter boş (onay 48 · onay 57), mühür = değer', () => {
    const d = defter();
    const k = katalog();
    const yeni = [
      'manip:manip.board.nasil[1]',
      'manip:manip.board.nedir',
      'manip:manip.board.prototip',
      'overlay:overlay.dropmult.nedir',
    ];
    // onay 41 §A #1–#4: 4/4 ONAY → hiçbiri listede değil; Blok 335'in 5 alanı onay 48 ile ONAY → liste boş (boş liste çivili)
    for (const y of yeni) {
      expect(d.onaysiz.tr).not.toContain(y);
      expect(d.muhur.tr[y]).toBe(muhur(k.get(y)!));
    }
    // Blok 352 (KARAR 114) LASER adı 4 + eki 6 TR alanı yazdı; onay 57 (`DENETIM-TR-ONAY-57-2026-10-16.md` §A.1,
    // başka göz, KARAR 81 c) 10/10 ONAY → defter boş (mühürler `info-tr-onay-defteri` N10); onay 57 D-4 (KARAR 52 g + 58)
    // `bar.usd.baslik` «Sanal $» yazdı; onay 58 (başka göz) 1/1 ONAY → defter yine boş (boş liste çivili; bayt `sanal-baslik-57` D1 · D4)
    // Blok 361 (KARAR 115 S1) ⓘ `wallet.activity` nedir + nasil[0] TR yazdı; onay 61 2 DÜZELT, onay 62 (`DENETIM-TR-ONAY-62-SERVER-2026-10-16.md`,
    // başka göz) 2/2 ONAY → defter yine boş (onaylı bayt `cuzdan-gecmisi-361` G3)
    expect(d.onaysiz.tr).not.toContain('wallet:wallet.activity.nedir');
    // Blok 366 (KARAR 59 g) ⓘ `overlay.throne` nedir + nasil[0] TR «Keeper» → «koruyucu» yazdı; onay 66 (başka göz) `nedir` ONAY,
    // `nasil[0]` §B-1 DÜZELT (virgül); onay 68 (`DENETIM-TR-ONAY-68-SERVER-2026-10-16.md`, başka göz) §B-1 baytı ONAY → defter yine boş
    // (onaylı bayt `rol-366` P1 + mühür P4; ters kural: satır deftere geri yazılırsa kırmızı)
    expect(d.onaysiz.tr).not.toContain('overlay:overlay.throne.nasil[0]');
    // Blok 372 (KARAR 58 b + 57) ⓘ `wallet.activity` nasil[0] «reforge bedelleri» → «Quantum Reforge vuruşları» yazdı;
    // yazan onaylamaz (KARAR 81 c); onay 72 (`DENETIM-TR-ONAY-72-SERVER-2026-10-16.md` §A #1, başka göz) ONAY → defter yine boş
    // (onaylı bayt + mühür `soz-372` W1 · W3; ters kural: satır deftere geri yazılırsa kırmızı)
    expect(d.onaysiz.tr).not.toContain('wallet:wallet.activity.nasil[0]');
    // Blok 372 (KARAR 116 f) ⓘ `ch.activity.lfa.nasil[4]` «Doktrin relikleri» → «Doktrin hattından relic» yazdı;
    // yazan onaylamaz (KARAR 81 c); onay 73 (`DENETIM-TR-ONAY-73-SERVER-2026-10-22.md` §A #1, başka göz) ONAY → defter yine boş
    // (onaylı bayt `soz-372` R5; ters kural: satır deftere geri yazılırsa kırmızı)
    expect(d.onaysiz.tr).not.toContain('ch:ch.activity.lfa.nasil[4]');
    // Blok 374 (KARAR 118 a · d + onay 73 §D-1) 20 ⓘ alanı yazdı; onay 76 (başka göz) 21/21 ONAY → defterde değil
    // (ters kural `soz-374` L1 + mutasyon M16). Blok 374 devamı (KARAR 118 d kalanı) 6 ⓘ alanı yazdı; onay 77 5 ONAY +
    // 1 DÜZELT; KARAR 59 e 12 ⓘ + 2 i18n yazdı; onay 79 13 ONAY + 2 DÜZELT (bayt == belge) → ortak liste `soz-374.defter.ts` boş
    expect(d.onaysiz.tr).toEqual(SOZ_374_INFO_ONAYSIZ);
    expect(k.get('manip:manip.board.prototip')).toBe(
      'Oyun sunucusu: tablo her hesabın günlük sonuçlanmış kayıtlarının toplamıdır; kimsenin sonuçlanmış kaydı yoksa boştur. Ondan henüz ödül ödenmez (kesim kulvarı boards modülüyle gelir).',
    );
  });

  test('N10 onay 57: Blok 352 + eki 10/10 ONAY → listede yok, mühür = değer', () => {
    const d = defter();
    const k = katalog();
    expect(ONAY_57).toHaveLength(10);
    for (const y of ONAY_57) {
      expect(d.onaysiz.tr).not.toContain(y);
      expect(k.has(y)).toBe(true);
      expect(d.muhur.tr[y]).toBe(muhur(k.get(y)!));
    }
    expect(k.get('lfa:lfa.reflex.baslik')).toBe('LASER koşusu');
  });

  test('N11 onay 286 (2) + onay 287 (1f): `terminal.position.nasil[3]` iki cümle aldı (öğe eklenmedi), karne satırını «Maliyetler» diye anar — onaylı bayt, listede yok', () => {
    // `DENETIM-TR-ONAY-286.md` «Kesin baytlar» (2) TR 9af71ccfcd1e son öbeği «short'ta eksidir» ek_391 Y3'e takıldı (KARAR 121);
    // orkestra hükmü (b194c933, 2026-11-15): yalnız son öbek eksiz kalıpla «short için eksidir.» → 0c779c1fad32 (eski mühür 26a3e6df45c1).
    // `DENETIM-TR-ONAY-287.md` (1f): karne satırı `sk.terminal.karne.ucret` «Ücretler» → «Maliyetler» olunca cümle onu
    // ekrandaki sözüyle anar (KARAR 58 b) — yalnız iki «Ücretler» → «Maliyetler»: 0c779c1fad32 → 0f5c5e8edf96 (240/270).
    // Yazan aracın `--yaz`ı alanı listeye koyar; onaylı bayt olduğu için satır listede değil.
    const d = defter();
    const k = katalog();
    const y = 'terminal:terminal.position.nasil[3]';
    expect(d.onaysiz.tr).not.toContain(y);
    expect(d.muhur.tr[y]).toBe('0f5c5e8edf96');
    expect(muhur(k.get(y)!)).toBe('0f5c5e8edf96');
    expect(k.get(y)!).not.toContain('Ücretler');
    expect(k.has('terminal:terminal.position.nasil[4]')).toBe(false);
  });

  test('N5 araç --denetle yeşil', () => {
    expect(() => execFileSync('node', ['tools/sk-icerik/info-tr-onay.mjs', '--denetle'], { cwd: KOK, stdio: 'pipe' })).not.toThrow();
  });
});
