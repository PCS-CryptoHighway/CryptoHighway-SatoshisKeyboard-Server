/**
 * KULLANIM YALDIZI — usta sayacı (WORN INSCRIPTION ailesi · Ryu Etkisi backlog → canlı).
 *
 * KURAL: yaldız SATIN ALINAMAZ — yalnız kullanımla kazanılır (Star Levels
 * dersi; kazanılan dil satın alınandan ayrışır). Kullanım sinyali:
 * kimlik-hattı item'ı TAKILIYKEN tamamlanan Omegatsu chain'i.
 *
 * LFA mekaniğine SIFIR temas: sayaç, drop teslimi TAMAMLANDIKTAN sonra
 * fire-and-forget çağrılır (`lfa.socket.ts`, Omegatsu faz bloğunun İÇİNDE,
 * bayraksız — aynı çağrı yerindeki öteki beş tick'in tek bayraksız üyesi);
 * hata drop yolunu asla etkilemez. Drop/combo matematiği okunmaz ve
 * değiştirilmez.
 *
 * ═══ 🔴 SESSİZ KAYIP KAPATILDI (2026-09-11) — BU BİR "KOZMETİK SAYAÇ" DEĞİL ═══
 * Eski hâl her hatayı `logger.warn`e yutuyor ve kendini "kozmetik sayaç" diye
 * niteliyordu. Sınıf YANLIŞTI: T10 gece-bekçisi doktrininde yaldız bir
 * MÜLKİYET KANITIDIR. Oyuncu parçayı takıp zinciri koştu; sunucu bir tanesini
 * sayamadıysa bu geri alınamaz bir kazanım kaybıdır — ve mutabakat yolu
 * yoktu. Ağırlık merdiveni #1 (hak SÖYLENMEDEN kaybediliyor), #6 CİLA değil.
 *
 * Yeni sözleşme — dört madde, nöbeti
 * `tests/item/kullanim-yaldizi-tick-nobeti.test.ts` YASA-F:
 *   1. Hata drop yoluna yine TAŞMAZ: bu fonksiyon HİÇBİR koşulda reject etmez
 *      (`void` çağrı yeri unhandledRejection üretemez).
 *   2. Ama SAYILIR: `identity.mastery.tick_deferred` (kurtarılabilir) ve
 *      `identity.mastery.tick_lost` (kurtarılamaz) ERROR seviyesinde, AŞAMA
 *      adıyla (`equipped` · `increment` · `gild`). "warn + kozmetik" bitti.
 *   3. MUTABAKAT: artırma düşerse, o anda TAKILI olan userItem id'leri süreç-içi
 *      kuyruğa yazılır; aynı kullanıcının bir SONRAKİ tick'i önce kuyruğu
 *      boşaltır. Kazanım o anki parçalara yazılır (sonradan çıkarılmış olsa
 *      bile — tick takılıyken kazanıldı). Kuyruk RAM'dedir: Redis/DB'ye yazmak,
 *      düşen şeyin ta kendisine yazmak olurdu. Süreç yeniden başlarsa kuyruk
 *      gider; bu da `tick_deferred` sayısıyla ölçülür, gizlenmez.
 *   4. TAVAN: kullanıcı başına `BEKLEYEN_TAVAN` giriş; taşan giriş `tick_lost`
 *      olarak basılır (sınırsız RAM yok; kayıp yine söylenir).
 *
 * `equipped` sorgusunun kendisi düşerse id'ler BİLİNMEZ ⇒ mutabakat imkânsız
 * ⇒ `tick_lost` (asama: 'equipped'). Uydurma id yazılmaz — o zaman takılı
 * olmayan bir parçaya kazanım yazmak, kaybı yalanla örtmek olurdu.
 */

import prisma from '../../../core/config/db';
import logger from '../../../core/config/logger';

const IDENTITY_PREFIXES = ['BUSHIDO_', 'TEMPEST_', 'TETSU_'] as const;

/** Yaldız eşiği — takılıyken 25 tamamlanmış Omegatsu chain'i. */
export const GILD_THRESHOLD = 25;

/** Kullanıcı başına kuyrukta bekleyebilecek düşmüş tick tavanı. */
export const BEKLEYEN_TAVAN = 50;

/** Süreç-içi mutabakat kuyruğu: userId → düşmüş tick'lerin userItemId listeleri. */
const bekleyenTickler = new Map<string, string[][]>();

/** Ölçüm/test kapısı — kullanıcının kuyrukta bekleyen tick sayısı. */
export function bekleyenTickSayisi(userId: string): number {
  return bekleyenTickler.get(userId)?.length ?? 0;
}

/** YALNIZ TEST — kuyruğu sıfırlar (süitler birbirine sızmasın). */
export function bekleyenTickleriSifirla(): void {
  bekleyenTickler.clear();
}

/** İkincil kapı: sayaç yalnız TAKILI kimlik-hattı parçaları için işler. */
async function takiliKimlikParcalari(userId: string): Promise<string[]> {
  const equipped = await prisma.userItemEquipment.findMany({
    where: {
      userId,
      userItem: {
        item: {
          OR: IDENTITY_PREFIXES.map(p => ({ itemCode: { startsWith: p } })),
        },
      },
    },
    select: { userItemId: true },
  });
  return equipped.map(e => e.userItemId);
}

async function artir(ids: string[]): Promise<void> {
  await prisma.userItem.updateMany({
    where: { id: { in: ids } },
    data: { masteryCount: { increment: 1 } },
  });
}

/** Eşiği yeni aşanları kalıcı yaldızla (idempotent — gildedAt null guard). */
async function yaldizla(userId: string, ids: string[]): Promise<void> {
  const gilded = await prisma.userItem.updateMany({
    where: { id: { in: ids }, gildedAt: null, masteryCount: { gte: GILD_THRESHOLD } },
    data: { gildedAt: new Date() },
  });
  if (gilded.count > 0) {
    logger.info('identity.mastery.gilded', { userId, count: gilded.count });
  }
}

/** Düşen artırmayı kuyruğa yazar — tavan doluysa KAYIP olarak basar. */
function ertele(userId: string, ids: string[], err: unknown): void {
  const kuyruk = bekleyenTickler.get(userId) ?? [];
  if (kuyruk.length >= BEKLEYEN_TAVAN) {
    logger.error('identity.mastery.tick_lost', {
      userId,
      asama: 'increment',
      sebep: 'bekleyen tavanı dolu',
      tavan: BEKLEYEN_TAVAN,
      ids,
      err: String(err),
    });
    return;
  }
  kuyruk.push(ids);
  bekleyenTickler.set(userId, kuyruk);
  logger.error('identity.mastery.tick_deferred', {
    userId,
    asama: 'increment',
    bekleyen: kuyruk.length,
    ids,
    err: String(err),
  });
}

/**
 * Bekleyen tick'leri sırayla yazar; dokunulan id'leri döndürür (yaldız kapısı
 * onları da görsün). Yeniden düşerse KALANI KORUR — kısmi mutabakat sayılır.
 */
async function kuyruguBosalt(userId: string): Promise<string[]> {
  const kuyruk = bekleyenTickler.get(userId);
  if (!kuyruk || kuyruk.length === 0) return [];
  const dokunulan = new Set<string>();
  while (kuyruk.length > 0) {
    const ids = kuyruk[0];
    try {
      await artir(ids);
    } catch (err) {
      logger.error('identity.mastery.tick_deferred', {
        userId,
        asama: 'increment',
        bekleyen: kuyruk.length,
        not: 'mutabakat yeniden düştü, kuyruk korundu',
        err: String(err),
      });
      return [...dokunulan];
    }
    kuyruk.shift();
    for (const id of ids) dokunulan.add(id);
  }
  bekleyenTickler.delete(userId);
  logger.info('identity.mastery.tick_recovered', { userId, count: dokunulan.size });
  return [...dokunulan];
}

export async function registerIdentityMasteryTick(userId: string): Promise<void> {
  try {
    // 1) MUTABAKAT — önce düşmüş tick'ler yazılır.
    const kurtarilan = await kuyruguBosalt(userId);

    // 2) TAKILI KİMLİK PARÇALARI — ikincil kapı.
    let ids: string[];
    try {
      ids = await takiliKimlikParcalari(userId);
    } catch (err) {
      logger.error('identity.mastery.tick_lost', {
        userId,
        asama: 'equipped',
        sebep: "takılı parçalar okunamadı — id'ler bilinmiyor, mutabakat imkânsız",
        err: String(err),
      });
      return;
    }

    // 3) ARTIR — düşerse ERTELE (id'ler bilindiği için kurtarılabilir).
    if (ids.length > 0) {
      try {
        await artir(ids);
      } catch (err) {
        ertele(userId, ids, err);
        ids = []; // artmayan id yaldız kapısına girmez; kurtarılanlar girer
      }
    }

    // 4) YALDIZLA — idempotent. Düşerse sayaç zaten yazılmıştır; bir sonraki
    //    tick aynı sorguyu yeniden kurar (null guard + eşik).
    const adaylar = [...new Set([...ids, ...kurtarilan])];
    if (adaylar.length === 0) return;
    try {
      await yaldizla(userId, adaylar);
    } catch (err) {
      logger.error('identity.mastery.tick_deferred', {
        userId,
        asama: 'gild',
        not: "sayaç yazıldı; yaldız bir sonraki tick'te (idempotent)",
        err: String(err),
      });
    }
  } catch (err) {
    // Son ağ: bu fonksiyon reject ETMEZ — ama sustuğu da olmaz.
    logger.error('identity.mastery.tick_lost', {
      userId,
      asama: 'bilinmeyen',
      err: String(err),
    });
  }
}
