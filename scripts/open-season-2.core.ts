/**
 * SEZON AÇILIŞI — çekirdek. `scripts/open-season-2.ts` yalnız bunu çağırır;
 * test (`tests/scripts/sezon-acilisi.test.ts`) de aynı fonksiyonu koşar.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * 2026-09-25 — PREMIUM PAKET ADIMI + YEREL KAPI
 *
 * Yerel `season_launch_1` ön kontrolü iki EKSİK verdi: açılış bayrağı ve
 * "premium satılabilir" (`season_launch_1__premium_pass` active=false; Apple
 * ürünü `hpremium.s1` ACTIVE, NON_CONSUMABLE, 4,99 $). Sezonu paketsiz açmak
 * vitrine ölü buton koyar (C1.5); paketi sezonsuz açmak görünmeyen bir şerit
 * satar. İkisi BİRLİKTE açılır — tek `$transaction`, ya ikisi ya hiçbiri.
 * Karar: AI Automation › "Build An AI E-Commerce Store With Me" [1290–1440 sn]
 * (plan §0 · ORKESTRA 15:4x): ücretli ürün test ortamında açılır, satın alma
 * uçtan uca denenir. Fiyat DEĞİŞMEZ — bu dosya hiçbir fiyat alanı yazmaz;
 * paket fiyatı ürün fiyatıyla (ve katalogdaki USD ile) uyuşmazsa açmaz.
 *
 * Paket kuralları `activate-t0-packs.ts`ten taşındı:
 *   · bitmiş (ENDED) sezonun paketi açılmaz — oyuncu öder, şerit teslim etmez
 *   · ürün NON_CONSUMABLE olmalı (grant idempotent; Consumable ikinci kez satar)
 *   · ürün satırı yoksa bu betik YARATMAZ — o iş ASC + activate-t0-packs'tir
 *
 * YEREL KAPI: yazan ya da yazmayan her koşum önce bağlandığı sunucuyu SQL ile
 * sorar (`inet_server_addr/port`, `current_database`). Hedef loopback +
 * 5433 + `cryptohighway_sk` değilse hiçbir sorgu atılmadan durur. Üretim
 * veritabanı inşaat boyunca yazılmaz (Server/CLAUDE.md koruma kuralı).
 */
import prisma from '../src/core/config/db';
import {
  runStorefrontAudit,
  type StorefrontViolation,
} from '../src/features/purchase/storefront-guard';
import { USD_BY_APPLE_PRODUCT_ID } from '../src/features/store-product/catalog-prices.config';

export type Hedef = { port: number; db: string };
export const YEREL_HEDEF: Hedef = { port: 5433, db: 'cryptohighway_sk' };
const LOOPBACK = new Set(['127.0.0.1', '::1']);

export type Durum = 'OK' | 'AÇILACAK' | 'EKSİK';
export type Kontrol = { ad: string; durum: Durum; detay: string };
export type SonucKodu =
  | 'YEREL_DEGIL'
  | 'SEZON_YOK'
  | 'ENGEL'
  | 'ZATEN_ACIK'
  | 'ON_KONTROL_TEMIZ'
  | 'ACILDI';

export type Sonuc = {
  kod: SonucKodu;
  kontroller: Kontrol[];
  /** Vitrin kalkanının bu sezona (sezon kodu / paket anahtarı) ait ihlalleri. */
  sezonIhlalleri: StorefrontViolation[];
  /** Gerçekten yazılan alanlar — ön kontrolde her zaman boş. */
  yazilan: string[];
};

type Log = (satir: string) => void;

/** Bağlanılan sunucu gerçekten yerel geliştirme DB'si mi? SQL ile sorulur. */
export async function yerelKapi(hedef: Hedef): Promise<{ gecti: boolean; detay: string }> {
  const [r] = await prisma.$queryRaw<{ addr: string | null; port: number; db: string }[]>`
    SELECT host(inet_server_addr()) AS addr, inet_server_port() AS port, current_database() AS db`;
  // Unix soketinde addr NULL döner — soket de yereldir.
  const adres = r.addr ?? 'unix-socket';
  const gecti =
    (r.addr === null || LOOPBACK.has(r.addr)) && Number(r.port) === hedef.port && r.db === hedef.db;
  return { gecti, detay: `${adres}:${r.port}/${r.db} (beklenen loopback:${hedef.port}/${hedef.db})` };
}

function sezonaAit(v: StorefrontViolation, kod: string, packKey: string | null): boolean {
  return v.id === kod || (packKey !== null && v.id === packKey);
}

export async function sezonAcilisi(o: {
  seasonCode: string;
  write: boolean;
  hedef?: Hedef;
  log?: Log;
}): Promise<Sonuc> {
  const log: Log = o.log ?? (() => {});
  const bos = (kod: SonucKodu, kontroller: Kontrol[] = []): Sonuc => ({
    kod,
    kontroller,
    sezonIhlalleri: [],
    yazilan: [],
  });

  const kapi = await yerelKapi(o.hedef ?? YEREL_HEDEF);
  log(`== yerel kapı: ${kapi.gecti ? 'OK' : 'RED'} ${kapi.detay}`);
  if (!kapi.gecti) return bos('YEREL_DEGIL');

  const sezon = await prisma.seasonDefinition.findUnique({ where: { code: o.seasonCode } });
  if (!sezon) return bos('SEZON_YOK');

  const kontroller: Kontrol[] = [];

  // 1 — şerit gerçekten dolu mu (boş sezon açmak, kapalı sezondan kötüdür)
  const tiers = await prisma.seasonRewardTier.findMany({ where: { seasonId: sezon.id } });
  const free = tiers.filter(t => t.track === 'FREE');
  const prem = tiers.filter(t => t.track === 'PREMIUM');
  const freeGold = free.reduce((a, t) => a + t.deltaGold, 0);
  const premGold = prem.reduce((a, t) => a + t.deltaGold, 0);
  kontroller.push({
    ad: 'ödül şeridi',
    durum: free.length === sezon.maxTier && prem.length === sezon.maxTier ? 'OK' : 'EKSİK',
    detay: `FREE ${free.length}/${sezon.maxTier} (${freeGold} Gold) · PREMIUM ${prem.length}/${sezon.maxTier} (${premGold} Gold)`,
  });

  // 2 — sezon bitmiş mi (bitmiş sezon da, onun paketi de açılmaz)
  kontroller.push({
    ad: 'sezon durumu',
    durum: sezon.status === 'ENDED' ? 'EKSİK' : 'OK',
    detay:
      sezon.status === 'ENDED'
        ? `status=ENDED — bitmiş sezon ve paketi açılmaz (şerit teslim edemez)`
        : `status=${sezon.status}`,
  });

  // 3 — premium satılabilir mi (paket + SKU zinciri + fiyat uyumu)
  let packKontrol: Kontrol = { ad: 'premium paket', durum: 'EKSİK', detay: 'premiumPackKey YOK' };
  let packAcilacak = false;
  if (sezon.premiumPackKey) {
    const pack = await prisma.packDefinition.findUnique({ where: { key: sezon.premiumPackKey } });
    const sku = pack
      ? await prisma.storeProduct.findUnique({ where: { appleProductId: pack.appleProductId } })
      : null;
    const katalogUsd = pack ? USD_BY_APPLE_PRODUCT_ID[pack.appleProductId] : undefined;
    if (!pack) packKontrol.detay = `PackDefinition '${sezon.premiumPackKey}' YOK`;
    else if (!sku) packKontrol.detay = `SKU '${pack.appleProductId}' YOK (ASC + activate-t0-packs işi; bu betik yaratmaz)`;
    else if (sku.status !== 'ACTIVE') packKontrol.detay = `SKU '${sku.appleProductId}' status=${sku.status}`;
    else if (sku.productType !== 'NON_CONSUMABLE')
      packKontrol.detay = `SKU tipi ${sku.productType} — NON_CONSUMABLE ZORUNLU (grant idempotent; Consumable ikinci kez satar)`;
    else if (pack.priceUsd !== sku.defaultPrice)
      packKontrol.detay = `fiyat uyuşmuyor: paket $${pack.priceUsd} ≠ SKU $${sku.defaultPrice} — bu betik fiyat yazmaz`;
    else if (katalogUsd !== undefined && katalogUsd !== pack.priceUsd)
      packKontrol.detay = `fiyat uyuşmuyor: paket $${pack.priceUsd} ≠ katalog $${katalogUsd} — bu betik fiyat yazmaz`;
    else {
      const zincir =
        `${pack.key} → ${sku.appleProductId} ${sku.status} ${sku.productType} ` +
        `$${pack.priceUsd}${katalogUsd === undefined ? ' (katalog USD yok)' : ' = katalog'}`;
      if (pack.active) packKontrol = { ad: 'premium paket', durum: 'OK', detay: `${zincir} · active=true` };
      else if (sezon.status === 'ENDED')
        packKontrol.detay = `${zincir} · active=false ve sezon ENDED — açılmaz`;
      else {
        packKontrol = {
          ad: 'premium paket',
          durum: 'AÇILACAK',
          detay: `${zincir} · active=false → açılacak (fiyat aynı kalır)`,
        };
        packAcilacak = true;
      }
    }
  }
  kontroller.push(packKontrol);

  // 4 — takvim zinciri: önceki sezonla arada boşluk var mı
  const [onceki] = await prisma.seasonDefinition.findMany({
    where: { endsAt: { lte: sezon.startsAt } },
    orderBy: { endsAt: 'desc' },
    take: 1,
  });
  const boslukMs = onceki ? sezon.startsAt.getTime() - onceki.endsAt.getTime() : 0;
  kontroller.push({
    ad: 'takvim zinciri',
    durum: !onceki || boslukMs <= 60_000 ? 'OK' : 'EKSİK',
    detay: onceki
      ? `${onceki.code} bitişi → ${o.seasonCode} başlangıcı arası ${(boslukMs / 3_600_000).toFixed(2)} saat`
      : 'önceki sezon yok (ilk sezon)',
  });

  // 5 — bayrağın kendisi
  const sezonAcilacak = !sezon.active;
  kontroller.push({
    ad: 'açılış bayrağı',
    durum: sezon.active ? 'OK' : 'AÇILACAK',
    detay: `status=${sezon.status} active=${sezon.active} · pencere ${sezon.startsAt.toISOString()} → ${sezon.endsAt.toISOString()}`,
  });

  const ihlaller = async () =>
    (await runStorefrontAudit()).violations.filter(v =>
      sezonaAit(v, o.seasonCode, sezon.premiumPackKey),
    );
  const sonuc = (kod: SonucKodu, sezonIhlalleri: StorefrontViolation[], yazilan: string[] = []): Sonuc => ({
    kod,
    kontroller,
    sezonIhlalleri,
    yazilan,
  });

  // Bir engel varken HİÇBİR ŞEY açılmaz — ne paket ne sezon. Yarım açılış
  // (satılan ama görünmeyen şerit / görünen ama satılamayan şerit) ölü butondur.
  if (kontroller.some(k => k.durum === 'EKSİK')) return sonuc('ENGEL', await ihlaller());
  if (!packAcilacak && !sezonAcilacak) return sonuc('ZATEN_ACIK', await ihlaller());
  if (!o.write) return sonuc('ON_KONTROL_TEMIZ', await ihlaller());

  const yazilan: string[] = [];
  await prisma.$transaction(async tx => {
    if (packAcilacak) {
      await tx.packDefinition.update({ where: { key: sezon.premiumPackKey! }, data: { active: true } });
      yazilan.push(`PackDefinition{${sezon.premiumPackKey}}.active=true`);
    }
    if (sezonAcilacak) {
      await tx.seasonDefinition.update({ where: { code: o.seasonCode }, data: { active: true } });
      yazilan.push(`SeasonDefinition{${o.seasonCode}}.active=true`);
    }
  });
  return sonuc('ACILDI', await ihlaller(), yazilan);
}
