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
 * ⚠ VE BU CÜMLE EKSİKTİ (düzeltildi 2026-09-07, 10.4): kılavuz **DÖRT** şey
 * ister; dördüncüsü *"şikâyetler üzerine 24 saat içinde EYLEM — içeriği
 * kaldır ve kullanıcıyı dışarı at"*tır. O yarı hiç doğmamıştı: `hiddenAt`
 * şemada vardı ve her okumada filtreleniyordu ama tüm `src/`te onu YAZAN
 * satır YOKTU, "dışarı atma" ise hiç yoktu. Şikâyetler birikiyor, üzerine
 * yapılabilecek bir şey bulunmuyordu. Bugün: `hideMessage` · `muteUser` ·
 * `pendingReports` (+ `scripts/sohbet-moderasyon.ts` operatör yolu).
 * ⇒ Bir ön koşulu SAYARKEN eksik saymak, onu hiç saymamak kadar tehlikelidir.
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

/**
 * Bir oyuncu bu partinin AKTİF üyesi mi.
 *
 * 🔴 BU FONKSİYON VARDI — AMA `chat.socket.ts` İÇİNDE, PRIVATE, VE YALNIZ
 * GÖNDERİM YOLUNDA (K-11, 2026-08-29). Yani kural bir yerde çivili,
 * ikizlerinde değildi: bir yabancı party'ye MESAJ YAZAMIYOR ama GEÇMİŞİNİ
 * OKUYABİLİYORDU. Yazma korunmuş, okuma açık — ve gizlilik açısından okuma
 * en az yazma kadar ağırdır.
 *
 * Tek kaynağa taşındı ([[feedback_muhur_kapsami_tiptir]]): kural artık
 * hem gönderimin hem okumanın GEÇTİĞİ yerde duruyor.
 */
export async function partiUyesiMi(userId: string, photonRoomId: string): Promise<boolean> {
  const n = await prisma.participant.count({
    where: { userId, photonRoomId, status: 'ACTIVE' },
  });
  return n > 0;
}

/**
 * KANAL OKUMA KAPISI — FAIL-CLOSED (K-11).
 *
 * ═══ KAPATILAN KUSUR (rapor 08 §K-11) ═══════════════════════════════════
 * `GET /chat/history?channel=party&roomId=…` ve WS `chat:history` parti
 * üyeliğini DENETLEMİYORDU; `listMessages` yalnız engelleme filtresi
 * uyguluyor ve verilen kanalın mesajlarını döndürüyordu. Bir `roomId`
 * öğrenen herkes o partinin tüm sohbetini okuyabiliyordu.
 *
 * ⚠ KANAL ADI BİR YETKİ DEĞİLDİR. Kapı, kanal dizesinin KENDİSİNDEN
 * yetkiyi türetir — istemcinin iddiasından değil:
 *   · `world`     → herkese açık
 *   · `dm:a|b`    → çağıran TARAFLARDAN BİRİ olmalı
 *   · `party:<r>` → çağıran o odanın AKTİF katılımcısı olmalı
 *   · başka her şey → RED (bilinmeyen kanal bir hak doğurmaz)
 */
export async function kanalOkumaYetkisi(userId: string, channel: string): Promise<boolean> {
  if (channel === 'world') return true;
  if (channel.startsWith('dm:')) {
    // `dmKey` sıralı kurar; taraf olmayan hiç kimse okuyamaz.
    return channel.slice(3).split('|').includes(userId);
  }
  if (channel.startsWith('party:')) {
    const roomId = channel.slice('party:'.length);
    return roomId.length > 0 && (await partiUyesiMi(userId, roomId));
  }
  return false;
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

  // 0. SUSTURMA KAPISI — Apple 1.2'nin EYLEM yarısı (10.4, 2026-09-07).
  //
  // 🔴 NEDEN BURADA: gönderimin TEK çekirdeği burasıdır. HTTP yolu da
  // (`chat.controller`) WS yolu da (`chat.socket.ts:147`) aynı
  // `sendMessage`i çağırır ⇒ kapı bir kez yazılır ve yarın eklenecek üçüncü
  // bir yol onu MİRAS ALIR. Controller'a konsaydı soket yolu denetimsiz
  // kalırdı — bu dosyanın `listMessages` başlığında aynı ders yazılı.
  //
  // ⚠ SÜRE DOLUNCA KENDİLİĞİNDEN AÇILIR (tarih karşılaştırması): unutulmuş
  // bir ceza, verilmemiş bir ceza kadar kötüdür.
  const gonderen = await prisma.user.findUnique({
    where: { id: input.senderId },
    select: { chatBannedUntil: true },
  });
  if (gonderen?.chatBannedUntil && gonderen.chatBannedUntil > new Date()) {
    // Bitiş ANI söylenir: ceza gizli değildir, oyuncu ne zaman biteceğini bilir.
    throw new HttpError(
      403,
      'Chat is temporarily unavailable for this account',
      { until: gonderen.chatBannedUntil.toISOString() },
      'CHAT_MUTED',
    );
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
  // 🔴 YETKİ KAPISI OKUMANIN GEÇTİĞİ YERDE (K-11, 2026-08-29).
  //
  // Kapıyı controller'a koymak yetmezdi: aynı okuma WS `chat:history`ten de
  // geçiyor ve o yol denetimsizdi. Kural, HER çağıranın uğradığı tek noktaya
  // çakıldı — böylece yarın eklenecek bir okuma yolu da onu MİRAS ALIR.
  if (!(await kanalOkumaYetkisi(input.viewerId, input.channel))) {
    throw new HttpError(403, 'No access to this conversation', undefined, 'CHAT_FORBIDDEN');
  }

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
  // yoksa doğar, yarışsız (ON CONFLICT DO NOTHING): boş update'li upsert SELECT + INSERT koşar, eşzamanlı ilk yazımda P2002 atardı.
  await prisma.userBlock.createMany({ data: { blockerId, blockedId }, skipDuplicates: true });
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
  // yoksa doğar, yarışsız (ON CONFLICT DO NOTHING): boş update'li upsert SELECT + INSERT koşar, eşzamanlı ilk yazımda P2002 atardı.
  await prisma.chatReport.createMany({
    data: {
      messageId: input.messageId,
      reporterId: input.reporterId,
      reason: input.reason.slice(0, 200),
    },
    skipDuplicates: true,
  });
}

/**
 * MODERASYON EYLEMLERİ — Apple 1.2: *"şikâyetler üzerine 24 saat içinde
 * içeriği KALDIR ve kullanıcıyı DIŞARI AT"* (10.4, 2026-09-07).
 *
 * 🔴 BU YARI HİÇ DOĞMAMIŞTI. `hiddenAt` şemada vardı, her okumada
 * filtreleniyordu ve amacı yorumda yazılıydı — ama tüm `src/`te onu YAZAN
 * tek satır yoktu. Şikâyetler `ChatReport`ta birikiyor, üzerine
 * yapılabilecek hiçbir şey bulunmuyordu. Operatörün tek yolu elle SQL'di.
 *
 * ⚠ MESAJ SİLİNMEZ, GİZLENİR ([[feedback_transform_dont_delete]]): satır
 * kalır ki tekrar eden bir kullanıcının geçmişi ve raporun kanıtı durabilsin.
 */
export async function hideMessage(messageId: string, now: Date = new Date()): Promise<boolean> {
  const m = await prisma.chatMessage.findUnique({
    where: { id: messageId },
    select: { id: true, hiddenAt: true },
  });
  if (!m) throw new HttpError(404, 'Message not found', undefined, 'CHAT_MSG_NOT_FOUND');
  // Zaten gizliyse İKİNCİ KEZ damgalanmaz: ilk gizleme ANI kanıttır.
  if (m.hiddenAt) return false;
  await prisma.chatMessage.update({ where: { id: messageId }, data: { hiddenAt: now } });
  return true;
}

/** Sohbet susturma — GERİ ALINABİLİR (tarih). `null` = ceza kaldırılır. */
export async function muteUser(userId: string, until: Date | null): Promise<void> {
  await prisma.user.update({ where: { id: userId }, data: { chatBannedUntil: until } });
}

/**
 * BEKLEYEN ŞİKÂYETLER — operatörün 24 saatlik penceresi buradan okunur.
 * Mesajı ZATEN gizlenmiş şikâyetler "işlenmiş" sayılır ve listede çıkmaz.
 */
export async function pendingReports(limit = 100): Promise<
  Array<{ messageId: string; senderId: string; body: string; reasons: string[]; count: number }>
> {
  const satirlar = await prisma.chatReport.findMany({
    where: { message: { hiddenAt: null } },
    orderBy: { createdAt: 'asc' },
    take: Math.min(Math.max(1, limit), 500),
    select: {
      reason: true,
      message: { select: { id: true, senderId: true, body: true } },
    },
  });
  const harita = new Map<string, { messageId: string; senderId: string; body: string; reasons: string[]; count: number }>();
  for (const r of satirlar) {
    const k = r.message.id;
    const v = harita.get(k) ?? {
      messageId: k,
      senderId: r.message.senderId,
      body: r.message.body,
      reasons: [],
      count: 0,
    };
    v.reasons.push(r.reason);
    v.count += 1;
    harita.set(k, v);
  }
  // Çok şikâyet alan önce: operatörün penceresi sınırlıdır.
  return [...harita.values()].sort((a, b) => b.count - a.count);
}

/**
 * DM SOHBET LİSTESİ — "kim bana yazdı" (2026-08-27)
 *
 * 🔴 NEDEN VAR: DM indi ama bir mesaj geldiğinde oyuncunun bunu ÖĞRENME
 * YOLU YOKTU. Bildirim yok, sayaç yok, gelen kutusu yok; tek yol Profil →
 * Arkadaşlar → o kişiyi bulup açmaktı. Yazabiliyordun, sana yazıldığını
 * göremiyordun — özelliğin yarısı eksikti.
 *
 * ⚠ KANAL ADINDAN EŞ ÇIKARILIR, AYRI BİR TABLO TUTULMAZ: anahtar zaten
 * `dm:a|b` (sıralı) ve iki kimliği taşır. İkinci bir "sohbet" tablosu, aynı
 * gerçeğin ikinci kopyası olurdu ([[feedback_muhur_kapsami_tiptir]]).
 *
 * ⚠ ENGELLENEN EŞ LİSTEDE GÖRÜNMEZ: `listMessages` zaten engelliyi
 * filtreliyor; liste de aynı kuralı MİRAS ALIR, tekrarlamaz.
 */
export interface DmOzeti {
  channel: string;
  peerId: string;
  peerUsername: string | null;
  sonMesaj: string;
  sonMesajAt: Date;
  okunmamis: number;
}

export async function listDmThreads(userId: string, limit = 50): Promise<DmOzeti[]> {
  // Kimliği ayraçla sınırlandırarak ara — `LIKE '%id%'` başka bir kimliğin
  // İÇİNDE geçen bir parçayı da yakalardı.
  const kanallar = await prisma.$queryRawUnsafe<Array<{ channel: string }>>(
    `select distinct "channel" from "ChatMessage"
      where "channel" like 'dm:%'
        and ("channel" like $1 or "channel" like $2)`,
    `dm:${userId}|%`,
    `dm:%|${userId}`,
  );
  if (kanallar.length === 0) return [];

  const anahtarlar = kanallar.map(k => k.channel);
  const [sonlar, imler] = await Promise.all([
    prisma.chatMessage.findMany({
      where: { channel: { in: anahtarlar }, hiddenAt: null },
      orderBy: { createdAt: 'desc' },
      select: { channel: true, body: true, createdAt: true, senderId: true },
    }),
    prisma.chatRead.findMany({
      where: { userId, channel: { in: anahtarlar } },
      select: { channel: true, lastReadAt: true },
    }),
  ]);

  const imHarita = new Map(imler.map(i => [i.channel, i.lastReadAt]));
  const engelliler = new Set(
    (
      await prisma.userBlock.findMany({
        where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
        select: { blockerId: true, blockedId: true },
      })
    ).flatMap(b => [b.blockerId, b.blockedId]),
  );

  const ozetler = new Map<string, DmOzeti>();
  for (const m of sonlar) {
    const parcalar = m.channel.slice(3).split('|');
    const peerId = parcalar[0] === userId ? parcalar[1] : parcalar[0];
    if (!peerId || engelliler.has(peerId)) continue;
    const im = imHarita.get(m.channel);
    const mevcut = ozetler.get(m.channel);
    if (!mevcut) {
      ozetler.set(m.channel, {
        channel: m.channel,
        peerId,
        peerUsername: null,
        sonMesaj: m.body,
        sonMesajAt: m.createdAt,
        // ⚠ KENDİ mesajın okunmamış SAYILMAZ — kendi yazdığını "okumadın"
        // demek anlamsız ve sayacı sürekli kırmızı tutardı.
        okunmamis: m.senderId !== userId && (!im || m.createdAt > im) ? 1 : 0,
      });
    } else if (m.senderId !== userId && (!im || m.createdAt > im)) {
      mevcut.okunmamis += 1;
    }
  }

  const liste = [...ozetler.values()]
    .sort((a, b) => b.sonMesajAt.getTime() - a.sonMesajAt.getTime())
    .slice(0, limit);

  const adlar = await prisma.user.findMany({
    where: { id: { in: liste.map(l => l.peerId) } },
    select: { id: true, username: true },
  });
  const adHarita = new Map(adlar.map(u => [u.id, u.username]));
  for (const l of liste) l.peerUsername = adHarita.get(l.peerId) ?? null;
  return liste;
}

/** Kanalı OKUNDU imle — im ileri gider, GERİ GİTMEZ. */
export async function markChannelRead(userId: string, channel: string): Promise<Date> {
  const simdi = new Date();
  // ⚠ `upsert` + koşullu güncelleme: eski bir istek geç ulaşırsa imi GERİYE
  // almamalı — yoksa okunmuş mesajlar yeniden okunmamış görünür.
  const mevcut = await prisma.chatRead.findUnique({
    where: { userId_channel: { userId, channel } },
    select: { lastReadAt: true },
  });
  if (mevcut && mevcut.lastReadAt >= simdi) return mevcut.lastReadAt;
  const kayit = await prisma.chatRead.upsert({
    where: { userId_channel: { userId, channel } },
    create: { userId, channel, lastReadAt: simdi },
    update: { lastReadAt: simdi },
    select: { lastReadAt: true },
  });
  return kayit.lastReadAt;
}
