/**
 * TR "drop" + EK 0 → «düşüş» (Blok 318 orkestra eki · DERSLER KARAR 110 b · denetim 316 §B)
 * ════════════════════════════════════════════════════════════════════════════════
 *
 * KARAR 110 (b): loot anlamındaki EN drop TR'de «düşüş / düşer»; TR'de "drop" + ek 0.
 * EN değişmez; kod adı (`LFA_DROP`, `etkilenmeyenler` içindeki 'drop') değişmez.
 * Bu iki Server kaynağı iOS 319 aynasının girdisidir (`barechain.note.return` ·
 * `dayLedger.day.capFull.hxp`); kaynak burada düzelmezse ayna eskiyi geri yazar.
 *
 *  D1 SÖZ 0 — `ciplak-zincir.yuzey.ts` + `gun-defteri.icerik.ts` TR oyuncu alanlarında
 *     (`tr` · `…Tr` · `…TR` · `trMetin/trAd/trSaat/trEtiket`; `'a' + 'b'` zinciri tek
 *     değer) `drop` (çıplak, ekli, kesmeli, büyük harf) yok. JS `u` + `i` bayrağı.
 *  D2 SÖZ VAR — iki cümle denetimin bayt bayt kalıbını taşır: «düşüş yok» ·
 *     capFull.hxp TR = RN baytı (onay 40 #25, KARAR 57: TR «skor», «score» değil).
 *  D3 TESELLİ — "kota doldu" tesellisi etkilenmeyenleri iki dilde ADIYLA sayar:
 *     EN `etkilenmeyenler` (score · $ · drop) · TR `etkilenmeyenlerTr` (skor · $ · düşüş);
 *     iki liste rol rol aynı uzunlukta (add-only TR listesi; EN listesi aynen).
 *  D4 VAKUM — her dosyada en az `EN_AZ` TR değeri okunmadan yeşil denmez.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { SESSIZ_KAYIP, METINLER } from '../../src/content/gun-defteri/gun-defteri.icerik';

const KOK = join(__dirname, '../..');

const DOSYALAR: Record<string, number> = {
  'src/content/ciplak-zincir/ciplak-zincir.yuzey.ts': 5,
  'src/content/gun-defteri/gun-defteri.icerik.ts': 25,
};

const TS_DIZE = `'(?:[^'\\\\\\n]|\\\\.)*'|"(?:[^"\\\\\\n]|\\\\.)*"|\`(?:[^\`\\\\]|\\\\.)*\``;
const TR_ALAN = '(?:tr|[a-zA-Z]+TR|[a-zA-Z]+Tr|tr(?:Metin|Ad|Saat|Etiket))';

function trDegerleri(yol: string): Array<[string, string]> {
  const s = readFileSync(join(KOK, yol), 'utf-8');
  const re = new RegExp(`\\b(${TR_ALAN})\\s*:\\s*((?:${TS_DIZE})(?:\\s*\\+\\s*(?:${TS_DIZE}))*)`, 'g');
  const parca = new RegExp(TS_DIZE, 'g');
  return [...s.matchAll(re)].map(m => [m[1], [...m[2].matchAll(parca)].map(p => p[0].slice(1, -1)).join('')]);
}

const DROP = /\bdrop/iu;

describe('Blok 318 eki — TR "drop" + ek 0, söz «düşüş» (KARAR 110 b)', () => {
  it.each(Object.entries(DOSYALAR))('D1 + D4 — %s', (yol, enAz) => {
    const d = trDegerleri(yol);
    expect(d.length).toBeGreaterThanOrEqual(enAz);
    expect(d.filter(([, v]) => DROP.test(v)).map(([a, v]) => `${a}: ${v}`)).toEqual([]);
  });

  it('D2 — iki cümle denetimin kalıbını taşır', () => {
    const cz = trDegerleri('src/content/ciplak-zincir/ciplak-zincir.yuzey.ts').map(([, v]) => v);
    expect(cz).toContain('Skor yok, kombo yok, düşüş yok, sıra yok. Geri gelen bir kayıttır.');
    const teselli = METINLER.find(m => m.kimlik === 'kota-doldu-hxp');
    expect(teselli?.trMetin).toBe(
      "Koşuların sayılmaya devam ediyor: skor, Sanal $ ve düşüş etkilenmiyor. Yalnız HXP sonraki güne kalıyor; o gün 00:00 UTC'de açılıyor.",
    );
    expect(teselli?.trMetin).not.toMatch(/\bscore\b/u);
  });

  it('D3 — teselli etkilenmeyenleri iki dilde ADIYLA sayar (EN listesi aynen, TR listesi add-only)', () => {
    const teselli = METINLER.find(m => m.kimlik === 'kota-doldu-hxp')!;
    expect([...SESSIZ_KAYIP.etkilenmeyenler]).toEqual(['score', '$', 'drop']);
    expect([...SESSIZ_KAYIP.etkilenmeyenlerTr]).toEqual(['skor', '$', 'düşüş']);
    for (const ad of SESSIZ_KAYIP.etkilenmeyenler) expect(teselli.enMetin).toContain(ad);
    for (const ad of SESSIZ_KAYIP.etkilenmeyenlerTr) expect(teselli.trMetin as string).toContain(ad);
  });
});
