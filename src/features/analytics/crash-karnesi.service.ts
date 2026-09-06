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
 * K1' (2026-09-05, 20.18) ORTAM INSTALL DÜZEYİNDE. K1'in "%84 temiz" manşeti de
 *    kirliydi: `dbg` derleme zamanı sabit, `device-deploy.sh --release` geliştirme
 *    telefonuna Release kurunca dbg=0 gidiyor ve `devicectl process terminate`in
 *    ön-plan öldürmeleri "gerçek kirli kapanış" sayılıyordu — 30 günde 43 kirlinin
 *    43'ü iki geliştirme telefonu; dış oyuncu 85 açılış / 1 kirli. Kural: pencerede
 *    bir kez bile sim=1/dbg=1/dev=1 yazan install'ın TÜM satırları o ortama gider.
 * K6 (20.17) ÇÖKÜŞÜN YERİ: (build, uuid, f0) sayımı — iOS yalnız kendi binary ofsetlerini yollar.
 * K7 (20.18) MetricKit `MXAppExitMetric` çıkış sayaçları (OOM'un dürüst sayacı):
 *    kirli kapanış var ama bellek çıkışı 0 ise "OOM değil" VERİYLE söylenir.
 *
 * HİÇBİR ŞEY YAZMAZ. Tek girdi `UiErrorLog` (`message = 'funnel <olay>'`).
 */
import prisma from '../../core/config/db';

export type Ortam = 'gercek' | 'gelistirme' | 'simulator' | 'apple' | 'bilinmiyor';
export const ORTAMLAR: readonly Ortam[] = ['gercek', 'gelistirme', 'simulator', 'apple', 'bilinmiyor'];

/** Karnenin okuduğu olaylar — `FunnelTelemetry.FunnelEvent` ile aynı adlar. */
/**
 * K9 karar tabanı (20.40): bu sayının ALTINDA `qd=0` bir HÜKÜM değildir.
 * 50, "bir avuç oturum" ile "ölçüm" arasındaki en küçük dürüst sınır olarak
 * seçildi; sayının kendisi bir tahmindir ve TESTTE yaşar (bayatlayamaz).
 */
export const K9_TABAN = 50;

export const KARNE_OLAYLARI = [
  'app_launch',
  'unclean_shutdown',
  'crash_diagnostic',
  'uncaught_exception',
  'memory_warning',
  'app_exit',
  // K9 (20.40) — oturum sonu zarfı `qf`/`qd` taşır: kuyruktan giden ve
  // 25 sn+ eski diye DÜŞEN vuruş sayısı. Düşen vuruş oyuncuya SÖYLENMİYOR.
  'lfa_session_end',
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
  /** K7 — MetricKit `MXAppExitMetric` birikimli çıkış sayıları (payload başına 24 s pencere; toplanır). */
  cikis: CikisSayaci;
}

export interface CikisSayaci {
  payload: number;
  fgMem: number;
  fgWatchdog: number;
  fgAbnormal: number;
  fgBadAccess: number;
  fgIllegal: number;
  fgNormal: number;
  bgMem: number;
  bgPressure: number;
  bgWatchdog: number;
  bgAbnormal: number;
}

/**
 * K1‴ — DAVRANIŞSAL KOHORT (2026-09-06, 20.27).
 *
 * Ölçüldü: 45 günde "gerçek" kovasındaki 133 install'ın 120'si TEK AÇILIŞ
 * (uygulamayı bir kez açıp bir daha dönmemiş) ve 21 donmanın 21'i o kovada;
 * uygulamayı İKİNCİ kez açan 13 install'da 129 açılış / 0 donma. Tek-açılış
 * kohortunun imzası ⑮'te ölçülen Apple beta-inceleme otomasyonunun kendisidir
 * (tek oturum, 1,9-4,2 dk, aynı oturumda `apple.1000` + `gid.-1` + `firebase.17004`
 * — bir insan üç sağlayıcıyı birden denemez, bir otomasyon dener; her install
 * ayrı bir build).
 *
 * `src=apple` damgası (K1'') yalnız 290 SONRASI satırlara vurulabildi (ingest'te
 * IP'den; IP saklanmıyor, geçmişe uygulanamaz). Bu yüzden ayrım DAVRANIŞTAN
 * türetilir: dönmek insanın işaretidir. Manşet YALNIZ dönen oyuncudan okunur —
 * yoksa "gerçek oyuncuda 21 donma" gibi bir cümle, hiç oyuncu olmayan bir
 * kovadan doğar.
 */
export interface KohortOzeti {
  /** kohorttaki install sayısı */
  install: number;
  acilis: number;
  kirli: number;
  temizOran: number | null;
  cokus: number;
  donma: number;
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
    /** K1‴ — dönen (>=2 açılış) ve tek-açılış kohortları; manşet DÖNEN'den okunur. */
    kohort: { donen: KohortOzeti; tekAcilis: KohortOzeti };
    /**
     * K8 — DONMANIN SAHNESİ (2026-09-06, 20.27): donmadan önceki SON huni olayı.
     * ⚠ Bu sahnenin ADI donmanın YERİ değildir, ZAMANIDIR (⑰ dersi: `stage` son
     * bayraktır) — huniye olay yazmayan ekranlarda etiket donup kalır.
     */
    donmaSahneleri: Array<{ stage: string; n: number }>;
  };
  /**
   * K9 — DÜŞEN KUYRUK VURUŞU (2026-09-06, 20.40). Bağlantı koptuğunda vuruşlar
   * telefonda kuyruğa girer; 25 sn'den fazla bekleyen GÖNDERİLMEDEN düşürülür ve
   * oyuncuya HİÇBİR ŞEY söylenmez (ağırlık 1: sessiz kayıp).
   *
   * 🔴 BU SATIRIN OKUNMA KURALI — "0" TEK BAŞINA TEMİZ DEMEK DEĞİLDİR.
   * Sayaçlar yalnız v3 zarfında (build 297+) var. 2026-09-06 ölçümü: 2.703
   * oturum-sonu satırının **2'si** v3'tü ve ikisinde de qd=0 — bu "kusur yok"
   * değil "TABAN YETERSİZ"dir. Karar ancak `v3Oturum >= K9_TABAN` iken verilir;
   * altında `hukum = 'TABAN YETERSİZ'` basılır ([[feedback_vakum_basari]]).
   */
  dusenVurus: {
    /** v3 zarfı taşıyan oturum sonu sayısı (KARAR TABANI). */
    v3Oturum: number;
    /** Kuyruktan gerçekten giden vuruş toplamı. */
    qfToplam: number;
    /** 25 sn+ eski diye DÜŞEN vuruş toplamı. */
    qdToplam: number;
    /** İçinde en az bir düşen vuruş olan oturum sayısı. */
    qdVarOturum: number;
    hukum: 'TABAN YETERSİZ' | 'TEMİZ' | 'SESSİZ KAYIP';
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
  // K1'' (2026-09-05, HAT ⑮): ingest Apple IP bloğunu `src=apple` damgalar — beta inceleme
  // otomasyonu (77/81 'dış kurulum'). Gerçek oyuncu DEĞİL, geliştirme de değil: ayrı kova.
  if (metin(meta?.src) === 'apple') return 'apple';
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
  cikis: { payload: 0, fgMem: 0, fgWatchdog: 0, fgAbnormal: 0, fgBadAccess: 0, fgIllegal: 0, fgNormal: 0, bgMem: 0, bgPressure: 0, bgWatchdog: 0, bgAbnormal: 0 },
});

/** SAF — ham satırlardan karne. DB'ye dokunmaz; test bunu sınar. */
export function karneyiHesapla(
  satirlar: HamSatir[],
  since: Date,
  /** K8 — donma taşıyan install'ların TÜM huni satırları (sahne için; yükleyici doldurur). */
  sahneSatirlari: HamSatir[] = [],
): CrashKarnesi {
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

  // K1' — ORTAM INSTALL DÜZEYİNDE (2026-09-05, 20.18). Ölçüldü: `dbg` derleme
  // zamanında sabit; `device-deploy.sh --release` geliştirme telefonuna Release
  // kurunca dbg=0 gider ve o telefonun deploy öldürmeleri "gerçek kullanıcı kirli
  // kapanışı" sayılıyordu (30 gün: 43 kirlinin 43'ü iki geliştirme telefonu; dış
  // oyuncu 85 açılış / 1 kirli). Kural: pencerede bir kez bile sim=1 / dbg=1 /
  // dev=1 yazan install'ın TÜM satırları o ortama gider (sim > gelistirme).
  const sira: Record<Ortam, number> = { simulator: 4, gelistirme: 3, apple: 2, gercek: 1, bilinmiyor: 0 };
  const installOrtam = new Map<string, Ortam>();
  for (const satir of satirlar) {
    if (!olayOf(satir.message)) continue;
    const meta = metaOf(satir);
    const id = metin(meta.install_id) ?? '?';
    const o = metin(meta.dev) === '1' && ortamOf(meta) === 'gercek' ? 'gelistirme' : ortamOf(meta);
    const onceki = installOrtam.get(id);
    if (!onceki || sira[o] > sira[onceki]) installOrtam.set(id, o);
  }
  const gelistirmeyeAlinan = new Set<string>();

  // K1‴ — install başına AÇILIŞ sayısı (kohort ayrımının tek girdisi).
  const installAcilis = new Map<string, number>();
  for (const satir of satirlar) {
    if (olayOf(satir.message) !== 'app_launch') continue;
    const id = metin(metaOf(satir).install_id) ?? '?';
    installAcilis.set(id, (installAcilis.get(id) ?? 0) + 1);
  }
  const bosKohort = (): KohortOzeti => ({ install: 0, acilis: 0, kirli: 0, temizOran: null, cokus: 0, donma: 0 });
  const kohort = { donen: bosKohort(), tekAcilis: bosKohort() };
  const kohortInstall = { donen: new Set<string>(), tekAcilis: new Set<string>() };

  for (const satir of satirlar) {
    const olay = olayOf(satir.message);
    if (!olay) continue;
    toplamSatir += 1;
    const meta = metaOf(satir);
    const satirOrtami = ortamOf(meta);
    const id = metin(meta.install_id) ?? '?';
    const kurulumOrtami = installOrtam.get(id) ?? satirOrtami;
    // install'ın en "kirli" ortamı satırı ezer (sim > gelistirme > gercek): bir kez
    // simülatör/Debug gören install'ın hiçbir satırı "gerçek oyuncu" sayılmaz (K1')
    const ortam: Ortam = sira[kurulumOrtami] > sira[satirOrtami] ? kurulumOrtami : satirOrtami;
    if (ortam !== satirOrtami) gelistirmeyeAlinan.add(id.slice(0, 8));
    const ozet = ortamlar[ortam];
    const gercek = ortam === 'gercek';
    // K1‴ — yalnız gerçek kovada kohort ayrımı; dönen = uygulamayı >=2 kez açan.
    const k = gercek ? ((installAcilis.get(id) ?? 0) >= 2 ? 'donen' : 'tekAcilis') : null;
    if (k) kohortInstall[k].add(id);
    const build = metin(meta.build) ?? '?';
    const cihaz = (metin(meta.install_id) ?? '?').slice(0, 8);

    switch (olay) {
      case 'app_launch': {
        ozet.acilis += 1;
        if (k) kohort[k].acilis += 1;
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
        if (k) kohort[k].kirli += 1;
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
          if (k) kohort[k].donma += 1;
          if (gercek) buildSatiri(build).donma += 1;
        } else {
          ozet.cokus += 1;
          if (k) kohort[k].cokus += 1;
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
      case 'app_exit': {
        // K7 — iOS'un kendi çıkış sayacı (MetricKit). Sayılar props'ta; sayı değilse 0.
        const n = (k: string) => {
          const v = Number(metin(meta[k]) ?? '0');
          return Number.isFinite(v) && v >= 0 ? v : 0;
        };
        const c = ozet.cikis;
        c.payload += 1;
        c.fgMem += n('fg_mem');
        c.fgWatchdog += n('fg_watchdog');
        c.fgAbnormal += n('fg_abnormal');
        c.fgBadAccess += n('fg_badaccess');
        c.fgIllegal += n('fg_illegal');
        c.fgNormal += n('fg_normal');
        c.bgMem += n('bg_mem');
        c.bgPressure += n('bg_pressure');
        c.bgWatchdog += n('bg_watchdog');
        c.bgAbnormal += n('bg_abnormal');
        break;
      }
      case 'uncaught_exception':
        ozet.istisna += 1;
        break;
    }
  }

  for (const o of ORTAMLAR) ortamlar[o].temizOran = temizOran(ortamlar[o].acilis, ortamlar[o].kirli);
  kohort.donen.install = kohortInstall.donen.size;
  kohort.tekAcilis.install = kohortInstall.tekAcilis.size;
  kohort.donen.temizOran = temizOran(kohort.donen.acilis, kohort.donen.kirli);
  kohort.tekAcilis.temizOran = temizOran(kohort.tekAcilis.acilis, kohort.tekAcilis.kirli);

  // K8 — DONMANIN SAHNESİ: her donmadan önceki son huni olayı (crash_diagnostic hariç).
  // Girdi ayrı bir sorgudan gelir (karne olayları donmanın sahnesini taşımaz).
  const donmaSahne = new Map<string, number>();
  if (sahneSatirlari.length > 0) {
    const sirali = [...sahneSatirlari].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    const sonOlay = new Map<string, string>();
    for (const satir of sirali) {
      if (!satir.message.startsWith('funnel ')) continue;
      const meta = metaOf(satir);
      const id = metin(meta.install_id) ?? '?';
      const ad = satir.message.slice('funnel '.length);
      if (ad === 'crash_diagnostic') {
        if (metin(meta.kind) !== 'hang') continue;
        const sahne = sonOlay.get(id) ?? 'bilinmiyor';
        donmaSahne.set(sahne, (donmaSahne.get(sahne) ?? 0) + 1);
        continue;
      }
      sonOlay.set(id, ad);
    }
  }
  const donmaSahneListesi = [...donmaSahne.entries()]
    .map(([stage, n]) => ({ stage, n }))
    .sort((a, b) => b.n - a.n);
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
  if (g.kirli > 0 && g.bellekUyarisi === 0 && g.cikis.payload === 0)
    uyarilar.push('gerçek cihazda kirli kapanış var ama bellek uyarısı 0 ve MetricKit çıkış metriği (app_exit) hiç gelmedi — OOM hipotezi bu veriyle doğrulanamaz (288 öncesi build ya da yol ölü)');
  if (g.cikis.payload > 0 && g.cikis.fgMem === 0 && g.cikis.bgMem === 0 && g.kirli > 0)
    uyarilar.push(`K7: ${g.cikis.payload} MetricKit çıkış payload'ında ön/arka plan bellek-sınırı çıkışı 0 — kirli kapanışların OOM olmadığı VERİYLE söylenebilir`);
  const cerceveListesi = Array.from(cerceveler.entries())
    .map(([k, n]) => {
      const [build, uuid, f0] = k.split('|');
      return { build, uuid, f0, n };
    })
    .sort((a, b) => b.n - a.n)
    .slice(0, 5);
  if (gelistirmeyeAlinan.size > 0)
    uyarilar.push(
      `K1': ${gelistirmeyeAlinan.size} install (${Array.from(gelistirmeyeAlinan).slice(0, 5).join(', ')}) pencerede dbg=1/sim=1/dev=1 satırı taşıdığı için TÜM satırları geliştirme/simülatör sayıldı — "gerçek" yalnız dış oyuncudur`,
    );
  if (g.cokus > 0 && cerceveliCokus === 0)
    uyarilar.push(
      `${g.cokus} gerçek çöküşün hiçbiri çerçeve (f0/fuuid) taşımıyor — 288 öncesi build ya da CrashFrames yolu ölü; "nerede çöktü" bu veriyle bilinemez (K6)`,
    );
  if (kohort.tekAcilis.donma > 0 && kohort.donen.donma === 0)
    uyarilar.push(
      `K1‴: ${kohort.tekAcilis.donma} donmanın TAMAMI tek-açılış kohortunda (${kohort.tekAcilis.install} install / ${kohort.tekAcilis.acilis} açılış); dönen oyuncuda (${kohort.donen.install} install / ${kohort.donen.acilis} açılış) donma YOK — tek-açılış kovası Apple beta-inceleme oturumu sınıfıdır, manşet oradan okunmaz`,
    );
  if (kohort.donen.acilis === 0 && kohort.tekAcilis.acilis > 0)
    uyarilar.push('K1‴: dönen oyuncu (>=2 açılış) HİÇ YOK — bu pencerede "gerçek oyuncu" manşeti PAYDA YOK demektir');
  if (g.kirli > 0 && cihazListesi.length > 0 && cihazListesi[0].kirli * 2 > g.kirli)
    uyarilar.push(`kirli kapanışların yarıdan fazlası tek cihazda (${cihazListesi[0].cihaz}: ${cihazListesi[0].kirli}/${g.kirli}) — kohort değil, cihaz teşhisi`);

  // ═══ K9 — DÜŞEN KUYRUK VURUŞU (20.40) ═══════════════════════════════════
  // Yalnız v3 zarfı (`v === '3'`) sayaç taşır; eski satırlar taban DEĞİLDİR.
  let v3Oturum = 0;
  let qfToplam = 0;
  let qdToplam = 0;
  let qdVarOturum = 0;
  for (const satir of satirlar) {
    if (olayOf(satir.message) !== 'lfa_session_end') continue;
    const m = metaOf(satir);
    if (metin(m.v) !== '3') continue;
    v3Oturum++;
    const qf = Number.parseInt(metin(m.qf) ?? '0', 10) || 0;
    const qd = Number.parseInt(metin(m.qd) ?? '0', 10) || 0;
    qfToplam += qf;
    qdToplam += qd;
    if (qd > 0) qdVarOturum++;
  }
  const dusenVurusHukmu: 'TABAN YETERSİZ' | 'TEMİZ' | 'SESSİZ KAYIP' =
    qdToplam > 0 ? 'SESSİZ KAYIP' : v3Oturum < K9_TABAN ? 'TABAN YETERSİZ' : 'TEMİZ';
  if (dusenVurusHukmu === 'SESSİZ KAYIP') {
    uyarilar.push(
      `K9 SESSİZ KAYIP: ${qdToplam} vuruş 25 sn+ eski diye DÜŞTÜ (${qdVarOturum}/${v3Oturum} oturum) ` +
        've oyuncuya SÖYLENMEDİ.',
    );
  } else if (dusenVurusHukmu === 'TABAN YETERSİZ') {
    uyarilar.push(
      `K9 TABAN YETERSİZ: yalnız ${v3Oturum} v3 oturumu var (eşik ${K9_TABAN}); ` +
        '"qd=0" burada TEMİZ demek DEĞİLDİR.',
    );
  }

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
      kohort,
      donmaSahneleri: donmaSahneListesi,
    },
    verKirliCokus,
    dusenVurus: { v3Oturum, qfToplam, qdToplam, qdVarOturum, hukum: dusenVurusHukmu },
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

  // K8 — donmanın sahnesi için, YALNIZ donma taşıyan install'ların huni satırları.
  // (Tüm huniyi çekmek 20 bin satır demek; kapsam donma olan kurulumlarla sınırlı.)
  const donmaInstall = [
    ...new Set(
      satirlar
        .filter((r) => olayOf(r.message) === 'crash_diagnostic' && metin(metaOf(r).kind) === 'hang')
        .map((r) => metin(metaOf(r).install_id))
        .filter((v): v is string => Boolean(v)),
    ),
  ];
  const sahneSatirlari =
    donmaInstall.length === 0
      ? []
      : await prisma.uiErrorLog.findMany({
          where: {
            createdAt: { gte: since },
            message: { startsWith: 'funnel ' },
            OR: donmaInstall.map((id) => ({ meta: { path: ['install_id'], equals: id } })),
          },
          select: { message: true, meta: true, createdAt: true },
        });

  return karneyiHesapla(satirlar, since, sahneSatirlari);
}
