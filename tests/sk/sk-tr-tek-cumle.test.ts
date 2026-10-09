/**
 * Blok 118 — aynı rol tek TR cümlesi + çok yer tutuculu TR sırası (2026-10-09)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Ölçülen (DURUM.md Blok 118):
 *  (1) Ödülsüz kesim cümlesi iki kaynakta iki TR biçimdeydi: i18n
 *      `kesimKayit:odulYok` "Bu kez ödüllü bir ilk 100'de sıran yok." (web zil ve
 *      Profil bunu çizer) ↔ `kesim.rules › BOS_KESIM_OZETI.tr` "Bu sefer ödenen bir
 *      ilk 100'de sıran yok." (ajan, zil gövdesi, `GET /sk/cutoff*` `summary`).
 *      EN ikisinde de aynı. "sefer" TR'de Train seferinin adıdır (KARAR 44: bir ad,
 *      bir anlam) → "bu kez" kazanır; ajan/zil başlığı "Kesim: bu sefer ödül yok"
 *      aynı rol, aynı söz.
 *  S1 — `kesimOzetMetni` boş kesimde (iki dil) = i18n `kesimKayit:odulYok`;
 *       `BOS_KESIM_OZETI` (saf kural dosyası JSON ithal edemez — `sk_saf_kural_guard`
 *       K1) o anahtarın bayt bayt aynası.
 *  S2 — ödülsüz kesim başlığı TR "Kesim: bu kez ödül yok" (ajan cümlesi, zil
 *       satırı, bildirim şablonu aynı söz).
 *  S3 — Train dışı TR metinde "bu sefer" (= bu kez) 0: kod dizgesi, i18n, ⓘ.
 *  (2) `events:soru` TR yer tutucuları EN sırasıyla numaralıydı ama Türkçe söz
 *      dizimi ters: "{{p1}}, {{p2}} UTC'de {{p3}} üstünde mi?" → p2 (fiyat) saatin,
 *      p3 (saat) fiyatın yerine düştü ("Bitcoin, $81.750 UTC'de 23:00 üstünde mi?").
 *      iOS TR'de sırasız `%@` (tohumun kaynağı) aynı hatayı taşıyordu.
 *  Y1 — `events:soru` TR örnek vektörle: "Bitcoin, 23:00 UTC'de $81.750 üstünde mi?";
 *       iOS özgünü `%1$@, %3$@ … %2$@`.
 *  Y2 — anlam vektörleri: EN'de ne anlama gelen yer tutucu TR'de de aynı sözün
 *       yanında (çok yer tutuculu, TR sırası EN'den farklı satırlar).
 *  Y3 — `index.json › i18n.yerTutucu` dizeyle tutarlı: liste uzunluğu = `{{pN}}`
 *       sayısı; konumlu belirteçte N = `{{pN}}`; sırasız `%@` yalnız `{{pN}}`
 *       1, 2, 3… sırasıyla geliyorsa (sırasız belirteç TR'de yer değiştiremez).
 *
 * EN ve kod adları değişmez. Saf test: veritabanı ve Redis yok.
 */
import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';
import { BOS_KESIM_OZETI, kesimOzetMetni } from '../../src/features/sk-kesim/kesim.rules';
import { bildirimMetni, mesajMetni, type KesimVerisi } from '../../src/features/sk-ajan/ajan.rules';
import { NOTIFICATION_TEMPLATES } from '../../src/seed/notification-templates.data';

const KOK = join(__dirname, '../..');
const SK = join(KOK, 'src/content/sk');
const oku = (p: string) => JSON.parse(readFileSync(p, 'utf-8'));
const i18n = (dil: 'en' | 'tr', grup: string): Record<string, string> => oku(join(SK, 'i18n', dil, `${grup}.json`));
const yerTutucu: Record<string, { en?: string[]; tr?: string[] }> = oku(join(SK, 'index.json')).i18n.yerTutucu;

/** i18next `{{pN}}` doldurması (tüketicinin yaptığı). */
const doldur = (s: string, p: string[]) => s.replace(/\{\{p(\d+)\}\}/g, (_, n) => p[Number(n) - 1]);
/** iOS `String(format:)` `%@` / `%N$@` doldurması (aynanın ürettiği belirteçle). */
function iosDoldur(s: string, ozgun: string[], p: string[]): string {
  let i = 0;
  let sirasiz = 0;
  return s.replace(/\{\{p\d+\}\}/g, () => {
    const b = ozgun[i++];
    const m = /^%(\d+)\$/.exec(b);
    return p[m ? Number(m[1]) - 1 : sirasiz++];
  });
}

describe('Blok 118 (1) — ödülsüz kesim: aynı rol, tek TR cümlesi', () => {
  const odulYok = { en: i18n('en', 'kesimKayit').odulYok, tr: i18n('tr', 'kesimKayit').odulYok };

  it('S1: boş kesim özeti iki dilde = i18n kesimKayit:odulYok bayt bayt (kural dosyasındaki ayna kilitli)', () => {
    for (const dil of ['en', 'tr'] as const) {
      expect(kesimOzetMetni({ keyUnits: 0, h2o: 0, gold: 0 }, dil)).toBe(odulYok[dil]);
      expect(BOS_KESIM_OZETI[dil]).toBe(odulYok[dil]);
    }
    expect(odulYok.tr).toBe("Bu kez ödüllü bir ilk 100'de sıran yok.");
  });

  it('S2: ödülsüz kesim başlığı TR "Kesim: bu kez ödül yok" — ajan, zil, bildirim şablonu aynı söz', () => {
    const veri: KesimVerisi = { windowStart: '2026-10-08T00:00:00.000Z', cutoffAt: '2026-10-09T00:00:00.000Z', summary: '', keys: 0, h2o: 0, gold: 0 };
    const ajan = mesajMetni('CUTOFF_NONE', veri);
    const zil = bildirimMetni('CUTOFF_NONE', veri);
    expect(ajan.tr).toBe(`Kesim: bu kez ödül yok. ${odulYok.tr}`);
    expect(ajan.en).toBe(`Cutoff: no reward this time. ${odulYok.en}`);
    expect(zil?.title).toEqual({ en: 'Cutoff: no reward this time', tr: 'Kesim: bu kez ödül yok' });
    expect(zil?.body).toEqual(odulYok);
    const sablon = NOTIFICATION_TEMPLATES.find((t) => t.key === 'sk_cutoff_none');
    expect(sablon?.variants.find((v) => v.locale === 'tr-TR')?.title).toBe('Kesim: bu kez ödül yok');
  });

  it('S3: Train dışı TR metinde "bu sefer" (= bu kez) 0 — sefer TR\'de Train seferinin adı (KARAR 44)', () => {
    const TRAIN = [/\/sk-train\//, /\/features\/sefer\//, /\/content\/sk\/train\//, /\/i18n\/(en|tr)\/train\.json$/];
    const dosyalar: string[] = [];
    const gez = (d: string) => {
      for (const f of readdirSync(d)) {
        const y = join(d, f);
        if (statSync(y).isDirectory()) gez(y);
        else if (/\.(ts|json)$/.test(f) && !TRAIN.some((r) => r.test(y))) dosyalar.push(y);
      }
    };
    gez(join(KOK, 'src'));
    expect(dosyalar.length).toBeGreaterThan(500);
    const bulgu: string[] = [];
    for (const y of dosyalar) {
      readFileSync(y, 'utf-8').split('\n').forEach((satir, i) => {
        const t = satir.trim();
        if (t.startsWith('*') || t.startsWith('/*') || t.startsWith('//')) return; // yorum: oyuncuya gitmez
        if (/bu sefer\b(?![a-zçğıöşü])/i.test(satir)) bulgu.push(`${relative(KOK, y)}:${i + 1}`);
      });
    }
    expect(bulgu).toEqual([]);
  });
});

describe('Blok 118 (2) — çok yer tutuculu TR satırında sıra anlamı taşır', () => {
  it('Y1: events:soru TR "Bitcoin, 23:00 UTC\'de $81.750 üstünde mi?"; iOS özgünü konumlu', () => {
    const p = ['Bitcoin', '$81.750', '23:00'];
    expect(doldur(i18n('en', 'events').soru, ['Bitcoin', '$81,750', '23:00'])).toBe('Bitcoin above $81,750 at 23:00 UTC?');
    const tr = i18n('tr', 'events').soru;
    expect(doldur(tr, p)).toBe("Bitcoin, 23:00 UTC'de $81.750 üstünde mi?");
    expect(yerTutucu['events:soru']?.tr).toEqual(['%1$@', '%3$@', '%2$@']);
    expect(iosDoldur(tr, yerTutucu['events:soru']!.tr!, p)).toBe("Bitcoin, 23:00 UTC'de $81.750 üstünde mi?");
    // Değişen TR satırı yazanın onayı değildir (KARAR 23/81): onaysız defterine girdi; Blok 140 okudu
    // (DENETIM-TR-ONAY-2-2026-10-09 §D3 ONAY), Blok 146 çıkardı — TR yukarıdaki cümleye kilitli.
    expect(oku(join(SK, 'index.json')).i18n.onaysiz.tr).not.toContain('events:soru');
  });

  it('Y2: anlam vektörleri — TR sırası EN\'den farklı satırlarda her değer kendi sözünün yanında', () => {
    const V: Array<{ k: string; p: string[]; en: string; tr: string }> = [
      { k: 'events:soru', p: ['BTC', 'P', 'T'], en: 'BTC above P at T UTC?', tr: "BTC, T UTC'de P üstünde mi?" },
      { k: 'ajan:bataryaTek', p: ['1', 'L'], en: 'That gold loads 1 Fun battery at L.', tr: 'Bu gold L kaldıraçla 1 Fun bataryası doldurur.' },
      { k: 'ajan:bataryaCok', p: ['3', 'L'], en: 'That gold loads 3 Fun batteries at L.', tr: 'Bu gold L kaldıraçla 3 Fun bataryası doldurur.' },
      { k: 'events:odeme', p: ['$1', 'YES'], en: 'pays $1 if YES', tr: '$1 öder, YES çıkarsa' },
      { k: 'ors:tarif.mastersinir', p: ['Smith', '3', '7'], en: 'Master Smith +3 caps items at level 7', tr: 'Master Smith +3 eşyaları 7. seviyede sınırlar' },
    ];
    for (const v of V) {
      const [g, a] = v.k.split(':');
      expect([v.k, doldur(i18n('en', g)[a], v.p)]).toEqual([v.k, v.en]);
      expect([v.k, doldur(i18n('tr', g)[a], v.p)]).toEqual([v.k, v.tr]);
      expect([v.k, iosDoldur(i18n('tr', g)[a], yerTutucu[v.k]!.tr!, v.p)]).toEqual([v.k, v.tr]);
    }
  });

  it('Y3: yerTutucu dizeyle tutarlı — konumlu N = {{pN}}; sırasız %@ yalnız 1, 2, 3… sırasında', () => {
    const bulgu: string[] = [];
    let sayac = 0;
    for (const [anahtar, diller] of Object.entries(yerTutucu)) {
      const [g, a] = anahtar.split(':');
      for (const dil of ['en', 'tr'] as const) {
        const ozgun = diller[dil];
        if (!ozgun) continue;
        const s = i18n(dil, g)[a];
        const n = [...s.matchAll(/\{\{p(\d+)\}\}/g)].map((m) => Number(m[1]));
        if (n.length !== ozgun.length) bulgu.push(`${dil} ${anahtar}: {{pN}} ${n.length} ≠ özgün ${ozgun.length}`);
        if (n.length < 2) continue;
        sayac++;
        ozgun.forEach((b, i) => {
          const m = /^%(\d+)\$/.exec(b);
          if (m && Number(m[1]) !== n[i]) bulgu.push(`${dil} ${anahtar}: ${b} ↔ {{p${n[i]}}}`);
          if (!m && n[i] !== i + 1) bulgu.push(`${dil} ${anahtar}: sırasız ${b} ↔ {{p${n[i]}}} (yer değiştiremez)`);
        });
      }
    }
    expect(sayac).toBeGreaterThan(60);
    expect(bulgu).toEqual([]);
  });
});
