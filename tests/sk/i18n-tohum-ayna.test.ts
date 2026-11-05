/**
 * SK I18N EVİ ↔ iOS AYNASI — kaynak Server, iOS ayna (2026-09-30 · yön 2026-11-05)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Neden: `sk_i18n_parite_guard.py` yalnız Server içini (EN = TR) ölçer; bu süit
 * Server evini ve iOS aynasını ölçer. YÖN (EL-KITABI «i18n yönü», 2026-11-05):
 * her `sk.*` metni önce Server kataloğunda doğar, iOS `ayna.py --i18n` ile
 * çeker. Server önce indiğinde iOS bir süre GERİDE kalır — bu kusur değildir;
 * süit kırmızıya yalnız gerçek ihlalde düşer:
 *   · aynası GÜNCEL dosyada (iOS `AYNA.json › i18n.kaynakOzet` = bugünkü Server
 *     dosyasının sha256'sı) iOS satırı Server baytından sapıyor (iOS'ta elle
 *     değişen satır) ya da iOS'ta Server'da olmayan anahtar var (iOS'ta doğan metin);
 *   · iOS'ta Server'da hiç olmayan grup var ve ayna kaydı da yok.
 * Ayna GERİDE (özet ≠) olan dosya iOS tarafının işidir (`sk_i18n_ayna_guard` E).
 *
 *   A1 üreteç `--denetle`: çıkış 0 · manifest fark 0 · iOS ihlal 0
 *   A2 sayım: manifest anahtar = Σ grup = EN JSON; TR JSON + bekleyen = EN;
 *      aynası güncel her dosyada iOS satır sayısı = Server anahtar sayısı (çoğul K)
 *   A3 grup kümesi: EN dosyaları = TR dosyaları = manifest; iOS grubu Server'da
 *      ya da ayna kaydında var
 *   A4 bayt bayt (üreteçten BAĞIMSIZ): aynası güncel dosyada JSON + manifest
 *      özgün belirteç → iOS ham değeri; iOS'ta fazla anahtar yok. Vakum: güncel
 *      dosya sayısı > 0
 *   A5 bekleyen TR uydurulmaz: EN JSON'da var, TR JSON'da yok, iOS TR'de de yok (ayna durumundan
 *      bağımsız: iOS TR'de satır varsa TR Server'dan düşmüştür)
 *   A6 onaysız TR gerçektir (Blok 104, KARAR 81): EN + TR JSON'da var, bekleyen'de
 *      yok; aynası güncelse iOS EN ve TR'de de var
 *   A7 çoğul (Blok 166): manifest › `i18n.cogul` = {"grup:K": "pN"}. Katalogda
 *      K yok; `K_one` + `K_other` EN'de ve TR'de var (i18next v4). EN one ≠
 *      other, TR one = other, aynı `{{pN}}` kümesi, ilan edilen pN değerde var;
 *      `_one`/`_other` ile biten her anahtar `cogul`da ilanlı.
 *   N1 NÖBET «üreteç Server'da doğan grubu ezmez»: kopya ağaçta, her Server
 *      baytından sapan sahte bir iOS'la yazım koşusu → katalog dosyaları ve
 *      dosya listesi bayt bayt aynı, manifest aynı; kaynakta katalog yazan /
 *      silen çağrı yok (tek yazım MANIFEST)
 *   N2 aynı sahte iOS «güncel» kayıtla → `--denetle` ihlal (elle değişen satır
 *      yakalanır); «eski» kayıtla → ihlal 0, hepsi geride (Server önce = kırmızı değil)
 *
 * Çoğul eşlemesi: iOS `.strings` K = katalog `K_other` (stringsdict ayna işidir).
 * iOS kaynağı: `CHW_IOS_KOK` (varsayılan bu ağaçtaki `IOS` klonu); `CHW_IOS_REF`
 * verilirse o commit'ten `git show` ile okunur (çalışma ağacı değişmez).
 * iOS yoksa süit KIRMIZIDIR ("ölçülemedi" ≠ temiz), atlanmaz.
 */
import { createHash } from 'crypto';
import { execFileSync, spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

const KOK = path.resolve(__dirname, '../..');
const TOHUM = path.join(KOK, 'tools/sk-icerik/i18n-tohum.mjs');
const EV = path.join(KOK, 'src/content/sk/i18n');
const MANIFEST = path.join(KOK, 'src/content/sk/index.json');
const IOS_KOK = process.env.CHW_IOS_KOK ?? path.join(__dirname, '../../../IOS');
const IOS_REF = process.env.CHW_IOS_REF || null;
const IOS_AYNA = 'CryptoHighway/SK/Bilgi/icerik/AYNA.json';
const DILLER = ['en', 'tr'] as const;
type Dil = (typeof DILLER)[number];

const SATIR = /^\s*"(sk\.[^"]+)"\s*=\s*"((?:[^"\\]|\\.)*)"\s*;\s*$/;
const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');

function iosOku(goreli: string): string {
  if (IOS_REF) {
    return execFileSync('git', ['-C', IOS_KOK, 'show', `${IOS_REF}:${goreli}`], { encoding: 'utf8', maxBuffer: 64 << 20 });
  }
  const yol = path.join(IOS_KOK, goreli);
  if (!fs.existsSync(yol)) throw new Error(`ölçülemedi: ${yol} yok (CHW_IOS_KOK?) — temiz DEĞİL`);
  return fs.readFileSync(yol, 'utf8');
}

/** iOS `sk.*` → Map(tam anahtar → HAM değer, kaçışlar çözülmeden). */
function iosHam(dil: Dil): Map<string, string> {
  const m = new Map<string, string>();
  for (const s of iosOku(`CryptoHighway/Localization/${dil}.lproj/Localizable.strings`).split('\n')) {
    const e = s.match(SATIR);
    if (e) m.set(e[1], e[2]);
  }
  return m;
}

const json = (p: string) => JSON.parse(fs.readFileSync(p, 'utf8'));
const grupDosyalari = (dil: Dil, ev = EV) =>
  fs.readdirSync(path.join(ev, dil)).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort();

/** JSON değeri → iOS `.strings` ham değeri (ayna.py `iosa` ile aynı kural). */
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

describe('SK i18n evi (kaynak Server) ↔ iOS aynası', () => {
  const ios = { en: iosHam('en'), tr: iosHam('tr') };
  const kayit: Record<string, string> = JSON.parse(iosOku(IOS_AYNA)).i18n?.kaynakOzet ?? {};
  const manifest = json(MANIFEST).i18n;
  const katalog: Record<Dil, Record<string, Record<string, string>>> = { en: {}, tr: {} };
  for (const dil of DILLER) for (const g of grupDosyalari(dil)) katalog[dil][g] = json(path.join(EV, dil, `${g}.json`));
  const bekleyen: string[] = manifest.bekleyen?.tr ?? [];
  const onaysiz: string[] = manifest.onaysiz?.tr ?? [];
  const say = (dil: Dil) => Object.values(katalog[dil]).reduce((t, d) => t + Object.keys(d).length, 0);
  const cogul: Record<string, string> = manifest.cogul ?? {};
  /** Aynası güncel mi: iOS kaydındaki özet = bugünkü Server dosyasının sha256'sı. */
  const guncel = (dil: Dil, g: string) => {
    const yol = path.join(EV, dil, `${g}.json`);
    return fs.existsSync(yol) && kayit[`${dil}/${g}.json`] === sha(fs.readFileSync(yol));
  };
  /** Server anahtarı → iOS tam anahtarı (çoğulda `K_one` iOS'ta yok, `K_other` → K). */
  const iosAdi = (g: string, k: string): string | null => {
    const m = k.match(/^(.*)_(one|other)$/);
    if (m && `${g}:${m[1]}` in cogul) return m[2] === 'other' ? `sk.${g}.${m[1]}` : null;
    return `sk.${g}.${k}`;
  };
  const iosGrubundaki = (dil: Dil, g: string) => [...ios[dil].keys()].filter((t) => t.split('.')[1] === g);

  it('A1 · üreteç --denetle: çıkış 0, manifest fark 0, iOS ihlal 0', () => {
    const argv = [TOHUM, '--denetle', ...(IOS_REF ? ['--ref', IOS_REF] : [])];
    const r = spawnSync(process.execPath, argv, { encoding: 'utf8', env: { ...process.env, CHW_IOS_KOK: IOS_KOK } });
    const ozet = JSON.parse(r.stdout.trim().split('\n').pop() ?? '{}');
    expect({ cikis: r.status, fark: ozet.fark, ihlal: ozet.ios?.ihlal, stderr: r.stderr.trim() }).toEqual({ cikis: 0, fark: 0, ihlal: 0, stderr: '' });
  });

  it('A2 · sayım: manifest = Σ grup = EN JSON; TR JSON + bekleyen = EN; güncel aynada iOS = Server', () => {
    const toplam = Object.values(manifest.grup as Record<string, number>).reduce((t, n) => t + n, 0);
    expect({ manifest: manifest.anahtar, grupToplami: toplam, trJsonArtiBekleyen: say('tr') + bekleyen.length }).toEqual({
      manifest: say('en'),
      grupToplami: say('en'),
      trJsonArtiBekleyen: say('en'),
    });
    const ayrisan: string[] = [];
    for (const dil of DILLER)
      for (const g of Object.keys(katalog[dil])) {
        if (!guncel(dil, g)) continue;
        const server = Object.keys(katalog[dil][g]).map((k) => iosAdi(g, k)).filter(Boolean).length;
        const iosN = iosGrubundaki(dil, g).length;
        if (server !== iosN) ayrisan.push(`${dil}/${g}: Server ${server} ≠ iOS ${iosN}`);
      }
    expect(ayrisan).toEqual([]);
  });

  it('A3 · grup kümesi: EN dosyaları = TR dosyaları = manifest; iOS grubu Server\'da ya da ayna kaydında', () => {
    const tumGrup = Object.keys(manifest.grup).sort();
    expect(grupDosyalari('en')).toEqual(tumGrup);
    expect(grupDosyalari('tr')).toEqual(tumGrup);
    for (const g of tumGrup) expect([g, manifest.grup[g]]).toEqual([g, Object.keys(katalog.en[g]).length]);
    const yabanci = DILLER.flatMap((dil) =>
      [...new Set([...ios[dil].keys()].map((t) => t.split('.')[1]))]
        .filter((g) => !tumGrup.includes(g) && !kayit[`${dil}/${g}.json`])
        .map((g) => `${dil}/${g}: iOS'ta doğan grup`),
    );
    expect(yabanci).toEqual([]);
  });

  it.each(DILLER)('A4 · bayt bayt %s: aynası güncel dosyada JSON + özgün belirteç → iOS ham; iOS fazlası yok', (dil) => {
    const ayrisan: string[] = [];
    let olculen = 0;
    for (const [g, d] of Object.entries(katalog[dil])) {
      if (!guncel(dil, g)) continue;
      olculen++;
      const bekle = new Set<string>();
      for (const [k, v] of Object.entries(d)) {
        const tam = iosAdi(g, k);
        if (!tam) continue;
        bekle.add(tam);
        const ham = ios[dil].get(tam);
        const geri = iosaGeri(v, manifest.yerTutucu[`${g}:${k}`]?.[dil]);
        if (ham === undefined) ayrisan.push(`${tam}: iOS'ta yok`);
        else if (geri !== ham) ayrisan.push(`${tam}: «${geri}» ≠ «${ham}»`);
      }
      for (const tam of iosGrubundaki(dil, g)) if (!bekle.has(tam)) ayrisan.push(`${tam}: iOS'ta var, Server'da yok`);
    }
    expect(olculen).toBeGreaterThan(10); // vakum: ayna gerçekten ölçüldü
    expect(ayrisan).toEqual([]);
  });

  it('A5 · bekleyen TR uydurulmaz: EN JSON\'da var, TR JSON\'da yok, iOS TR\'de de yok (ayna durumundan bağımsız)', () => {
    // Server önce inen yeni EN anahtarının iOS TR'si de yoktur; iOS TR'de satır varsa TR Server'dan düşmüştür (eksiltme).
    for (const b of bekleyen) {
      const [g, k] = [b.slice(0, b.indexOf(':')), b.slice(b.indexOf(':') + 1)];
      expect([b, k in (katalog.en[g] ?? {}), k in (katalog.tr[g] ?? {}), ios.tr.has(iosAdi(g, k) ?? `sk.${g}.${k.replace(/_one$/, '')}`)]).toEqual([b, true, false, false]);
    }
  });

  it('A6 · onaysız TR gerçektir: EN + TR JSON\'da var, bekleyen\'de yok; ayna güncelse iOS EN + TR\'de de var', () => {
    const ayrisan = onaysiz
      .map((o) => {
        const [g, k] = [o.slice(0, o.indexOf(':')), o.slice(o.indexOf(':') + 1)];
        const tam = iosAdi(g, k) ?? iosAdi(g, k.replace(/_one$/, '_other'));
        const iosEn = !guncel('en', g) || ios.en.has(tam ?? '');
        const iosTr = !guncel('tr', g) || ios.tr.has(tam ?? '');
        return [o, k in (katalog.en[g] ?? {}), k in (katalog.tr[g] ?? {}), iosEn, iosTr, bekleyen.includes(o)];
      })
      .filter((s) => s.slice(1).join() !== 'true,true,true,true,false');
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

describe('SK i18n nöbeti · üreteç Server\'da doğan grubu ezmez', () => {
  let kopya: string;
  let sahteIos: string;
  const KOPYA_EV = () => path.join(kopya, 'src/content/sk/i18n');
  const KOPYA_MAN = () => path.join(kopya, 'src/content/sk/index.json');
  /** Ağacın bütün dosyaları → {göreli yol: sha256}. */
  const parmakIzi = (kok: string) => {
    const iz: Record<string, string> = {};
    for (const dil of DILLER)
      for (const f of fs.readdirSync(path.join(kok, dil)).sort()) iz[`${dil}/${f}`] = sha(fs.readFileSync(path.join(kok, dil, f)));
    return iz;
  };
  /**
   * Sahte iOS: `dogru` = Server'ın tam aynası (ayna.py çevirimi) + bir iOS'ta doğan anahtar;
   * `bozuk` = her satır «ESKİ …», `pending` grubu hiç yok, aynı iOS'ta doğan anahtar.
   * `kayitGuncel`: AYNA.json özetleri bugünkü Server dosyaları mı (güncel) yoksa eski mi.
   */
  const sahteIosYaz = (kip: 'dogru' | 'bozuk', kayitGuncel: boolean) => {
    const man = json(MANIFEST).i18n;
    for (const dil of DILLER) {
      const satirlar: string[] = [];
      for (const g of grupDosyalari(dil)) {
        if (kip === 'bozuk' && g === 'pending') continue; // iOS'ta hiç olmayan grup
        for (const [k, v] of Object.entries(json(path.join(EV, dil, `${g}.json`)) as Record<string, string>)) {
          const m = k.match(/^(.*)_(one|other)$/);
          const tam = m && `${g}:${m[1]}` in man.cogul ? (m[2] === 'other' ? `sk.${g}.${m[1]}` : null) : `sk.${g}.${k}`;
          if (!tam) continue;
          satirlar.push(`"${tam}" = "${kip === 'dogru' ? iosaGeri(v, man.yerTutucu[`${g}:${k}`]?.[dil]) : `ESKİ ${g}`}";`);
        }
      }
      satirlar.push('"sk.m3.iosta.dogan" = "IOS BORN";');
      const yer = path.join(sahteIos, `CryptoHighway/Localization/${dil}.lproj`);
      fs.mkdirSync(yer, { recursive: true });
      fs.writeFileSync(path.join(yer, 'Localizable.strings'), satirlar.join('\n') + '\n');
    }
    const kaynakOzet: Record<string, string> = {};
    for (const [f, h] of Object.entries(parmakIzi(EV))) kaynakOzet[f] = kayitGuncel ? h : `eski-${h}`;
    const ayna = path.join(sahteIos, IOS_AYNA);
    fs.mkdirSync(path.dirname(ayna), { recursive: true });
    fs.writeFileSync(ayna, JSON.stringify({ i18n: { kaynakOzet } }));
  };
  const kos = (...arg: string[]) => {
    const env: NodeJS.ProcessEnv = { ...process.env, CHW_IOS_KOK: sahteIos };
    delete env.CHW_IOS_REF;
    return spawnSync(process.execPath, [path.join(kopya, 'tools/sk-icerik/i18n-tohum.mjs'), ...arg], { encoding: 'utf8', env });
  };

  beforeAll(() => {
    kopya = fs.mkdtempSync(path.join(os.tmpdir(), 'sk-i18n-kopya-'));
    sahteIos = fs.mkdtempSync(path.join(os.tmpdir(), 'sk-i18n-sahte-ios-'));
    fs.mkdirSync(path.join(kopya, 'tools/sk-icerik'), { recursive: true });
    fs.copyFileSync(TOHUM, path.join(kopya, 'tools/sk-icerik/i18n-tohum.mjs'));
    fs.cpSync(EV, KOPYA_EV(), { recursive: true });
    fs.copyFileSync(MANIFEST, KOPYA_MAN());
  });
  afterAll(() => {
    fs.rmSync(kopya, { recursive: true, force: true });
    fs.rmSync(sahteIos, { recursive: true, force: true });
  });

  it('N1 · yazım koşusu her baytı bozuk iOS\'la: katalog + dosya listesi + manifest bayt bayt aynı', () => {
    sahteIosYaz('bozuk', true);
    const once = parmakIzi(KOPYA_EV());
    const manOnce = sha(fs.readFileSync(KOPYA_MAN()));
    const r = kos();
    expect([r.status, r.stderr.trim()]).toEqual([0, '']);
    expect(parmakIzi(KOPYA_EV())).toEqual(once);
    expect(sha(fs.readFileSync(KOPYA_MAN()))).toBe(manOnce);
    expect(Object.keys(once).length).toBe(2 * Object.keys(json(MANIFEST).i18n.grup).length); // vakum
  });

  it('N1 · kaynakta katalog yazan/silen çağrı yok: tek yazım MANIFEST\'e', () => {
    const kaynak = fs.readFileSync(TOHUM, 'utf8');
    expect(kaynak.match(/\b(unlinkSync|rmSync|rmdirSync|renameSync|copyFileSync|cpSync|mkdirSync|appendFileSync|createWriteStream)\b/g)).toBeNull();
    expect(kaynak.match(/writeFileSync\(/g)).toEqual(['writeFileSync(']);
    expect(kaynak).toMatch(/writeFileSync\(MANIFEST,/);
  });

  it('N2 · ayna güncel: tam ayna + bir iOS\'ta doğan anahtar → ihlal (EN + TR); bozuk satırlar → hepsi ihlal', () => {
    sahteIosYaz('dogru', true);
    const tek = kos('--denetle');
    const o0 = JSON.parse(tek.stdout.trim().split('\n').pop() ?? '{}');
    expect([tek.status, o0.fark, o0.ios.ihlal, o0.ios.guncel]).toEqual([1, 0, 2, 2 * Object.keys(json(MANIFEST).i18n.grup).length]);
    expect(tek.stderr.split('\n').map((l) => l.trim()).filter(Boolean)).toEqual([
      "✗ en/m3.json (ayna güncel) sk.m3.iosta.dogan: iOS'ta var, Server'da yok",
      "✗ tr/m3.json (ayna güncel) sk.m3.iosta.dogan: iOS'ta var, Server'da yok",
    ]);

    sahteIosYaz('bozuk', true);
    const bozuk = kos('--denetle');
    const o1 = JSON.parse(bozuk.stdout.trim().split('\n').pop() ?? '{}');
    expect([bozuk.status, o1.fark]).toEqual([1, 0]);
    expect(o1.ios.ihlal).toBeGreaterThan(json(MANIFEST).i18n.anahtar); // her satır sapar
  });

  it('N2 · ayna geride (Server önce indi): bozuk iOS bile ihlal 0, her dosya geride — kırmızı değil', () => {
    sahteIosYaz('bozuk', false);
    const geride = kos('--denetle');
    const o2 = JSON.parse(geride.stdout.trim().split('\n').pop() ?? '{}');
    expect([geride.status, o2.fark, o2.ios.ihlal, o2.ios.guncel, geride.stderr.trim()]).toEqual([0, 0, 0, 0, '']);
    expect(Object.keys(o2.ios.geride).length).toBe(2 * Object.keys(json(MANIFEST).i18n.grup).length);
  });
});
