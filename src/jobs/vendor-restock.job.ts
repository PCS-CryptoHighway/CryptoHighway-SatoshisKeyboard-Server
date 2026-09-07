/**
 * VENDOR YENİDEN-STOK — vitrin tükenince ölmesin. (2026-08-22)
 *
 * ═══ KUSUR NEYDİ, NASIL GÖRÜNÜYORDU ══════════════════════════════════════
 * Vendor vitrini (`caravan_trader`) oyunun TEK BÜYÜK Gold sink'i: doktrin
 * hatları (BUSHIDO/TEMPEST/TETSU) ve ekipman burada Gold karşılığı satılıyor.
 * Stoğu kuran şey `scripts/seed-vendor-liquidity.ts` — ELLE çalıştırılan bir
 * betik. Betiğin kendi başlığı itiraf ediyordu: *"tükendiğinde script yeniden
 * çalıştırılır"*.
 *
 * ÖLÇÜM: `grep -rn 'restock' src/` → SIFIR. `scheduler.ts`te 16 `cron.schedule`
 * kaydı var, hiçbiri vendor/likidite değil. Yani stok yolu şuydu: bir oyuncu
 * son Ensō Brush'ı alır → raf boşalır → vitrin BOŞ görünür → ve bunu kimse
 * ÖĞRENMEZ. Hata yok, log yok, alarm yok; yalnızca satmayan bir dükkân.
 * Sessiz sıfırın tam tanımı — [[feedback-var-olmak-anlamli-degil]].
 *
 * ═══ NEDEN "SÜRE" DEĞİL "KALAN ADET" ═════════════════════════════════════
 * `market.deployment.service.ts` SEMBOL: `orderExpiresAt = data.type === 'LIMIT'
 * ? (data.expiresAt ?? null) : null` — ve tohum betiği `expiresAt` HİÇ
 * geçmiyor. Yani vendor emirleri ASLA sona ermez; raf yalnızca FILL ile
 * boşalır. Dolayısıyla bu iş süreye değil `remainingQty`ye bakar. Süreye
 * bakan bir iş, hiçbir zaman tetiklenmeyen bir iş olurdu.
 *
 * ═══ EKONOMİ KİLİDİ (tohumdan AYNEN devralındı) ══════════════════════════
 *  · YALNIZ SELL. BUY emri ASLA kurulmaz → vendor para basmaz, Gold'u yakar.
 *  · P1X-kote pair'ler ATLANIR (`quoteAsset: { not: 'P1X' }`) → vendor'un P1X
 *    karşılığı Gold satması IAP Gold paketlerini baltalar (MONEY IN).
 *  · Fiyat UYDURULMAZ. Kaynağı olmayan pair atlanır ve RAPORLANIR.
 *
 * ═══ IDEMPOTENCY PAIR BAŞINA (kullanıcı başına DEĞİL) ════════════════════
 * Yeniden-stok bir item GRANT'ı içerir (`addUserItemByCode`) — yani yanlış
 * kurulmuş bir tekrar-güvenlik her turda vendor'a item BASAR.
 * ([[feedback-idempotency-kapsami]]: koruma yanlış kapsamda kurulunca aynı
 * ödeme iki kez yapılmıştı.) Burada koruma iki katmanlı ve ikisi de PAIR
 * kapsamında:
 *   1. Eksik, KADEME (pair+fiyat) başına hesaplanır: defterde zaten duran
 *      `remainingQty` hedeften düşülür. Hiç satış olmadıysa eksik 0'dır ve iş
 *      hiçbir şey yapmaz — kaç kez koşarsa koşsun.
 *   2. Grant, eksikten vendor'un SERBEST (rezerve edilmemiş) stoğu düşülerek
 *      hesaplanır. İptal edilmiş bir emirden artan mal önce RAFA konur, yeni
 *      mal basılmaz.
 */
import { MarketDeploymentStatus } from '@prisma/client';
import prisma from '../core/config/db';
import logger from '../core/config/logger';
import { addUserItemByCode } from '../features/user/item/user.item.service';
import { createMarketDeployment } from '../features/marketplace/deployment/market.deployment.service';
import {
  VENDOR_ID,
  hedefKademeler,
  type Kademe,
} from '../features/marketplace/vendor/vendor-liquidity.config';

export type VendorRestockSonuc = {
  /** `false` → iş GERÇEKTEN çalışamadı. "0 ilan kondu" başarı sayılmaz. */
  ok: boolean;
  neden?: string;
  taranan: number;
  eksikBulunan: number;
  konanIlan: number;
  basilanAdet: number;
  atlanan: Array<{ pair: string; neden: string }>;
};

const BOS = (): Omit<VendorRestockSonuc, 'ok' | 'neden'> => ({
  taranan: 0,
  eksikBulunan: 0,
  konanIlan: 0,
  basilanAdet: 0,
  atlanan: [],
});

/**
 * Prisma `Decimal` → sayı. Kademe eşleştirmesi FİYATA göre yapılır ve fiyatlar
 * burada tamsayıdır (`Math.ceil`), bu yüzden sayısal karşılaştırma güvenli.
 * Dize karşılaştırması değil: `Decimal(36,6)` "35" mi "35.000000" mu döndürür
 * garanti değildir ve o belirsizlik defterde HAYALET kademe üretirdi.
 */
const fiyatSayisi = (p: unknown): number | null => {
  if (p === null || p === undefined) return null;
  const n = Number(p);
  return Number.isFinite(n) && n > 0 ? n : null;
};

/**
 * Fiyat haritasında OLMAYAN pair'in rafını vendor'un KENDİ geçmişinden türetir.
 *
 * ⚠ BU DAL OLMADAN İŞ, KORUMAK İÇİN YAZILDIĞI VİTRİNİ ATLARDI. Doktrin hattı
 * item'ları (`BUSHIDO_*`, `TEMPEST_*`, `TETSU_*`) fiyatlarını kendi seed
 * betiklerinde taşır; `GOLD_PRICES`te YOKTURLAR (ölçüldü: `grep -c 'BUSHIDO'
 * catalog-prices.config.ts` → 0). Yalnız haritaya bakan bir iş, en pahalı Gold
 * sink'i sessizce kapsam dışı bırakırdı.
 *
 * FİYAT: en YENİ ilanın fiyatı → seed'de yapılan fiyat güncellemesi kendiliğinden
 * geçerli olur.
 * ADET: o fiyattaki TÜM geçmişin EN BÜYÜĞÜ. "Son ilanın adedi" DEĞİL — çünkü
 * son ilan bu işin kendi koyduğu bir eksik-tamamlama (ör. 1 adet) olabilir ve
 * raf her turda bir tık küçülerek 3 → 1 → ... diye SESSİZCE erirdi. Mandal
 * yalnız yukarı döner: rafı büyütmek açık bir reseed ister.
 */
async function gecmistenRaf(pairId: string): Promise<Kademe[] | null> {
  const son = await prisma.marketDeployment.findFirst({
    where: {
      userId: VENDOR_ID,
      techNetworkId: pairId,
      side: 'SELL',
      type: 'LIMIT',
      price: { not: null },
    },
    orderBy: { createdAt: 'desc' },
    select: { price: true },
  });
  const fiyat = fiyatSayisi(son?.price);
  if (fiyat === null) return null;

  const enBuyuk = await prisma.marketDeployment.aggregate({
    where: {
      userId: VENDOR_ID,
      techNetworkId: pairId,
      side: 'SELL',
      type: 'LIMIT',
      price: son!.price,
    },
    _max: { quantity: true },
  });
  const adet = enBuyuk._max.quantity ?? 0;
  if (adet <= 0) return null;

  return [{ adet, fiyat }];
}

/** Vendor'un o item'daki SERBEST (aktif rezervasyon düşülmüş) stoğu. */
async function serbestStok(baseItemId: string): Promise<number> {
  const userItem = await prisma.userItem.findFirst({
    where: { userId: VENDOR_ID, itemId: baseItemId, level: 0 },
    select: { id: true, quantity: true },
  });
  if (!userItem) return 0;

  // `createMarketDeployment`in KENDİ formülü (aynı dosyadaki SELL dalı):
  // available = quantity − (Σ rezerve − Σ tüketilen). Burada farklı bir
  // hesap yapmak, işin "yer var" deyip servisin 409 vermesi demek olurdu.
  const rez = await prisma.marketItemReservation.aggregate({
    where: { userItemId: userItem.id, status: 'ACTIVE' },
    _sum: { quantity: true, consumedQuantity: true },
  });
  const rezerve = (rez._sum.quantity ?? 0) - (rez._sum.consumedQuantity ?? 0);
  return userItem.quantity - rezerve;
}

export async function processVendorRestock(): Promise<VendorRestockSonuc> {
  const sonuc = BOS();

  // ═══ 🔴 VAKUM KORUMASI 1 — vendor yoksa iş "temiz" değil, ÇALIŞMAMIŞTIR ══
  // Vendor hesabı silinmiş/hiç kurulmamışsa aşağıdaki döngü hiçbir eksik
  // bulamaz ve iş `konanIlan: 0` ile döner — SAĞLIKLI bir turla BİREBİR aynı
  // şekil. [[feedback-vakum-basari]]: aracın başarısızlığı başarısıyla aynı
  // şekle sahip olmamalı. Bu yüzden ok:false + KIRMIZI log.
  const vendor = await prisma.user.findUnique({ where: { id: VENDOR_ID }, select: { id: true } });
  if (!vendor) {
    logger.error('vendor.restock.job.vendor_yok', {
      vendorId: VENDOR_ID,
      neden: 'Vitrin sahibi hesap yok — hiçbir raf doldurulamaz.',
    });
    return { ok: false, neden: 'vendor-yok', ...sonuc };
  }

  // EKONOMİ KİLİDİ: P1X-kote pair'ler sorgunun DIŞINDA (IAP koruması).
  const pairs = await prisma.techNetwork.findMany({
    where: { status: 'ACTIVE', quoteAsset: { not: 'P1X' } },
    select: { id: true, baseItemId: true, baseItem: { select: { itemCode: true } } },
  });

  // ═══ 🔴 VAKUM KORUMASI 2 — hiç pair yoksa taranacak raf da yoktur ═══════
  if (pairs.length === 0) {
    logger.error('vendor.restock.job.pair_yok', {
      neden: 'ACTIVE + ITEM-kote pair bulunamadı — vitrin diye bir şey yok.',
    });
    return { ok: false, neden: 'pair-yok', ...sonuc };
  }

  for (const pair of pairs) {
    sonuc.taranan += 1;
    const code = pair.baseItem.itemCode;
    try {
      // Hedef raf: önce fiyat haritası, olmazsa vendor'un kendi geçmişi.
      const raf = hedefKademeler(code) ?? (await gecmistenRaf(pair.id));
      if (!raf) {
        // Fiyat UYDURULMAZ — bu bir ekonomi kararıdır, varsayılanı olamaz.
        sonuc.atlanan.push({ pair: code, neden: 'fiyat-kaynagi-yok' });
        continue;
      }

      const acik = await prisma.marketDeployment.findMany({
        where: {
          userId: VENDOR_ID,
          techNetworkId: pair.id,
          side: 'SELL',
          status: { in: [MarketDeploymentStatus.OPEN, MarketDeploymentStatus.PARTIAL] },
          remainingQty: { gt: 0 },
        },
        select: { price: true, remainingQty: true },
      });

      // Defterde fiyat başına GERÇEKTEN duran adet.
      const mevcut = new Map<number, number>();
      for (const o of acik) {
        const f = fiyatSayisi(o.price);
        if (f === null) continue; // fiyatsız emir merdivende bir kademe değildir
        mevcut.set(f, (mevcut.get(f) ?? 0) + o.remainingQty);
      }

      // Eksik KADEME başına: kısmen tükenmiş raf da doldurulur. Yalnız
      // "tamamen boşalmış" rafı doldurmak, 5'te 4'ü satılmış bir rafı
      // aylarca tek adetle bırakırdı.
      const eksikler = raf
        .map(k => ({ ...k, eksik: k.adet - (mevcut.get(k.fiyat) ?? 0) }))
        .filter(k => k.eksik > 0);
      if (eksikler.length === 0) continue;

      sonuc.eksikBulunan += 1;
      const toplamEksik = eksikler.reduce((t, k) => t + k.eksik, 0);

      // Idempotency katman 2: önce RAFTAKİ serbest mal, sonra yeni basım.
      const serbest = await serbestStok(pair.baseItemId);
      const basilacak = Math.max(0, toplamEksik - serbest);
      if (basilacak > 0) {
        // SATICI deposu — oyuncu değil; kazanım rozeti kavramı yok.
        await prisma.$transaction(tx =>
          addUserItemByCode(tx, VENDOR_ID, code, basilacak, 0, 'EARNED', 'UNKNOWN'),
        );
        sonuc.basilanAdet += basilacak;
      }

      for (const k of eksikler) {
        // `expiresAt` BİLEREK YOK: vendor rafı süreyle boşalmaz, yalnız
        // satışla. Süre verilseydi expiry cron'u rafı kendiliğinden söker,
        // bu iş de onu geri koyar; iki cron birbirini döverdi.
        await createMarketDeployment({
          userId: VENDOR_ID,
          techNetworkId: pair.id,
          side: 'SELL',
          type: 'LIMIT',
          quantity: k.eksik,
          price: String(k.fiyat),
        });
        sonuc.konanIlan += 1;
      }
    } catch (error) {
      // Bir pair'in arızası turu bitirmez (expiry job emsali) — ama SESSİZ
      // de kalmaz: atlanan listesi sonuçta taşınır ve aşağıdaki vakum
      // kapıları bu listeyi okur.
      logger.error('vendor.restock.job.pair.error', {
        pair: code,
        error: error instanceof Error ? error.message : String(error),
      });
      sonuc.atlanan.push({ pair: code, neden: 'hata' });
    }
  }

  // ═══ 🔴 VAKUM KORUMASI 3 — eksik bulundu ama hiçbiri konamadıysa ════════
  // SIRA ÖNEMLİ: bu kapı "hepsi atlandı"dan ÖNCE gelir. Tek pair'lik bir
  // kurulumda iki tanı da doğrudur (raf boştu VE pair atlandı); operasyona
  // daha çok şey söyleyen DAHA DAR olanıdır — "boş rafı gördüm, dolduramadım".
  if (sonuc.eksikBulunan > 0 && sonuc.konanIlan === 0) {
    logger.error('vendor.restock.job.hicbiri_konamadi', {
      eksikBulunan: sonuc.eksikBulunan,
      atlanan: sonuc.atlanan,
      neden: 'Boş raf tespit edildi ama tek ilan bile kurulamadı.',
    });
    return { ok: false, neden: 'ilan-konamadi', ...sonuc };
  }

  // ═══ 🔴 VAKUM KORUMASI 4 — TÜM pair'ler atlandıysa bu tur ölçmedi ═══════
  // "0 ilan kondu" iki farklı dünyada da doğrudur: (a) her raf dolu, (b) hiçbir
  // rafa BAKILAMADI. İkisi aynı şekle sahip; ayıran şey `atlanan`dır.
  if (sonuc.atlanan.length === sonuc.taranan) {
    logger.error('vendor.restock.job.hepsi_atlandi', {
      taranan: sonuc.taranan,
      atlanan: sonuc.atlanan,
      neden: 'Hiçbir pair değerlendirilemedi — bu tur vitrini ÖLÇMEDİ.',
    });
    return { ok: false, neden: 'hepsi-atlandi', ...sonuc };
  }

  logger.info('vendor.restock.job.finish', sonuc);
  return { ok: true, ...sonuc };
}
