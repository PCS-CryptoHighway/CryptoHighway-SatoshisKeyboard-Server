/**
 * §9b-4 · MISSION POZİSYONUNDA SEMBOL BAŞINA TEK AÇIK SATIR (2026-08-29)
 *
 * ═══ KUSUR ══════════════════════════════════════════════════════════════
 * `reconcileSignalPositions` (`mission.service.ts:210-306`) baştan sona
 * global `prisma` kullanıyor: transaction YOK, kilit YOK. `POST /intel/execute`
 * rotasında limiter de YOK (`mission.route.ts:112` çıplak). İki eşzamanlı
 * istek (çift dokunuş) ikisi de *"bu sembolde açık pozisyon yok"* görür ve
 * İKİSİ de pozisyon açar ⇒ **enerji iki kez düşer, iki pozisyon doğar**.
 *
 * ═══ NEDEN KİLİT DEĞİL, INDEX ═══════════════════════════════════════════
 * Zinciri tek transaction'a almak bir YENİDEN YAPILANDIRMA olurdu:
 * `openSignalOrder` · `increaseMissionEnergy` · `linkMissionToSession`
 * hiçbiri `tx` kabul etmiyor ve ikisi kendi transaction'ını açıyor. Canlı
 * ticaret yolunda o dokunuş, düzeltilen kusurdan büyük bir risk taşırdı.
 *
 * Oysa niyet ZATEN KODDA yazılı: reconcile her sembol için "açık MISSION
 * pozisyonu var mı" diye bakıp VARSA ölçekliyor, YOKSA açıyor. Yani
 * "sembol başına tek açık MISSION pozisyonu" bir tasarım kararıydı ve
 * hiçbir yerde ZORLANMIYORDU. ⇒ Kısmi unique index onu DB'ye çiviler:
 * yarışın kaybedeni `create` anında reddedilir.
 *
 * ⚠ VE GERİ SARMA DOĞRU: `createPosition` fonları `create`den ÖNCE düşüyor
 * ve ikisi AYNI transaction'da ⇒ reddedilen istekte düşen enerji GERİ GELİR.
 * ⚠ Hata çevirisi ZATEN VARDI: `prismaProblems` P2002'yi
 * `409 · ENTITY_ALREADY_EXISTS`e çeviriyor; ham Prisma hatası sızmıyor.
 * (Ölçüldü — var olan yeniden yazılmadı.)
 *
 * ⚠ KAPSAM BİLEREK DAR: yalnız `source = 'MISSION'`. `MARKETPLACE` elle
 * ticarettir; aynı sembolde kademeli giriş orada MEŞRUDUR.
 *
 * ═══ 🔴 BU NÖBETİN SINIRI — YAZILI ══════════════════════════════════════
 * Index test veritabanına ELLE (katkısal `CREATE UNIQUE INDEX`) uygulandı,
 * migration zinciri koşularak DEĞİL: test DB'si migration geçmişi taşımıyor
 * (`prisma migrate deploy` → **P3005**), yani süit migration'ları HİÇ
 * ölçmüyor. `migrate reset` veriyi yok edeceği için koşulmadı.
 * ⇒ Bu nöbet index'in DAVRANIŞINI çiviler; migration dosyasının prod'da
 *   uygulanabilirliğini ölçen ayrı bir kalem gerekiyor (DURUM.md).
 */
import fs from 'fs';
import path from 'path';
import prisma from '../../src/core/config/db';

const USER = `tekpoz${Date.now()}`.slice(0, 20);
const SYMBOL = 'BTCUSDT';

/** Şema OKUNDU, tahmin edilmedi: zorunlu alanlar `ActiveMission` modelinden. */
async function pozisyonYarat(over: Record<string, unknown> = {}) {
  return prisma.activeMission.create({
    data: {
      userId: USER,
      symbol: SYMBOL,
      side: 'ATTACK',
      powerMultiplier: 1,
      fee: 0,
      deploymentIndex: 0,
      energyP1x: 100,
      baseEnergy: 100,
      craftedP1x: 0,
      status: 'OPEN',
      source: 'MISSION',
      ...over,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any,
  });
}

beforeAll(async () => {
  await prisma.user.create({
    data: {
      id: USER,
      username: USER.toLowerCase(),
      email: `${USER.toLowerCase()}@cryptohighway.test`,
      provider: 'password',
      platform: 'IOS',
      identities: {},
      status: 'ACTIVE',
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any,
  });
}, 60000);

afterAll(async () => {
  await prisma.activeMission.deleteMany({ where: { userId: USER } });
  await prisma.user.deleteMany({ where: { id: USER } });
  await prisma.$disconnect();
});

describe('§9b-4 · MISSION pozisyonunda sembol başına tek açık satır', () => {
  it('🔴 VAKUM KORUMASI: tek pozisyon GERÇEKTEN açılabiliyor', async () => {
    // Bu olmadan "ikincisi reddedildi" iddiası boşluğa bakar: hiçbiri
    // açılamıyorsa da ikincisi açılamaz ([[feedback_vakum_basari]]).
    const p = await pozisyonYarat();
    expect(p.id).toBeTruthy();
    expect(p.status).toBe('OPEN');
  }, 60000);

  it('🔴 AYNI SEMBOLDE İKİNCİ AÇIK MISSION POZİSYONU REDDEDİLİR (asıl iddia)', async () => {
    // Yarışın kaybedeni tam olarak burada durur. Eski hâlde bu satır
    // sorunsuz yaratılıyordu ⇒ iki pozisyon, enerji iki kez.
    await expect(pozisyonYarat()).rejects.toMatchObject({ code: 'P2002' });
  }, 60000);

  it('🔴 KAPSAM DAR: aynı sembolde MARKETPLACE pozisyonu SERBEST', async () => {
    // Elle ticarette kademeli giriş meşrudur; kısıtı oraya genişletmek
    // ölçülmemiş bir davranış değişikliği olurdu.
    const p = await pozisyonYarat({ source: 'MARKETPLACE' });
    expect(p.source).toBe('MARKETPLACE');
    const p2 = await pozisyonYarat({ source: 'MARKETPLACE' });
    expect(p2.id).not.toBe(p.id);
  }, 60000);

  it('🔴 KAPALI POZİSYON KISITI TUTMAZ — aynı sembol yeniden açılabilir', async () => {
    // Kısıt `status = OPEN` koşullu: kapanan pozisyondan sonra oyuncu aynı
    // sembolde yeniden açabilmeli. Aksi hâlde kısıt bir kilide dönüşürdü.
    await prisma.activeMission.updateMany({
      where: { userId: USER, symbol: SYMBOL, source: 'MISSION' },
      data: { status: 'CLOSED', closedAt: new Date() },
    });
    const yeni = await pozisyonYarat();
    expect(yeni.status).toBe('OPEN');
  }, 60000);
});

describe('YAPISAL: kısıt migration dosyasında yaşıyor', () => {
  it('🔴 kısmi unique index migration olarak YAZILI — prod `migrate deploy` onu uygular', () => {
    // Index test DB'sine elle uygulandı (bkz. dosya başlığı: süit
    // migration'ları ölçmüyor). Bu iddia, kısıtın PROD'a gidecek dosyada
    // gerçekten durduğunu çiviler — yoksa test yeşil, prod korumasız kalırdı.
    const kok = path.join(__dirname, '../../prisma/migrations');
    const hepsi = fs
      .readdirSync(kok)
      .filter(d => fs.existsSync(path.join(kok, d, 'migration.sql')))
      .map(d => fs.readFileSync(path.join(kok, d, 'migration.sql'), 'utf-8'))
      .join('\n');

    expect(hepsi).toMatch(/CREATE UNIQUE INDEX[\s\S]*?"ActiveMission"[\s\S]*?"userId",\s*"symbol"/);
    expect(hepsi).toMatch(/WHERE "status" = 'OPEN' AND "source" = 'MISSION'/);
  });
});
