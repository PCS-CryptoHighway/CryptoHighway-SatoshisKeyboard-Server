import fs from 'fs';
import path from 'path';
import redisClient from '../../src/core/config/redis';
import { kapanistaTemizle, cevrimiciKumesiniSifirla } from '../../src/sockets/wssOnline';

/**
 * ÇEVRİMİÇİ KÜMESİ — 20.37 (2026-09-06, HAT ㉛) — GERÇEK Redis, davranışsal.
 *
 * ÖLÇÜLDÜ (prod, salt-okur):
 *  · Değiştirme yolu GERÇEKTEN işliyor: bir pm2 penceresinde **61 "replaced" / 153 bağlantı**.
 *  · `ws:online_users` = 1 üye iken canlı WS bağlantısı (`/health`) = **0** ⇒ küme iki yönde de
 *    yanlış: canlıyı düşürüyor, hayaleti tutuyor.
 *
 * MEKANİZMA: aynı kullanıcı ikinci bir cihazdan/yeniden bağlanınca
 *   1) YENİ soket `sAdd(online, uid)` → kümede
 *   2) ESKİ soket `close(4000)` → temizlik KOŞULSUZDU → `sRem(online, uid)` → CANLI oturum DÜŞER
 * `lfa-decay.worker` kümeyi 500 ms'de bir tarar (`sMembers('ws:online_users')`) ⇒ o oturum boyunca
 * boşta combo decay ve ateş yükü ömrü HİÇ işlemez. Kazanılmamış bir avantaj = zorluğun sahtesi.
 *
 * ⚠ LFA MEKANİĞİ DONUK: decay formülü/eşiği/combo DEĞİŞMEDİ; düzeltilen şey DEFTERDİR.
 *
 * MUTASYON: `kapanistaTemizle`den `if (!kendiSoketiydi) return false` sökülür ⇒ T2 kırmızı ·
 * açılış sıfırlaması sökülür ⇒ T3 kırmızı.
 */

const KUME = 'ws:online_users';
const PCS = 'ws:subs:pcs';
const UID = `test-cevrimici-20-37-${Date.now()}`;
const WATCH = `ws:watch:${UID}`;

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
});

beforeEach(async () => {
  await redisClient.sRem(KUME, UID).catch(() => undefined);
  await redisClient.sRem(PCS, UID).catch(() => undefined);
  await redisClient.del(WATCH).catch(() => undefined);
});

afterAll(async () => {
  await redisClient.sRem(KUME, UID).catch(() => undefined);
  await redisClient.sRem(PCS, UID).catch(() => undefined);
  await redisClient.del(WATCH).catch(() => undefined);
});

describe('20.37 — kapanan soket, CANLI oturumun defterini silemez', () => {
  it('🔴 T1 KENDİ soketi kapanınca defter temizlenir (normal çıkış)', async () => {
    await redisClient.sAdd(KUME, UID);
    await redisClient.sAdd(PCS, UID);
    await redisClient.sAdd(WATCH, 'pos-1');
    // ⚠ `sIsMember`/`exists` bu sürümde 1/0 DÖNDÜRÜR (boolean değil) — `toBe(true)`
    // ile karşılaştırmak testi gerçeği ölçmeden kırmızı yakar (ilk koşuda oldu).
    // VAKUM: kurulum gerçekten yazıldı — boş başlangıçta "silindi" boşlukta doğrulanırdı.
    expect(Number(await redisClient.sIsMember(KUME, UID))).toBe(1);

    const yapildi = await kapanistaTemizle(UID, true, redisClient as never);
    expect(yapildi).toBe(true);
    expect(Number(await redisClient.sIsMember(KUME, UID))).toBe(0);
    expect(Number(await redisClient.sIsMember(PCS, UID))).toBe(0);
    expect(Number(await redisClient.exists(WATCH))).toBe(0);
  }, 30000);

  it('🔴 T2 DEĞİŞTİRİLMİŞ eski soket kapanınca defter DOKUNULMAZ (canlı oturum kalır)', async () => {
    // Sıra prod'daki gibi: yeni soket kümeye ekledi, ESKİ soket şimdi kapanıyor.
    await redisClient.sAdd(KUME, UID);
    await redisClient.sAdd(PCS, UID);
    await redisClient.sAdd(WATCH, 'pos-1');

    const yapildi = await kapanistaTemizle(UID, false, redisClient as never);
    expect(yapildi).toBe(false);
    // Canlı oturum kümede KALMALI — düşerse decay worker onu taramaz.
    expect(Number(await redisClient.sIsMember(KUME, UID))).toBe(1);
    expect(Number(await redisClient.sIsMember(PCS, UID))).toBe(1);
    expect(Number(await redisClient.exists(WATCH))).toBe(1);
  }, 30000);

  it('🔴 T3 AÇILIŞ hayaletleri siler (süreç close işleyicisi koşmadan ölmüştü)', async () => {
    await redisClient.sAdd(KUME, UID);
    await redisClient.sAdd(PCS, UID);
    expect(Number(await redisClient.sIsMember(KUME, UID))).toBe(1);

    await cevrimiciKumesiniSifirla(redisClient as never);

    expect(Number(await redisClient.exists(KUME))).toBe(0);
    expect(Number(await redisClient.exists(PCS))).toBe(0);
  }, 30000);

  it('🔴 T4 YAPISAL: kapanış yolu yardımcıyı ÇAĞIRIR (soket handler bu süitte koşturulamıyor)', () => {
    // Bu bir metin nöbeti ve öyle olduğu SÖYLENİYOR: gerçek `ws.on('close')`
    // yolu bir WS sunucusu + iki canlı soket ister. Kablolamayı çivileyen tek
    // kapı bu — kaldırılırsa kimlik kapısı devre dışı kalır ve HİÇBİR test kırılmazdı
    // (mutasyon MW4 önce tam da bu yüzden yeşil kaldı).
    const kaynak = fs.readFileSync(
      path.join(process.cwd(), 'src/sockets/wssOnline.ts'),
      'utf-8',
    );
    const yorumsuz = kaynak.replace(/^\s*\/\/.*$/gm, '');
    // VAKUM: dosya gerçekten okundu ve kapanış yolu var.
    expect(yorumsuz).toContain("ws.on('close'");
    expect(yorumsuz).toContain('await kapanistaTemizle(userId, kendiSoketiydi && !bekleyenVarMi(userId))'); // #420
    // Ham temizlikler kapanış yolunda ARTIK YOK (yalnız yardımcının içinde).
    const kapanisBas = yorumsuz.indexOf("ws.on('close'");
    const kapanisSon = yorumsuz.indexOf("ws.on('error'", kapanisBas);
    const govde = yorumsuz.slice(kapanisBas, kapanisSon > 0 ? kapanisSon : undefined);
    expect(govde.length).toBeGreaterThan(200); // VAKUM: gövde gerçekten dilimlendi
    expect(govde).not.toContain('sRem(REDIS_ONLINE_SET');
  });
});
