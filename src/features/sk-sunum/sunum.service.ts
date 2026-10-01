/**
 * sk-sunum — Presenter'ın sunucu tarafı (M5 · S6-c, 2026-10-01; `M5-MIMARI-NOTU.md` §2.1 · §3 · §8 D2 D3).
 * ══════════════════════════════════════════════════════════════════════════
 *
 * ═══ KİM GÖRÜR (D2) ══════════════════════════════════════════════════════
 * Yalnız elle atanmış ADMIN (`hasRole('ADMIN')`, SUPER_ADMIN izli geçer) VE
 * bu kullanıcı için açık `SK_PRESENTER_ENABLED` (kapalı doğar; `allowUserIds`).
 * Biri yoksa bütün `/sk/sunum/*` **404**: presenter'ın varlığı sızmaz (403
 * "burada bir şey var" derdi — `sk.service.ts` başlığındaki gerekçe).
 *
 * ═══ NE YAPAR (D3) ═══════════════════════════════════════════════════════
 * Her ortamda: beat · ⓘ · sessiz · gecikme — dördü de İSTEMCİDE koşar, sunucu
 * yalnız listeler; oyuncunun gördüğü hiçbir sonucu değiştirmez.
 * Yalnız ÜRETİM DIŞINDA (`sunum.ortam.ts`, fail-closed) VE yalnız KUM HAVUZU
 * hesabıyla:
 *   · `saat`  — `GET /sk/time` ofseti (`sunum.saat.ts`; arena/kesim saati kaymaz).
 *   · `zorla` — mevcut kancanın sonucu: `lfa.rules` › `rollDrop({force})`
 *               (`relic` = presenter'ın relic'i, `item` = LASER `forceItem`ın
 *               garantili eşyası). Gerçek kural, gerçek sunucu tohumu; tohum
 *               cevapta ve kayıtta (herkes yeniden hesaplar). Eşya VERİLMEZ,
 *               para YAZILMAZ: sonuç sahnede gösterilir, defter `SkSunumKaydi`.
 * Üretimde bu iki uç 403, durumda güç listesinde yoklar.
 *
 * ═══ DENETİM ═════════════════════════════════════════════════════════════
 * Her saat değişikliği ve her zorlama ÖNCE `SkSunumKaydi`na yazılır, SONRA
 * etkisi uygulanır: kaydı düşen eylem hiç olmamıştır.
 */
import { randomUUID, randomBytes } from 'crypto';

import { Prisma } from '@prisma/client';

import prisma from '../../core/config/db';
import { getSecureContext } from '../../core/config/context';
import { HttpError } from '../../core/types/error';
import { rollDrop, type LfaDrop } from '../sk-arena/lfa.rules';
import { kumHavuzuMu } from './sunum.kumHavuzu';
import { sunucuOrtami, uretimDisiMi, type SunucuOrtami } from './sunum.ortam';
import { SAAT_OFSET_TAVANI_MS, sunumSaatOfsetiMs, sunumSaatiniKur } from './sunum.saat';

export const SK_PRESENTER_BAYRAGI = 'SK_PRESENTER_ENABLED';
/** Presenter rolü — elle atanır (DB satırı; üretimde Reader). */
export const SUNUM_ROLU = 'ADMIN';

/** Her ortamda var olan güçler (istemcide koşar). */
export const TEMEL_GUCLER = ['beat', 'bilgi', 'sessiz', 'gecikme'] as const;
/** Yalnız üretim dışı + kum havuzu. */
export const URETIM_DISI_GUCLER = ['saat', 'zorla'] as const;
export type SunumGucu = (typeof TEMEL_GUCLER)[number] | (typeof URETIM_DISI_GUCLER)[number];

/** `POST /sk/sunum/zorla/:tur` — mevcut kancalar, başka tür yok. */
export const ZORLA_TURLERI = ['relic', 'item'] as const;
export type ZorlaTuru = (typeof ZORLA_TURLERI)[number];

export type SunumDurumu = {
  acik: true;
  roller: string[];
  sunucuOrtami: SunucuOrtami;
  guc: SunumGucu[];
  /** Bu hesap kum havuzunda mı (saat/zorla yalnız onunla). */
  kumHavuzu: boolean;
  /** `GET /sk/time`ın şu an uyguladığı ofset; üretimde her zaman 0. */
  saatOfsetMs: number;
  /** `zorla` güçteyse türler; değilse boş. */
  zorlaTurleri: ZorlaTuru[];
};

export async function sunumDurumu(uid: string): Promise<SunumDurumu> {
  const kumHavuzu = await kumHavuzuMu(uid);
  const genis = uretimDisiMi() && kumHavuzu;
  return {
    acik: true,
    roller: [...(getSecureContext()?.roles ?? [])],
    sunucuOrtami: sunucuOrtami(),
    guc: genis ? [...TEMEL_GUCLER, ...URETIM_DISI_GUCLER] : [...TEMEL_GUCLER],
    kumHavuzu,
    saatOfsetMs: sunumSaatOfsetiMs(),
    zorlaTurleri: genis ? [...ZORLA_TURLERI] : [],
  };
}

/**
 * Saat/zorla kapısı: üretimde 403 `PRESENTER_PRODUCTION`, kum havuzu dışı 403
 * `SANDBOX_ONLY`. Rol + bayrak kapısı (404) bundan ÖNCE koşmuştur.
 */
export async function uretimDisiGucKapisi(uid: string): Promise<'local' | 'staging'> {
  const ortam = sunucuOrtami();
  if (ortam === 'production') {
    throw new HttpError(403, 'Presenter clock and force are off on a production server', undefined, 'PRESENTER_PRODUCTION');
  }
  if (!(await kumHavuzuMu(uid))) {
    throw new HttpError(403, 'Presenter clock and force run only on a sandbox account', undefined, 'SANDBOX_ONLY');
  }
  return ortam;
}

export type SaatCevabi = { kayitId: string; oncekiMs: number; ofsetMs: number; epochMs: number; iso: string };

export async function saatKur(uid: string, ofsetMs: unknown): Promise<SaatCevabi> {
  const ortam = await uretimDisiGucKapisi(uid);
  if (typeof ofsetMs !== 'number' || !Number.isInteger(ofsetMs) || Math.abs(ofsetMs) > SAAT_OFSET_TAVANI_MS) {
    throw new HttpError(400, `ofsetMs must be an integer within ±${SAAT_OFSET_TAVANI_MS} ms`, undefined, 'CLOCK_OFFSET_INVALID');
  }
  const oncekiMs = sunumSaatOfsetiMs();
  const epochMs = Date.now() + ofsetMs;
  const kayit = await prisma.skSunumKaydi.create({
    data: { userId: uid, eylem: 'SAAT', tur: null, ortam, girdi: { oncekiMs, ofsetMs }, sonuc: { ofsetMs, epochMs } },
    select: { id: true },
  });
  sunumSaatiniKur(ofsetMs);
  return { kayitId: kayit.id, oncekiMs, ofsetMs, epochMs, iso: new Date(epochMs).toISOString() };
}

export type ZorlaCevabi = { kayitId: string; tur: ZorlaTuru; seed: string; runId: string; sonuc: LfaDrop };

export async function zorla(uid: string, tur: string): Promise<ZorlaCevabi> {
  const ortam = await uretimDisiGucKapisi(uid);
  if (!(ZORLA_TURLERI as readonly string[]).includes(tur)) {
    throw new HttpError(400, `Unknown force kind: ${tur}`, { turler: ZORLA_TURLERI }, 'UNKNOWN_FORCE_KIND');
  }
  const force = tur as ZorlaTuru;
  const seed = randomBytes(16).toString('hex');
  const runId = `sunum:${randomUUID()}`;
  const girdi = { seed, runId, index: 0, combo: 0, bonusPct: 0, force };
  const sonuc = rollDrop(girdi);
  const kayit = await prisma.skSunumKaydi.create({
    data: { userId: uid, eylem: 'ZORLA', tur: force, ortam, girdi, sonuc: sonuc as unknown as Prisma.InputJsonValue },
    select: { id: true },
  });
  return { kayitId: kayit.id, tur: force, seed, runId, sonuc };
}
