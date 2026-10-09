/**
 * SK I18N TOHUMU ↔ iOS — katalog iOS `sk.*`in gerisinde kalamaz (2026-09-30)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Neden: `sk_i18n_parite_guard.py` yalnız Server içini (EN = TR) ölçer. Tohum
 * 244 anahtarda kalırken iOS 862'ye çıktı; nöbet yeşildi, fark ancak birikim
 * birleşiminde elle `--denetle` koşunca görüldü (`fark 30`). Bu süit farkı
 * her koşuda ölçer. Yön I-A1'de Server → iOS'a döndüğünde de aynı eşitlik
 * geçerlidir (ayna fark 0) — süit yön değişince de anlamını korur.
 *
 *   A1 üretici `--denetle` çıkış 0 · fark 0 · anahtar farkı (eksik/fazla/değişen) 0
 *   A2 sayım: iOS `"sk.` satırı = manifest anahtar = EN JSON; TR JSON + bekleyen = EN
 *   A3 grup kümesi: iOS 2. parça = EN dosyaları = TR dosyaları = manifest grup
 *   A4 geri çevirim (üreticiden BAĞIMSIZ): JSON + manifest özgün belirteç →
 *      iOS ham değeri, anahtar anahtar, EN ve TR, bayt bayt
 *   A5 bekleyen TR uydurulmaz: listedeki anahtar iOS TR'de de TR JSON'da da yok
 *   A6 onaysız TR gerçektir (Blok 104, KARAR 81): `onaysiz.tr`deki anahtar iOS
 *      EN'de, iOS TR'de ve TR JSON'da VAR; bekleyen'de YOK (onaysız = "TR var,
 *      onay yok"; bekleyen = "TR yok" — iki defter kesişmez, yazan onaylamaz)
 *   A7 çoğul (Blok 166): manifest › `i18n.cogul` = {"grup:K": "pN"}. Katalogda
 *      K yok; `K_one` + `K_other` EN'de ve TR'de var (i18next v4). EN one ≠
 *      other (tekil gerçek: "1 roll"), TR one = other (Türkçe sayıdan sonra ad
 *      tekildir), one/other aynı `{{pN}}` kümesi, ilan edilen pN değerde var;
 *      `_one`/`_other` ile biten her anahtar `cogul`da ilanlı.
 *
 * Çoğul eşlemesi (A2/A4/A6): iOS `.strings` K = katalog `K_other` (ayna K'yi
 * `.strings`e `_other` olarak, one/other'ı stringsdict'e yazar). `K_one`
 * iOS'tan tohumlanmaz, Server'da doğar: A2 sayımı iOS'tan tohumlanan
 * gruplardaki her çoğul için +1 (Server'da doğan grupta zaten disk sayımında).
 *
 * Server'da doğan gruplar (manifest › `i18n.serverDogumlu`, ör. `train` — TS-3
 * 2026-10-02): metin iOS'ta değil Server'da doğar; A2/A3 iOS sayımını onlarsız
 * yapar ve onları ayrıca sayar (Server = iOS + Server'da doğan). iOS'a
 * aynalandıktan sonra A4 onları da bayt bayt ölçer (iOS'ta ne varsa).
 *
 * iOS kaynağı: `CHW_IOS_KOK` (varsayılan bu ağaçtaki `IOS` klonu); `CHW_IOS_REF`
 * verilirse o commit'ten `git show` ile okunur (çalışma ağacı değişmez).
 * iOS yoksa süit KIRMIZIDIR ("ölçülemedi" ≠ temiz), atlanmaz.
 */
import { execFileSync, spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const KOK = path.resolve(__dirname, '../..');
const TOHUM = path.join(KOK, 'tools/sk-icerik/i18n-tohum.mjs');
const EV = path.join(KOK, 'src/content/sk/i18n');
const MANIFEST = path.join(KOK, 'src/content/sk/index.json');
const IOS_KOK = process.env.CHW_IOS_KOK ?? path.join(__dirname, '../../../IOS');
const IOS_REF = process.env.CHW_IOS_REF || null;
const DILLER = ['en', 'tr'] as const;
type Dil = (typeof DILLER)[number];

const SATIR = /^\s*"(sk\.[^"]+)"\s*=\s*"((?:[^"\\]|\\.)*)"\s*;\s*$/;

function iosMetni(dil: Dil): string {
  const goreli = `CryptoHighway/Localization/${dil}.lproj/Localizable.strings`;
  if (IOS_REF) {
    return execFileSync('git', ['-C', IOS_KOK, 'show', `${IOS_REF}:${goreli}`], {
      encoding: 'utf8',
      maxBuffer: 64 << 20,
    });
  }
  const yol = path.join(IOS_KOK, goreli);
  if (!fs.existsSync(yol)) throw new Error(`ölçülemedi: ${yol} yok (CHW_IOS_KOK?) — temiz DEĞİL`);
  return fs.readFileSync(yol, 'utf8');
}

/** iOS `sk.*` → Map(tam anahtar → HAM değer, kaçışlar çözülmeden). */
function iosHam(dil: Dil): Map<string, string> {
  const m = new Map<string, string>();
  for (const s of iosMetni(dil).split('\n')) {
    const e = s.match(SATIR);
    if (e) m.set(e[1], e[2]);
  }
  return m;
}

const json = (p: string) => JSON.parse(fs.readFileSync(p, 'utf8'));
const grupDosyalari = (dil: Dil) =>
  fs.readdirSync(path.join(EV, dil)).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort();

/** JSON değeri → iOS `.strings` ham değeri (ayna I-A1'in yapacağı çevirim). */
function iosaGeri(deger: string, ozgun: string[] | undefined): string {
  let v = deger;
  if (ozgun?.length) {
    v = v.replace(/%/g, '%%');
    let i = 0;
    v = v.replace(/\{\{p\d+\}\}/g, () => {
      if (i >= ozgun.length) throw new Error(`fazla yer tutucu: ${deger}`);
      return ozgun[i++];
    });
    if (i !== ozgun.length) throw new Error(`eksik yer tutucu: ${deger}`);
  }
  return v.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n').replace(/\t/g, '\\t');
}

describe('SK i18n tohumu ↔ iOS sk.* (fark 0)', () => {
  const ios = { en: iosHam('en'), tr: iosHam('tr') };
  const manifest = json(MANIFEST).i18n;
  const katalog: Record<Dil, Record<string, Record<string, string>>> = { en: {}, tr: {} };
  for (const dil of DILLER) for (const g of grupDosyalari(dil)) katalog[dil][g] = json(path.join(EV, dil, `${g}.json`));
  const bekleyen: string[] = manifest.bekleyen?.tr ?? [];
  const onaysiz: string[] = manifest.onaysiz?.tr ?? [];
  const say = (dil: Dil) => Object.values(katalog[dil]).reduce((t, d) => t + Object.keys(d).length, 0);
  const serverDogumlu: string[] = manifest.serverDogumlu ?? [];
  const iosGrubu = (tam: string) => !serverDogumlu.includes(tam.split('.')[1]);
  const iosSay = (dil: Dil) => [...ios[dil].keys()].filter(iosGrubu).length;
  const serverSay = serverDogumlu.reduce((t, g) => t + Object.keys(katalog.en[g] ?? {}).length, 0);
  const cogul: Record<string, string> = manifest.cogul ?? {};
  /** iOS'tan tohumlanan gruplarda Server'da doğan `_one` sayısı (Server'da doğan grup disk sayımında). */
  const birSay = Object.keys(cogul).filter((gk) => !serverDogumlu.includes(gk.slice(0, gk.indexOf(':')))).length;
  /** iOS K → katalog anahtarı: çoğulsa `K_other` (ayna K'yi `.strings`e `_other`dan yazar). */
  const katalogAnahtari = (g: string, k: string) => (`${g}:${k}` in cogul ? `${k}_other` : k);

  it('A1 · üretici --denetle: çıkış 0, fark 0, anahtar farkı 0', () => {
    const argv = [TOHUM, '--denetle', ...(IOS_REF ? ['--ref', IOS_REF] : [])];
    const r = spawnSync(process.execPath, argv, { encoding: 'utf8', env: { ...process.env, CHW_IOS_KOK: IOS_KOK } });
    const ozet = JSON.parse(r.stdout.trim().split('\n').pop() ?? '{}');
    expect({ cikis: r.status, fark: ozet.fark, anahtarFarki: ozet.anahtarFarki, stderr: r.stderr.trim() }).toEqual({
      cikis: 0,
      fark: 0,
      anahtarFarki: { eksik: 0, fazla: 0, degisen: 0 },
      stderr: '',
    });
  });

  it('A2 · sayım: iOS (+ Server\'da doğan) = manifest = EN JSON; TR JSON + bekleyen = EN', () => {
    expect(iosSay('en')).toBeGreaterThan(0);
    // Server'da doğan grup iki dilde birlikte doğar (bekleyen yok): TR sayımına da aynen eklenir.
    // Çoğul (Blok 166): iOS K → `K_one` + `K_other`; `_one` Server'da doğar (+birSay, iki dilde).
    expect(birSay).toBeGreaterThan(0);
    const beklenen = iosSay('en') + serverSay + birSay;
    expect({ manifest: manifest.anahtar, enJson: say('en'), trJsonArtiBekleyen: say('tr') + bekleyen.length, iosTr: iosSay('tr') + serverSay + birSay })
      .toEqual({ manifest: beklenen, enJson: beklenen, trJsonArtiBekleyen: beklenen, iosTr: say('tr') });
  });

  it('A3 · grup kümesi: iOS (+ Server\'da doğan) = EN dosyaları = TR dosyaları = manifest', () => {
    const iosGrup = [...new Set([...ios.en.keys()].filter(iosGrubu).map((k) => k.split('.')[1]))];
    const tumGrup = [...iosGrup, ...serverDogumlu].sort();
    expect(grupDosyalari('en')).toEqual(tumGrup);
    expect(grupDosyalari('tr')).toEqual(tumGrup);
    expect(Object.keys(manifest.grup).sort()).toEqual(tumGrup);
    for (const g of tumGrup) expect([g, manifest.grup[g]]).toEqual([g, Object.keys(katalog.en[g]).length]);
  });

  it.each(DILLER)('A4 · geri çevirim %s: JSON + özgün belirteç → iOS ham değer, bayt bayt', (dil) => {
    const ayrisan: string[] = [];
    for (const [tam, ham] of ios[dil]) {
      const [, g, ...geri] = tam.split('.');
      const k = katalogAnahtari(g, geri.join('.'));
      const deger = katalog[dil][g]?.[k];
      if (deger === undefined) {
        ayrisan.push(`${tam}: JSON'da yok`);
        continue;
      }
      const geriIos = iosaGeri(deger, manifest.yerTutucu[`${g}:${k}`]?.[dil]);
      if (geriIos !== ham) ayrisan.push(`${tam}: «${geriIos}» ≠ «${ham}»`);
    }
    expect(ayrisan).toEqual([]);
  });

  it('A5 · bekleyen TR uydurulmaz: iOS TR\'de de TR JSON\'da da yok', () => {
    for (const b of bekleyen) {
      const [g, k] = [b.slice(0, b.indexOf(':')), b.slice(b.indexOf(':') + 1)];
      expect([b, ios.en.has(`sk.${g}.${k}`), ios.tr.has(`sk.${g}.${k}`), k in (katalog.tr[g] ?? {})]).toEqual([b, true, false, false]);
    }
  });

  it('A6 · onaysız TR gerçektir: iOS EN + iOS TR + TR JSON\'da var, bekleyen\'de yok', () => {
    const ayrisan = onaysiz
      .map((o) => {
        const [g, k] = [o.slice(0, o.indexOf(':')), o.slice(o.indexOf(':') + 1)];
        // Çoğul `K_one`/`K_other` iOS'ta K adıyla durur (stringsdict ayna işidir).
        const taban = k.replace(/_(one|other)$/, '');
        const tam = `sk.${g}.${`${g}:${taban}` in cogul ? taban : k}`;
        const iosGrubuDegil = !iosGrubu(tam);
        return [o, iosGrubuDegil || ios.en.has(tam), iosGrubuDegil || ios.tr.has(tam), k in (katalog.tr[g] ?? {}), bekleyen.includes(o)];
      })
      .filter((s) => s.slice(1).join() !== 'true,true,true,false');
    expect(ayrisan).toEqual([]);
  });

  it('A7 · çoğul: K yok; K_one + K_other EN/TR; EN one ≠ other; TR one = other; aynı {{pN}}; pN ilanlı; ilansız _one/_other yok', () => {
    const girdiler = Object.entries(cogul);
    expect(girdiler.length).toBeGreaterThan(0);
    const yer = (s: string | undefined) => [...new Set((s ?? '').match(/\{\{p\d+\}\}/g) ?? [])].sort();
    const ayrisan: string[] = [];
    for (const [gk, p] of girdiler) {
      const [g, k] = [gk.slice(0, gk.indexOf(':')), gk.slice(gk.indexOf(':') + 1)];
      for (const dil of DILLER) {
        const d = katalog[dil][g] ?? {};
        if (k in d) ayrisan.push(`${dil}/${gk}: çıplak K duruyor`);
        const [bir, cok] = [d[`${k}_one`], d[`${k}_other`]];
        if (bir === undefined || cok === undefined) {
          ayrisan.push(`${dil}/${gk}: _one/_other eksik`);
          continue;
        }
        if (yer(bir).join() !== yer(cok).join()) ayrisan.push(`${dil}/${gk}: one ${yer(bir)} ≠ other ${yer(cok)}`);
        if (!/^p\d+$/.test(p) || !bir.includes(`{{${p}}}`) || !cok.includes(`{{${p}}}`)) ayrisan.push(`${dil}/${gk}: sayı yer tutucusu {{${p}}} yok`);
        if (dil === 'en' && bir === cok) ayrisan.push(`en/${gk}: one = other (tekil yok)`);
        if (dil === 'tr' && bir !== cok) ayrisan.push(`tr/${gk}: one ≠ other (TR sayıdan sonra tekil)`);
      }
    }
    for (const dil of DILLER)
      for (const [g, d] of Object.entries(katalog[dil]))
        for (const k of Object.keys(d)) {
          const m = k.match(/^(.*)_(one|other)$/);
          if (m && !(`${g}:${m[1]}` in cogul)) ayrisan.push(`${dil}/${g}:${k}: cogul'da ilansız`);
        }
    expect(ayrisan).toEqual([]);
  });
});
