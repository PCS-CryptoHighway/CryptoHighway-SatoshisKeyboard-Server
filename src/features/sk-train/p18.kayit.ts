/**
 * TRAIN · P18 KAYIT DOĞRULAMA + `hist` BUDAMA — SAF (Blok 517 A4, 2026-10-27) —
 * KARAR-NOTU-517 §3 · KUYRUK 12b · `DENETIM-PILOT-P18-2026-10-27.md` NOT-D1/D2.
 *
 * Pilot (`icerik/pilotlar/P18-T095-birikimli-fark.html`) `hist`i sınırsız
 * büyütür ve yerel kaydı doğrulamadan yükler (:515). P18 Server kalıbı
 * geldiğinde kayıt bu modülden geçer. Geçersiz kayıt DÜŞER — uydurma düzeltme
 * yok. Pilot HTML'e dokunulmaz.
 *
 * Sabitler TEK KAYNAKTAN: `src/content/sk/train/dersler/p18.json` (P18-PLAN d1 K6, C-P18). Pilottan
 * kaynak izli değerler (WIN_MS :383 · SYMS :393 · READS :394) artık ders JSON'unda; burada ikinci kez
 * yazılmaz. Saklama penceresi de oradan türer: 7 gün = PIYASA_PENCERESI (672) × WIN_MS, tavan =
 * PIYASA_PENCERESI × sembol sayısı (2016) — P18 piyasa okumaları (plan §4 S7) ile aynı sayı.
 */
import p18Dersi from '../../content/sk/train/dersler/p18.json';

const SAB = p18Dersi.sabitler;

/** Pencere = bir 15 dk mum (P18:383 → p18.json WIN_MS). */
export const P18_WIN_MS: number = SAB.WIN_MS.deger;
/** P18:393 → p18.json SYMS */
export const P18_SYMS: readonly string[] = SAB.SYMS.deger.split(',');
/** P18:394 → p18.json READS */
export const P18_READS: readonly string[] = SAB.READS.deger.split(',');
/** Saklama: 7 gün; tavan 3 sembol × 96 pencere × 7 gün (NOT-D1) = p18.json PIYASA_PENCERESI × sembol sayısı. */
export const P18_HIST_GUN_MS: number = SAB.PIYASA_PENCERESI.deger * P18_WIN_MS;
export const P18_HIST_TAVAN: number = SAB.PIYASA_PENCERESI.deger * P18_SYMS.length;

/** Sembol ve okuma `p18.json`'daki listelerden doğrulanır (tip dizgi; değer kümesi JSON'da). */
export type P18Sym = string;
export type P18Okuma = string;
export type HistGirdisi = { W: number; sym: P18Sym; lost: true } | { W: number; sym: P18Sym; read: P18Okuma; pX: number; dX: number };

const nesne = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const symMi = (s: unknown): s is P18Sym => typeof s === 'string' && P18_SYMS.includes(s);
const okumaMi = (r: unknown): r is P18Okuma => typeof r === 'string' && P18_READS.includes(r);
const sonlu = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

/**
 * Pencere hizalı VE kapanmış: `W + WIN_MS ≤ simdi` (NOT-D2'nin `W < now`'ından
 * sıkı; pilot P18:583 `last = floor(now/WIN)·WIN − WIN` ⇒ `last + WIN ≤ now`).
 */
export function kapanmisPencere(W: unknown, simdi: number): W is number {
  return Number.isSafeInteger(W) && (W as number) % P18_WIN_MS === 0 && (W as number) + P18_WIN_MS <= simdi;
}

/** NOT-D2: `hist` girdisi geçerli mi. */
export function histGirdisiGecerli(x: unknown, simdi: number): boolean {
  if (!nesne(x) || !symMi(x.sym) || !kapanmisPencere(x.W, simdi)) return false;
  if (x.lost === true) return true;
  return okumaMi(x.read) && sonlu(x.pX) && sonlu(x.dX);
}

/**
 * NOT-D1: geçerli girdiler, `(sym, W)` başına tek (sonraki kazanır — pilot
 * `hist.set(W, x)` P18:515), `W ≥ simdi − 7 gün`, `W` sırasıyla, en çok 2016
 * (en yeniler kalır). Girdi biçimi korunur, yalnız bilinen alanlar taşınır.
 */
export function histBuda(girdiler: readonly unknown[], simdi: number): HistGirdisi[] {
  const tek = new Map<string, HistGirdisi>();
  for (const x of girdiler) {
    if (!histGirdisiGecerli(x, simdi)) continue;
    const g = x as Record<string, unknown> & { W: number; sym: P18Sym };
    if (g.W < simdi - P18_HIST_GUN_MS) continue;
    const anahtar = `${g.sym}|${g.W}`;
    tek.delete(anahtar);
    tek.set(anahtar, g.lost === true ? { W: g.W, sym: g.sym, lost: true } : { W: g.W, sym: g.sym, read: g.read as P18Okuma, pX: g.pX as number, dX: g.dX as number });
  }
  const sirali = [...tek.values()].sort((a, b) => a.W - b.W || P18_SYMS.indexOf(a.sym) - P18_SYMS.indexOf(b.sym));
  return sirali.slice(Math.max(0, sirali.length - P18_HIST_TAVAN));
}

/** `S.ev` kaydı geçerli mi (id P18:561 · W P18:558 · choice P18:512,548 · meas P18:500). */
export function evKaydiGecerli(e: unknown, simdi: number): boolean {
  if (!nesne(e) || !symMi(e.sym) || !kapanmisPencere(e.W, simdi)) return false;
  if (e.id !== `${e.W}-${e.sym}`) return false;
  if (!sonlu(e.t) || e.t > simdi) return false;
  if (!(e.choice === null || e.choice === 'none' || okumaMi(e.choice))) return false;
  if (typeof e.done !== 'boolean') return false;
  if (e.meas !== undefined && e.meas !== null) {
    if (!nesne(e.meas) || !okumaMi(e.meas.read) || !sonlu(e.meas.pX) || !sonlu(e.meas.dX)) return false;
  }
  return true;
}
