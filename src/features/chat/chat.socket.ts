/**
 * SOHBET WS KANALI — M2b (2026-08-27)
 *
 * ═══ NEDEN AYRI DOSYA ════════════════════════════════════════════════════
 * `wssOnline.ts` 918 satır ve içinde LFA hot path'i yaşıyor. Chat oraya
 * gömülürse iki şey olur: dosya büyür ve daha önemlisi **chat'in bir hatası
 * LFA'nın oturduğu yere düşer**. Ayrı dosya, ayrı yüzey.
 *
 * ═══ ÜÇ KARAR ════════════════════════════════════════════════════════════
 *
 * 1. YAYIN ANINDA ENGELLEME UYGULANIR — mesaj cihaza ULAŞMAZ.
 *    `chat.service.listMessages` geçmişi filtreliyor; canlı yayın da aynı
 *    kuralı taşımalı. Aksi hâlde engellenen kişi geçmişte görünmez ama
 *    ANLIK mesajı ekrana düşer — ve bu, engellemenin en görünür ihlalidir.
 *
 * 2. CHAT'İN KENDİ JETON KOVASI VAR.
 *    LFA kovası saniyede 100 (insan azamisinin iki katı, tap için). Chat için
 *    o tavan anlamsız: insan saniyede 100 mesaj yazmaz. Ayrı kova, ayrı sayı
 *    ve sayı UYDURULMADI — aşağıda gerekçesi yazılı.
 *
 * 3. KANAL YETKİSİ SUNUCUDA DENETLENİR.
 *    İstemcinin gönderdiği kanal adı bir İSTEKTİR, bir yetki değil. Party
 *    kanalına ancak o odanın ÜYESİ yazabilir — aksi hâlde kanal adını bilen
 *    herkes başkasının partisine mesaj atardı.
 */
import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import {
  sendMessage,
  listMessages,
  dmKey,
  partiUyesiMi,
  type ChatChannel,
} from './chat.service';
import { sendNotificationEvent } from '../notification/notification.queue';
import { NotificationTopic } from '@prisma/client';

/**
 * CHAT JETON KOVASI — sayı ölçümle seçildi, uydurulmadı.
 *
 * • Mesaj gövdesi 300 karakterle sınırlı (`chat.service`). Bir insan
 *   saniyede birden fazla anlamlı mesaj yazamaz; yazsa bile okunmaz.
 * • Tavan **2/sn**: normal sohbetin ~4 katı (gözlenen insan hızı ~1 mesaj /
 *   2 sn). Patlama payı **5 jeton** — arka arkaya birkaç kısa cümle
 *   yazabilmek için, ama yapıştırılmış bir duvar için değil.
 * • ⚠ Bu kova KONTROL kovasından AYRI: chat spam'i bir istemciyi
 *   `subscribe` yapamaz hâle getirmemeli.
 */
export const CHAT_KOVA_KAPASITE = 5;
export const CHAT_KOVA_DOLUM_SN = 2;

type Kova = { jeton: number; sonDolum: number };
const kovalar = new Map<string, Kova>();

export function chatJetonHarca(userId: string, simdi = Date.now()): boolean {
  const k = kovalar.get(userId) ?? { jeton: CHAT_KOVA_KAPASITE, sonDolum: simdi };
  const gecen = (simdi - k.sonDolum) / 1000;
  k.jeton = Math.min(CHAT_KOVA_KAPASITE, k.jeton + gecen * CHAT_KOVA_DOLUM_SN);
  k.sonDolum = simdi;
  if (k.jeton < 1) {
    kovalar.set(userId, k);
    return false;
  }
  k.jeton -= 1;
  kovalar.set(userId, k);
  return true;
}

/** Bağlantı kapanınca kovayı bırak — sonsuz büyüyen bir Map sızıntıdır. */
export function chatKovaTemizle(userId: string): void {
  kovalar.delete(userId);
}

/**
 * Bir kullanıcının HERHANGİ YÖNDE engellediği/engellendiği kimlikler.
 *
 * ⚠ Yayın başına bir sorgu. Bugünkü ölçekte (50 kullanıcı) ucuz; dünya
 * sohbeti büyürse burası önbelleğe alınır. Sınır YAZILI ki büyüdüğünde
 * "neden yavaşladı" sorusu aranmasın.
 */
async function engelKumesi(userId: string): Promise<Set<string>> {
  const satirlar = await prisma.userBlock.findMany({
    where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
    select: { blockerId: true, blockedId: true },
  });
  const s = new Set<string>();
  for (const b of satirlar) s.add(b.blockerId === userId ? b.blockedId : b.blockerId);
  return s;
}

// 🔴 `partiUyesiMi` ARTIK BURADA DEĞİL — `chat.service`ten geliyor (K-11, 2026-08-29).
//
// Bu fonksiyonun özel bir kopyası tam da burada yaşıyordu ve YALNIZ gönderim
// yolunda çağrılıyordu. Sonuç: bir yabancı partiye mesaj YAZAMIYOR ama
// geçmişini OKUYABİLİYORDU — kural bir yerde çiviliydi, ikizinde değil.
// Kopya geri gelemez: `tests/chat/kanal-yetki-kapisi.test.ts` bu dosyada
// `async function partiUyesiMi` desenini arar ve bulursa KIRILIR
// ([[feedback_muhur_kapsami_tiptir]]).

export type ChatGonderimSonucu =
  | { ok: true; messageId: string; channel: string; aliciSayisi: number }
  | { ok: false; kod: string; mesaj: string; bitis?: string };

/**
 * `chat:send` işleyicisi.
 *
 * @param aboneler  Bir kanalı dinleyen kullanıcı kimlikleri (WS katmanı verir).
 * @param yolla     Tek kullanıcıya gönderim (WS katmanının `sendToClient`i).
 */
export async function handleChatSend(
  userId: string,
  payload: unknown,
  aboneler: (channel: string) => string[],
  yolla: (userId: string, message: object) => boolean,
): Promise<ChatGonderimSonucu> {
  // ⚠ Şekil DENETLENİR, cast EDİLMEZ ([[feedback_cast_iddiadir]]).
  const p = payload as { channel?: unknown; body?: unknown; roomId?: unknown; peerId?: unknown };
  const tur = typeof p?.channel === 'string' ? p.channel : '';
  const govde = typeof p?.body === 'string' ? p.body : '';

  if (!chatJetonHarca(userId)) {
    return { ok: false, kod: 'CHAT_RATE_LIMIT', mesaj: 'Slow down' };
  }

  let kanal: ChatChannel;
  if (tur === 'world') {
    kanal = { kind: 'world' };
  } else if (tur === 'party') {
    const roomId = typeof p?.roomId === 'string' ? p.roomId : '';
    if (!roomId) return { ok: false, kod: 'CHAT_NO_ROOM', mesaj: 'roomId required' };
    // 🔴 YETKİ SUNUCUDA: kanal adını bilen herkes yazamaz.
    if (!(await partiUyesiMi(userId, roomId))) {
      return { ok: false, kod: 'CHAT_NOT_MEMBER', mesaj: 'Not a member of this party' };
    }
    kanal = { kind: 'party', roomId };
  } else if (tur === 'dm') {
    const peerId = typeof p?.peerId === 'string' ? p.peerId : '';
    if (!peerId) return { ok: false, kod: 'CHAT_NO_PEER', mesaj: 'peerId required' };
    kanal = { kind: 'dm', peerId };
  } else {
    return { ok: false, kod: 'CHAT_BAD_CHANNEL', mesaj: 'Unknown channel' };
  }

  // Filtre + engelleme + kayıt — hepsi serviste (tek gerçek).
  let kayit: { id: string; channel: string; createdAt: Date; senderUsername: string | null };
  try {
    kayit = await sendMessage({ senderId: userId, channel: kanal, body: govde });
  } catch (e) {
    // 🔴 SÜRELİ CEZANIN BİTİŞİ TAŞINIR (10.6, 2026-09-07).
    //
    // `sendMessage` susturmada `details.until` gönderiyordu ama bu catch
    // yalnız `code` ve `message`ı geçiriyordu ⇒ bitiş anı SOKETTE DÜŞÜYORDU
    // ve oyuncu "ne zaman bitecek" sorusunun cevabını göremiyordu. Ceza
    // gizli olamaz: susturmanın kendisi kadar SÜRESİ de söylenir.
    const err = e as {
      statusCode?: number;
      code?: string;
      message?: string;
      details?: { until?: string };
    };
    const bitis = typeof err.details?.until === 'string' ? err.details.until : undefined;
    return {
      ok: false,
      kod: err.code ?? 'CHAT_REJECTED',
      mesaj: err.message ?? 'Rejected',
      ...(bitis ? { bitis } : {}),
    };
  }

  // Yayın — engellenenlere GÖNDERİLMEZ.
  const gizli = await engelKumesi(userId);
  const hedefler = aboneler(kayit.channel).filter(u => u !== userId && !gizli.has(u));
  let n = 0;
  for (const u of hedefler) {
    if (yolla(u, {
      type: 'chat:message',
      payload: {
        id: kayit.id,
        channel: kayit.channel,
        senderId: userId,
        // 🔴 Kimin konuştuğu SÖYLENİR. Alan yokken istemci kimliğin ilk 8
        // hanesini gösteriyordu — uydurmadığı için dürüst, ama okunmuyordu.
        senderUsername: kayit.senderUsername,
        body: govde.trim(),
        createdAt: kayit.createdAt,
      },
    })) n++;
  }

  // ═══ 🔴 DM BİLDİRİMİ — ama YALNIZ BAKMIYORSA (2026-08-27) ═══════════
  //
  // DM build 265'te indi, gelen kutusu 266'da. Uygulama KAPALIYKEN hâlâ
  // hiçbir şey söylenmiyordu: mesaj geliyor, kimse duymuyordu.
  //
  // ⚠ VE BİLDİRİM O SOHBETE BAKANA GÖNDERİLMEZ. `hedefler` zaten O KANALIN
  // ABONELERİ — yani ekranı açık olanlar. Onlara push atmak, okuduğu şeyi
  // ikinci kez haber vermek olurdu. Bu bilgi zaten elimizde; ayrı bir
  // "çevrimiçi mi" sorgusu AÇMAYA gerek yok (ve o sorgu ikinci bir gerçek
  // kaynağı olurdu).
  //
  // ⚠ ENGELLEME MİRAS: `gizli` kümesi yukarıda hesaplandı ve alıcı orada
  // değilse zaten mesaj almış olurdu. Kural burada TEKRARLANMAZ.
  //
  // 🔬 VE `kind === 'dm'` KAPISI MUTASYONLA ÖLÇÜLEMEDİ — sebebi yazılıyor:
  // dünya/party mesajında alıcı ZATEN ABONEDİR (mesajı öyle aldı), yani
  // `bakiyor` kapısı onu kesiyor; kapıyı sökmek davranışı değiştirmiyor.
  // Asıl koruma TİP SİSTEMİNDE: `peerId` yalnız `dm` varyantında var, yani
  // kapıyı kaldıran bir düzenleme DERLENMİYOR. Bu, bir mutasyondan daha
  // güçlü bir çividir — ama ölçülemediği için burada YAZILI kalır
  // ([[feedback_mutasyon_yesil_kalirsa]]).
  if (kanal.kind === 'dm') {
    const alici = kanal.peerId;
    const bakiyor = hedefler.includes(alici);
    if (!bakiyor && !gizli.has(alici)) {
      // ⚠ Ateşle-unut ama SÜRECİ ÖLDÜREMEZ: `safety-net.ts` yakalar ve loglar.
      void sendNotificationEvent({
        userId: alici,
        topic: NotificationTopic.SOCIAL,
        templateKey: 'dm_received',
        data: {
          username: kayit.senderUsername ?? '',
          // Derin bağlantı — oyuncu bildirime dokununca GELEN KUTUSUNA iner,
          // sohbete değil: hangi sohbet olduğunu orada görür ve yanlış
          // sohbete düşmez.
          path: 'dm-inbox',
        },
      }).catch(() => undefined);
    }
  }

  logger.info('chat.send', { userId, channel: kayit.channel, alici: n });
  return { ok: true, messageId: kayit.id, channel: kayit.channel, aliciSayisi: n };
}

/** `chat:history` — kanal geçmişi (engellenenler zaten serviste filtreli). */
export async function handleChatHistory(
  userId: string,
  payload: unknown,
): Promise<{ channel: string; messages: unknown[] }> {
  const p = payload as { channel?: unknown; roomId?: unknown; peerId?: unknown; limit?: unknown };
  const tur = typeof p?.channel === 'string' ? p.channel : 'world';
  let anahtar = 'world';
  if (tur === 'party' && typeof p?.roomId === 'string') anahtar = `party:${p.roomId}`;
  else if (tur === 'dm' && typeof p?.peerId === 'string') anahtar = dmKey(userId, p.peerId);

  const messages = await listMessages({
    viewerId: userId,
    channel: anahtar,
    limit: typeof p?.limit === 'number' ? p.limit : 50,
  });
  return { channel: anahtar, messages };
}
