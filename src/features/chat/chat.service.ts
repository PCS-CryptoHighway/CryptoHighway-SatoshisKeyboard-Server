/**
 * SOHBET + MODERASYON SERVİSİ — M2 (2026-08-27)
 *
 * The Reader: *"mesajlaşma dünya chati vs bunları da istiyorum."*
 *
 * ═══ MODERASYON BİR EK DEĞİL, ÖN KOŞUL ══════════════════════════════════
 * App Store 1.2 (UGC): kullanıcı içeriği taşıyan uygulama **filtre + rapor +
 * engelleme** üçünü BİRDEN taşımak zorundadır. Üçü de burada ve üçü de aynı
 * migration'da doğdu — "sonra ekleriz", chat'i açık bırakıp red riskini
 * taşımak demektir.
 *
 * ═══ ÜÇ KARAR, ÜÇÜ DE GEREKÇELİ ═════════════════════════════════════════
 *
 * 1. FİLTRE REDDEDER, MASKELEMEZ.
 *    `s*k` gibi maskeleme, mesajı gönderilmiş ama okunmaz kılar: gönderen
 *    söylediğini sanır, alıcı yıldız görür. Reddetmek DÜRÜSTTÜR ve gönderene
 *    ne olduğunu söyler.
 *
 * 2. ENGELLEME ÇİFT YÖNLÜ OKUNUR.
 *    Satır tek yönlü (`blocker → blocked`) ama okuma iki yönlü: engelleyen,
 *    engellenenin mesajını GÖRMEZ **ve** engellenen, engelleyene DM ATAMAZ.
 *    Tek yönlü uygulanırsa engelleme bir tercih olur, bir KORUMA değil.
 *
 * 3. GİZLEME VAR, SİLME YOK.
 *    `hiddenAt` mesajı gizler; satır kalır. Silinen mesaj raporun kanıtını da
 *    siler ve tekrar eden bir kullanıcıyı görünmez kılar — ikinci raporda
 *    "ilk kez" gibi görünür ([[feedback_transform_dont_delete]]).
 */
import prisma from '../../core/config/db';
import { HttpError } from '../../core/types/error';
import { isProfane } from '../../utils/profane';

/** Kanal biçimleri — ad AYRIŞTIRICIDIR, yetki DEĞİL. */
export type ChatChannel =
  | { kind: 'world' }
  | { kind: 'party'; roomId: string }
  | { kind: 'dm'; peerId: string };

/**
 * Kanal → depolama anahtarı — **DM HARİÇ, ve bu bir TİP KISITIDIR**.
 *
 * 🔴 Bu fonksiyon eskiden `dm` de kabul ediyordu ve `dm:${peerId}` döndürüyordu.
 * Ama gerçek DM anahtarı SIRALIDIR (`dm:a|b`, bkz. `dmKey`) — yani bu dal
 * DEPODAKİ HİÇBİR SATIRLA EŞLEŞMEYEN bir anahtar üretiyordu.
 *
 * Bugün kimse onu çağırmıyor (ölçüldü: tüm DM yolları `dmKey` kullanıyor),
 * yani kusur SESSİZDİ — ama bir gün biri `channelKey`i "genel" sanıp DM için
 * çağırsaydı sohbet boş görünür ve hiçbir hata çıkmazdı. Aynı kuralın iki
 * kopyası, biri yanlış ([[feedback_muhur_kapsami_tiptir]]).
 *
 * ⇒ Yorumla uyarmak yerine TİPLE ENGELLENDİ: DM bu fonksiyonun alanında
 * DEĞİL. Derleyici artık yanlış çağrıyı reddediyor.
 */
export function channelKey(c: Exclude<ChatChannel, { kind: 'dm' }>): string {
  switch (c.kind) {
    case 'world': return 'world';
    case 'party': return `party:${c.roomId}`;
  }
}

/** İki kullanıcının DM kanalı — kimlikler SIRALANIR (yön bağımsız). */
export function dmKey(a: string, b: string): string {
  return `dm:${[a, b].sort().join('|')}`;
}

/** A ile B arasında HERHANGİ YÖNDE engelleme var mı. */
export async function isBlockedEitherWay(a: string, b: string): Promise<boolean> {
  const n = await prisma.userBlock.count({
    where: {
      OR: [
        { blockerId: a, blockedId: b },
        { blockerId: b, blockedId: a },
      ],
    },
  });
  return n > 0;
}

const MAX_UZUNLUK = 300;

/**
 * Mesaj gönder — filtre + engelleme kapısı burada.
 *
 * ⚠ Hata KODLARI ayrı: istemci "neden gitmedi" sorusunu cevaplayabilmeli.
 * Tek bir "gönderilemedi" mesajı, oyuncuyu kendi hatasını göremez bırakır.
 */
export async function sendMessage(input: {
  senderId: string;
  channel: ChatChannel;
  body: string;
}): Promise<{ id: string; channel: string; createdAt: Date; senderUsername: string | null }> {
  const govde = input.body.trim();
  if (!govde) throw new HttpError(400, 'Message is empty', undefined, 'CHAT_EMPTY');
  if (govde.length > MAX_UZUNLUK) {
    throw new HttpError(400, `Message exceeds ${MAX_UZUNLUK} characters`, undefined, 'CHAT_TOO_LONG');
  }

  // 1. FİLTRE — reddeder, maskelemez.
  if (isProfane(govde)) {
    throw new HttpError(400, 'Message contains blocked language', undefined, 'CHAT_PROFANE');
  }

  // 2. DM ise ENGELLEME kapısı (çift yönlü).
  let anahtar: string;
  if (input.channel.kind === 'dm') {
    const peer = input.channel.peerId;
    if (peer === input.senderId) {
      throw new HttpError(400, 'Cannot DM yourself', undefined, 'CHAT_SELF_DM');
    }
    if (await isBlockedEitherWay(input.senderId, peer)) {
      // ⚠ Aynı hata iki yönde de döner ve bu KASITLI: "seni engelledi" demek,
      // engelleyenin kararını engellenene İFŞA ederdi.
      throw new HttpError(403, 'Cannot send to this user', undefined, 'CHAT_BLOCKED');
    }
    anahtar = dmKey(input.senderId, peer);
  } else {
    anahtar = channelKey(input.channel);
  }

  const m = await prisma.chatMessage.create({
    data: { channel: anahtar, senderId: input.senderId, body: govde },
    // ⚠ Kullanıcı adı AYNI YAZIMDAN döner — ayrı bir sorgu, mesaj başına
    // ikinci bir gidiş-geliş demekti ve sohbet en sık çağrılan yüzeydir.
    select: {
      id: true,
      channel: true,
      createdAt: true,
      sender: { select: { username: true } },
    },
  });
  return {
    id: m.id,
    channel: m.channel,
    createdAt: m.createdAt,
    senderUsername: m.sender?.username ?? null,
  };
}

/**
 * Kanal okuması — engellenen kullanıcıların mesajları GİZLENİR.
 *
 * 🔴 Filtreleme SORGUDA yapılır, istemcide değil. İstemcide yapılsaydı mesaj
 * cihaza ULAŞIRDI ve engelleme yalnız bir çizim kararı olurdu.
 */
export async function listMessages(input: {
  viewerId: string;
  channel: string;
  limit?: number;
}): Promise<
  Array<{
    id: string;
    senderId: string;
    senderUsername: string | null;
    body: string;
    createdAt: Date;
  }>
> {
  const engellenenler = await prisma.userBlock.findMany({
    where: { OR: [{ blockerId: input.viewerId }, { blockedId: input.viewerId }] },
    select: { blockerId: true, blockedId: true },
  });
  const gizli = new Set<string>();
  for (const b of engellenenler) {
    gizli.add(b.blockerId === input.viewerId ? b.blockedId : b.blockerId);
  }

  const satirlar = await prisma.chatMessage.findMany({
    where: {
      channel: input.channel,
      hiddenAt: null,
      ...(gizli.size ? { senderId: { notIn: [...gizli] } } : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: Math.min(Math.max(1, input.limit ?? 50), 100),
    // 🔴 KULLANICI ADI JOIN'LE GELİR (2026-08-27).
    //
    // Alan yoktu ve iOS oyuncuya kimliğin ilk 8 hanesini gösteriyordu
    // (`@a1b2c3d4`). Uydurmadığı için dürüsttü ama okunmuyordu: sohbet
    // kimin konuştuğunu SÖYLEMİYORSA sohbet değildir.
    //
    // ⚠ JOIN, N+1 DEĞİL: tek sorguda geliyor. Ayrı bir `findMany` ile
    // isimleri sonradan çekmek 50 mesajda 50 sorgu üretirdi.
    select: {
      id: true,
      senderId: true,
      body: true,
      createdAt: true,
      sender: { select: { username: true } },
    },
  });
  // Şekli DÜZLEŞTİR: istemci `sender.username` değil `senderUsername` görür —
  // iç içe bir nesne, istemcide isteğe bağlı zincir çözümü gerektirirdi.
  return satirlar.map(m => ({
    id: m.id,
    senderId: m.senderId,
    senderUsername: m.sender?.username ?? null,
    body: m.body,
    createdAt: m.createdAt,
  }));
}

/** Engelle — idempotent (aynı kişi iki kez engellenemez, `@@unique`). */
export async function blockUser(blockerId: string, blockedId: string): Promise<void> {
  if (blockerId === blockedId) {
    throw new HttpError(400, 'Cannot block yourself', undefined, 'BLOCK_SELF');
  }
  await prisma.userBlock.upsert({
    where: { blockerId_blockedId: { blockerId, blockedId } },
    update: {},
    create: { blockerId, blockedId },
  });
}

export async function unblockUser(blockerId: string, blockedId: string): Promise<void> {
  await prisma.userBlock.deleteMany({ where: { blockerId, blockedId } });
}

/**
 * Rapor et — aynı kullanıcı aynı mesajı İKİ KEZ raporlayamaz.
 *
 * ⚠ Rapor mesajı GİZLEMEZ. Otomatik gizleme, tek kişinin bir mesajı
 * susturabilmesi demektir; moderasyon bir SAYIYA değil bir KARARA bağlıdır.
 */
export async function reportMessage(input: {
  reporterId: string;
  messageId: string;
  reason: string;
}): Promise<void> {
  const m = await prisma.chatMessage.findUnique({
    where: { id: input.messageId },
    select: { id: true, senderId: true },
  });
  if (!m) throw new HttpError(404, 'Message not found', undefined, 'CHAT_MSG_NOT_FOUND');
  if (m.senderId === input.reporterId) {
    throw new HttpError(400, 'Cannot report your own message', undefined, 'REPORT_SELF');
  }
  await prisma.chatReport.upsert({
    where: { messageId_reporterId: { messageId: input.messageId, reporterId: input.reporterId } },
    update: {},
    create: {
      messageId: input.messageId,
      reporterId: input.reporterId,
      reason: input.reason.slice(0, 200),
    },
  });
}
