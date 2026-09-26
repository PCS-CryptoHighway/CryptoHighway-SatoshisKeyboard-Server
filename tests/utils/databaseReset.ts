/**
 * TEST VERİTABANI SIFIRLAMA — sebep SÖYLER, kilidi ÖLÇER, asılmaz (2026-09-05, 20.20)
 *
 * ═══ ESKİ HÂLİN ÜÇ KUSURU (ölçüldü, 3 lensli keşif) ═══════════════════════
 *  1. `try { TRUNCATE } catch { npm run test:prepare }` — hata NESNESİ bile
 *     bağlanmıyordu: deadlock (40P01) · tablo yok (42P01) · bağlantı tavanı
 *     (53300 "too many clients") · havuz zaman aşımı (P2024) hepsi aynı kılığa
 *     giriyor, sonra `prisma migrate reset` (= DROP SCHEMA CASCADE) koşuyordu.
 *     Bağlantı kıtlığında "çare" olarak DROP SCHEMA durumu kötüleştiriyordu.
 *  2. `execSync` olay döngüsünü kilitler: jest'in hook zaman aşımı bir timer'dır
 *     ve çocuk bitene dek ATEŞLENEMEZ. DROP SCHEMA bir kilit beklerse jest %0 CPU
 *     ile sonsuza dek asılır — DURUM 08-31: "6 yetim jest, 51/41 dk, %0.0 CPU,
 *     deploy ölmüştü" bu imzadır.
 *  3. Test DB'de lock_timeout=0 · statement_timeout=0 ·
 *     idle_in_transaction_session_timeout=0 (ölçüldü). TRUNCATE 143 tabloda
 *     ACCESS EXCLUSIVE ister; başka bir oturum tek tabloda kilit tutuyorsa
 *     SÜRESİZ bekler → catch hiç görmez → jest hook zaman aşımı → sorgu
 *     iptal edilmez, kilit açılınca SONRAKİ süitin ortasında koşabilir.
 *
 * 09-04'te deploy kapısı iki kez bu yoldan düştü ("Command failed", 5/5
 * kırmızı — beforeAll imzası) ve sebebi okunamadı: kapı da logu eziyordu.
 *
 * ═══ YENİ SÖZLEŞME ═══════════════════════════════════════════════════════
 *  · TRUNCATE tek interaktif işlemde: `SET LOCAL lock_timeout` (varsayılan 5 s,
 *    `TEST_RESET_LOCK_TIMEOUT`) + `SET LOCAL statement_timeout` (60 s). Kilit
 *    5 s'de gelmezse Postgres 55P03 üretir — asılma yok, yetim TRUNCATE yok.
 *  · Her hata SINIFLANIR (`sinifla`): YARIŞ (55P03 · 40P01 · 57014) → teşhis
 *    anlık görüntüsü (`pg_stat_activity`: kim kilit tutuyor) + ≤3 yeniden deneme
 *    · ŞEMA (42P01 · 3F000 · P2021 · P2022 · boş şema) → tam sıfırlama · BAĞLANTI
 *    (53300 · P1001 · P1002 · P1017 · P2024) → anlık görüntü + GÜRÜLTÜLÜ hata,
 *    sıfırlama YOK (sıfırlama bağlantı kıtlığını çözmez, kötüleştirir) ·
 *    diğer → fırlat. Tam sıfırlama yalnız pozitif listede.
 *  · Tam sıfırlama `spawnSync` + 180 s tavan + SIGKILL; stderr hataya eklenir.
 *  · Şema kapısı: `_prisma_migrations`te bitmemiş/eksik göç varsa `migrate
 *    deploy` (veri silmez) — light modda göç hiç uygulanmıyordu; boş şema
 *    (0 tablo) artık sessiz başarı değil ŞEMA hatasıdır.
 *  · Her düşüş tek satır damga basar: `[reset] sınıf=… kod=… deneme=… …` —
 *    kapı logu ezilse bile sebep stderr'de.
 *
 * Modlar (`TEST_DB_RESET_MODE`): `light` (varsayılan; süit başı TRUNCATE) ·
 * `full` (süit başı migrate reset). `hybrid` = `light` (modül-kapsamlı bayrak
 * jest'te her dosyada sıfırlanıyordu; fiilen 'full' davranıyordu — kaldırıldı).
 *
 * ═══ 2026-09-09 — "OLU-BUTON-7": SABIR TAVANI AŞIYORDU ═══════════════════
 * Yukarıdaki sözleşme kilidi ÖLÇÜYORDU ama kendi BÜTÇESİNİ ölçmüyordu.
 * Ölçülen zincir (dört halka, kendi kendini besliyor):
 *
 *   1 PAYLAŞIM  — kuşaktaki bütün ajanlar TEK `chw-test-tmp`e koşuyor
 *                 (ölçüm anında 6 canlı jest süreci).
 *   2 ÇARPIŞMA  — TRUNCATE 144 tabloda ACCESS EXCLUSIVE ister; iki ajan
 *                 aynı anda isteyince 55P03. Ve BEKLEYEN bir ACCESS
 *                 EXCLUSIVE isteği ARKASINDAKİ okuyucuları da bloklar.
 *   3 BÜTÇE     — LOCK_TIMEOUT 5s × DENEME 3 + uyku 1,5s = **16,5 sn**,
 *                 `jest.config.js` → `testTimeout: 15000`. Sıfırlayıcı,
 *                 koşum ortamının izin verdiğinden DAHA SABIRLI: kanca
 *                 kendi `YARIŞ` hatasını BASAMADAN öldürülüyordu. Kırılma
 *                 metni bir iddia hatası değil: "Exceeded timeout of
 *                 15000 ms for a hook."
 *   4 ZEHİRLENME— Jest kancayı öldürünce altındaki Prisma interaktif işlemi
 *                 İPTAL EDİLMİYOR (`{ timeout: 90_000 }`). Terk edilen işlem
 *                 `idle in transaction` hâlinde kilitleri tutmaya devam
 *                 ediyor ve BİR SONRAKİ `beforeEach`i düşürüyor; o da yeni
 *                 bir yetim bırakıyor. Tek çarpışma dosyanın GERİ KALAN HER
 *                 TESTİNİ deviriyor.
 *
 * Ölçüm (deterministik, tek patlama: 20 sn ACCESS EXCLUSIVE sonra TAM
 * bırakma — `tests/purchase/olu-buton-yuzeyleri.test.ts`):
 *   ÖNCE  7 kırmızı/7, HEPSİ 15000 ms'de (kanca tavanı, iddia hatası değil)
 *         ve yetim canlı yakalandı: `pid=48212 idle in transaction
 *         xact_age=00:00:41 q=TRUNCATE TABLE ...` — baskı 20 sn sürdü,
 *         HASAR 105 sn. Fark yetimdir.
 *
 * ═══ DÖRT YASA (mutasyon-kanıtlı; nöbet: databaseReset.test.ts) ═══════════
 *  Y1 BÜTÇE TAVANIN ALTINDA — bütçe artık HATIRLANMIYOR, jest'in kendi
 *     `testTimeout`undan TÜRETİLİYOR (`kancaTavaniMs` → `butceMs`, %80 pay).
 *     Sabit yazsaydık tavan değiştiği gün sessizce yine aşardı.
 *  Y2 BÜTÇE DAYATILIR — döngü artık "3 deneme" değil bir SON TARİH taşıyor;
 *     her denemenin `lock_timeout`u KALAN süreye kısılır. Deneme sayısı ne
 *     olursa olsun toplam süre yapısal olarak bütçeyi aşamaz.
 *  Y3 YETİM YOK — işlemin ömrü de son tarihe bağlanır (90 s tavan gitti) VE
 *     `SET LOCAL idle_in_transaction_session_timeout` konur: JS tarafı
 *     öldürülse bile kilitleri bırakan PostgreSQL'in KENDİSİ olur. Bu, JS
 *     zamanlayıcısına güvenmeyen tek gerçek kesme noktasıdır.
 *  Y4 ÇARPIŞMA SIRAYA GİRER — TRUNCATE'ten ÖNCE `pg_advisory_xact_lock`.
 *     İşlem-kapsamlı: commit/rollback/backend ölümünde KENDİ bırakılır, yani
 *     yetim üretemez. İşbirliği yapan ajanlar artık çarpışmaz, SIRAYA girer;
 *     ve sırada bekleyen HİÇBİR tablo kilidi tutmaz (asıl kazanç bu).
 *
 * ⚠ KAPSAM: bu bütçe `light` yolun (TRUNCATE) garantisidir. `full` /
 * ŞEMA kurtarma dalları `spawnSync` ile 180 s'ye kadar sürebilir — onlar
 * nadir ve KENDİLERİNİ damgayla ilan eder; bütçe onları KAPSAMAZ.
 */
import { testDbKilidi } from './test-db-kilidi';
import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import prisma from '../../src/core/config/db';

export type ResetSinif = 'YARIŞ' | 'ŞEMA' | 'BAĞLANTI' | 'BİLİNMİYOR';

const YARIS = new Set(['55P03', '40P01', '57014']);
const SEMA = new Set(['42P01', '3F000', 'P2021', 'P2022']);
const BAGLANTI = new Set(['53300', 'P1001', 'P1002', 'P1017', 'P2024', 'ECONNREFUSED', 'ECONNRESET']);

const LOCK_TIMEOUT = process.env.TEST_RESET_LOCK_TIMEOUT || '5s';
const STATEMENT_TIMEOUT = process.env.TEST_RESET_STATEMENT_TIMEOUT || '60s';
const DENEME = Number(process.env.TEST_RESET_DENEME || 3);
const BEKLEME_MS = [500, 1000, 2000];

/** Bir denemeye ayrılabilecek en küçük kilit süresi — bunun altında deneme "sözde deneme"dir. */
const ASGARI_KILIT_MS = 250;
/** Son tarihten geriye ayrılan pay: rollback + `pg_stat_activity` anlık görüntüsü + hata metni. */
const REZERV_MS = 1_500;
/** Bütçenin kanca tavanına oranı. Kalan %20 jest'in hatayı KAYDETMESİ içindir. */
const BUTCE_PAYI = 0.8;
/** Y4 sıra anahtarı — bu deponun sıfırlayıcılarına özel sabit (çakışma alanı: veritabanı). */
const SIRA_ANAHTARI = 838_201;

/**
 * PostgreSQL aralık metnini ms'ye çevirir: `'5s'` · `'500ms'` · `'250'` (ms).
 * Ayrıştırılamayan değer SESSİZCE 0 olmaz — verilen varsayılana düşer
 * (0 dönseydi `lock_timeout=0` = SÜRESİZ BEKLE olurdu: tam da kaldırdığımız kusur).
 */
export const sureMs = (deger: string, varsayilan: number): number => {
  const m = String(deger).trim().match(/^(\d+(?:\.\d+)?)\s*(ms|s|min)?$/i);
  if (!m) return varsayilan;
  const n = Number(m[1]);
  if (!Number.isFinite(n) || n <= 0) return varsayilan;
  const birim = (m[2] || 'ms').toLowerCase();
  return Math.round(n * (birim === 's' ? 1_000 : birim === 'min' ? 60_000 : 1));
};

/**
 * Y1 — KANCA TAVANI TÜRETİLİR, HATIRLANMAZ.
 * Jest'in hook zaman aşımı `jest.config.js` → `testTimeout`tur. Buraya sabit
 * yazmak, tavan değiştiği gün bütçenin sessizce yeniden aşması demekti
 * ([[feedback_hatirlamak_mekanizma_degil]]: kapsamı elle yazma, DESENDEN türet).
 */
export const kancaTavaniMs = (): number => {
  const ov = Number(process.env.TEST_HOOK_TIMEOUT_MS);
  if (Number.isFinite(ov) && ov > 0) return ov;
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires, global-require
    const cfg = require('../../jest.config.js') as { testTimeout?: unknown };
    const t = Number(cfg?.testTimeout);
    if (Number.isFinite(t) && t > 0) return t;
  } catch {
    // config okunamadı → aşağıdaki tabana düş (sessiz 0 DEĞİL)
  }
  return 15_000;
};

/** Y1 — sıfırlamanın toplam bütçesi. DAİMA kanca tavanının altında. */
export const butceMs = (): number => {
  const ov = Number(process.env.TEST_RESET_BUDGET_MS);
  if (Number.isFinite(ov) && ov > 0) return Math.min(ov, kancaTavaniMs());
  return Math.max(2_000, Math.floor(kancaTavaniMs() * BUTCE_PAYI));
};

/** Y3 — işlem içi boşta kalma tavanı: JS ölse bile kilidi PostgreSQL bırakır. */
export const yetimTavaniMs = (butce: number): number =>
  Math.max(1_000, Math.min(sureMs(process.env.TEST_RESET_IDLE_TX_TIMEOUT || '4s', 4_000), butce));

/** Prisma/Postgres hata nesnesinden kod çıkarır: meta.code (SQLSTATE) > code (Prisma) > errno adı. */
export const hataKodu = (err: unknown): string => {
  const e = err as { code?: unknown; meta?: { code?: unknown }; errorCode?: unknown; message?: unknown } | null;
  const aday = [e?.meta?.code, e?.code, e?.errorCode].find((k) => typeof k === 'string' && k.length);
  if (typeof aday === 'string') return aday;
  const msg = typeof e?.message === 'string' ? e.message : '';
  const m = msg.match(/\b(\d{2}[0-9A-Z]{3})\b|\b(P\d{4})\b|(ECONNREFUSED|ECONNRESET)/);
  return (m && (m[1] || m[2] || m[3])) || '';
};

export const sinifla = (err: unknown): ResetSinif => {
  const kod = hataKodu(err);
  if (YARIS.has(kod)) return 'YARIŞ';
  if (SEMA.has(kod)) return 'ŞEMA';
  if (BAGLANTI.has(kod)) return 'BAĞLANTI';
  const msg = String((err as { message?: unknown })?.message ?? '');
  if (/too many clients|Can't reach database|connection pool/i.test(msg)) return 'BAĞLANTI';
  if (/lock timeout|deadlock detected|canceling statement/i.test(msg)) return 'YARIŞ';
  if (/does not exist/i.test(msg)) return 'ŞEMA';
  return 'BİLİNMİYOR';
};

type Oturum = { pid: number; state: string | null; wait_event_type: string | null; application_name: string | null; xact_age: string | null; query: string | null };

/** Kim tutuyor? — aynı DB'deki DİĞER oturumlar (DATABASE_URL asla basılmaz; sorgu metni 120 karakter). */
export const anlikGoruntu = async (): Promise<Oturum[]> => {
  try {
    return await prisma.$queryRaw<Oturum[]>`
      SELECT pid, state, wait_event_type, application_name,
             (now() - xact_start)::text AS xact_age,
             left(query, 120) AS query
      FROM pg_stat_activity
      WHERE datname = current_database() AND pid <> pg_backend_pid()
      ORDER BY xact_start NULLS LAST
    `;
  } catch {
    return [];
  }
};

const damga = (sinif: ResetSinif, kod: string, deneme: number, ek: string) => {
  // eslint-disable-next-line no-console
  console.error(`[reset] sınıf=${sinif} kod=${kod || '-'} deneme=${deneme} ${ek}`);
};

const goruntuyuBas = (oturumlar: Oturum[]) => {
  if (!oturumlar.length) {
    // eslint-disable-next-line no-console
    console.error("[reset] pg_stat_activity: bu DB'de başka oturum YOK");
    return;
  }
  for (const o of oturumlar) {
    // eslint-disable-next-line no-console
    console.error(
      `[reset]   pid=${o.pid} state=${o.state ?? '-'} wait=${o.wait_event_type ?? '-'} app=${o.application_name ?? '-'} ` +
        `xact=${o.xact_age ?? '-'} q=${(o.query ?? '').replace(/\s+/g, ' ').trim()}`,
    );
  }
};

const uyu = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Y2 — SON TARİH DUVARI (iç içe tavanlar YETMEZ, ölçüldü).
 *
 * `lock_timeout` · `statement_timeout` · Prisma `timeout` üçü de tek tek doğru
 * ayarlanmış olsa bile TOPLAM duvar saati bütçeyi aşabilir: havuzdan bağlantı
 * bekleme (`maxWait`) işlem BAŞLAMADAN geçer ve Prisma'nın kendi tavanına
 * SAYILMAZ; iptalin etkisini göstermesi + rollback da ayrıca sürer.
 * Ölçüm (bu düzeltmenin ikinci hâli): bütçe 12000 ms iken döngü
 * `kalan=-8001ms` ile bitti — yani 20 sn, kanca tavanının (15 sn) ÜSTÜ.
 * Sürücünün iyi niyetine güvenen bir bütçe, bütçe değildir.
 *
 * Bu yüzden bütçe İKİ katmanda korunur: veritabanı tarafında tavanlar
 * (mekanizma) + burada duvar saati (garanti). Yarışı kaybeden vaat terk edilir;
 * terk edilen işlemin kilitleri `idle_in_transaction_session_timeout` ile
 * PostgreSQL tarafından bırakılır (Y3) — yetim halkası orada kesilir.
 */
export const sonTariheKadar = async <T>(vaat: Promise<T>, kalanMs: number, etiket: string): Promise<T> => {
  let zamanlayici: NodeJS.Timeout | undefined;
  const duvar = new Promise<never>((_, red) => {
    zamanlayici = setTimeout(() => {
      const e = new Error(`[reset] BÜTÇE DUVARI: ${etiket} ${kalanMs}ms içinde bitmedi — terk edildi`);
      // 57014 = query_canceled: iptali biz verdik. YARIŞ sınıfına düşer ki
      // döngü bunu bir "bilinmeyen" gibi değil, bir ÇEKİŞME gibi ele alsın.
      (e as { code?: string }).code = '57014';
      red(e);
    }, Math.max(1, kalanMs));
  });
  try {
    return await Promise.race([vaat, duvar]);
  } finally {
    if (zamanlayici) clearTimeout(zamanlayici);
    // Terk edilen vaat sonradan reddederse "unhandled rejection" olmasın:
    // jest bunu SONRAKİ süite yazar ve suçsuz bir testi kırmızıya çevirir.
    void Promise.resolve(vaat).catch(() => undefined);
  }
};

/** Alt süreç: `npx prisma <args>` — asılma tavanı 180 s, SIGKILL; stderr hataya eklenir. */
export const prismaKomutu = (args: string[], etiket: string) => {
  const r = spawnSync('npx', ['dotenv', '-e', '.env.test', '--', 'npx', 'prisma', ...args], {
    stdio: ['ignore', 'pipe', 'pipe'],
    encoding: 'utf8',
    timeout: 180_000,
    killSignal: 'SIGKILL',
    env: process.env,
  });
  if (r.error || r.signal || r.status !== 0) {
    const kuyruk = `${r.stdout || ''}\n${r.stderr || ''}`.trim().split('\n').slice(-25).join('\n');
    throw new Error(
      `[reset] ${etiket} BAŞARISIZ (exit=${r.status ?? '-'} sinyal=${r.signal ?? '-'}${r.error ? ' ' + r.error.message : ''}):\n${kuyruk}`,
    );
  }
};

/** Test kancası: iç çağrılar bu nesne üzerinden gider ki nöbet alt süreci sahteleyebilsin. */
export const alt = { prismaKomutu };

const FULL_RESET_ARGS = ['migrate', 'reset', '--force', '--skip-seed'];

const runFullReset = async () => {
  await prisma.$disconnect().catch(() => undefined);
  testDbKilidi(); // TEST DB KİLİDİ: tam sıfırlama (DROP SCHEMA) yalnız *_test
  alt.prismaKomutu(FULL_RESET_ARGS, 'prisma migrate reset');
};

/**
 * ŞEMA KAPISI — light modda göç hiç uygulanmıyordu ("en son biri npm test
 * koşmuştur" varsayımı). Dosya sistemindeki migration klasörleri ile
 * `_prisma_migrations`teki tamamlanmış satırlar karşılaştırılır; eksik/yarım
 * varsa `migrate deploy` (veri silmez). Boş şema → ŞEMA hatası (sessiz değil).
 */
export const semaKapisi = async (): Promise<'TAMAM' | 'GÖÇ UYGULANDI'> => {
  const kokDizin = path.resolve(__dirname, '../../prisma/migrations');
  const klasorler = fs.existsSync(kokDizin)
    ? fs.readdirSync(kokDizin).filter((d) => fs.statSync(path.join(kokDizin, d)).isDirectory())
    : [];
  let satirlar: Array<{ migration_name: string; finished_at: Date | null }> = [];
  try {
    satirlar = await prisma.$queryRaw<Array<{ migration_name: string; finished_at: Date | null }>>`
      SELECT migration_name, finished_at FROM "_prisma_migrations"
    `;
  } catch (err) {
    if (sinifla(err) !== 'ŞEMA') throw err;
    satirlar = []; // tablo yok = hiç göç uygulanmamış
  }
  const bitmis = new Set(satirlar.filter((s) => s.finished_at).map((s) => s.migration_name));
  const eksik = klasorler.filter((k) => !bitmis.has(k));
  const yarim = satirlar.filter((s) => !s.finished_at).length;
  if (!eksik.length && !yarim) return 'TAMAM';
  damga('ŞEMA', '-', 0, `göç kapısı: eksik=${eksik.length} yarım=${yarim} → prisma migrate deploy`);
  await prisma.$disconnect().catch(() => undefined);
  alt.prismaKomutu(['migrate', 'deploy'], 'prisma migrate deploy');
  return 'GÖÇ UYGULANDI';
};

export const truncatePublicTables = async (sonTarih?: number) => {
  testDbKilidi(); // TEST DB KİLİDİ: hedef `_test` değilse TRUNCATE hiç koşmaz
  const tableRows = await prisma.$queryRaw<Array<{ tablename: string }>>`
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
      AND tablename <> '_prisma_migrations'
  `;

  if (!tableRows.length) {
    // Eskiden sessiz `return` — boş şema "temiz zemin" sanılıyordu (vakum başarı).
    const e = new Error('[reset] public şemasında hiç tablo yok — göç uygulanmamış (ŞEMA)');
    (e as { code?: string }).code = '3F000';
    throw e;
  }

  const qualifiedTables = tableRows
    .map((row) => `"public"."${row.tablename.replace(/"/g, '""')}"`)
    .join(', ');

  // ═══ BÜTÇE: son tarihten TÜRETİLİR (Y2) ═══
  // Kalan süre kısaldıkça `lock_timeout` da kısalır; böylece deneme sayısı ne
  // olursa olsun toplam süre son tarihi AŞAMAZ. Eskiden üç sabit 5 sn üst üste
  // binip 16,5 sn ediyordu ve kanca tavanı 15 sn'ydi.
  const butce = butceMs();
  const kalan = typeof sonTarih === 'number' ? sonTarih - Date.now() : butce;

  // ═══ ÜÇ TAVAN, İÇ İÇE — SIRA ÖNEMLİ: kilit < ifade < işlem ≤ bütçe ═══
  //
  // 🔴 ÖLÇÜLDÜ (bu düzeltmenin İLK hâli T1'i kırdı, sebebi buydu):
  // `lock_timeout` TEK BİR kilit beklemesini sınırlar, TRUNCATE'in TAMAMINI
  // değil. TRUNCATE 144 tablonun kilidini TEK TEK alır; her biri ayrı ayrı
  // tavanın altında kalarak toplamda dakikalarca sürebilir. Canlı kanıt:
  // kardeş bir ajanın TRUNCATE'i `state=active` hâlde **50 saniye** koştu —
  // `lock_timeout=5s` iken. Yani ifadeyi sınırlayan tek şey `statement_timeout`.
  //
  // İlk hâlde Prisma'nın işlem tavanı ile `statement_timeout` AYNI değerdi;
  // ikisi yarıştı ve kazanan Prisma oldu: "Transaction already closed" — yani
  // SINIFLANDIRILAMAYAN bir istemci hatası. Oysa PostgreSQL'in kendi iptali
  // 57014 üretir, o da YARIŞ sınıfındadır ve YENİDEN DENENİR. Bu yüzden
  // ifadenin tavanı işlemin tavanından REZERV kadar KISA tutulur: iptali
  // daima veritabanı verir, Prisma yalnız emniyet kemeridir.
  const ifadeMs = Math.max(
    ASGARI_KILIT_MS,
    Math.min(sureMs(STATEMENT_TIMEOUT, 60_000), Math.max(kalan, ASGARI_KILIT_MS + REZERV_MS) - REZERV_MS),
  );
  // Tek kilit beklemesi: ifadenin tamamını yutamaz.
  const kilitMs = Math.max(ASGARI_KILIT_MS, Math.min(sureMs(LOCK_TIMEOUT, 5_000), ifadeMs));
  // İşlemin kendi ömrü de bütçeye bağlı: 90 sn'lik eski tavan, öldürülen bir
  // kancanın ardında 90 sn kilit tutan YETİM bırakıyordu.
  const islemMs = ifadeMs + REZERV_MS;
  const bostaMs = yetimTavaniMs(islemMs);

  // Tek interaktif işlem: SET LOCAL aynı bağlantıda kalır, işlemle biter,
  // havuzdaki diğer bağlantılara bulaşmaz. (`SET` (LOCAL'siz) ya da işlem dışı
  // çağrı havuz yüzünden BAŞKA bağlantıya iner ve hiçbir şey korumaz.)
  const islem = prisma.$transaction(
    async (tx) => {
      await tx.$executeRawUnsafe(`SET LOCAL lock_timeout = ${kilitMs}`);
      await tx.$executeRawUnsafe(`SET LOCAL statement_timeout = ${ifadeMs}`);
      // ═══ Y3 YETİM YOK ═══
      // Bu satır zincirin EN KÖTÜ halkasını keser. Jest kancayı öldürdüğünde JS
      // tarafı COMMIT/ROLLBACK göndermeyebilir; işlem `idle in transaction`
      // hâlinde ACCESS EXCLUSIVE kilitlerini tutmaya devam eder ve sonraki her
      // testi devirir (ölçüldü: xact_age 41 sn, baskı bittikten çok sonra).
      // Bir JS zamanlayıcısına güvenmiyoruz: süre dolunca bağlantıyı
      // PostgreSQL'in KENDİSİ kapatır ve kilitler bırakılır.
      await tx.$executeRawUnsafe(`SET LOCAL idle_in_transaction_session_timeout = ${bostaMs}`);
      // ═══ Y4 ÇARPIŞMA SIRAYA GİRER ═══
      // İşbirliği yapan sıfırlayıcılar tek tek geçer. `_xact_` biçimi bilerek:
      // işlem bitince (commit · rollback · backend ölümü) KENDİ bırakılır, yani
      // bu kilidin kendisi yetim üretemez. Kazanç yalnız sırayla geçmek değil —
      // sırada BEKLEYEN hiçbir tablo kilidi tutmaz; oysa bekleyen bir ACCESS
      // EXCLUSIVE isteği arkasındaki masum okuyucuları da bloklar.
      await tx.$executeRawUnsafe(`SELECT pg_advisory_xact_lock(${SIRA_ANAHTARI})`);
      await tx.$executeRawUnsafe(`TRUNCATE TABLE ${qualifiedTables} RESTART IDENTITY CASCADE`);
    },
    { timeout: islemMs, maxWait: Math.min(10_000, islemMs) },
  );
  // Duvar: yukarıdaki tavanların hepsi doğru olsa bile toplam süre son tarihi
  // aşarsa burada kesilir (havuz beklemesi + iptal gecikmesi + rollback).
  await sonTariheKadar(islem, Math.max(ASGARI_KILIT_MS, kalan), 'TRUNCATE');
};

const getResetMode = (): 'full' | 'light' => {
  const mode = (process.env.TEST_DB_RESET_MODE || 'light').toLowerCase();
  return mode === 'full' ? 'full' : 'light';
};

export const resetTestDatabase = async () => {
  testDbKilidi(); // TEST DB KİLİDİ: hedef `_test` değilse sıfırlama hiç koşmaz
  if (getResetMode() === 'full') {
    await runFullReset();
    return;
  }

  // Y2 — SON TARİH girişte kurulur: sıfırlamanın TAMAMI bütçenin içinde kalır.
  const butce = butceMs();
  const sonTarih = Date.now() + butce;

  await semaKapisi();

  for (let deneme = 1; ; deneme += 1) {
    try {
      await truncatePublicTables(sonTarih);
      return;
    } catch (err) {
      const sinif = sinifla(err);
      const kod = hataKodu(err);
      const mesaj = String((err as { message?: unknown })?.message ?? err).split('\n')[0].slice(0, 200);

      if (sinif === 'YARIŞ') {
        const kalan = sonTarih - Date.now();
        damga(sinif, kod, deneme, `TRUNCATE kilit/deadlock — kalan=${kalan}ms bütçe=${butce}ms — kim tutuyor:`);
        goruntuyuBas(await anlikGoruntu());
        // Y2: yeniden deneme yalnız bütçe GERÇEKTEN yetiyorsa. Eskiden koşul
        // sadece `deneme < DENEME` idi ve üç sabit 5 sn kanca tavanını aşıyordu;
        // döngü kendi hatasını basamadan kanca öldürülüyordu.
        const bekle = BEKLEME_MS[Math.min(deneme - 1, BEKLEME_MS.length - 1)] + Math.floor(Math.random() * 250);
        if (deneme < DENEME && kalan - bekle >= ASGARI_KILIT_MS + REZERV_MS) {
          await uyu(bekle);
          continue;
        }
        const nedeni = deneme >= DENEME ? `${DENEME} deneme doldu` : `bütçe bitti (kalan=${kalan}ms)`;
        throw new Error(
          `[reset] YARIŞ: TRUNCATE kilit alamadı — ${nedeni} (kod=${kod}; deneme=${deneme}; ` +
            `bütçe=${butce}ms < kanca tavanı=${kancaTavaniMs()}ms). ${mesaj}`,
        );
      }

      if (sinif === 'ŞEMA') {
        damga(sinif, kod, deneme, `şema sapması → prisma migrate reset. ${mesaj}`);
        await runFullReset();
        return;
      }

      if (sinif === 'BAĞLANTI') {
        damga(sinif, kod, deneme, `bağlantı kıtlığı — sıfırlama DENENMEZ (kötüleştirir). Oturumlar:`);
        goruntuyuBas(await anlikGoruntu());
        throw new Error(`[reset] BAĞLANTI (kod=${kod}): ${mesaj} — ortam paylaşımlı/tavan dolu; bkz. scripts/test-gate.sh ortam kontrolü`);
      }

      damga(sinif, kod, deneme, mesaj);
      throw err;
    }
  }
};
