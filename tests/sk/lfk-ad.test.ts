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
 *
 * Kod adı (`lfa` anahtar/slug/rota, `lfaPlayed`, `lfaH2OPool`) DEĞER değil →
 * bakılmaz; göç yok, eksiltme yok. Hukuki metin (`legal.route.ts`) CH LFA'yı
 * anlatır, dokunulmaz.
 *
 * Saf test: veritabanı ve Redis yok.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { TRIAL_PATH } from '../../src/features/sk-ilerleme/trial.rules';
import { YOL_TR } from '../../src/features/sk-ilerleme/ilerleme.metin.tr';
import { KULVARLAR } from '../../src/content/paralel-kulvar/paralel-kulvar.icerik';

const KOK = join(__dirname, '../..');
const oku = (y: string) => JSON.parse(readFileSync(join(KOK, y), 'utf-8'));
const EN_BILGI = 'src/content/sk/info/lfa.icerik.json';
const TR_BILGI = 'src/content/sk/info-tr/lfa.icerik.tr.json';
const CIZILEN = ['baslik', 'nedir', 'nasil', 'prototip', 'dengeler'];
const ESKI = /\bLFA\b|Laser Focus Again/;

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
});
