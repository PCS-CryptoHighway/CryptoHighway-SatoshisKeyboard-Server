/**
 * O-2 — IDEMPOTENCY OKU-SONRA-YAZ İDİ (rapor 08, 2026-08-29)
 *
 * ═══ KUSUR ══════════════════════════════════════════════════════════════
 * `applyMutationTx` sırası şuydu: `findUnique` → (para/item işi) → `create`.
 * Aynı `idempotencyKey` ile gelen iki istek de `null` görüyor, İKİSİ de işi
 * yapıyor, ikinci `create` **P2002** ile patlıyordu.
 *   ✅ Çift grant OLMUYOR — transaction geri sarılıyor, para hareketi de.
 *      Yani bu bir SESSİZ KAYIP değil.
 *   🔴 Ama kaybeden isteğe `replayed: true` yerine ham bir Prisma hatası
 *      dönüyordu ⇒ istemciye **500**. Webhook/retry yolunda bunun anlamı,
 *      sağlayıcının "işlenemedi" sayıp AYNI bildirimi tekrar göndermesidir —
 *      ve her tekrar aynı 500'ü üretir. Sonsuz döngü, düzelmeyen kuyruk.
 *
 * ═══ ÇÖZÜM: SAHİPLENME TRANSACTION'IN İLK YAZISI ════════════════════════
 * `createMany({ skipDuplicates: true })` → `ON CONFLICT DO NOTHING`. Hata
 * DOĞMUYOR, dolayısıyla yakalanması da gerekmiyor.
 * ⚠ Bu katmanda `try/catch` çözüm DEĞİLDİ: `tx` ÇAĞIRANIN transaction'ı ve
 * Postgres'te bir hata transaction'ı zehirler — yakalayıp devam etmek sonraki
 * her sorguyu düşürürdü.
 * ⚠ Desen bu depoda KANONİK, icat edilmedi: `daily-return.service.ts` başlığı
 * *"claim insert'i transaction'ın İLK yazısıdır"* diyor ve o dosya zaten
 * `'idempotencyKey'` hedefini bekliyordu — eksik olan yarı buydu.
 *
 * ⚠ VE İDDİA ZAMANLAMAYA KURULMUYOR: `Promise.all` sıralanmayı GARANTİ ETMEZ
 * ([[feedback_koruma_zamanlamaya_birakilmaz]] — bu depoda bir kez yeşil
 * kalmış bir yarış testi var). Ölçülen şey SONUÇ VARYANTI: kaç çağrı düştü,
 * kaç denetim satırı doğdu, bakiye kaç kez oynadı.
 *
 * ═══ 🔴 VE BU NÖBETİN SINIRI ÖLÇÜLDÜ — GİZLENMİYOR ══════════════════════
 * Mutasyon M1 (eski oku-sonra-yaz'ı geri getir) aşağıdaki **8 eşzamanlı çağrı
 * testini KIRMADI**. Sebep tahmin değil ölçüm: yerel Postgres'e giden bu
 * çağrılar pratikte SIRALANIYOR, yani test istenen çakışmayı fiilen
 * üretmiyor. Prod'da (ağ gecikmesi + eşzamanlı webhook) çakışma gerçektir.
 *
 * ⇒ O yüzden O-2'yi ÇİVİLEYEN iddia bu davranış testi DEĞİL, aşağıdaki
 *   İKİSİDİR: (a) YAPISAL sıra — sahiplenme para hareketinden ÖNCE;
 *   (b) `skipDuplicates` sökülünce (M2) çakışma dalının GERÇEKTEN hata
 *   doğurduğu ve testin bunu yakaladığı. Davranış testi bir REGRESYON
 *   ağıdır, bir yarış kanıtı değil — ve öyle raporlanmaz.
 *
 * ⚠ Deterministik bir yarış kurmak DENENDİ ve reddedildi: dıştaki
 *   transaction sahiplenmeyi tuttuğu için içteki çağrı onu BEKLER ⇒
 *   kendi kendine kilitlenme. Yani "gerçek yarışı sür" seçeneği bu
 *   mimaride testi ASACAK bir kurgudur; sınır burada yazılıdır.
 */
import fs from 'fs';
import path from 'path';
import { Prisma } from '@prisma/client';
import prisma from '../../src/core/config/db';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { applyMutation } from '../../src/features/memoryCore/economy.service';
import { resetDatabase } from '../utils/resetDatabase';

const USER_ID = 'o2_sahiplenme_user';

beforeAll(async () => {
  await resetDatabase();
  // ⚠ Fikstür UYDURULMADI: `tests/faz0/economy.test.ts` emsali birebir.
  // `Game`/`Category` bu yolda GEREKMİYOR — ilk yazımda ikisini de
  // yaratmaya çalıştım ve `tsc` zorunlu alanları (`gameCode`, `status`…)
  // eksik olduğu için reddetti. Emsal okunduğunda ihtiyaç olmadığı görüldü.
  await prisma.item.upsert({
    where: { itemCode: 'GOLD' },
    update: {},
    create: {
      id: 'o2-test-item-gold',
      itemCode: 'GOLD',
      name: 'Gold',
      imageUrl: '',
      description: 'Gold (test)',
      status: 'ACTIVE',
      consumable: true,
    },
  });
  await prisma.user.create({
    data: {
      id: USER_ID,
      username: 'o2sahiplenmeuser',
      email: 'o2sahiplenme@cryptohighway.com',
      name: 'o2sahiplenmeuser',
      identities: { email: ['o2sahiplenme@cryptohighway.com'] },
      provider: 'password',
      platform: 'IOS',
      isVerified: true,
      status: 'ACTIVE',
    },
  });
  await createMemoryCore(USER_ID);
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
});

async function bakiye(): Promise<Prisma.Decimal> {
  const core = await prisma.memoryCore.findUnique({ where: { userId: USER_ID } });
  return core?.p1xBalance ?? new Prisma.Decimal(-1);
}

describe('O-2 · aynı anahtarla eşzamanlı mutasyon', () => {
  it('🔴 VAKUM KORUMASI: tek çağrı GERÇEKTEN para oynatıyor', async () => {
    // Bu olmadan "bakiye bir kez oynadı" iddiası boşluğa bakar: hiç oynamıyor
    // olsaydı da yeşil kalırdı ([[feedback_vakum_basari]]).
    const once = await bakiye();
    const r = await applyMutation({
      userId: USER_ID,
      kind: 'LFA_HARVEST',
      source: 'GAMEPLAY',
      deltaP1x: 100,
      idempotencyKey: 'o2:vakum:1',
    });
    expect({ replayed: r.replayed, fark: (await bakiye()).minus(once).toString() }).toEqual({
      replayed: false,
      fark: '100',
    });
  }, 60000);

  it('🔴 SEKİZ EŞZAMANLI ÇAĞRI (regresyon ağı): hiçbiri DÜŞMEZ, iş TAM BİR KEZ yapılır', async () => {
    const ANAHTAR = 'o2:yaris:1';
    const once = await bakiye();

    const sonuclar = await Promise.allSettled(
      Array.from({ length: 8 }, () =>
        applyMutation({
          userId: USER_ID,
          kind: 'LFA_HARVEST',
          source: 'GAMEPLAY',
          deltaP1x: 250,
          idempotencyKey: ANAHTAR,
        }),
      ),
    );

    const dusenler = sonuclar.filter(r => r.status === 'rejected');
    const uygulayan = sonuclar.filter(
      r => r.status === 'fulfilled' && r.value.replayed === false,
    );
    const denetim = await prisma.economyMutation.count({
      where: { idempotencyKey: ANAHTAR },
    });

    expect({
      dusen: dusenler.length,
      uygulayan: uygulayan.length,
      denetimSatiri: denetim,
      bakiyeFarki: (await bakiye()).minus(once).toString(),
    }).toEqual({
      // 🔴 ASIL İDDİA: kaybedenler 500 DEĞİL, `replayed: true` alır.
      dusen: 0,
      // Ve iş tam bir kez yapılır — ne sıfır ne iki.
      uygulayan: 1,
      denetimSatiri: 1,
      bakiyeFarki: '250',
    });
  }, 120000);

  it('🔴 KAYIP SAHİPLENME GİZLENMEZ: satır yokken sessizce `replayed` denmez', () => {
    // `count === 0` gördüğünde geri okuma satırı bulamazsa bu bir replay
    // DEĞİL, beklenmedik bir durumdur. Onu `replayed: true` diye raporlamak
    // en pahalı sessiz kayıp olurdu — kod açıkça 409 fırlatıyor.
    const kaynak = fs.readFileSync(
      path.join(__dirname, '../../src/features/memoryCore/economy.service.ts'),
      'utf-8',
    );
    expect(kaynak).toMatch(/ECONOMY_CLAIM_LOST/);
  });
});

describe('YAPISAL: sahiplenme İŞTEN ÖNCE gelir', () => {
  it('🔴 `createMany`+`skipDuplicates` sahiplenmesi para hareketinden ÖNCE yazılı', () => {
    // Davranış testi yarışı ölçer; bu iddia SIRAYI çiviler. Sahiplenme
    // yeniden sona kayarsa yarışın kaybedeni yine önce parayı oynatır —
    // ve o hâl, testin yakalayamayacağı kadar dar bir pencerede yaşayabilir.
    const kaynak = fs.readFileSync(
      path.join(__dirname, '../../src/features/memoryCore/economy.service.ts'),
      'utf-8',
    );
    const govde = kaynak.slice(kaynak.indexOf('export async function applyMutationTx'));

    const sahiplenme = govde.indexOf('skipDuplicates: true');
    const paraHareketi = govde.indexOf('await depositFunds(');
    const goldHareketi = govde.indexOf("addUserItemByCode(tx, cmd.userId, 'GOLD'");

    expect(sahiplenme).toBeGreaterThan(-1);
    expect(paraHareketi).toBeGreaterThan(-1);
    expect(goldHareketi).toBeGreaterThan(-1);
    expect(sahiplenme).toBeLessThan(paraHareketi);
    expect(sahiplenme).toBeLessThan(goldHareketi);
  });
});
