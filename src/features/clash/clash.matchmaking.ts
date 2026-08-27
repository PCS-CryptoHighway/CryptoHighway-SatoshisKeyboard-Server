/**
 * CLASH EŞLEŞTİRME — rekabetçi mod GİRİLEBİLİR olur (2026-08-27)
 *
 * ═══ 🔴 NEDEN VAR ═══════════════════════════════════════════════════════
 * Maç kurmanın TEK yolu `createClash({ challengerId, opponentId })` idi —
 * yani **rakibinin kimliğini bilmen gerekiyordu**. Prod ölçümü: 57 kullanıcı,
 * **0 maç**, **0 sıralama satırı**. Dışarıdan gelen bir oyuncunun meydan
 * okuyacağı kimse yok.
 *
 * ⇒ Rekabetçi bir mod, GİRİLEMİYORSA bir mod değildir. Kart yeteneği ve alan
 * etkisi, kimsenin giremediği bir modu derinleştirirdi; sıra bu yüzden
 * eşleştirmede.
 */
import prisma from '../../core/config/db';
import { HttpError } from '../../core/types/error';
import logger from '../../core/config/logger';
import { createClash } from './clash.service';
import { clashDurtIkisi } from './clash.socket';
import { CLASH_TABAN_BAHIS, CLASH_AZAMI_KATLAMA } from './clash.engine';

/**
 * BAŞLANGIÇ EŞLEŞME ARALIĞI — **bir maçlık puan farkı**.
 *
 * ⚠ SAYI UYDURULMADI, OYUNUN KENDİ BÜYÜKLÜĞÜNDEN TÜREDİ: taban bahis
 * `CLASH_TABAN_BAHIS = 1` ve iki kez katlanabilir ⇒ tek bir maçın en büyük
 * puan hareketi `1 × 2² = 4`. Yani "bir maç kadar yakın" demek, 4 puan
 * demektir. Elle bir sayı seçmek, oyunun ölçeğinden kopuk bir eşik olurdu.
 */
export const ESLESME_BASLANGIC_ARALIGI = CLASH_TABAN_BAHIS * 2 ** CLASH_AZAMI_KATLAMA;

/**
 * PENCERE GENİŞLEME HIZI — her 10 saniyede bir maçlık daha.
 *
 * ⚠ GENİŞLEME ŞART: sabit bir aralık, merdivenin tepesindeki (ya da dibindeki)
 * tek oyuncuyu SONSUZA DEK kuyrukta bırakırdı — ve o oyuncu hiçbir hata
 * görmezdi, yalnız beklerdi. Sessiz bir çıkmaz.
 *
 * ⚠ VE BU BİR TASARIM KARARI DEĞİL, BİR TABAN: prod'da **0 maç** var, yani
 * hiçbir bekleme süresi henüz ölçülmedi. Gerçek tempo veriyle gelir; bu sabit
 * onun yeridir (`MINE_COOLDOWN_MS` ve `SEASON_XP_PER_TIER` emsali).
 */
export const ESLESME_GENISLEME_SN = 10;

/** Bekleme süresine göre kabul edilen puan farkı. */
export function eslesmeAraligi(bekleyenSaniye: number): number {
  const adim = Math.floor(Math.max(0, bekleyenSaniye) / ESLESME_GENISLEME_SN);
  return ESLESME_BASLANGIC_ARALIGI * (1 + adim);
}

/** Oyuncunun süren bir maçı var mı — `PENDING` de sayılır. */
async function surenMaciVarMi(userId: string): Promise<boolean> {
  const n = await prisma.clash.count({
    where: {
      status: { in: ['PENDING', 'ACTIVE'] },
      OR: [{ playerAId: userId }, { playerBId: userId }],
    },
  });
  return n > 0;
}

/**
 * Kuyruğa gir. İdempotent: ikinci çağrı ikinci sıra üretmez (`userId @id`).
 *
 * 🔴 SÜREN MAÇI OLAN SIRAYA GİREMEZ. Aksi hâlde bir oyuncu iki maçta birden
 * olur ve **iki sıralama puanı akışına** girer — biri kaybederken diğeri
 * kazanabilir, yani merdiven anlamsızlaşır.
 */
export async function joinQueue(userId: string): Promise<{ queued: boolean; points: number }> {
  if (await surenMaciVarMi(userId)) {
    throw new HttpError(409, 'Already in a clash', undefined, 'CLASH_ALREADY_IN_MATCH');
  }
  const rank = await prisma.clashRank.findUnique({
    where: { userId },
    select: { points: true },
  });
  const points = rank?.points ?? 0;
  await prisma.clashQueue.upsert({
    where: { userId },
    create: { userId, points },
    // ⚠ `joinedAt` GÜNCELLENMEZ: yeniden `join` çağırmak sıradaki yeri
    // sıfırlasaydı, beklemeyi uzatan bir oyuncu penceresini de sıfırlar ve
    // ASLA eşleşemezdi.
    update: { points },
  });
  return { queued: true, points };
}

/** Kuyruktan çık — yoksa da hata değil (oyuncu zaten çıkmış olabilir). */
export async function leaveQueue(userId: string): Promise<{ removed: boolean }> {
  const r = await prisma.clashQueue.deleteMany({ where: { userId } });
  return { removed: r.count > 0 };
}

/** Kuyruk durumu — oyuncu ne kadar bekledi, aralığı ne. */
export async function getQueueState(userId: string) {
  const q = await prisma.clashQueue.findUnique({ where: { userId } });
  if (!q) return { inQueue: false as const };
  const bekleyenSn = Math.max(0, Math.floor((Date.now() - q.joinedAt.getTime()) / 1000));
  return {
    inQueue: true as const,
    waitedSeconds: bekleyenSn,
    points: q.points,
    windowPoints: eslesmeAraligi(bekleyenSn),
  };
}

/**
 * BİR TUR EŞLEŞTİR — en uzun bekleyenden başlayarak.
 *
 * 🔴 ATOMİK SAHİPLENME: iki eşzamanlı tur aynı oyuncuyu iki maça sokamaz.
 * Çift, kuyruktan **koşullu `deleteMany`** ile alınır; `count !== 2` ise
 * başka bir tur onları çoktan almıştır ve bu tur SESSİZCE geçer.
 * Oku-sonra-yaz olsaydı ikisi de "boşta" görür ve iki maç doğardı
 * ([[feedback_koruma_zamanlamaya_birakilmaz]]).
 *
 * ⚠ ENGELLEME MİRAS: `createClash` `isBlockedEitherWay`i zaten uyguluyor.
 * Burada TEKRARLANMAZ — ikinci kopya bir gün ayrışırdı
 * ([[feedback_muhur_kapsami_tiptir]]). Reddedilen çift kuyruğa GERİ konur.
 *
 * ⚠ TOHUM SUNUCUDA ÜRETİLİR — `createClash`in kayıtlı kuralı: *"istemci
 * seçseydi iyi el gelene kadar denerdi."*
 */
export async function matchmakeOnce(
  simdi: Date = new Date(),
  tohumUret: () => string = () => `mm-${Math.random().toString(36).slice(2)}-${Date.now()}`,
): Promise<Array<{ clashId: string; a: string; b: string }>> {
  const bekleyenler = await prisma.clashQueue.findMany({
    orderBy: { joinedAt: 'asc' },
    select: { userId: true, points: true, joinedAt: true },
    take: 200,
  });
  if (bekleyenler.length < 2) return [];

  const kurulan: Array<{ clashId: string; a: string; b: string }> = [];
  const alinan = new Set<string>();

  for (const a of bekleyenler) {
    if (alinan.has(a.userId)) continue;
    const aBekleme = Math.floor((simdi.getTime() - a.joinedAt.getTime()) / 1000);
    const aralik = eslesmeAraligi(aBekleme);

    // En yakın puanlı uygun rakip — eşitlikte daha uzun bekleyen.
    let eş: (typeof bekleyenler)[number] | null = null;
    for (const b of bekleyenler) {
      if (b.userId === a.userId || alinan.has(b.userId)) continue;
      if (Math.abs(b.points - a.points) > aralik) continue;
      if (!eş || Math.abs(b.points - a.points) < Math.abs(eş.points - a.points)) eş = b;
    }
    if (!eş) continue;

    // 🔴 ÇİFTİ ATOMİK SAHİPLEN — koşullu silme.
    const sahiplen = await prisma.clashQueue.deleteMany({
      where: { userId: { in: [a.userId, eş.userId] } },
    });
    if (sahiplen.count !== 2) {
      // Başka bir tur birini almış; ikisini de bırak ve devam et.
      continue;
    }
    alinan.add(a.userId);
    alinan.add(eş.userId);

    try {
      const c = await createClash({
        challengerId: a.userId,
        opponentId: eş.userId,
        seed: tohumUret(),
      });
      // Kuyruk yolunda DAVET AŞAMASI YOKTUR: iki taraf da sıraya girerek
      // ZATEN rıza gösterdi. `PENDING`de bırakmak, kimsenin kabul etmeyeceği
      // bir maç üretirdi.
      await prisma.clash.update({ where: { id: c.id }, data: { status: 'ACTIVE' } });
      kurulan.push({ clashId: c.id, a: a.userId, b: eş.userId });
      // 🔴 KANALIN EN DEĞERLİ OLAYI. Kuyruğa giren oyuncu, eşleşmenin NE ZAMAN
      // olacağını bilemez — dürtü olmadan tek yolu yoklamaktır ve yoklama hem
      // pil hem sunucu yakar, hem de "kaç saniyede bir?" sorusunun doğru
      // cevabı yoktur. Burada olay ANINDA gider.
      clashDurtIkisi(a.userId, eş.userId, {
        clashId: c.id,
        reason: 'matched',
        turn: 1,
        status: 'ACTIVE',
      });
      logger.info('clash.matchmaking.paired', { clashId: c.id, a: a.userId, b: eş.userId });
    } catch (err) {
      // ⚠ REDDEDİLEN ÇİFT KUYRUĞA GERİ KONUR — engelleme/bayrak gibi meşru
      // retler oyuncuyu sessizce kuyruktan DÜŞÜREMEZ.
      await prisma.clashQueue.createMany({
        data: [
          { userId: a.userId, points: a.points, joinedAt: a.joinedAt },
          { userId: eş.userId, points: eş.points, joinedAt: eş.joinedAt },
        ],
        skipDuplicates: true,
      });
      alinan.delete(a.userId);
      alinan.delete(eş.userId);
      logger.warn('clash.matchmaking.rejected', {
        a: a.userId,
        b: eş.userId,
        err: String((err as Error)?.message ?? err).slice(0, 120),
      });
    }
  }
  return kurulan;
}
