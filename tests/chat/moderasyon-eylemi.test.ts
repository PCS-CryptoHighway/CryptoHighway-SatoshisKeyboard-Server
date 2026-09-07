import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import {
  sendMessage,
  hideMessage,
  muteUser,
  pendingReports,
  reportMessage,
  listMessages,
} from '../../src/features/chat/chat.service';

/**
 * 🔴 APPLE 1.2'NİN EYLEM YARISI (10.4 · 2026-09-07).
 *
 * ═══ ÜÇÜ VARDI, DÖRDÜNCÜSÜ HİÇ DOĞMAMIŞTI ═══════════════════════════════
 * `chat.service.ts`in kendi başlığı doğru yazıyordu: *"App Store 1.2 (UGC):
 * filtre + rapor + engelleme üçünü BİRDEN taşımak zorundadır."* Üçü de vardı
 * ve iyi kurulmuştu (filtre TEK çekirdekte, engelleme çift yönlü ve GEÇMİŞTE
 * de uygulanıyor).
 *
 * ⚠ AMA KILAVUZ DÖRT ŞEY İSTER. Dördüncüsü şudur:
 *   *"act on objectionable content reports within 24 hours by REMOVING the
 *     content and EJECTING the user"*
 * ve ölçüldü (2026-09-07):
 *   · `ChatMessage.hiddenAt` şemada VAR, her okumada filtreleniyor, amacı
 *     yorumda yazılı — ama tüm `src/`te onu YAZAN tek satır YOKTU.
 *   · "kullanıcıyı dışarı at" mekanizması HİÇ yoktu.
 * ⇒ Şikâyetler birikiyordu ve üzerine yapılabilecek hiçbir şey yoktu.
 * (Prod: 3 mesaj · 0 rapor · 0 engel · 0 gizlenen ⇒ yaşanmış bir istismar
 * DEĞİL; kapı ÖNLEYİCİDİR — manşet öyle yazılmaz.)
 *
 * Bu 18.4'ün (veri taşınabilirliği) aynı sınıfı: **yetenek ilan edilmiş,
 * karşılama yolu kurulmamış.**
 */

const KOK = resolve(__dirname, '../..');
const EK = `mod${Date.now()}`;

let konusan = '';
let magdur = '';

async function kullaniciYap(ek: string): Promise<string> {
  const u = await prisma.user.create({
    data: {
      id: `${EK}${ek}`,
      email: `${EK}${ek}@t.local`,
      username: `${EK}${ek}`,
      identities: {},
      provider: 'password',
      platform: 'ios',
      status: 'ACTIVE',
    } as never,
  });
  return u.id;
}

beforeAll(async () => {
  await resetDatabase();
  konusan = await kullaniciYap('a');
  magdur = await kullaniciYap('b');
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('10.4 — şikâyet EYLEME dönüşür (Apple 1.2 dördüncü şart)', () => {
  it('🔴 VAKUM: sohbet gerçekten çalışıyor (mesaj gidiyor, okunuyor)', async () => {
    // Gönderim hiç çalışmasaydı aşağıdaki "gizlendi/susturuldu" iddiaları
    // boşlukta dolaşırdı ([[feedback_vakum_basari]]).
    const m = await sendMessage({ senderId: konusan, channel: { kind: 'world' }, body: 'selam' });
    expect(m.id).toBeTruthy();
    const gorunen = await listMessages({ viewerId: magdur, channel: 'world' });
    expect(gorunen.map(x => x.id)).toContain(m.id);
  });

  it('🔴 ŞİKÂYET EDİLEN MESAJ GİZLENEBİLİR ve OKUMADAN DÜŞER', async () => {
    const m = await sendMessage({ senderId: konusan, channel: { kind: 'world' }, body: 'kotu soz' });
    await reportMessage({ reporterId: magdur, messageId: m.id, reason: 'harassment' });

    // Bekleyen listede görünür (operatörün 24 saatlik penceresi).
    const bekleyen = await pendingReports();
    expect(bekleyen.map(r => r.messageId)).toContain(m.id);

    // EYLEM: gizle.
    expect(await hideMessage(m.id)).toBe(true);

    // 🔴 ASIL İDDİA: gizlenen mesaj artık OKUNMUYOR.
    const sonra = await listMessages({ viewerId: magdur, channel: 'world' });
    expect(sonra.map(x => x.id)).not.toContain(m.id);

    // Ve işlenmiş sayılır: bekleyen listeden düşer.
    expect((await pendingReports()).map(r => r.messageId)).not.toContain(m.id);
  });

  it('🔴 SATIR SİLİNMEZ — raporun kanıtı durur', async () => {
    // Gizleme bir silme DEĞİLDİR: tekrar eden kullanıcının geçmişi ve
    // raporun kanıtı korunmalı ([[feedback_transform_dont_delete]]).
    const gizli = await prisma.chatMessage.count({ where: { hiddenAt: { not: null } } });
    expect(gizli).toBeGreaterThan(0);
    expect(await prisma.chatReport.count()).toBeGreaterThan(0);
  });

  it('🔴 SUSTURULAN OYUNCU YAZAMAZ — ve süre dolunca KENDİLİĞİNDEN açılır', async () => {
    await muteUser(konusan, new Date(Date.now() + 3600_000));
    await expect(
      sendMessage({ senderId: konusan, channel: { kind: 'world' }, body: 'yine ben' }),
    ).rejects.toMatchObject({ code: 'CHAT_MUTED' });

    // GEÇMİŞ bir ceza engellemez: tarih dolmuşsa kapı açılır (elle af gerekmez).
    await muteUser(konusan, new Date(Date.now() - 1000));
    const m = await sendMessage({ senderId: konusan, channel: { kind: 'world' }, body: 'dondum' });
    expect(m.id).toBeTruthy();

    // Ve açık af da çalışır.
    await muteUser(konusan, null);
    const u = await prisma.user.findUniqueOrThrow({ where: { id: konusan } });
    expect(u.chatBannedUntil).toBeNull();
  });

  it('🔴 SUSTURMA KAPISI GÖNDERİMİN TEK ÇEKİRDEĞİNDE (soket yolu da miras alır)', () => {
    // Kapı controller'a konsaydı WS yolu denetimsiz kalırdı — bu dosyanın
    // `listMessages` başlığında aynı ders yazılı. Kapının `sendMessage`
    // içinde olduğu YAPISAL olarak ölçülür.
    const kod = readFileSync(resolve(KOK, 'src/features/chat/chat.service.ts'), 'utf8')
      .split('\n')
      .filter(l => !l.trim().startsWith('//') && !l.trim().startsWith('*'))
      .join('\n');
    const bas = kod.indexOf('export async function sendMessage');
    const son = kod.indexOf('export async function listMessages');
    expect(bas).toBeGreaterThan(0);
    expect(son).toBeGreaterThan(bas);
    expect(kod.slice(bas, son)).toContain('CHAT_MUTED');

    // Ve soket yolu KENDİ kopyasını yazmaz, aynı çekirdeği çağırır.
    const soket = readFileSync(resolve(KOK, 'src/features/chat/chat.socket.ts'), 'utf8');
    expect(soket).toMatch(/await sendMessage\(/);
    expect(soket).not.toMatch(/chatBannedUntil/);
  });

  it('🔴 OPERATÖR ALETİ VAR ve YAZMASI KAPILI', () => {
    // Apple'ın sorusu *"24 saat içinde nasıl eylem alıyorsunuz?"* — cevabın
    // elle SQL olmaması gerekir. Ve bir moderasyon aleti yanlışlıkla
    // çalıştırıldığında kimseyi susturmamalıdır.
    const yol = resolve(KOK, 'scripts/sohbet-moderasyon.ts');
    expect(existsSync(yol)).toBe(true);
    const betik = readFileSync(yol, 'utf8');
    expect(betik).toMatch(/hideMessage|muteUser/);
    // Yazma bir KOŞULDA okunur (varlık değil KULLANIM — ㊺ dersi).
    expect(betik).toMatch(/if\s*\(\s*!\s*uygula\s*\)/);
  });
});
