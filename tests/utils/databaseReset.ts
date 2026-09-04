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
 */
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

export const truncatePublicTables = async () => {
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

  // Tek interaktif işlem: SET LOCAL aynı bağlantıda kalır, işlemle biter,
  // havuzdaki diğer bağlantılara bulaşmaz. (`SET` (LOCAL'siz) ya da işlem dışı
  // çağrı havuz yüzünden BAŞKA bağlantıya iner ve hiçbir şey korumaz.)
  await prisma.$transaction(
    async (tx) => {
      await tx.$executeRawUnsafe(`SET LOCAL lock_timeout = '${LOCK_TIMEOUT}'`);
      await tx.$executeRawUnsafe(`SET LOCAL statement_timeout = '${STATEMENT_TIMEOUT}'`);
      await tx.$executeRawUnsafe(`TRUNCATE TABLE ${qualifiedTables} RESTART IDENTITY CASCADE`);
    },
    { timeout: 90_000, maxWait: 10_000 },
  );
};

const getResetMode = (): 'full' | 'light' => {
  const mode = (process.env.TEST_DB_RESET_MODE || 'light').toLowerCase();
  return mode === 'full' ? 'full' : 'light';
};

export const resetTestDatabase = async () => {
  if (getResetMode() === 'full') {
    await runFullReset();
    return;
  }

  await semaKapisi();

  for (let deneme = 1; ; deneme += 1) {
    try {
      await truncatePublicTables();
      return;
    } catch (err) {
      const sinif = sinifla(err);
      const kod = hataKodu(err);
      const mesaj = String((err as { message?: unknown })?.message ?? err).split('\n')[0].slice(0, 200);

      if (sinif === 'YARIŞ') {
        damga(sinif, kod, deneme, `TRUNCATE kilit/deadlock — kim tutuyor:`);
        goruntuyuBas(await anlikGoruntu());
        if (deneme < DENEME) {
          await uyu(BEKLEME_MS[Math.min(deneme - 1, BEKLEME_MS.length - 1)] + Math.floor(Math.random() * 250));
          continue;
        }
        throw new Error(`[reset] YARIŞ: ${DENEME} denemede TRUNCATE kilit alamadı (kod=${kod}). ${mesaj}`);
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
