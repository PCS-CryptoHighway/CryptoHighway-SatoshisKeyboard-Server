/**
 * ÇÖKÜŞ KARNESİ — temiz-kapanış oranı + MetricKit tanıları (P0-3'ün OKUMA yarısı).
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * NEDEN VAR (2026-09-04, F20.4)
 *
 * `Doctrine/ILK_OTURUM_CITA.md` (iOS) çıta tablosu satır 4 şöyle diyordu:
 * *"Crash-free sessions ≥%99.5 — Sıfır altyapı — Oran hesaplanamaz."* Altyapı
 * 08-06/08-16'da indi (temiz-kapanış bayrağı · `NSSetUncaughtExceptionHandler` ·
 * MetricKit) ve 08-16'dan beri prod'a yazıyor — ama ORANI hesaplayan bir alet
 * yoktu; sayı bu tarihte elle SQL'le çıktı. *"Bir kez koşan ölçüm, ölçüm
 * değildir"* (`scripts/funnel-report.ts`). Bu dosya onu TEKRARLANABİLİR kılar.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * 🔴 KURALLAR — her biri prod'da ÖLÇÜLMÜŞ bir tuzağın çivisidir
 *
 * K1 ORTAM ÖNCE, SAYI SONRA. Ham `unclean_shutdown` 910/1237 = "%74 ölüm"
 *    diyordu; 537'si simülatördeki XCUITest koşuları (her açılış öldürülür),
 *    100+'u `device-deploy.sh`in zorla kapattığı geliştirme telefonuydu.
 *    Gerçek cihaz (`dbg=0 && sim=0`): 264 açılış / 43 kirli = %84 temiz.
 *    Manşet YALNIZ `gercek` ortamdan hesaplanır; `sim=1` simülatör,
 *    `dbg=1` geliştirme, alan yoksa `bilinmiyor` (246 ve öncesi build'ler,
 *    111 satır). Aynı ders `funnel.service.ts`'te (`excludedSimulators`).
 * K2 PAYDA YOK ≠ %100. Açılış 0 ise oran `null`dur ve rapor "PAYDA YOK" der;
 *    1.0 basan bir rapor "hiç kimse gelmedi"yi "kimse çökmedi" diye okutur.
 * K3 `crash_diagnostic` satırında `build` PAZARLAMA sürümü olabilir ("1.2"):
 *    iOS `CrashDiagnostics.emit` 2026-09-04'e kadar `applicationVersion`ı
 *    `build` anahtarına yazıyor ve zarfın gerçek build'ini eziyordu (13
 *    çöküşün 13'ü "1.2"). '.' içeren build, build tablosuna GİRMEZ;
 *    `verKirliCokus` sayacında ADIYLA görünür. iOS düzeltmesi canlıya inince
 *    sayaç kendiliğinden 0'a iner — kural kalır (eski build'ler yazmaya devam eder).
 * K4 Sahne dağılımı (`stage`) ve cihaz yoğunluğu yalnız `gercek` ortamdan;
 *    `install_id` 8 karaktere kırpılır (rapor çıktısı kimlik taşımaz).
 * K5 BOŞ SONUÇ BİR CEVAP DEĞİLDİR (PK-surec-10): hiç satır yoksa bu bir
 *    bulgu değil ARIZADIR — script `exit 1` verir, "0" basmaz.
 *
 * HİÇBİR ŞEY YAZMAZ. Tek girdi `UiErrorLog` (`message = 'funnel <olay>'`).
 */
import prisma from '../../core/config/db';

export type Ortam = 'gercek' | 'gelistirme' | 'simulator' | 'bilinmiyor';
export const ORTAMLAR: readonly Ortam[] = ['gercek', 'gelistirme', 'simulator', 'bilinmiyor'];

/** Karnenin okuduğu olaylar — `FunnelTelemetry.FunnelEvent` ile aynı adlar. */
export const KARNE_OLAYLARI = [
  'app_launch',
  'unclean_shutdown',
  'crash_diagnostic',
  'uncaught_exception',
  'memory_warning',
] as const;
export type KarneOlayi = (typeof KARNE_OLAYLARI)[number];

export interface HamSatir {
  message: string;
  meta: unknown;
  createdAt: Date;
}

export interface OrtamOzeti {
  acilis: number;
  kirli: number;
  /** 1 − kirli/açılış; açılış 0 ⇒ null (K2). */
  temizOran: number | null;
  cokus: number;
  donma: number;
  bellekUyarisi: number;
  istisna: number;
}

export interface BuildSatiri {
  build: string;
  acilis: number;
  kirli: number;
  temizOran: number | null;
  cokus: number;
  donma: number;
}

export interface CrashKarnesi {
  since: Date;
  /** Okunan satır sayısı (tüm ortamlar). 0 ⇒ ARIZA (K5). */
  toplamSatir: number;
  ortamlar: Record<Ortam, OrtamOzeti>;
  gercek: {
    buildler: BuildSatiri[];
    sahneler: Array<{ stage: string; n: number }>;
    cihazlar: Array<{ cihaz: string; acilis: number; kirli: number }>;
    cihazSayisi: number;
    /**
     * K6 — ÇÖKÜŞÜN YERİ (2026-09-05, 20.17): iOS `CrashFrames` yalnız kendi
     * binary'mizin tepe ofsetini (`f0`, hex) + `fuuid` (dSYM eşleşmesi) gönderir.
     * Aynı (build, uuid, f0) = aynı satırda çöken kod. Sembolizasyon yalnız
     * bu Mac'teki dSYM ile: `atos -o … -arch arm64 -l 0x100000000 <0x100000000+ofset>`.
     */
    cerceveler: Array<{ build: string; uuid: string; f0: string; n: number }>;
    /** K6 — çerçeve taşıyan çöküş satırı sayısı (288 öncesi build'ler taşımaz). */
    cerceveliCokus: number;
  };
  /** K3 — `build`'i pazarlama sürümü olan crash satırları. */
  verKirliCokus: number;
  uyarilar: string[];
}

const metin = (v: unknown): string | undefined =>
  typeof v === 'string' ? v : typeof v === 'number' ? String(v) : undefined;

const metaOf = (satir: HamSatir): Record<string, unknown> =>
  satir.meta && typeof satir.meta === 'object' && !Array.isArray(satir.meta)
    ? (satir.meta as Record<string, unknown>)
    : {};

/** K1 — kaynağın kendi söylediği ortam. Sıra: simülatör > geliştirme > gerçek. */
export function ortamOf(meta: Record<string, unknown> | null | undefined): Ortam {
  const sim = metin(meta?.sim);
  const dbg = metin(meta?.dbg);
  if (sim === '1') return 'simulator';
  if (dbg === '1') return 'gelistirme';
  if (sim === '0' && dbg === '0') return 'gercek';
  return 'bilinmiyor';
}

/** K2 — payda yoksa oran YOKTUR. */
export function temizOran(acilis: number, kirli: number): number | null {
  if (acilis <= 0) return null;
  return Math.max(0, Math.min(1, 1 - kirli / acilis));
}

/** K3 — "1.2" gibi pazarlama sürümü ya da boş/`?` ⇒ build bilinmiyor. */
export function buildBilinmiyor(build: unknown): boolean {
  const b = metin(build);
  if (!b || b === '?') return true;
  return b.includes('.');
}

export function olayOf(message: string): KarneOlayi | null {
  if (!message.startsWith('funnel ')) return null;
  const ad = message.slice('funnel '.length);
  return (KARNE_OLAYLARI as readonly string[]).includes(ad) ? (ad as KarneOlayi) : null;
}

const bosOzet = (): OrtamOzeti => ({
  acilis: 0,
  kirli: 0,
  temizOran: null,
  cokus: 0,
  donma: 0,
  bellekUyarisi: 0,
  istisna: 0,
});

/** SAF — ham satırlardan karne. DB'ye dokunmaz; test bunu sınar. */
export function karneyiHesapla(satirlar: HamSatir[], since: Date): CrashKarnesi {
  const ortamlar = Object.fromEntries(ORTAMLAR.map((o) => [o, bosOzet()])) as Record<Ortam, OrtamOzeti>;
  const buildler = new Map<string, BuildSatiri>();
  const sahneler = new Map<string, number>();
  const cihazlar = new Map<string, { acilis: number; kirli: number }>();
  const cerceveler = new Map<string, number>(); // K6: "build|uuid|f0" → n
  let cerceveliCokus = 0;
  let verKirliCokus = 0;
  let toplamSatir = 0;

  const buildSatiri = (build: string): BuildSatiri => {
    let s = buildler.get(build);
    if (!s) {
      s = { build, acilis: 0, kirli: 0, temizOran: null, cokus: 0, donma: 0 };
      buildler.set(build, s);
    }
    return s;
  };

  for (const satir of satirlar) {
    const olay = olayOf(satir.message);
    if (!olay) continue;
    toplamSatir += 1;
    const meta = metaOf(satir);
    const ortam = ortamOf(meta);
    const ozet = ortamlar[ortam];
    const gercek = ortam === 'gercek';
    const build = metin(meta.build) ?? '?';
    const cihaz = (metin(meta.install_id) ?? '?').slice(0, 8);

    switch (olay) {
      case 'app_launch': {
        ozet.acilis += 1;
        if (gercek) {
          buildSatiri(build).acilis += 1;
          const c = cihazlar.get(cihaz) ?? { acilis: 0, kirli: 0 };
          c.acilis += 1;
          cihazlar.set(cihaz, c);
        }
        break;
      }
      case 'unclean_shutdown': {
        ozet.kirli += 1;
        if (gercek) {
          // Kirli kapanış ÖNCEKİ oturuma aittir: build'i `prev_build` söyler.
          buildSatiri(metin(meta.prev_build) ?? build).kirli += 1;
          const stage = metin(meta.stage) ?? 'unknown';
          sahneler.set(stage, (sahneler.get(stage) ?? 0) + 1);
          const c = cihazlar.get(cihaz) ?? { acilis: 0, kirli: 0 };
          c.kirli += 1;
          cihazlar.set(cihaz, c);
        }
        break;
      }
      case 'crash_diagnostic': {
        const kind = metin(meta.kind);
        if (kind === 'hang') {
          ozet.donma += 1;
          if (gercek) buildSatiri(build).donma += 1;
        } else {
          ozet.cokus += 1;
          if (buildBilinmiyor(build)) {
            verKirliCokus += 1; // K3 — build tablosuna GİRMEZ
          } else if (gercek) {
            buildSatiri(build).cokus += 1;
          }
          // K6 — çöküşün yeri: yalnız gerçek ortam, yalnız çerçeve taşıyan satır.
          const f0 = metin(meta.f0);
          if (gercek && f0 && /^0x[0-9a-f]{1,16}$/i.test(f0)) {
            cerceveliCokus += 1;
            const uuid = (metin(meta.fuuid) ?? '?').slice(0, 36);
            const anahtar = `${build}|${uuid}|${f0.toLowerCase()}`;
            cerceveler.set(anahtar, (cerceveler.get(anahtar) ?? 0) + 1);
          }
        }
        break;
      }
      case 'memory_warning':
        ozet.bellekUyarisi += 1;
        break;
      case 'uncaught_exception':
        ozet.istisna += 1;
        break;
    }
  }

  for (const o of ORTAMLAR) ortamlar[o].temizOran = temizOran(ortamlar[o].acilis, ortamlar[o].kirli);
  const buildListesi = [...buildler.values()]
    .map((b) => ({ ...b, temizOran: temizOran(b.acilis, b.kirli) }))
    .sort((a, b) => a.build.localeCompare(b.build, undefined, { numeric: true }));
  const sahneListesi = [...sahneler.entries()]
    .map(([stage, n]) => ({ stage, n }))
    .sort((a, b) => b.n - a.n);
  const cihazListesi = [...cihazlar.entries()]
    .map(([cihaz, v]) => ({ cihaz, ...v }))
    .sort((a, b) => b.kirli - a.kirli || b.acilis - a.acilis)
    .slice(0, 5);

  const uyarilar: string[] = [];
  const g = ortamlar.gercek;
  if (g.acilis === 0) uyarilar.push('PAYDA YOK — gerçek cihazdan (dbg=0 sim=0) hiç açılış gelmedi; oran hesaplanamaz');
  if (verKirliCokus > 0)
    uyarilar.push(
      `${verKirliCokus} çöküş satırının build'i pazarlama sürümü ("1.2" gibi) — hangi build çöktü bilinmiyor; iOS CrashDiagnostics düzeltmesi canlıya inene dek sürer`,
    );
  if (g.kirli > 0 && g.bellekUyarisi === 0)
    uyarilar.push('gerçek cihazda kirli kapanış var ama bellek uyarısı 0 — OOM hipotezi bu veriyle doğrulanamaz (delegate yolu ayrıca kanıtlanmalı)');
  const cerceveListesi = Array.from(cerceveler.entries())
    .map(([k, n]) => {
      const [build, uuid, f0] = k.split('|');
      return { build, uuid, f0, n };
    })
    .sort((a, b) => b.n - a.n)
    .slice(0, 5);
  if (g.cokus > 0 && cerceveliCokus === 0)
    uyarilar.push(
      `${g.cokus} gerçek çöküşün hiçbiri çerçeve (f0/fuuid) taşımıyor — 288 öncesi build ya da CrashFrames yolu ölü; "nerede çöktü" bu veriyle bilinemez (K6)`,
    );
  if (g.kirli > 0 && cihazListesi.length > 0 && cihazListesi[0].kirli * 2 > g.kirli)
    uyarilar.push(`kirli kapanışların yarıdan fazlası tek cihazda (${cihazListesi[0].cihaz}: ${cihazListesi[0].kirli}/${g.kirli}) — kohort değil, cihaz teşhisi`);

  return {
    since,
    toplamSatir,
    ortamlar,
    gercek: {
      buildler: buildListesi,
      sahneler: sahneListesi,
      cihazlar: cihazListesi,
      cihazSayisi: cihazlar.size,
      cerceveler: cerceveListesi,
      cerceveliCokus,
    },
    verKirliCokus,
    uyarilar,
  };
}

/** Yükleyici — yalnız karnenin olaylarını okur (indeks: `[message, createdAt]`). */
export async function crashKarnesi(sinceDays = 30): Promise<CrashKarnesi> {
  const since = new Date(Date.now() - sinceDays * 24 * 60 * 60 * 1000);
  const satirlar = await prisma.uiErrorLog.findMany({
    where: {
      message: { in: KARNE_OLAYLARI.map((o) => `funnel ${o}`) },
      createdAt: { gte: since },
    },
    select: { message: true, meta: true, createdAt: true },
  });
  return karneyiHesapla(satirlar, since);
}
