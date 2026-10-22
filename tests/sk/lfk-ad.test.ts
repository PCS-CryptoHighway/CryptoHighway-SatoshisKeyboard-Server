/**
 * LFK AD NÖBETİ — SK'nin /lfk koşusu her yüzeyde "LFK", CH'nin Laser Focus
 * Again'i ayrı oyun (DERSLER KARAR 57 K1/K3 + 73 b′ · Server, 2026-10-08
 * `sk-tr-lfk-ad`)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * SK'nin LASER refleks koşusu + LSA odak seansı (`sk-lfk`, `/sk/lfk`,
 * `SkLfkItem`) M0'da, iOS'ta, web'de (w-tr-ayna 0c24919) ve beslediği kulvarda
 * **LFK** adını taşır. Server'ın aynı yüzeye verdiği ⓘ (`lfa.*` grubu),
 * ajan rotası/sözlüğü, Trial adımı ve kesim kulvar etiketi ise "Laser Focus
 * Again" / "LFA" diyordu — o ad CH 1.3'ün kendi oyunudur (`LfaLeaderboard`,
 * `ch.*` ⓘ). Tek harf iki oyun (KARAR 73 b′ karşı-dersi) → aynı ekranda
 * sayfa "LFK", ⓘ başlığı "Laser Focus Again".
 *
 *  L1 ⓘ — `info/lfa.icerik.json` + `info-tr/lfa.icerik.tr.json` oyuncuya
 *     çizilen alanlarında (baslik · nedir · nasil · prototip · dengeler)
 *     "LFA" ve "Laser Focus Again" yok; TEK istisna CH'yi ayrı oyun diye anan
 *     cümle (ISTISNA, adıyla). `kararRef` inşaatçı notu, iOS okumaz → bakılmaz.
 *  L2 BAŞLIK — `lfa.page` "LFK" · `lfa.items` "LFK items" / "LFK eşyaları" ·
 *     `lfa.board` "LFK board" / "LFK tablosu" (KARAR 59 n).
 *  L3 AJAN — `rota.lfa` "LFK", `sozluk.lfa` "LFK: …" (EN + TR).
 *  L4 TRIAL — `trial.rules` TRIAL_PATH adımı `lfa` başlığı "LFK" (EN) ve TR eşi.
 *  L5 KULVAR — kesim kulvar etiketi "Play · LFK"; "Play · LFA" 0.
 *  L6 CH KORUNUR — CH'nin Laser Focus Again'i adını korur (`ch.activity.lfa` ⓘ
 *     başlığı, paralel kulvar adı); ad süpürmesi CH'ye taşmaz.
 *  L7 LASER (DERSLER KARAR 114 a/c · Blok 352; `DENETIM-ROL-SOZU-4-2026-10-16.md` §A + §L L1) — SK LFK
 *     refleks koşusunun tek adı "LASER" (EN = TR, ek almaz): ⓘ `lfa.reflex` başlığı "LASER run" /
 *     «LASER koşusu», parça etiketi "Reflex:"/«Refleks:» → "LASER:" (`lfa.page` · `lfa.drops` · `lfa.grade`
 *     nasil[0]). Bu rolde "REFLEX · REFLEKS · Reflex run · Refleks koşu- · Reflex: · Refleks:" 0 (SK ⓘ +
 *     SK i18n). Küçük harf betimleme ("reflex game" / «refleks oyunu» / "reflex runs") ve cins ad
 *     "laser" / «lazer» KALIR. Yeni 4 TR alanı onaysız defterdeydi (KARAR 81); 352 eki 6 ile birlikte onay 57
 *     (`DENETIM-TR-ONAY-57-2026-10-16.md` §A.1, başka göz) 10/10 ONAY → defter boş, bayt çapaları kalır.
 *  L8 LASER küçük harf rolü (352 eki, KARAR 114 a): gövdede koşunun ADI olarak duran "reflex run(s) / reflex
 *     drop / reflex score" ve «refleks koşu- / refleks düşüş / refleks puan-» → "LASER …" / «LASER …»
 *     (`lfa.page.prototip` · `lfa.drops.nasil[3]` · `lfa.powers.nedir` · `lfa.board.nasil[0]` · `nasil[3]` +
 *     `ch.activity.modules.nasil[1]`; orada "LFA" de SK modülü olarak "LFK" olur, yoksa "LFA LASER" CH oyununun
 *     adı okunurdu). SK LFK ⓘ + ch ⓘ + SK i18n'de bu rol 0. KALAN (adıyla, betimleme): "a reflex game" /
 *     «refleks oyunu» (`lfa.page.nedir`, CH `ch.activity.lfa.nedir`) · "reflex rewards" / «refleks ödülleri»
 *     (`lfa.page.dengeler[0]`: refleks hızını ödüllendiren ödül, bot kıyası) · «reflekslerin» (ajan sözlüğü).
 *
 * Kod adı (`lfa` anahtar/slug/rota, `lfaPlayed`, `lfaH2OPool`) DEĞER değil →
 * bakılmaz; göç yok, eksiltme yok. Hukuki metin (`legal.route.ts`) CH LFA'yı
 * anlatır, dokunulmaz.
 *
 * Saf test: veritabanı ve Redis yok.
 */
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { TRIAL_PATH } from '../../src/features/sk-ilerleme/trial.rules';
import { YOL_TR } from '../../src/features/sk-ilerleme/ilerleme.metin.tr';
import { KULVARLAR } from '../../src/content/paralel-kulvar/paralel-kulvar.icerik';
import { SOZ_374_INFO_ONAYSIZ } from './soz-374.defter';

const KOK = join(__dirname, '../..');
const oku = (y: string) => JSON.parse(readFileSync(join(KOK, y), 'utf-8'));
const EN_BILGI = 'src/content/sk/info/lfa.icerik.json';
const TR_BILGI = 'src/content/sk/info-tr/lfa.icerik.tr.json';
const CIZILEN = ['baslik', 'nedir', 'nasil', 'prototip', 'dengeler'];
const ESKI = /\bLFA\b|Laser Focus Again/;
/** KARAR 114 a (352 eki): küçük harfle koşunun adı olarak duran "reflex" — betimleme ("reflex game", "reflex rewards") serbest. */
const KUCUK_AD = /\breflex (?:runs?|drop|score)\b|\brefleks (?:koşu|düşüş|puan)|\bLFA (?:reflex|refleks)\b/i; // "LFA LASER" CH oyununun adıdır (KARAR 114 a), serbest
/** KARAR 114: SK koşusunun ikinci adı (büyük harfli ad / başlık / parça etiketi); küçük harf betimleme serbest. */
const IKINCI_AD = /\bREFLEX\b|\bREFLEKS\b|Reflex run|Refleks koşu|(?:^|\. )Reflex:|(?:^|\. )Refleks:/;

/** CH'yi ayrı oyun diye anan cümle — ad burada CH'nindir (KARAR 73 b′). */
const ISTISNA = [
  'CryptoHighway\'s own Laser Focus Again is a separate game.',
  "CryptoHighway'in kendi Laser Focus Again'i ayrı bir oyundur.",
];

type Sayfa = Record<string, unknown>;
function sayfalar(y: string): Record<string, Sayfa> {
  return oku(y).sayfalar;
}

function cizilenIhlal(y: string): string[] {
  const ihlal: string[] = [];
  for (const [k, s] of Object.entries(sayfalar(y))) {
    for (const alan of CIZILEN) {
      const v = s[alan];
      const liste = Array.isArray(v) ? v : v === undefined ? [] : [v];
      liste.forEach((m, i) => {
        let t = String(m);
        for (const ist of ISTISNA) t = t.split(ist).join('');
        if (ESKI.test(t)) ihlal.push(`${y} ${k}.${alan}${Array.isArray(v) ? `.${i}` : ''}: ${String(m).slice(0, 100)}`);
      });
    }
  }
  return ihlal;
}

describe('LFK ad — KARAR 57 K1/K3 + 73 b′', () => {
  it('L1 SK LFK ⓘ çizilen alanlarında "LFA" / "Laser Focus Again" yok (EN + TR)', () => {
    expect([...cizilenIhlal(EN_BILGI), ...cizilenIhlal(TR_BILGI)]).toEqual([]);
  });

  it('L2 başlıklar LFK', () => {
    const en = sayfalar(EN_BILGI);
    const tr = sayfalar(TR_BILGI);
    expect([en['lfa.page'].baslik, tr['lfa.page'].baslik]).toEqual(['LFK', 'LFK']);
    expect([en['lfa.items'].baslik, tr['lfa.items'].baslik]).toEqual(['LFK items', 'LFK eşyaları']);
    expect([en['lfa.board'].baslik, tr['lfa.board'].baslik]).toEqual(['LFK board', 'LFK tablosu']);
  });

  it('L3 ajan rotası ve sözlüğü LFK (EN + TR)', () => {
    for (const dil of ['en', 'tr']) {
      const a = oku(`src/content/sk/i18n/${dil}/ajan.json`);
      expect(a['rota.lfa']).toBe('LFK');
      expect(a['sozluk.lfa']).toMatch(/^LFK: /);
    }
  });

  it('L4 Trial adımı LFK (EN + TR)', () => {
    const adim = TRIAL_PATH.find((t) => t.id === 'lfa');
    expect(adim?.title).toBe('LFK');
    expect(YOL_TR.lfa.title).toBe('LFK');
  });

  it('L5 kesim kulvar etiketi Play · LFK', () => {
    const kaynak = readFileSync(join(KOK, 'src/features/sk-kesim/kesim.rules.ts'), 'utf-8');
    expect(kaynak).not.toContain('Play · LFA');
    expect(kaynak.split("'Play · LFK'").length - 1).toBe(2);
  });

  it('L6 CH Laser Focus Again adını korur; istisna cümlesi canlı', () => {
    const en = sayfalar('src/content/sk/info/ch.icerik.json')['ch.activity.lfa'];
    const tr = sayfalar('src/content/sk/info-tr/ch.icerik.tr.json')['ch.activity.lfa'];
    expect([en?.baslik, tr?.baslik]).toEqual(['Laser Focus Again', 'Laser Focus Again']);
    expect(KULVARLAR.find((k) => k.slug === 'lfa')?.ad).toBe('Laser Focus Again');
    const enMetin = JSON.stringify(oku(EN_BILGI));
    const trMetin = JSON.stringify(oku(TR_BILGI));
    expect([enMetin.includes(ISTISNA[0]), trMetin.includes(ISTISNA[1])]).toEqual([true, true]);
  });

  it('L8 küçük harf rol: koşunun adı LASER; betimleme adıyla kalır (KARAR 114 a, 352 eki)', () => {
    const en = sayfalar(EN_BILGI);
    const tr = sayfalar(TR_BILGI);
    const n = (s: Record<string, Sayfa>, k: string, a: string, i?: number) =>
      String(i === undefined ? s[k][a] : (s[k][a] as string[])[i]);
    expect(n(en, 'lfa.page', 'prototip')).toMatch(/^On the game server: LASER runs and focus sessions are live\./);
    expect(n(tr, 'lfa.page', 'prototip')).toMatch(/^Oyun sunucusunda: LASER koşuları ve odak seansları açık\./);
    expect(n(en, 'lfa.drops', 'nasil', 3)).toContain('your next LASER drop roll is a sure item');
    expect(n(tr, 'lfa.drops', 'nasil', 3)).toContain('sonraki LASER düşüş atışın kesin eşyadır');
    expect(n(en, 'lfa.powers', 'nedir')).toContain('Cool Head work in LASER runs, Lock-on in focus sessions');
    expect(n(tr, 'lfa.powers', 'nedir')).toContain('Cool Head LASER koşularında, Lock-on odak seanslarında');
    expect(n(en, 'lfa.board', 'nasil', 0)).toBe('Your best LASER run or focus session of the day.');
    expect(n(tr, 'lfa.board', 'nasil', 0)).toBe('Günün en iyi LASER koşun ya da odak seansın.');
    expect(n(en, 'lfa.board', 'nasil', 3)).toMatch(/^Keyboards don't change a LASER score; items do\./);
    expect(n(tr, 'lfa.board', 'nasil', 3)).toMatch(/^Klavyeler LASER puanını değiştirmez, eşyalar değiştirir\./);
    const chEn = sayfalar('src/content/sk/info/ch.icerik.json')['ch.activity.modules'].nasil as string[];
    const chTr = sayfalar('src/content/sk/info-tr/ch.icerik.tr.json')['ch.activity.modules'].nasil as string[];
    expect(chEn[1]).toMatch(/the manipulation mode and LFK LASER runs and focus sessions\.$/);
    expect(chTr[1]).toMatch(/manipülasyon modu ve LFK LASER koşuları ile odak seansları\.$/);
    // rol 0: SK LFK ⓘ + ch ⓘ + SK i18n
    const ihlal: string[] = [];
    for (const y of [EN_BILGI, TR_BILGI, 'src/content/sk/info/ch.icerik.json', 'src/content/sk/info-tr/ch.icerik.tr.json']) {
      for (const [k, s] of Object.entries(sayfalar(y))) {
        for (const alan of CIZILEN) {
          const v = s[alan];
          const liste = Array.isArray(v) ? v : v === undefined ? [] : [v];
          for (const m of liste) if (KUCUK_AD.test(String(m))) ihlal.push(`${y} ${k}.${alan}: ${String(m).slice(0, 80)}`);
        }
      }
    }
    for (const dil of ['en', 'tr']) {
      const klasor = join(KOK, 'src/content/sk/i18n', dil);
      for (const f of readdirSync(klasor).filter((x) => x.endsWith('.json'))) {
        for (const [k, v] of Object.entries(JSON.parse(readFileSync(join(klasor, f), 'utf-8')) as Record<string, unknown>)) {
          if (typeof v === 'string' && KUCUK_AD.test(v)) ihlal.push(`i18n/${dil}/${f} ${k}: ${v.slice(0, 80)}`);
        }
      }
    }
    expect(ihlal).toEqual([]);
    // betimleme adıyla kalır
    expect(n(en, 'lfa.page', 'dengeler', 0)).toContain('reflex rewards invite bots');
    expect(n(tr, 'lfa.page', 'dengeler', 0)).toContain('refleks ödülleri bot çağırır');
    expect(String(sayfalar('src/content/sk/info/ch.icerik.json')['ch.activity.lfa'].nedir)).toMatch(/^A reflex game on the keycaps/);
    expect(String(sayfalar('src/content/sk/info-tr/ch.icerik.tr.json')['ch.activity.lfa'].nedir)).toMatch(/^Tuşlar üstünde bir refleks oyunu/);
  });

  it('L7 SK koşusunun tek adı LASER (KARAR 114): başlık + parça etiketi, ikinci ad 0, betimleme kalır', () => {
    const en = sayfalar(EN_BILGI);
    const tr = sayfalar(TR_BILGI);
    expect([en['lfa.reflex'].baslik, tr['lfa.reflex'].baslik]).toEqual(['LASER run', 'LASER koşusu']);
    const ilk = (s: Record<string, Sayfa>, k: string) => (s[k].nasil as string[])[0];
    expect(ilk(en, 'lfa.page')).toBe(
      'LASER: laser targets light on the keycaps, and you press them before they fade. Hits in a row stretch the combo window.',
    );
    expect(ilk(tr, 'lfa.page')).toBe(
      'LASER: tuşlarda lazer hedefleri yanar, sönmeden basarsın. Üst üste isabet kombo penceresini genişletir.',
    );
    expect(ilk(en, 'lfa.drops')).toBe(
      'LASER: a roll the first time your combo reaches 10, 20, 30 and 40 in a run: at most four, never twice at one level. Focus: a roll at every profitable close from a focus combo of 2.',
    );
    expect(ilk(tr, 'lfa.drops')).toBe(
      "LASER: bir koşuda kombon 10, 20, 30 ve 40'a ilk ulaştığında bir atış: en çok dört, aynı seviyede asla iki kez. Odak: 2 odak kombosundan başlayarak her kârlı kapanışta bir atış.",
    );
    expect(ilk(en, 'lfa.grade')).toBe('LASER: half your best combo (full at 40), three tenths accuracy, a fifth speed.');
    expect(ilk(tr, 'lfa.grade')).toBe('LASER: en iyi kombonun yarısı (40\'ta tam), onda üç isabet, beşte bir hız.');
    // ikinci ad 0: SK LFK ⓘ çizilen alanları + SK i18n (EN + TR)
    const ihlal: string[] = [];
    for (const y of [EN_BILGI, TR_BILGI]) {
      for (const [k, s] of Object.entries(sayfalar(y))) {
        for (const alan of CIZILEN) {
          const v = s[alan];
          const liste = Array.isArray(v) ? v : v === undefined ? [] : [v];
          for (const m of liste) if (IKINCI_AD.test(String(m))) ihlal.push(`${y} ${k}.${alan}: ${String(m).slice(0, 80)}`);
        }
      }
    }
    for (const dil of ['en', 'tr']) {
      const klasor = join(KOK, 'src/content/sk/i18n', dil);
      for (const f of readdirSync(klasor).filter((x) => x.endsWith('.json'))) {
        for (const [k, v] of Object.entries(JSON.parse(readFileSync(join(klasor, f), 'utf-8')) as Record<string, unknown>)) {
          if (typeof v === 'string' && IKINCI_AD.test(v)) ihlal.push(`i18n/${dil}/${f} ${k}: ${v.slice(0, 80)}`);
        }
      }
    }
    expect(ihlal).toEqual([]);
    // betimleme ve cins ad kalır (KARAR 114 c)
    expect(String(en['lfa.page'].nedir)).toContain('a reflex game on the keycaps');
    expect(String(tr['lfa.page'].nedir)).toContain('bir refleks oyunu');
    expect(ilk(tr, 'lfa.page')).toContain('lazer hedefleri');
    // yazan onaylamaz (KARAR 81): 352'nin 10 TR alanı onaysız defterdeydi; onay 57
    // (`DENETIM-TR-ONAY-57-2026-10-16.md` §A.1, başka göz, KARAR 81 c) 10/10 ONAY → defter boş (bayt çapaları yukarıda kalır);
    // onay 57 D-4 `bar.usd.baslik` «Sanal $» yazdı; onay 58 1/1 ONAY → defter yine boş (`sanal-baslik-57` D4)
    const d = oku('src/content/sk/info-tr-onay.json') as { onaysiz: { tr: string[] } };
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
  });
});
