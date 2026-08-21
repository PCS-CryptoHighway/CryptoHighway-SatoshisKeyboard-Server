/**
 * KAPANMIŞ İLANIN GÖRÜNÜRLÜĞÜ — 11 kırmızının TEK GERÇEK DELİĞİ (2026-08-21)
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * `tests/store/store.buy.test.ts` altı testiyle kırmızı ve başlığı şunu
 * iddia ediyor:
 *   *"eşleşme/transfer/expiry davranışının kendisi tests/marketplace/* ve
 *    tests/workers/market.deployment.worker.test.ts ile KAPSANIYOR. Burada
 *    kapsanmayan tek şey HTTP uç sözleşmesi."*
 *
 * O İDDİA ÖLÇÜLDÜ (2026-08-21) ve altı davranışın BEŞİ doğrulandı:
 *   · happy path      → worker: "emirler eşleşir; P1X ve item el değiştirir"
 *   · insufficient    → e2e: "bakiye yetmezse rezervasyon reddedilir"
 *   · CANCELLED ilan  → store.dead-listing.test.ts (4 test, mutasyon kanıtlı)
 *   · satıldığında iptal+iade → matching.reservation.refund.test.ts
 *   · idempotency     → SEMANTİK DEĞİŞTİ (order-book çoklu BUY'a izin verir);
 *                       çift-harcama koruması rezervasyonla kapsanıyor
 *
 * 🔴 AMA ALTINCISI KAPSANMIYORDU: **SOLD görünürlüğü.** `SOLD` kelimesi
 * `tests/marketplace/*` ve `tests/workers/*` içinde SIFIR isabet veriyor.
 * Yani "kasıtlı borç" iddiası burada bir DELİK taşıyordu: davranış kodda
 * korunmuş ama hiçbir nöbet onu tutmuyordu.
 *
 * ═══ KODDAKİ KURAL (ölçüldü, tahmin edilmedi) ════════════════════════════
 * `store.item.service.ts` → `getStoreItem`:
 *   isActive = (OPEN | PARTIAL) && remainingQty > 0
 *   if (!isActive) → ensurePermission('storeItem/OWN_READ_NON_ACTIVE',
 *                     { ownerId: d.userId, allowRoles: ['USER'] })
 *                    başarısızsa **404**
 * `checkPermission` (permission.service.ts):
 *   1) `SUPER_ADMIN` → HER ZAMAN true
 *   2) `OWN_` izni → sahiplik ZORUNLU, sonra rol ya da explicit izin
 * Yani eski kırmızı testin sözleşmesi — *seller 200 · buyer 404 ·
 * super admin 200* — kodda BİREBİR duruyor.
 *
 * ⚠ 404 SEÇİMİ BİLİNÇLİ: 403 "bu ilan var ama göremezsin" der ve kapalı bir
 * ilanın VARLIĞINI sızdırır. 404 varlığı da gizler.
 *
 * ⚠ `status: SOLD` KAPANMIŞ HER İLAN İÇİN dönüyor (iptal edilmiş dahil) —
 * `isActive ? ACTIVE : SOLD`. Bu kodun gerçeği; test onu OLDUĞU GİBİ
 * çiviler, olması gerektiğini varsaymaz.
 */
import request from 'supertest';
import app from '../../src/app';
import prisma from '../../src/core/config/db';
import { signInTestUser } from '../../src/utils/firebaseRestApi';
import { seed } from '../seed/seed.start';
import { resetDatabase } from '../utils/resetDatabase';
import { storeSeed } from './seed/store.start';

type User = { idToken: string; localId: string };

let satici: User; // ilanın sahibi
let baskasi: User; // ilgisiz kullanıcı
let admin: User; // SUPER_ADMIN (tests/seed/user-role.seed.json → role-admin)

let ilanId = '';

const oku = (u: User, id: string) =>
  request(app).get(`/store/items/${id}`).set('Authorization', `Bearer ${u.idToken}`);

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await storeSeed();

  satici = await signInTestUser('user@cryptohighway.com', 'Test1234!');
  baskasi = await signInTestUser('anotheruser@cryptohighway.com', 'Test1234!');
  admin = await signInTestUser('adminuser@cryptohighway.com', 'Test1234!');
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('Kapanmış ilan — kim görür, kim görmez', () => {
  it('🔴 VAKUM KORUMASI: ilan gerçekten yaratılıyor ve AKTİFKEN herkes görüyor', async () => {
    const yaratildi = await request(app)
      .post('/store/items')
      .set('Authorization', `Bearer ${satici.idToken}`)
      .send({ userItemId: 'useritem-1', price: '5200', quantity: 1 });

    expect(yaratildi.status).toBe(201);
    ilanId = yaratildi.body?.data?.id ?? '';
    expect(ilanId).not.toBe(''); // vakum: id gerçekten döndü

    // Aktif ilanda görünürlük kapısı YOK — üçü de görür. Bu satır olmadan
    // aşağıdaki 404, "kapandığı için" değil "hiç var olmadığı için" olabilirdi.
    for (const [ad, u] of [['satıcı', satici], ['başkası', baskasi], ['admin', admin]] as const) {
      const r = await oku(u, ilanId);
      expect(`${ad}:${r.status}`).toBe(`${ad}:200`);
    }
  }, 60000);

  it('🔴 SATICI kapanmış kendi ilanını GÖRÜR (200) ve durumu SOLD okur', async () => {
    const silindi = await request(app)
      .delete(`/store/items/${ilanId}`)
      .set('Authorization', `Bearer ${satici.idToken}`);
    expect([200, 204]).toContain(silindi.status);

    const r = await oku(satici, ilanId);
    expect(r.status).toBe(200);
    // Kodun gerçeği: kapanmış HER ilan (iptal dahil) SOLD görünür.
    expect(r.body?.data?.status).toBe('SOLD');
  }, 60000);

  it('🔴 BAŞKA KULLANICI 404 alır — 403 DEĞİL (varlık sızdırılmaz)', async () => {
    const r = await oku(baskasi, ilanId);
    expect(r.status).toBe(404);
    // 403 olsaydı "bu ilan var ama göremezsin" derdi; kapalı ilanın varlığı
    // da gizlenmeli.
    expect(r.status).not.toBe(403);
  }, 60000);

  it('🔴 SUPER_ADMIN kapanmış ilanı GÖRÜR (200)', async () => {
    const r = await oku(admin, ilanId);
    expect(r.status).toBe(200);
    expect(r.body?.data?.status).toBe('SOLD');
  }, 60000);

  it('OLMAYAN ilan herkese 404 — kapanmışlıkla karışmaz', async () => {
    const yok = '00000000-0000-0000-0000-000000000000';
    for (const u of [satici, baskasi]) {
      expect((await oku(u, yok)).status).toBe(404);
    }
  }, 60000);
});
