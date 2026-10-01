/**
 * PERF KIRILIMI — `perf-taban-oku.ts`in SAF yarısı (M5 S6-d, 2026-10-01)
 *
 * ═══ NİYE VAR ═════════════════════════════════════════════════════════════
 * KAPI-1'in iki eski belgesi uzlaşmıyor: iOS `OLCUM.md` build 360'ta
 * min fps 107 / hitch medyan 14,5 diyor, Server `perf-yeniden-olcum`
 * build 348–380'de min fps 18–78 diyor. İkisi farklı PENCERE ve farklı
 * EKRAN üstünden okundu ve hiçbiri hangi ekranın neyi taşıdığını yazmadı.
 * Onarım dilimi ancak bir ADRESE açılır: "oyun kasıyor" bir cümle,
 * "build 2009'da şu ekran kasıyor" bir iş emri.
 *
 * ⇒ `--build <n>` tek build'i süzer, `--ekran` o build'in ekran × (min fps,
 *   hitch ORT, örnek sayısı) tablosunu basar ve `karne/kapi1/<n>.md`ye yazar.
 *
 * ═══ SAF ═════════════════════════════════════════════════════════════════
 * Bu dosya veritabanına DOKUNMAZ, `process.env` okumaz. Eşikler buraya
 * KOPYALANMAZ — `perf-taban-oku.ts:46-49`da durur ve parametre olarak gelir;
 * ikinci bir kopya bir gün ayrışacak iki gerçek olurdu. Tek yan etkili
 * fonksiyon `karneYaz`dır (dosya yazar) ve testte çağrılmaz.
 *
 * ═══ HÜKÜM KURALI — `perf-taban-oku` ile AYNEN ═══════════════════════════
 *   örnek < en az            → ÖLÇÜLEMEDİ (tek pencere bir taban değildir)
 *   hiçbir örnekte hitchOrt  → ÖLÇÜLEMEDİ (MAX'a ORTALAMA eşiği uygulanmaz)
 *   min fps ≥ eşik VE en kötü hitchOrt ≤ eşik → geçti; değilse kaldı.
 * Taban = en kötü gözlenen değer; medyan yalnız BİLGİDİR (iki eski belgenin
 * farkını açıklamak için), hüküm vermez.
 */
import fs from 'fs';
import path from 'path';

export type Esik = { minFps: number; hitchOrt: number; enAzOrnek: number };

/** `perf-taban-oku.ts`in `gecerli` dizisinin kırılımın okuduğu alt kümesi. */
export type KirilimOrnegi = {
  minFps: number;
  /** `hitchMsPerSec` — pencere MAX'ı; eşik UYGULANMAZ. */
  hitch: number;
  /** `hitchOrt` — Apple hitch time ratio karşılığı; eşik YALNIZ buna. */
  hitchOrt: number | null;
  ekran: string;
  faz: string;
};

export type Hukum = 'kaldi' | 'olculemedi' | 'gecti';

export type EkranSatiri = {
  ekran: string;
  n: number;
  minFps: number;
  minFpsMedyan: number;
  hitchOrtEnKotu: number | null;
  hitchOrtMedyan: number | null;
  /** hitchOrt taşıyan örnek sayısı (≤ n). */
  ortluN: number;
  hitchMaxEnKotu: number;
  /** `faz=acilis` örnek sayısı — hükümden düşülmez, bilgidir. */
  acilisN: number;
  /** hitchOrt > hitchMsPerSec + 0,05 olan örnek — hesap bozuk demektir. */
  tutarsizN: number;
  hukum: Hukum;
  neden: string;
};

export type Arguman =
  | { ok: true; yardim: boolean; build: string | null; ekran: boolean }
  | { ok: false; hata: string };

export const YARDIM = [
  'perf-taban-oku — KAPI-1 tabanını perf_sample örneklerinden okur (SALT OKUR).',
  '',
  'Kullanım:',
  '  npx tsx scripts/perf-taban-oku.ts [--build <n>] [--ekran]',
  '  bash scripts/perf-taban-oku.sh   [--build <n>] [--ekran]   (prod, tünel; Reader koşar)',
  '',
  'Bayraklar:',
  '  --build <n>   Yalnız bu build numarasının örnekleri (meta.build). Ör: --build 2009',
  '  --ekran       Ekran × min fps × hitch ORT × örnek sayısı tablosu;',
  '                karne/kapi1/<n>.md dosyasına yazılır. --build ister.',
  '  -h, --help    Bu metni basar; veritabanına bağlanmaz.',
  '',
  'Kurallar (değişmez):',
  '  • Hedef YEREL veritabanıysa ve PROD_OK=1 yoksa ÖLÇÜLEMEDİ (exit 1).',
  '  • Debug (dbg=1) ve simülatör (sim=1) örnekleri hükümden düşülür, sayılır.',
  '  • KAPI-1: min fps ≥ 110 VE hitch ORT ≤ 5 ms/s, ekran başına ≥ 3 örnek.',
  '  • Üretim okuması Reader\'ındır: DATABASE_URL=<prod> PROD_OK=1 ya da .sh.',
  '',
  'Çıkış: 0 KAPI-1 açık · 1 kapalı / ölçülemedi · 2 bozuk argüman.',
].join('\n');

/** Build numarası dosya adı olur — yalnız rakam (yol kaçışı yok). */
const BUILD_DESENI = /^\d{1,6}$/;

export function argumanlariOku(argv: readonly string[]): Arguman {
  let yardim = false;
  let build: string | null = null;
  let ekran = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') {
      yardim = true;
    } else if (a === '--ekran') {
      ekran = true;
    } else if (a === '--build' || a.startsWith('--build=')) {
      const deger = a === '--build' ? argv[++i] : a.slice('--build='.length);
      if (deger === undefined || !BUILD_DESENI.test(deger)) {
        return { ok: false, hata: `--build bir build NUMARASI ister (ör. 2009); gelen: ${deger ?? '(boş)'}` };
      }
      build = deger;
    } else {
      return { ok: false, hata: `bilinmeyen argüman: ${a}` };
    }
  }
  if (yardim) return { ok: true, yardim, build, ekran };
  if (ekran && build === null) {
    return {
      ok: false,
      hata: '--ekran tek build içindir (farklı build\'ler farklı koddur): --build <n> ver.',
    };
  }
  return { ok: true, yardim, build, ekran };
}

/** `meta.build` — iOS `FunnelTelemetry` `AuthTelemetry.appBuild ?? "?"` yollar. */
export function buildAl(meta: unknown): string {
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return '?';
  const b = (meta as Record<string, unknown>).build;
  return b === undefined || b === null || b === '' ? '?' : String(b);
}

/** Build → örnek sayısı, çoktan aza ("?" eşitlikte sonda). "Bu build'de örnek yok" diyen yol neyin VAR olduğunu da söyler. */
export function buildSayilari(metalar: readonly unknown[]): Array<[string, number]> {
  const m = new Map<string, number>();
  for (const meta of metalar) {
    const b = buildAl(meta);
    m.set(b, (m.get(b) ?? 0) + 1);
  }
  return [...m.entries()].sort(
    (a, b) => b[1] - a[1] || Number(a[0] === '?') - Number(b[0] === '?') || a[0].localeCompare(b[0]),
  );
}

function medyan(v: readonly number[]): number | null {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b);
  const o = Math.floor(s.length / 2);
  return s.length % 2 ? s[o] : (s[o - 1] + s[o]) / 2;
}

/** Tek bir örnek kümesinin satırı — ekran başına da, build geneli için de. */
export function kirilimSatiri(ekran: string, ornekler: readonly KirilimOrnegi[], esik: Esik): EkranSatiri {
  const n = ornekler.length;
  const fpsler = ornekler.map((x) => x.minFps);
  const ortlu = ornekler.filter((x) => x.hitchOrt !== null && Number.isFinite(x.hitchOrt));
  const ortlar = ortlu.map((x) => x.hitchOrt as number);
  const minFps = n ? Math.min(...fpsler) : NaN;
  const hitchOrtEnKotu = ortlar.length ? Math.max(...ortlar) : null;
  const tutarsizN = ortlu.filter((x) => (x.hitchOrt as number) > x.hitch + 0.05).length;

  let hukum: Hukum;
  let neden: string;
  if (n < esik.enAzOrnek) {
    hukum = 'olculemedi';
    neden = `${n} örnek < ${esik.enAzOrnek} — tek pencere taban değildir`;
  } else if (hitchOrtEnKotu === null) {
    hukum = 'olculemedi';
    neden = `hitchOrt yok — hitch yarısı yargılanamaz (min fps ${minFps})`;
  } else {
    const fpsGecti = minFps >= esik.minFps;
    const hitchGecti = hitchOrtEnKotu <= esik.hitchOrt;
    hukum = fpsGecti && hitchGecti ? 'gecti' : 'kaldi';
    const kusur: string[] = [];
    if (!fpsGecti) kusur.push(`min fps ${minFps} < ${esik.minFps}`);
    if (!hitchGecti) kusur.push(`hitch ORT ${hitchOrtEnKotu.toFixed(1)} > ${esik.hitchOrt}`);
    neden = kusur.length ? kusur.join(' · ') : 'eşik karşılanıyor';
  }
  if (tutarsizN > 0) neden += ` · TUTARSIZ ${tutarsizN} (ORT > MAX — hesap bozuk)`;

  return {
    ekran,
    n,
    minFps,
    minFpsMedyan: medyan(fpsler) ?? NaN,
    hitchOrtEnKotu,
    hitchOrtMedyan: medyan(ortlar),
    ortluN: ortlu.length,
    hitchMaxEnKotu: n ? Math.max(...ornekler.map((x) => x.hitch)) : NaN,
    acilisN: ornekler.filter((x) => x.faz === 'acilis').length,
    tutarsizN,
    hukum,
    neden,
  };
}

const HUKUM_SIRASI: Record<Hukum, number> = { kaldi: 0, olculemedi: 1, gecti: 2 };

/** Ekran × satır, en kötüden: kaldı → ölçülemedi → geçti; içinde min fps artan, hitch ORT azalan. */
export function ekranKirilimi(ornekler: readonly KirilimOrnegi[], esik: Esik): EkranSatiri[] {
  const gruplar = new Map<string, KirilimOrnegi[]>();
  for (const x of ornekler) {
    const k = x.ekran || '?';
    const g = gruplar.get(k);
    if (g) g.push(x);
    else gruplar.set(k, [x]);
  }
  return [...gruplar.entries()]
    .map(([ekran, g]) => kirilimSatiri(ekran, g, esik))
    .sort(
      (a, b) =>
        HUKUM_SIRASI[a.hukum] - HUKUM_SIRASI[b.hukum] ||
        a.minFps - b.minFps ||
        (b.hitchOrtEnKotu ?? -1) - (a.hitchOrtEnKotu ?? -1) ||
        a.ekran.localeCompare(b.ekran),
    );
}

const HUKUM_ETIKETI: Record<Hukum, string> = {
  gecti: '✅ geçti',
  kaldi: '🔴 kaldı',
  olculemedi: '⚪ ÖLÇÜLEMEDİ',
};

const ms = (x: number | null) => (x === null ? '—' : x.toFixed(1));
const fps = (x: number) => (Number.isFinite(x) ? String(Math.round(x * 10) / 10) : '—');
const hucre = (s: string) => s.replace(/\|/g, '\\|');

export type KarneGirdisi = {
  build: string;
  kaynak: { host: string; db: string; yerel: boolean };
  uretildi: Date;
  esik: Esik;
  sayim: { okunan: number; debug: number; sim: number; gecerli: number; cihaz: number };
  aralik: { ilk: Date; son: Date } | null;
  genel: EkranSatiri;
  satirlar: readonly EkranSatiri[];
};

export function karneMd(g: KarneGirdisi): string {
  const say = (h: Hukum) => g.satirlar.filter((s) => s.hukum === h).length;
  const satir = (s: EkranSatiri) =>
    `| ${hucre(s.ekran)} | ${s.n} | ${fps(s.minFps)} | ${fps(s.minFpsMedyan)} | ` +
    `${ms(s.hitchOrtEnKotu)} | ${ms(s.hitchOrtMedyan)} | ${s.ortluN}/${s.n} | ` +
    `${Number.isFinite(s.hitchMaxEnKotu) ? s.hitchMaxEnKotu.toFixed(1) : '—'} | ${s.acilisN} | ` +
    `${HUKUM_ETIKETI[s.hukum]} | ${hucre(s.neden)} |`;
  const baslik =
    '| ekran | örnek | min fps (en kötü) | min fps medyan | hitch ORT en kötü (ms/s) | ' +
    'hitch ORT medyan | hitchOrt taşıyan | hitch MAX en kötü (bilgi) | açılış örneği | hüküm | neden |';
  const ayrac = '|---|--:|--:|--:|--:|--:|--:|--:|--:|---|---|';

  return [
    `# KAPI-1 · build ${g.build} — ekran kırılımı`,
    '',
    `- **kaynak:** ${g.kaynak.host} / ${g.kaynak.db}${g.kaynak.yerel ? ' — ⚠ YEREL hedef (PROD_OK=1 ile okundu; taban DEĞİLDİR)' : ''}`,
    `- **üretildi:** ${g.uretildi.toISOString()} · \`npx tsx scripts/perf-taban-oku.ts --build ${g.build} --ekran\``,
    `- **örnek:** okunan ${g.sayim.okunan} · Debug düşülen ${g.sayim.debug} · simülatör düşülen ${g.sayim.sim} · ` +
      `geçerli ${g.sayim.gecerli} · cihaz ${g.sayim.cihaz}`,
    `- **aralık:** ${g.aralik ? `${g.aralik.ilk.toISOString()} → ${g.aralik.son.toISOString()}` : '—'}`,
    `- **eşik** (\`perf-taban-oku.ts:46-49\`): min fps ≥ ${g.esik.minFps} · hitch ORT ≤ ${g.esik.hitchOrt} ms/s · ` +
      `ekran başına ≥ ${g.esik.enAzOrnek} örnek`,
    '',
    '## Build geneli',
    '',
    baslik,
    ayrac,
    satir(g.genel),
    '',
    '## Ekran × (en kötüden)',
    '',
    g.satirlar.length ? baslik : '_Geçerli örnek yok — ekran tablosu ÖLÇÜLEMEDİ._',
    ...(g.satirlar.length ? [ayrac, ...g.satirlar.map(satir)] : []),
    '',
    `**Özet:** ${g.satirlar.length} ekran · kaldı ${say('kaldi')} · ölçülemedi ${say('olculemedi')} · geçti ${say('gecti')}`,
    '',
    '## Tanımlar',
    '',
    '- **min fps** = `minFps`: örneğin kendi ~30 sn penceresindeki en düşük fps. Tablo en kötüsünü alır (taban = en kötü gözlenen).',
    '- **hitch ORT** = `hitchOrt`: Apple *hitch time ratio* karşılığı. KAPI-1\'in hitch yarısı YALNIZ buna uygulanır.',
    '- **hitch MAX** = `hitchMsPerSec`: pencerenin en kötü 0,5 sn\'si. Eşik UYGULANMAZ; bilgidir.',
    '- **medyan** sütunları hüküm vermez; pencere tanımı farklı eski belgelerle kıyas içindir.',
    '- **açılış örneği** = `faz=acilis` (oturumun ilk ~30 sn\'si). `perf-taban-oku` gibi hükümden DÜŞÜLMEZ; sayısı bilgidir.',
    '- **ÖLÇÜLEMEDİ** ≠ geçti: az örnek ya da `hitchOrt` yoksa hüküm verilmez.',
    '',
  ].join('\n');
}

/** Konsol satırı — `--ekran` tablosunun kısa hâli. */
export function konsolSatiri(s: EkranSatiri): string {
  const bayrak = s.hukum === 'gecti' ? '✅' : s.hukum === 'kaldi' ? '🔴' : '⚪';
  return (
    `   ${bayrak} ${s.ekran.padEnd(28)} n=${String(s.n).padStart(3)} · ` +
    `min ${fps(s.minFps).padStart(5)} · ORT ${ms(s.hitchOrtEnKotu).padStart(5)} · ${s.neden}`
  );
}

/** Tek yan etkili fonksiyon: `<repo>/karne/kapi1/<build>.md`. Göreli yolu döner. */
export function karneYaz(build: string, md: string, kok: string = path.resolve(__dirname, '..')): string {
  if (!BUILD_DESENI.test(build)) throw new Error(`geçersiz build: ${build}`);
  const goreli = path.join('karne', 'kapi1', `${build}.md`);
  const yol = path.join(kok, goreli);
  fs.mkdirSync(path.dirname(yol), { recursive: true });
  fs.writeFileSync(yol, md);
  return goreli;
}
