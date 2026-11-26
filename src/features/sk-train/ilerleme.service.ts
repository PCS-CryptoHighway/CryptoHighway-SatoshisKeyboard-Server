/**
 * TRAIN · İLERLEME + ÖDÜL KÖPRÜSÜ (TS-5, 2026-10-02) — DERSLER kural 3 · KARAR
 * 9b · 31 · 32 · 35 · TRAIN-MIMARI-NOTU §3.4 (`GET /home` `/yollar`
 * `/ilerleme`) · §3.9 · §9 D3 D4 D5 D9 D10.
 *
 * ═══ İKİ KANCA (yazma; tur makinesi çağırır — TS-1 `tur.service`) ════════════
 *  · `turKapanisi(turId)` — tur ACIK → KAPANDI geçişi BAŞARIYLA yazıldıktan
 *    sonra, geçiş başına BİR kez. Biten deneyim = `oyuncuKarari ∧ KAPANDI`
 *    (`bitenDeneyimMi`); VOID · kaçırma · oyuncu yokken dolan çağrı sayılmaz.
 *    Tetik kapanış anı, seri günü = KARAR GÜNÜ (UTC, `kararAni`) →
 *    `recordActivity(uid, 'EXECUTE', 0, kararGunu)` TEK çağrı: tek Daily Streak
 *    (D9; ikinci sayaç yok), günde bir (aynı gün ikinci tur seriyi değiştirmez;
 *    geçmiş gün yalnız henüz sayılmamışsa). Görev yazımı yalnız mevcut koşula:
 *    SK görevlerinden "oyun" koşullu tek görev `streak-3` (`growth.rules.ts`
 *    QUESTS, `gorev.service.ts` › `skAnlik` › `streakDays`) bu seriyi okur;
 *    `close-10`/`three-green-days` terminal defterini (`ActiveMission`) sayar,
 *    ders turu o deftere girmez (KARAR 11) → yazılmaz; yeni görev icat edilmez.
 *  · `seferSonu(seferId)` — sefer BITTI | IFLAS yazıldıktan sonra. Tamamlanma
 *    `SkTrainIlerleme`ye (sayaç satırlardan YENİDEN sayılır → idempotent);
 *    ödül olayları T2/T3 (+ T4 koşul, T5 yol, T6 ustalık) `odul.ts`e. VOID
 *    sayılmaz. Kâr şartı yok: IFLAS da dersin kendi sonudur (KARAR 31).
 *
 * ═══ KİLİT (D3 · D4 · KARAR 15 · KARAR 31) ═══════════════════════════════════
 * LESSONS'taki dersler SERBEST. Kilit yalnız PATHS merdiveninde ve MASTERCLASS'ta:
 * ilk yol (en küçük `sira`) açık; sonraki yol, bir önceki yolun `kapanis`
 * seferi BITTI|IFLAS olunca açılır (KARAR 31 lafzı; zincir şartı yok) YA DA
 * yolun KENDİ `kapanis` seferi BITTI|IFLAS olunca (KARAR 164 a: ödül T5, rozet ve
 * ustalık zaten bu ölçütü kullanır; kilit kendi ölçütüyle hizalanır). Merdiven
 * sırası öneri olarak durur; açılış yalnız gerçek bir kapanış seferiyle (164 b). Ustalık
 * `ustalik.onKosul` yolunun kapanış seferinden sonra. Koşul tek satır, gerekçeli.
 * Kilit yalnız `SkTrainIlerleme.bitenSefer`den TÜRETİLİR; satın alınmaz, atlanmaz,
 * açtırma ucu YOK.
 *
 * ═══ DÜRÜSTLÜK (D10) ═════════════════════════════════════════════════════════
 * Yalnız `yayinda` dersler; yolun ders sayısı yayındaki sayı (hedef/payda yok);
 * yayında dersi olmayan yol listelenmez. Bilinmeyen değer uydurulmaz:
 * TS-K: `karneOrtalamasi` = biten seferlerin karne `puan`ının ortalaması —
 * puanı kalıp tanımlar (pilotta puan yoksa `null`, ortalamaya girmez; hiç
 * puan yoksa null, uydurma yok). `enIyiKarne` = en yüksek puanlı karne.
 * Ders kartının `sure`si kalıbın sefer tanımından (KARAR 39; hedef yoksa
 * süre null, kart yine çizilir); kalıp tanımlayamazsa açık seferden. Parçalı
 * kalıpta (Z1 `kartYayma`) süre `yayma`dadır, `sure` null.
 *
 * Ödül alanı yalnız `odul.ts` bir şey YAZDIYSA döner (KARAR 35 b).
 */
import type { Prisma } from '@prisma/client';

import prisma from '../../core/config/db';
import { recordActivity } from '../mission/mission.progress.service';
import { utcGunAnahtari } from '../sk-ilerleme/deneme.rules';
import type { Dil } from '../sk-ilerleme/ilerleme.metin.tr';
import { etkinSeri } from '../sk-ilerleme/seri.service';
import { oyuncuYolu, trainIcerigi, yolListelenirMi, type TrainIcerigi } from './icerik.yukleyici';
import { bitenDeneyimMi } from './kalip.arayuz';
import { kartAdimi, kartAkisi, kartAkisKapsami, kartAynaYeri, kartBolgesi, kartItkisi, kartMumSecimi, kartOkumasi, kartTahmini, kartYaymasi, sunucuAcarMi, trainKalipKaydi } from './kalip.kayit';
import { P02TeklifSemasi, girisGecikmesiMs, kisiselSureOzeti } from './kalip/sinyal-seferi';
import { KOSUL_ANAHTARI, ODUL_ANAHTARI, USTALIK_ANAHTARI, YOL_ANAHTARI, odulYaz, rozetKazanildiMi } from './odul';
import { TRAIN_ODUL_OLAYLARI, odulSatiri, odulTablosu, type OdulTablosu } from './odul.okuyucu';
import {
  DersKartiDtoSemasi,
  HomeDtoSemasi,
  IlerlemeDtoSemasi,
  YollarDtoSemasi,
  ilerlemeDersDto,
  type KartAkisKapsami,
  type OdulDto,
  type TrainDersi,
} from './train.schema';
import type { z } from 'zod';
import { sunucuZamaniMs } from '../sk-sunum/sunum.saat';

type DersKartiDto = z.infer<typeof DersKartiDtoSemasi>;
type HomeDto = z.infer<typeof HomeDtoSemasi>;
type YollarDto = z.infer<typeof YollarDtoSemasi>;
type IlerlemeDto = z.infer<typeof IlerlemeDtoSemasi>;
type YolDto = YollarDto['yollar'][number];
type UstalikDto = YollarDto['ustalik'];
type OyuncuDersDurumu = DersKartiDto['oyuncuDurumu'];

/** KARAR 14: kişisel süre ancak bu kadar ölçümden sonra gösterilir. */
export const KISISEL_SURE_ESIGI = 5;

// ─── (1) KANCALAR ────────────────────────────────────────────────────────────

export interface TurKapanisi {
  /** Biten deneyim sayıldı mı (seri + ödül yazıldı mı). */
  sayildi: boolean;
  /** Seriye yazılan gün (karar günü, UTC `YYYY-MM-DD`). */
  seriGunu?: string;
  dailyStreak?: number;
  odul?: OdulDto;
}

/**
 * Tur kapanışı. Çağıran: tur makinesi, ACIK → KAPANDI koşullu güncellemesi
 * BAŞARILI olduktan sonra (geçiş başına bir kez; terminal no-op ikinci kez
 * çağırmaz). Seri günü = karar günü; ödül tablodan (bugün null → yazım yok).
 */
export async function turKapanisi(turId: string, tablo: OdulTablosu = odulTablosu()): Promise<TurKapanisi> {
  const tur = await prisma.skTrainTur.findUnique({
    where: { id: turId },
    select: { id: true, userId: true, durum: true, oyuncuKarari: true, kararAni: true, kapandi: true, sefer: { select: { dersId: true } } },
  });
  if (!tur) throw new RangeError(`train: tur yok (${turId})`);
  if (!bitenDeneyimMi(tur)) return { sayildi: false };
  // Biten deneyimin karar anı yoksa seri gününü uydurmayız (tur makinesinin kusuru).
  if (!tur.kararAni) throw new RangeError(`train: biten turda kararAni yok (${turId})`);

  const seri = await recordActivity(tur.userId, 'EXECUTE', 0, tur.kararAni);
  // Sütun `timestamp(3)` (TZ'siz, UTC): ham parametre oturum saat dilimine kaymasın diye açıkça UTC'ye indirilir.
  const sonOynama = (tur.kapandi ?? tur.kararAni).toISOString();
  await prisma.$executeRaw`
    INSERT INTO "SkTrainIlerleme" ("userId", "dersId", "sonOynama")
    VALUES (${tur.userId}, ${tur.sefer.dersId}, (${sonOynama}::timestamptz AT TIME ZONE 'UTC'))
    ON CONFLICT ("userId", "dersId") DO UPDATE
      SET "sonOynama" = GREATEST("SkTrainIlerleme"."sonOynama", EXCLUDED."sonOynama")`;
  const odul = await odulYaz(tur.userId, { olay: TRAIN_ODUL_OLAYLARI.turKapandi, anahtar: ODUL_ANAHTARI(tur.id), refId: tur.id }, tablo);
  return {
    sayildi: true,
    seriGunu: utcGunAnahtari(tur.kararAni.getTime()),
    dailyStreak: seri.progress.currentStreak,
    ...(odul ? { odul } : {}),
  };
}

export interface SeferSonu {
  sayildi: boolean;
  /** Bu derste BITTI|IFLAS sefer sayısı (satırlardan). */
  bitenSefer?: number;
  /** Sefer olayının (T2/T3) ödülü — yalnız yazıldıysa. */
  odul?: OdulDto;
}

/**
 * Sefer sonu. Çağıran: tur makinesi, sefer ACIK → BITTI|IFLAS yazıldıktan
 * sonra. `kosulTuttu`: dersin kendi başarı koşulu (T4) — karneyi kuran kalıp
 * söyler; bilinmiyorsa verilmez (T4 yazılmaz).
 */
export async function seferSonu(
  seferId: string,
  secenek: { kosulTuttu?: boolean } = {},
  icerik: TrainIcerigi = trainIcerigi(),
  tablo: OdulTablosu = odulTablosu(),
): Promise<SeferSonu> {
  const s = await prisma.skTrainSefer.findUnique({ where: { id: seferId }, select: { id: true, userId: true, dersId: true, durum: true } });
  if (!s) throw new RangeError(`train: sefer yok (${seferId})`);
  if (s.durum !== 'BITTI' && s.durum !== 'IFLAS') return { sayildi: false };

  // Tamamlanma — sayaç satırlardan yeniden sayılır: tekrar çağrı aynı sonucu yazar.
  await prisma.$executeRaw`
    INSERT INTO "SkTrainIlerleme" ("userId", "dersId", "bitenSefer", "sonOynama")
    SELECT ${s.userId}, ${s.dersId}, COUNT(*)::int, MAX("bitti")
      FROM "SkTrainSefer"
     WHERE "userId" = ${s.userId} AND "dersId" = ${s.dersId} AND "durum" IN ('BITTI', 'IFLAS')
    ON CONFLICT ("userId", "dersId") DO UPDATE
      SET "bitenSefer" = EXCLUDED."bitenSefer",
          "sonOynama" = GREATEST("SkTrainIlerleme"."sonOynama", EXCLUDED."sonOynama")`;
  const { bitenSefer } = await prisma.skTrainIlerleme.findUniqueOrThrow({ where: { userId_dersId: { userId: s.userId, dersId: s.dersId } } });

  await enIyiKarneyiYaz(s.userId, s.dersId, s.id);

  const uid = s.userId;
  const odul = await odulYaz(
    uid,
    { olay: s.durum === 'BITTI' ? TRAIN_ODUL_OLAYLARI.seferBitti : TRAIN_ODUL_OLAYLARI.seferIflas, anahtar: ODUL_ANAHTARI(s.id), refId: s.id },
    tablo,
  );
  if (secenek.kosulTuttu === true) {
    await odulYaz(uid, { olay: TRAIN_ODUL_OLAYLARI.dersKosulu(s.dersId), anahtar: KOSUL_ANAHTARI(s.id), refId: s.id }, tablo);
  }
  for (const y of icerik.manifest.yollar) {
    if (y.kapanis === s.dersId) await odulYaz(uid, { olay: TRAIN_ODUL_OLAYLARI.yolKapandi(y.id), anahtar: YOL_ANAHTARI(uid, y.id), refId: s.id }, tablo);
  }
  if (icerik.manifest.ustalik.dersler.includes(s.dersId)) {
    await odulYaz(uid, { olay: TRAIN_ODUL_OLAYLARI.ustalikBitti, anahtar: USTALIK_ANAHTARI(uid), refId: s.id }, tablo);
  }
  return { sayildi: true, bitenSefer, ...(odul ? { odul } : {}) };
}

// ─── (2) MERDİVEN (saf) ─────────────────────────────────────────────────────

/** Oyuncunun izi: ders başına biten sefer + açık seferli dersler. */
export interface OyuncuIzi {
  biten: ReadonlyMap<string, number>;
  acik: ReadonlySet<string>;
}

const KOSUL_METNI: Record<Dil, { bitir: (ders: string, yol: string) => string; yayindaDegil: (yol: string) => string }> = {
  en: {
    bitir: (ders, yol) => `Finish “${ders}” in ${yol} to open — a loss counts too`,
    yayindaDegil: (yol) => `Opens after ${yol} closes — its closing campaign isn't live yet`,
  },
  tr: {
    bitir: (ders, yol) => `${yol} yolunda “${ders}” seferini bitir — zararla bitmek de sayılır`,
    yayindaDegil: (yol) => `${yol} kapanınca açılır — kapanış seferi henüz yayında değil`,
  },
};

const yayindaMi = (icerik: TrainIcerigi, id: string) => icerik.dersler.get(id)?.durum === 'yayinda';

/** Bir yolun kapanış seferi bitti mi (BITTI | IFLAS; VOID sayılmaz). */
const kapandiMi = (iz: OyuncuIzi, kapanis: string) => (iz.biten.get(kapanis) ?? 0) > 0;

/**
 * Kilitliyse açılma koşulu (tek satır), açıksa null. `onceki` = merdivende bir önceki yol.
 * `kendi` (K164 a): yolun kendisi — kapanış seferi bittiyse yol açıktır. Ustalık `kendi` vermez (ölçütü değişmez).
 * Kilitli kalan yolda cümle aynen: önceki yolun kapanışını adlandırır.
 */
function kilitKosulu(
  icerik: TrainIcerigi,
  iz: OyuncuIzi,
  dil: Dil,
  onceki: TrainIcerigi['manifest']['yollar'][number] | undefined,
  kendi?: TrainIcerigi['manifest']['yollar'][number],
): string | null {
  if (!onceki || kapandiMi(iz, onceki.kapanis)) return null;
  if (kendi && kapandiMi(iz, kendi.kapanis)) return null;
  const ad = onceki.ad[dil];
  const kapanis = icerik.dersler.get(onceki.kapanis);
  if (!kapanis || kapanis.durum !== 'yayinda') return KOSUL_METNI[dil].yayindaDegil(ad);
  return KOSUL_METNI[dil].bitir(kapanis.metin[dil].baslik, ad);
}

/** Ustalık (D4): `onKosul` yolunun kapanış seferinden sonra açılır. */
export function ustalikDurumu(icerik: TrainIcerigi, iz: OyuncuIzi, dil: Dil): UstalikDto {
  const { onKosul } = icerik.manifest.ustalik;
  const yayindakiDers = icerik.sayaclar.ustalik.yayindaki;
  if (onKosul === null) return { acik: false, kosul: null, yayindakiDers };
  const yol = icerik.manifest.yollar.find((y) => y.id === onKosul);
  const kosul = kilitKosulu(icerik, iz, dil, yol);
  return { acik: kosul === null, kosul, yayindakiDers };
}

/** Dersin oyuncuya göre durumu. LESSONS serbest: yalnız ustalık dersi kilitlenir. */
export function dersDurumu(icerik: TrainIcerigi, iz: OyuncuIzi, ustalik: UstalikDto, dersId: string): OyuncuDersDurumu {
  if (iz.acik.has(dersId)) return 'devam';
  if (!ustalik.acik && icerik.manifest.ustalik.dersler.includes(dersId)) return 'kilitli';
  return (iz.biten.get(dersId) ?? 0) > 0 ? 'bitti' : 'acik';
}

/**
 * Yol merdiveni (D3 · D10). Yayında dersi olmayan yol listelenmez ama
 * merdivendeki yeri korunur (sonraki yolun koşulu onu adlandırır).
 * `rozetler`: tablo bir yol rozeti veriyorsa onun kimliği → kazanıldı mı.
 */
export function yolMerdiveni(
  icerik: TrainIcerigi,
  iz: OyuncuIzi,
  dil: Dil,
  ustalik: UstalikDto,
  rozetler: ReadonlyMap<string, { id: string; kazanildi: boolean }>,
): YolDto[] {
  const sirali = [...icerik.manifest.yollar].sort((a, b) => a.sira - b.sira);
  return sirali.flatMap((y, i) => {
    // KARAR 174: kapanış dersi `yayinda` olmayan yol oyuncuya listelenmez (yarım yol
    // görünmez; atama App Store 2.0'ı beklemeden iner, KARAR 149 · 151 korunur).
    if (!yolListelenirMi(icerik, y.id)) return [];
    const dersler = y.dersler.filter((id) => yayindaMi(icerik, id));
    if (dersler.length === 0) return [];
    const kosul = kilitKosulu(icerik, iz, dil, sirali[i - 1], y);
    return [{
      id: y.id,
      ad: y.ad[dil],
      sira: y.sira,
      dersler: dersler.map((id) => ({ id, oyuncuDurumu: dersDurumu(icerik, iz, ustalik, id) })),
      kapanis: y.kapanis,
      biten: dersler.filter((id) => (iz.biten.get(id) ?? 0) > 0).length,
      yayindaki: icerik.sayaclar.yollar[y.id]?.yayindaki ?? dersler.length,
      kilitli: kosul !== null,
      kosul,
      rozet: rozetler.get(y.id) ?? null,
    }];
  });
}

/** Ders kartı (§3.4). `sure` bilinmiyorsa kart kurulmaz (uydurma süre yok). */
export function dersKarti(
  d: TrainDersi,
  dil: Dil,
  oyuncuDurumu: OyuncuDersDurumu,
  kosul: string | null,
  /** undefined = süre bilinmiyor → kart yok · null = sefer kalıpla biter (KARAR 39) → kart, süresiz. */
  sure: { aralik: string; tur: number } | null | undefined,
  /** X20 · S-P15-K: `kartAkisKapsami` sonucu (async; çağıran okur). Kancasız kalıpta null. */
  akisKapsam: KartAkisKapsami | null = null,
): DersKartiDto | null {
  if (sure === undefined) return null;
  return DersKartiDtoSemasi.parse({
    id: d.id,
    baslik: d.metin[dil].baslik,
    vaat: d.metin[dil].vaat,
    kalip: d.kalip,
    tur: d.tur,
    yol: d.yol,
    sure,
    yayma: kartYaymasi(trainKalipKaydi().find((k) => k.id === d.kalip), d.sabitler),
    turSuresi: trainKalipKaydi().find((k) => k.id === d.kalip)?.kartTurSuresi?.(d.sabitler) ?? null,
    bitis: trainKalipKaydi().find((k) => k.id === d.kalip)?.kartBitis?.(d.sabitler) ?? null,
    okuma: kartOkumasi(trainKalipKaydi().find((k) => k.id === d.kalip), d.sabitler),
    bolge: kartBolgesi(trainKalipKaydi().find((k) => k.id === d.kalip), d.sabitler),
    tahmin: kartTahmini(trainKalipKaydi().find((k) => k.id === d.kalip), d.sabitler),
    mumSecimi: kartMumSecimi(trainKalipKaydi().find((k) => k.id === d.kalip), d.sabitler),
    adim: kartAdimi(trainKalipKaydi().find((k) => k.id === d.kalip), d.sabitler),
    itki: kartItkisi(trainKalipKaydi().find((k) => k.id === d.kalip), d.sabitler),
    akis: kartAkisi(trainKalipKaydi().find((k) => k.id === d.kalip), d.sabitler), // S-P18-2
    aynaYeri: kartAynaYeri(trainKalipKaydi().find((k) => k.id === d.kalip), d.sabitler), // S-P12-3
    akisKapsam, // X20 · S-P15-K
    kaynakIzleri: [...new Set(Object.values(d.sabitler).map((s) => s.kaynakIzi))].sort(),
    oyuncuDurumu,
    kosul,
    sunucuAcar: sunucuAcarMi(trainKalipKaydi().find((k) => k.id === d.kalip), d.sabitler),
    // Blok 533 · KARAR 139: bugünün dersi = açık sefer ya da hiç oynanmamış ders → yeni sefer beklemesi yok (null).
    yeniSeferAcilis: null,
  });
}

// ─── (3) OKUMA UÇLARI ────────────────────────────────────────────────────────

async function oyuncuIzi(uid: string): Promise<OyuncuIzi> {
  const [ilerleme, acik] = await Promise.all([
    prisma.skTrainIlerleme.findMany({ where: { userId: uid }, select: { dersId: true, bitenSefer: true } }),
    prisma.skTrainSefer.findMany({ where: { userId: uid, durum: 'ACIK' }, select: { dersId: true } }),
  ]);
  return { biten: new Map(ilerleme.map((i) => [i.dersId, i.bitenSefer])), acik: new Set(acik.map((a) => a.dersId)) };
}

/** Tablo bir yol rozeti veriyorsa (KARAR 35: yoksa alan null) kimlik + kazanıldı mı. */
async function yolRozetleri(uid: string, icerik: TrainIcerigi, tablo: OdulTablosu): Promise<Map<string, { id: string; kazanildi: boolean }>> {
  const out = new Map<string, { id: string; kazanildi: boolean }>();
  for (const y of icerik.manifest.yollar) {
    const rozetId = odulSatiri(tablo, TRAIN_ODUL_OLAYLARI.yolKapandi(y.id))?.rozetId ?? null;
    if (rozetId !== null) out.set(y.id, { id: rozetId, kazanildi: await rozetKazanildiMi(uid, rozetId) });
  }
  return out;
}

/** GET /yollar — merdiven + ustalık. */
export async function trainYollar(uid: string, dil: Dil, icerik: TrainIcerigi = trainIcerigi(), tablo: OdulTablosu = odulTablosu()): Promise<YollarDto> {
  const iz = await oyuncuIzi(uid);
  const ustalik = ustalikDurumu(icerik, iz, dil);
  const yollar = yolMerdiveni(icerik, iz, dil, ustalik, await yolRozetleri(uid, icerik, tablo));
  return YollarDtoSemasi.parse({ yollar, ustalik });
}

/** Açık seferden ders süresi (gerçek: hedef tur × turun mum aralığı); tur yoksa bilinmez. */
/**
 * TS-K: kartın süresi kalıbın sefer tanımından (`kalip.kayit.ts`, KARAR 39) —
 * açık sefer gerekmez. Kalıp tanımlayamıyorsa (ders sayıyı vermiyor ya da
 * kayıtta yok) undefined → açık seferden okunur.
 */
export function kalipSuresi(d: TrainDersi): { aralik: string; tur: number } | null | undefined {
  const k = trainKalipKaydi().find((x) => x.id === d.kalip);
  if (!k?.seferTanimi) return undefined;
  try {
    const t = k.seferTanimi(d.sabitler, d.id);
    if (!t) return undefined;
    // Z1: parçalı kalıpta süre `yayma`da (kart `sure` null) — iki yol (dersler · bugünün dersi) aynı kural.
    return t.hedefTur === null || k.kartYayma || k.kartTurSuresi || k.kartOkuma || k.kartBolge || k.kartTahmin || kartMumSecimi(k, d.sabitler) || kartAkisi(k, d.sabitler) ? null : { aralik: t.aralik, tur: t.hedefTur }; // K1: tur başına kalıp da · S-P04k bölge · P11 mum seçimi (ders düzeyi)
  } catch {
    return undefined;
  }
}

async function acikSeferSuresi(uid: string, dersId: string): Promise<{ aralik: string; tur: number } | undefined> {
  const s = await prisma.skTrainSefer.findFirst({
    where: { userId: uid, dersId, durum: 'ACIK' },
    select: { hedefTur: true, turlar: { select: { aralik: true }, orderBy: { sira: 'desc' }, take: 1 } },
  });
  const aralik = s?.turlar[0]?.aralik;
  return s && aralik && s.hedefTur !== null ? { aralik, tur: s.hedefTur } : undefined;
}

/** Bugünün dersi: açık sefer varsa o; yoksa açık yollarda sıradaki oynanmamış yayındaki ders. */
async function bugununDersi(uid: string, icerik: TrainIcerigi, iz: OyuncuIzi, dil: Dil, ustalik: UstalikDto, yollar: YolDto[], now: Date): Promise<DersKartiDto | null> {
  const acik = await prisma.skTrainSefer.findMany({ where: { userId: uid, durum: 'ACIK' }, select: { dersId: true }, orderBy: { acildi: 'desc' } });
  const aday =
    acik.map((a) => a.dersId).find((id) => yayindaMi(icerik, id)) ??
    yollar.filter((y) => !y.kilitli).flatMap((y) => y.dersler).find((d) => d.oyuncuDurumu === 'acik')?.id ??
    // KARAR 174: yolu oyuncuya listelenmeyen (kapanışı yayında olmayan) yolun yayındaki dersi
    // de yolsuz ders gibi sayılır — atama bugünkü «bugünün dersi»ni değiştirmez (ör. P09).
    [...icerik.dersler.values()].find((d) => d.durum === 'yayinda' && oyuncuYolu(icerik, d.yol) === null && dersDurumu(icerik, iz, ustalik, d.id) === 'acik')?.id;
  if (!aday) return null;
  const d = icerik.dersler.get(aday)!;
  const durum = dersDurumu(icerik, iz, ustalik, aday);
  const sure = kalipSuresi(d);
  const akisKapsam = await kartAkisKapsami(trainKalipKaydi().find((k) => k.id === d.kalip), d.sabitler, now.getTime());
  return dersKarti({ ...d, yol: oyuncuYolu(icerik, d.yol) }, dil, durum, durum === 'kilitli' ? ustalik.kosul : null, sure !== undefined ? sure : await acikSeferSuresi(uid, aday), akisKapsam);
}

/** Açık sinyal penceresi: oyuncunun açık P02 seferi olan derste, penceresi açık ve henüz cevaplanmamış sinyal. */
async function acikSinyalSayisi(uid: string, iz: OyuncuIzi, now: Date): Promise<number> {
  if (iz.acik.size === 0) return 0;
  return prisma.skTrainSinyal.count({
    where: {
      dersId: { in: [...iz.acik] },
      pencereBitis: { gt: now },
      turlar: { none: { userId: uid, durum: { not: 'BEKLIYOR' } } },
    },
  });
}

/** GET /home (§3.4). */
export async function trainHome(
  uid: string,
  dil: Dil,
  now: Date = new Date(sunucuZamaniMs()), // #436: tek oyun saati
  icerik: TrainIcerigi = trainIcerigi(),
  tablo: OdulTablosu = odulTablosu(),
): Promise<HomeDto> {
  const iz = await oyuncuIzi(uid);
  const ustalik = ustalikDurumu(icerik, iz, dil);
  const yollar = yolMerdiveni(icerik, iz, dil, ustalik, await yolRozetleri(uid, icerik, tablo));
  const [progress, acikSinyal, karneler] = await Promise.all([
    prisma.userMissionProgress.findUnique({ where: { userId: uid }, select: { currentStreak: true, lastActiveDate: true, skGoldClaimedDay: true, skMilestone7At: true, skMilestone30At: true, skMilestone100At: true } }),
    acikSinyalSayisi(uid, iz, now),
    prisma.skTrainSefer.findMany({ where: { userId: uid, durum: { in: ['BITTI', 'IFLAS'] } }, select: { karneJson: true } }),
  ]);
  const puanlar = karneler.map((k) => karnePuani(k.karneJson)).filter((p): p is number => p !== null);
  return HomeDtoSemasi.parse({
    bugununDersi: await bugununDersi(uid, icerik, iz, dil, ustalik, yollar, now),
    yollar,
    sayaclar: {
      bitenDers: [...iz.biten.values()].filter((n) => n > 0).length,
      // TS-K: kalıbın tanımladığı karne puanlarının ortalaması; puan yoksa null (uydurma yok).
      karneOrtalamasi: puanlar.length ? puanlar.reduce((a, b) => a + b, 0) / puanlar.length : null,
      // Tek seri (D9): CH sayacı, kırık seri 0 (`etkinSeri`).
      dailyStreak: etkinSeri(progress, now).currentStreak,
    },
    ustalik,
    // Bekleyen karne = karnesi henüz yazılmamış açık sefer (sunucu gerçek mumla yürütür).
    nabiz: { bekleyenKarne: iz.acik.size, acikSinyal },
  });
}

/** Karne sütunu → nesne; nesne olmayan karne kusurdur (uydurma boş nesne yok). */
/** Karnenin kalıp puanı (0–100) ya da null (kalıp puan tanımlamıyor / karne yok). */
export function karnePuani(j: Prisma.JsonValue | null): number | null {
  if (!j || typeof j !== 'object' || Array.isArray(j)) return null;
  const p = (j as Record<string, unknown>).puan;
  return typeof p === 'number' && Number.isFinite(p) ? p : null;
}

/** Sefer karnesinin puanı dersteki en iyisini geçerse `enIyiKarneJson` olur (kayıpsız JSON, B1). Puansız karne yazılmaz. */
async function enIyiKarneyiYaz(userId: string, dersId: string, seferId: string): Promise<void> {
  const s = await prisma.skTrainSefer.findUniqueOrThrow({ where: { id: seferId }, select: { karneJson: true } });
  const yeni = karnePuani(s.karneJson);
  if (yeni === null) return;
  const i = await prisma.skTrainIlerleme.findUnique({ where: { userId_dersId: { userId, dersId } }, select: { enIyiKarneJson: true } });
  const eski = karnePuani(i?.enIyiKarneJson ?? null);
  if (eski !== null && eski >= yeni) return;
  await prisma.$executeRaw`UPDATE "SkTrainIlerleme" SET "enIyiKarneJson" = ${JSON.stringify({ ...(s.karneJson as Record<string, unknown>), seferId })}::jsonb
    WHERE "userId" = ${userId} AND "dersId" = ${dersId}`;
}

function karneNesnesi(j: Prisma.JsonValue | null): Record<string, unknown> | null {
  if (j === null) return null;
  if (typeof j !== 'object' || Array.isArray(j)) throw new RangeError('train: karne nesne değil');
  return j as Record<string, unknown>;
}

/** «Kayıp aynası» alanları (`KayipAynasiDtoSemasi`; P12 karnesinin alt kümesi, d1 K9). */
const AYNA_ALANLARI = ['n', 'w', 'l', 'hw', 'hl', 'oran', 'h', 'hwTp', 'hwBitti', 'hwIzleniyor', 'hwVoid', 'hlSl', 'hlBitti', 'hlIzleniyor', 'hlVoid', 'netP1x', 'ucretP1x'] as const;

/**
 * S-P12-2 (P12-PLAN §3 Uçlar · d1 K9): SON BİTEN P12 seferinin karnesinden ayna; biten P12 seferi yoksa null. Süren sefer ilerleme
 * yolunda gösterilmez (yalnız `karneJson` okunur, okuma katmanı bindirme yok). «Son» = en geç `bitti`.
 */
function kayipAynasi(seferler: ReadonlyArray<{ id: string; dersId: string; durum: string; bitti: Date | null; karneJson: Prisma.JsonValue | null }>): Record<string, unknown> | null {
  const biten = seferler.filter((s) => s.dersId === 'P12' && s.durum === 'BITTI' && s.bitti !== null && s.karneJson !== null);
  if (biten.length === 0) return null;
  const son = biten.reduce((a, b) => (b.bitti!.getTime() > a.bitti!.getTime() ? b : a));
  const k = karneNesnesi(son.karneJson)!;
  return { ...Object.fromEntries(AYNA_ALANLARI.map((a) => [a, k[a]])), seferId: son.id };
}

/** GET /ilerleme (§3.4): sefer geçmişi · ders başına ilerleme · P02 kişisel süre (≥ 5 ölçüm). */
export async function trainIlerleme(uid: string): Promise<IlerlemeDto> {
  const [seferler, dersler, girisler] = await Promise.all([
    prisma.skTrainSefer.findMany({ where: { userId: uid }, orderBy: { acildi: 'desc' }, select: { id: true, dersId: true, durum: true, bitti: true, karneJson: true } }),
    prisma.skTrainIlerleme.findMany({ where: { userId: uid }, orderBy: { dersId: 'asc' } }),
    // Kişisel süre = TETİKTEN girişe (KARAR 14): teklifin `sinyalKapanisMs`i → oyuncunun giriş kararı.
    // Kalıbın tek tanımı (`girisGecikmesiMs`) — kesme, karne ve /sinyaller ile aynı sayı; sinyal
    // satırının yazıldığı an (worker gecikmesi) tetik DEĞİL.
    prisma.skTrainTur.findMany({
      where: { userId: uid, kalip: 'sinyal-seferi', oyuncuKarari: true, kararAni: { not: null } },
      select: { kararAni: true, kararJson: true },
    }),
  ]);
  const sureler = girisler.flatMap((t) => {
    const teklif = P02TeklifSemasi.safeParse(t.kararJson);
    return t.kararAni && teklif.success ? [girisGecikmesiMs(t.kararAni.getTime(), teklif.data.sinyalKapanisMs)] : [];
  });
  const kisiselSure = kisiselSureOzeti(sureler, KISISEL_SURE_ESIGI);
  return IlerlemeDtoSemasi.parse({
    seferler: seferler.map((s) => ({
      id: s.id,
      dersId: s.dersId,
      durum: s.durum,
      bitti: s.bitti?.toISOString() ?? null,
      karne: karneNesnesi(s.karneJson),
    })),
    dersler: dersler.map(ilerlemeDersDto),
    kisiselSure,
    // S-P12-1/2: P12 «Kayıp aynası» = son biten P12 seferinin `karneJson` alt kümesi (tek kaynak; izleme çözülünce karne yeniden yazılır, S3).
    kayipAynasi: kayipAynasi(seferler),
  });
}

/**
 * Sefer açıcının kilit sorusu (POST /dersler/:id/sefer — §3.4; uç bu dilimin
 * değil; çağıran `TrainHatasi('LESSON_LOCKED', kosul)` atar). LESSONS serbest:
 * yalnız kilitli ustalık dersi kilitlidir.
 */
export async function dersKilidi(uid: string, dersId: string, dil: Dil, icerik: TrainIcerigi = trainIcerigi()): Promise<{ kilitli: boolean; kosul: string | null }> {
  if (!icerik.manifest.ustalik.dersler.includes(dersId)) return { kilitli: false, kosul: null };
  const ustalik = ustalikDurumu(icerik, await oyuncuIzi(uid), dil);
  return { kilitli: !ustalik.acik, kosul: ustalik.kosul };
}

