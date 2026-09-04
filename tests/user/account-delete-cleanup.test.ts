/**
 * HESAP SİLME — DB'NİN DIŞINDA KALAN İKİ İZ (2026-08-22)
 *
 * ═══ KAPATILAN SESSİZ KAYIP ══════════════════════════════════════════════════
 * `deleteUser` baştan sona okundu: tek `$transaction` → arşiv → kimliksizleştirme
 * → `tx.user.delete` → `logger.info('user.delete.success')`. **SONRASINDA
 * HİÇBİR ŞEY YOKTU.** Yani Postgres'in sınırında duruyordu, oysa oyuncunun
 * kimliği DB dışında İKİ yerde daha yaşıyordu:
 *
 *   1. **Firebase Auth hesabı** — silme İSTEMCİYE bırakılmıştı
 *      (`UserViewModel.performFirebaseDelete`). İstemciye bırakılan silme,
 *      silme değil DİLEKTİR: uygulama o an kapanırsa, `requiresRecentLogin`
 *      düşerse ya da oyuncu alert'i kapatırsa hesap Firebase'de KALIR.
 *   2. **Redis LFA sıralama zset'leri** — üye dizesi `{score}:{aps}:{ts}:{userId}`
 *      biçimindedir, yani silinmiş oyuncunun kimliği zset üyesinin İÇİNDE düz
 *      metin olarak durur ve günlük/haftalık/aylık tablo onu okumaya devam eder.
 *
 * İkisi de SESSİZDİ: hiçbir istisna fırlamıyor, hiçbir log kızarmıyordu.
 * Ölçüm o gün şunu da gösterdi: kardeş yol `pruneGuestUser` bu temizliği ZATEN
 * yapıyordu — desen vardı, hesap silme yolunda YOKTU. Ve `tests/user/` altında
 * bunu ölçen TEK bir dosya yoktu.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════════
 * 1. 🔴 VAKUM: zemin gerçekten kuruldu — DB satırı + ÜÇ dönemde sıralama izi.
 * 2. 🔴 Silme sonrası Firebase hesabı için `deleteUser` TAM 1 kez çağrıldı.
 * 3. 🔴 Üç dönemin ZSET üyesi ve hash girdisi GİTTİ.
 * 4. 🔴 Redis düşse bile hesap silme BAŞARIYLA döner (gizlilik sözü üçüncü
 *    parti uptime'ına bağlanmaz) ve üç dönem de DENENİR — ilk hata diğerlerini
 *    iptal etmez.
 * 5. 🔴 Ham zset adları `src/features/user/` altında İKİNCİ kez yazılmaz.
 *
 * ⚠ MOCK YOK (Redis tarafında): iz gerçek Redis'e `LFALeaderboardService.updateRank`
 * ile — yani ÜRETİMİN yazdığı yoldan — bırakılır ve gerçek anahtarlardan okunur.
 * Bir mock, anahtar adı yanlış olsa bile yeşil kalırdı. Anahtar adları burada
 * BAĞIMSIZ olarak yeniden yazılıdır: kaynak anahtarı yeniden adlandırırsa bu
 * dosya kırmızıya döner (kapı kendi kurulumunu ölçmez).
 */
import fs from 'fs';
import path from 'path';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { deleteUser } from '../../src/features/user/user.service';
import { pruneGuestUser } from '../../src/features/user/guest-prune.service';
import { LFALeaderboardService } from '../../src/features/lfa/lfa.leaderboard';
import { initLFAState } from '../../src/features/lfa/lfa.redis';
import { setSecureContext } from '../../src/core/config/context';
import { resetDatabase } from '../utils/resetDatabase';
import { deletedMockUids } from '../../src/test-support/firebase-auth.mock';

/**
 * `deleteUser` yetki kapısı taşır (ADMIN ya da KENDİ hesabı). Test kapıyı
 * ATLAMAZ — gerçek oyuncunun geçtiği yoldan geçer ([[feedback-nobet-sadakati]]).
 */
const kendiHesabiylaSil = (userId: string) =>
  setSecureContext({ userId, roles: ['USER'], permissions: [] } as never, () =>
    deleteUser(userId),
  );

/**
 * ⚠ BAĞIMSIZ ÇAPA — bu liste bilerek `lfa.leaderboard.ts`ten IMPORT EDİLMEZ.
 * İmport edilseydi kaynak anahtarı `lfa:lb:daily` diye yeniden adlandırdığında
 * test de onunla birlikte kayar ve hiçbir şey ölçmezdi.
 */
const DONEMLER = [
  { zset: 'lfa:leaderboard:daily', hash: 'lfa:leaderboard_keys:daily' },
  { zset: 'lfa:leaderboard:weekly', hash: 'lfa:leaderboard_keys:weekly' },
  { zset: 'lfa:leaderboard:monthly', hash: 'lfa:leaderboard_keys:monthly' },
];

const EK = `adc${Date.now()}`;
const UID_TAM = `${EK}-tam`;
const UID_REDIS = `${EK}-redis`;
const UID_MISAFIR = `${EK}-misafir`;

/** Test 1'de yakalanan zset üyeleri — test 3 bunların GİTTİĞİNİ ölçer. */
const izler: Record<string, string> = {};

async function kullanici(id: string) {
  await prisma.user.create({
    data: {
      id,
      email: `${id}@t.local`,
      username: id,
      identities: {},
      provider: 'password',
      platform: 'ios',
      status: 'ACTIVE',
    } as never,
  });
}

/** İzi ÜRETİMİN yazdığı yoldan bırakır — elle zAdd DEĞİL. */
async function izBirak(id: string) {
  await LFALeaderboardService.updateRank(id, '123456', '42');
  // F18.2 (2026-09-04): LFA DURUM izi de üretimin yolundan (`initLFAState`),
  // bayrak SET'i doğrudan (üretimde `flagUser` iç akıştan yazar).
  await initLFAState(id);
  await redisClient.sAdd(LFA_FLAG_SET, id);
}

/** ⚠ BAĞIMSIZ ÇAPA (bkz. DONEMLER): `lfa.redis.ts` anahtarı değiştirirse burası kızarır. */
const LFA_STATE_KEY = (id: string) => `lfa:state:${id}`;
const LFA_FLAG_SET = 'lfa:flagged_users';

beforeAll(async () => {
  await resetDatabase();
  if (!redisClient.isOpen) await redisClient.connect();
}, 180000);

afterAll(async () => {
  // Test 4'te `zRem` bilerek düşürüldüğü için o kullanıcının izi Redis'te
  // KALIR (kusur değil, testin kurgusu). Ortak geliştirme Redis'i kirli
  // bırakılmaz — best-effort temizlik.
  if (redisClient.isOpen) {
    for (const { zset, hash } of DONEMLER) {
      for (const uid of [UID_TAM, UID_REDIS, UID_MISAFIR]) {
        const lexKey = await redisClient.hGet(hash, uid).catch(() => null);
        if (lexKey) await redisClient.zRem(zset, lexKey).catch(() => undefined);
        await redisClient.hDel(hash, uid).catch(() => undefined);
      }
    }
    for (const uid of [UID_TAM, UID_REDIS, UID_MISAFIR]) {
      await redisClient.del(LFA_STATE_KEY(uid)).catch(() => undefined);
      await redisClient.sRem(LFA_FLAG_SET, uid).catch(() => undefined);
    }
  }
  await prisma.$disconnect();
});

describe('Hesap silme — DB dışındaki iz de gider', () => {
  it('🔴 VAKUM KORUMASI: zemin GERÇEKTEN kuruldu (DB satırı + üç dönem izi)', async () => {
    await kullanici(UID_TAM);
    await izBirak(UID_TAM);

    expect(await prisma.user.count({ where: { id: UID_TAM } })).toBe(1);
    // Firebase silme defteri bu uid için HENÜZ boş olmalı — dolu olsaydı
    // test 2'nin iddiası doğuştan yeşil, yani anlamsız olurdu.
    expect(deletedMockUids).not.toContain(UID_TAM);

    for (const { zset, hash } of DONEMLER) {
      const lexKey = await redisClient.hGet(hash, UID_TAM);
      // ⚠ `updateRank` hatayı YUTAR; iz yoksa Redis bağlı değil ya da anahtar
      // adı değişmiş demektir — ikisi de bu süiti YALANCI yapardı.
      expect({ hash, izVar: typeof lexKey === 'string' }).toEqual({ hash, izVar: true });
      izler[zset] = lexKey as string;
      // Ve kimlik gerçekten üyenin İÇİNDE düz metin duruyor (kusurun şekli):
      expect(izler[zset].endsWith(`:${UID_TAM}`)).toBe(true);
      expect(await redisClient.zScore(zset, izler[zset])).toBe(0);
    }
    // LFA durum izi de gerçekten kuruldu (F18.2).
    expect(await redisClient.exists(LFA_STATE_KEY(UID_TAM))).toBe(1);
    // `sIsMember` istemci sürümüne göre 1/0 ya da true/false döner — sayıya normalize.
    expect(Number(await redisClient.sIsMember(LFA_FLAG_SET, UID_TAM))).toBe(1);
  }, 60000);

  it('🔴 FIREBASE HESABI SUNUCUDA SİLİNİR — istemcinin iyi niyetine bırakılmaz', async () => {
    await kendiHesabiylaSil(UID_TAM);

    expect(await prisma.user.count({ where: { id: UID_TAM } })).toBe(0);
    // TAM 1 kez: ne sıfır (istemciye bırakılmış) ne iki (çift silme denemesi).
    expect(deletedMockUids.filter(u => u === UID_TAM)).toEqual([UID_TAM]);
  }, 60000);

  it('🔴 SIRALAMA İZİ ÜÇ DÖNEMDEN DE DÜŞER — silinen oyuncunun adı tabloda yaşamaz', async () => {
    for (const { zset, hash } of DONEMLER) {
      expect({ hash, kalan: await redisClient.hGet(hash, UID_TAM) }).toEqual({
        hash,
        kalan: null,
      });
      expect({ zset, kalan: await redisClient.zScore(zset, izler[zset]) }).toEqual({
        zset,
        kalan: null,
      });
    }
  }, 60000);

  it('🔴 LFA DURUM İZİ DE GİDER — `lfa:state:{uid}` süresiz kalmaz, bayrak SET üyeliği düşer (F18.2)', async () => {
    expect({ stateVar: await redisClient.exists(LFA_STATE_KEY(UID_TAM)) }).toEqual({ stateVar: 0 });
    expect({ flagli: Number(await redisClient.sIsMember(LFA_FLAG_SET, UID_TAM)) }).toEqual({ flagli: 0 });
  }, 60000);

  it("🔴 REDIS DÜŞSE BİLE HESAP SİLİNİR — gizlilik sözü Redis uptime'ına bağlanmaz", async () => {
    await kullanici(UID_REDIS);
    await izBirak(UID_REDIS);

    const spy = jest
      .spyOn(redisClient, 'zRem')
      .mockRejectedValue(new Error('Connection is closed.'));
    let cagriSayisi = 0;
    try {
      // Fırlatırsa test burada kırılır — asıl iddia budur.
      await kendiHesabiylaSil(UID_REDIS);
      cagriSayisi = spy.mock.calls.length;
    } finally {
      spy.mockRestore();
    }

    expect(await prisma.user.count({ where: { id: UID_REDIS } })).toBe(0);
    // Üç dönem de DENENDİ: ilk dönemin hatası kalan ikisini iptal etmedi
    // (tek ortak try/catch olsaydı bu sayı 1 olurdu).
    expect(cagriSayisi).toBe(3);
  }, 60000);

  /**
   * ⚠ NEDEN BURADA: `purgeLeaderboardTrace` misafir budamadaki elle yazılmış
   * kopyadan ÇIKARILDI. `tests/user/guest-prune.test.ts` Redis'i HİÇ ölçmüyor
   * (okundu: yalnız DB + Firebase defteri) — yani helper'ın gövdesi boşaltılsa
   * o süit YEŞİL kalırdı. Refactor'ın kardeş yolu bozmadığı buradan çivilenir.
   */
  it('🔴 KARDEŞ YOL (misafir budama) AYNI TEK KAYNAĞI KULLANIR', async () => {
    await prisma.user.create({
      data: {
        id: UID_MISAFIR,
        username: UID_MISAFIR,
        email: null,
        isGuest: true,
        identities: {},
        provider: 'anonymous',
        platform: 'IOS',
        status: 'ACTIVE',
      } as never,
    });
    await izBirak(UID_MISAFIR);
    // VAKUM: budamadan ÖNCE iz gerçekten var.
    expect(typeof (await redisClient.hGet(DONEMLER[0].hash, UID_MISAFIR))).toBe('string');

    expect(await pruneGuestUser(UID_MISAFIR)).toEqual({ deleted: true });

    for (const { hash } of DONEMLER) {
      expect({ hash, kalan: await redisClient.hGet(hash, UID_MISAFIR) }).toEqual({
        hash,
        kalan: null,
      });
    }
    // Kardeş yol durum izini de siler — `purgeLfaTrace` tek çekirdek (F18.2).
    expect({ stateVar: await redisClient.exists(LFA_STATE_KEY(UID_MISAFIR)) }).toEqual({ stateVar: 0 });
    expect({ flagli: Number(await redisClient.sIsMember(LFA_FLAG_SET, UID_MISAFIR)) }).toEqual({ flagli: 0 });
  }, 60000);

  it('🔴 HAM ZSET ADLARI TEK KAYNAKTA — ikinci kopya kör nokta üretir', () => {
    const userKok = path.join(process.cwd(), 'src/features/user');
    const dosyalar = fs.readdirSync(userKok).filter(f => f.endsWith('.ts'));
    // VAKUM: tarayıcı gerçekten dosya görüyor mu? Boş liste `every` ile
    // sessizce yeşil kalırdı ([[feedback-vakum-basari]]).
    expect(dosyalar.length).toBeGreaterThan(3);

    const suclu = dosyalar.filter(f =>
      fs.readFileSync(path.join(userKok, f), 'utf-8').includes('lfa:leaderboard:'),
    );
    expect(suclu).toEqual([]);

    // Ve tek kaynak GERÇEKTEN o literalleri taşıyor — aksi hâlde yukarıdaki
    // boş liste "anahtar hiç yok" anlamına gelirdi, "tek yerde" değil.
    const kaynak = fs.readFileSync(
      path.join(process.cwd(), 'src/features/lfa/lfa.leaderboard.ts'),
      'utf-8',
    );
    for (const { zset } of DONEMLER) {
      expect({ zset, kaynakta: kaynak.includes(zset) }).toEqual({ zset, kaynakta: true });
    }
    expect(kaynak).toMatch(/export async function purgeLeaderboardTrace/);
    expect(kaynak).toMatch(/export async function purgeLfaTrace/);
    // İki silme yolu da TEK çekirdeği çağırır (parçayı değil).
    for (const dosya of ['user.service.ts', 'guest-prune.service.ts']) {
      const kod = fs.readFileSync(path.join(userKok, dosya), 'utf-8');
      expect({ dosya, cekirdek: kod.includes('await purgeLfaTrace(') }).toEqual({ dosya, cekirdek: true });
      expect({ dosya, parca: kod.includes('purgeLeaderboardTrace(') }).toEqual({ dosya, parca: false });
    }
  });
});
