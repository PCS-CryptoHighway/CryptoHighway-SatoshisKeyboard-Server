/**
 * SK I18N · `boards` + `kesimKayit` grupları ve `onaysiz.tr` defteri (Blok 104, 2026-10-08)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Neden: iOS `sk.boards.*` (31) ve `sk.kesimKayit.*` (25) anahtarları iki dilde
 * doğdu (iOS Blok 87-ayna / kesim-kayıt), Server evinde yoktu (ayna FAZLA 56).
 * TR'si VAR ama onayı yok: yazan onaylamaz (KARAR 23'ün dil kapısı). Mevcut
 * `bekleyen.tr` "TR yok" demektir (A5: bekleyen anahtar iOS TR'de de olmaz);
 * bu 56 oraya yazılamaz. Karar (DERSLER KARAR 81): TR satırı TR dosyasına
 * yazılır (tüketici TR gösterir, iOS = Server bayt bayt), onay durumu AYRI
 * defterde durur: manifest › `i18n.onaysiz.tr` = [`grup:anahtar`…]. Onay bir
 * satırı listeden ÇIKARMAKTIR (yazan değil, okuyan); liste iOS'tan türemez,
 * tohum onu taşır.
 *
 *   B1 iki grup Server'da: EN 31 + 25 (Blok 166 çoğul `puan_one/_other` → 32 + 25),
 *      TR aynı küme, manifest sayıları, toplam
 *   B2 defter: 56'nın onaylanmayanı `onaysiz.tr`de (Blok 104'te 56/56; Blok
 *      124 okudu 54 ONAY · 2 DÜZELT, Blok 127 uyguladı → kalan `kulvar.play` +
 *      `sirada`, düzeltilen TR'leriyle; Blok 140 ikisini okudu, Blok 146
 *      çıkardı → iki grupta onaysız 0; Blok 166 çoğulun TR `boards:puan_one`
 *      satırını yazdı → defterde; Blok 204 okudu (ONAY), Blok 206 çıkardı → iki
 *      grupta onaysız yine 0); her girdi EN'de ve TR'de VAR,
 *      yinelenmez, `grup:anahtar` biçiminde (onay kilidi: `i18n-tr-onay-124`,
 *      `i18n-tr-onay-140`)
 *   B3 `onaysiz` ∩ `bekleyen` = ∅ (biri "onay yok", öteki "TR yok" — aynı
 *      anahtar ikisinde olamaz); `bicim.onaysiz` açıklaması manifestte
 *   B4 KARAR 59 (n)/(o): TR'de leaderboard anlamında tahta/kurul/sıralama/
 *      "Leaderboard" 0; `tahtaYok` KOD ADI kalır, TR'si "TABLO" der
 *   B5 yer tutucular manifestte: `{{pN}}` taşıyan her anahtar EN+TR özgün
 *      belirteçle; `odul.h2oGold` iki belirteç (`%1$@`, `%2$@`)
 *
 * Yalnız Server dosyalarını okur (iOS'a karşı bayt bayt eşitlik A4'te;
 * `onaysiz` ↔ iOS TR tutarlılığı A6'da — `i18n-tohum-ayna.test.ts`).
 */
import fs from 'fs';
import path from 'path';

const KOK = path.resolve(__dirname, '../..');
const EV = path.join(KOK, 'src/content/sk/i18n');
const MANIFEST = path.join(KOK, 'src/content/sk/index.json');
// Blok 166 çoğul: `boards:puan` → `puan_one` + `puan_other` (31 → 32; eksiltme yok).
const GRUPLAR = { boards: 32, kesimKayit: 25 } as const;

const oku = (dil: 'en' | 'tr', g: string): Record<string, string> => {
  const yol = path.join(EV, dil, `${g}.json`);
  return fs.existsSync(yol) ? JSON.parse(fs.readFileSync(yol, 'utf8')) : {};
};
const manifest = () => JSON.parse(fs.readFileSync(MANIFEST, 'utf8')).i18n;

describe('SK i18n · boards + kesimKayit grupları ve onaysiz.tr defteri (Blok 104)', () => {
  const m = manifest();
  const en = Object.fromEntries(Object.keys(GRUPLAR).map((g) => [g, oku('en', g)]));
  const tr = Object.fromEntries(Object.keys(GRUPLAR).map((g) => [g, oku('tr', g)]));
  const onaysiz: string[] = m.onaysiz?.tr ?? [];
  const bekleyen: string[] = m.bekleyen?.tr ?? [];
  const tumEn = Object.fromEntries(
    fs.readdirSync(path.join(EV, 'en')).filter((f) => f.endsWith('.json')).map((f) => [f.slice(0, -5), oku('en', f.slice(0, -5))]),
  );
  const tumTr = Object.fromEntries(
    fs.readdirSync(path.join(EV, 'tr')).filter((f) => f.endsWith('.json')).map((f) => [f.slice(0, -5), oku('tr', f.slice(0, -5))]),
  );

  it('B1 · iki grup Server evinde: EN 32 + 25, TR aynı küme, manifest sayıları', () => {
    const sayim = Object.fromEntries(
      Object.entries(GRUPLAR).map(([g]) => [g, { en: Object.keys(en[g]).length, tr: Object.keys(tr[g]).length, manifest: m.grup?.[g] }]),
    );
    expect(sayim).toEqual(Object.fromEntries(Object.entries(GRUPLAR).map(([g, n]) => [g, { en: n, tr: n, manifest: n }])));
    for (const g of Object.keys(GRUPLAR)) expect(Object.keys(tr[g]).sort()).toEqual(Object.keys(en[g]).sort());
    // Toplam = öteki grupların toplamı + 57 (56 + Blok 166 `puan_one`; eksiltme yok).
    expect(m.anahtar).toBe(Object.values(tumEn).reduce((t, d) => t + Object.keys(d).length, 0));
    expect(m.anahtar).toBeGreaterThanOrEqual(942 + 56);
  });

  it('B2 · defter: iki grupta onaysız 0 (124 → 127 → 140 → 146 → 166 `puan_one` → 204 okudu, 206 çıkardı); her girdi EN+TR\'de var, yinelenmez', () => {
    const tum = Object.keys(GRUPLAR).flatMap((g) => Object.keys(en[g]).map((k) => `${g}:${k}`));
    expect(tum.length).toBe(57);
    // Blok 124 54'ünü onayladı (DENETIM-TR-ONAY-2026-10-09 §A–§B); DÜZELT 2'si yeniden yazıldı (127),
    // Blok 140 okudu (DENETIM-TR-ONAY-2-2026-10-09 §D: ONAY), Blok 146 defterden çıkardı.
    // Blok 166: çoğulun yeni EN tekil karşısındaki TR `_one` satırı yazanındır (KARAR 81) → defterde;
    // `puan_other` okunmuş eski TR ile bayt bayt aynı → defterde değil.
    // Blok 204 (DENETIM-TR-ONAY-4-2026-10-12 §E P3: ONAY) okudu, Blok 206 defterden çıkardı.
    expect(onaysiz.filter((b) => b.startsWith('boards:') || b.startsWith('kesimKayit:')).sort()).toEqual([]);
    expect(new Set(onaysiz).size).toBe(onaysiz.length);
    const yetim = onaysiz.filter((b) => {
      const i = b.indexOf(':');
      if (i <= 0) return true;
      const [g, k] = [b.slice(0, i), b.slice(i + 1)];
      return !(k in (tumEn[g] ?? {})) || !(k in (tumTr[g] ?? {}));
    });
    expect(yetim).toEqual([]);
  });

  it('B3 · onaysiz ∩ bekleyen = ∅; bicim.onaysiz açıklaması manifestte', () => {
    expect(onaysiz.filter((b) => bekleyen.includes(b))).toEqual([]);
    expect(typeof m.bicim?.onaysiz).toBe('string');
    expect(m.bicim.onaysiz).toMatch(/onay/);
  });

  it('B4 · KARAR 59 n/o: TR\'de leaderboard anlamında tahta/kurul/sıralama/Leaderboard 0; tahtaYok kod adı kalır, TR TABLO der', () => {
    const yasak = /\btahta|\bkurul|\bsıralama|leaderboard/i;
    const ihlal = Object.keys(GRUPLAR).flatMap((g) => Object.entries(tr[g]).filter(([, v]) => yasak.test(v)).map(([k, v]) => `${g}:${k} «${v}»`));
    expect(ihlal).toEqual([]);
    expect(Object.keys(en.boards)).toContain('tahtaYok');
    expect(tr.boards.tahtaYok ?? '').toMatch(/TABLO/);
  });

  it('B5 · yer tutucular manifestte EN+TR özgün belirteçle; odul.h2oGold iki belirteç', () => {
    const yt = m.yerTutucu ?? {};
    const eksik: string[] = [];
    for (const g of Object.keys(GRUPLAR)) {
      for (const [k, v] of Object.entries(en[g])) {
        const n = (v.match(/\{\{p\d+\}\}/g) ?? []).length;
        const kayit = yt[`${g}:${k}`];
        if (n === 0) {
          if (kayit) eksik.push(`${g}:${k} yer tutucusuz ama manifestte`);
          continue;
        }
        if (!kayit || kayit.en?.length !== n || kayit.tr?.length !== n) eksik.push(`${g}:${k} manifest özgün belirteç eksik/uyumsuz`);
        if ((tr[g][k]?.match(/\{\{p\d+\}\}/g) ?? []).length !== n) eksik.push(`${g}:${k} TR yer tutucu sayısı ≠ EN`);
      }
    }
    expect(eksik).toEqual([]);
    expect(yt['boards:odul.h2oGold']).toEqual({ en: ['%1$@', '%2$@'], tr: ['%1$@', '%2$@'] });
  });
});
