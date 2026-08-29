/**
 * 🔴 G-1 · TOPLU KULLANICI LİSTESİ PII DÖKÜYORDU (yanıtta VE log'da)
 *
 * ═══ İKİ SIZINTI, TEK FONKSİYON ═════════════════════════════════════════
 * ① `listUsers` `findMany`i **`select`siz** çağırıyordu ⇒ tüm skaler
 *    kolonlar dönüyordu: `email` · `birthDate` · **`identities`**.
 * ② `logger.info('user.list.success.cursor', { result })` — yanıt gövdesinin
 *    TAMAMI her başarılı çağrıda **düz metin olarak diske** yazılıyordu.
 *    K-9'un birebir aynı sınıfı (ham gövde logu), makbuz yerine oyuncu PII'si;
 *    ve redaksiyon deseni bu alanları tanımıyor (`email`/`identities` sır
 *    anahtarı değil).
 *
 * ═══ `identities` NEDEN EN KESKİNİ — ÖLÇÜLDÜ (prod, salt-okur) ══════════
 * Üst anahtarlar: `anonymous · email · apple.com · google.com`; her biri
 * sağlayıcı **özne kimliklerini** taşıyan bir dizi. Servisler arası kalıcı
 * bağlayıcılar — bir LİSTE ucuna ait değiller.
 * ⚠ Değerler hiçbir yere basılmadı; ölçüm yalnız ANAHTAR ADLARINI okudu.
 *
 * ═══ BUGÜN CANLI DEĞİL — VE BU KURULU BİR TEHLİKE ═══════════════════════
 * Prod: `USER` rolü yalnız `user/OWN_*` taşıyor, `Permission` tablosunda
 * **3 satır** var (`user/READ` YOK), `SUPER_ADMIN` taşıyan kullanıcı **0**
 * ⇒ uç bugün **herkese 403**. Ama `SUPER_ADMIN` her kapıyı kısa devre yapar;
 * Reader'ın kovasında bekleyen rol atama o seviyede yapılırsa uç **aynı gün**
 * tüm tabanı döker. ⇒ Savunma kapıya değil **VERİYE** kondu.
 *
 * ⚠ Bu nöbet kapıyı SORGULAMIYOR — ölçtüğü tek şey: *rol kimde olursa olsun,
 * toplu liste bu alanları taşımıyor mu.*
 */
import fs from 'fs';
import path from 'path';
import prisma from '../../src/core/config/db';
import { listUsers } from '../../src/features/user/user.service';
import logger from '../../src/core/config/logger';

const EK = Date.now().toString().slice(-8);
const A = `pii${EK}a`;
const B = `pii${EK}b`;

async function kullaniciKur(id: string) {
  await prisma.user.create({
    data: {
      id,
      username: id.toLowerCase(),
      email: `${id.toLowerCase()}@cryptohighway.test`,
      provider: 'password',
      platform: 'IOS',
      // 🔴 Gerçek şekliyle: sağlayıcı → özne kimliği dizisi.
      identities: { 'apple.com': [`sub-${id}-GIZLI`], email: [`${id}@x`] },
      status: 'ACTIVE',
      birthDate: new Date('2000-01-01'),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any,
  });
}

let yakalanan: Array<{ mesaj: string; meta: unknown }> = [];
let orijinalInfo: typeof logger.info;

beforeAll(async () => {
  orijinalInfo = logger.info.bind(logger);
  await kullaniciKur(A);
  await kullaniciKur(B);
}, 60000);

beforeEach(() => {
  yakalanan = [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (logger as any).info = (mesaj: string, meta?: unknown) => {
    yakalanan.push({ mesaj, meta });
    return logger;
  };
});

afterEach(() => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (logger as any).info = orijinalInfo;
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: [A, B] } } });
  await prisma.$disconnect();
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const listele = () => listUsers({ query: { limit: 50 } } as any);

describe('G-1 · toplu kullanıcı listesi PII taşımaz', () => {
  it('🔴 VAKUM KORUMASI: liste GERÇEKTEN satır döndürüyor', async () => {
    // Bu olmadan "PII yok" iddiası boşluğa bakar: boş liste de PII taşımaz.
    const r = await listele();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const satirlar = (r as any).data as Array<Record<string, unknown>>;
    expect(Array.isArray(satirlar)).toBe(true);
    expect(satirlar.length).toBeGreaterThan(0);
    expect(satirlar.some(x => x.id === A)).toBe(true);
  }, 60000);

  it('🔴 ASIL İDDİA: yanıtta `identities` ve `birthDate` YOK', async () => {
    const r = await listele();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const satirlar = (r as any).data as Array<Record<string, unknown>>;
    for (const s of satirlar) {
      expect(s).not.toHaveProperty('identities');
      expect(s).not.toHaveProperty('birthDate');
    }
    // Ve gövdede sağlayıcı özne kimliği hiç geçmiyor.
    expect(JSON.stringify(satirlar)).not.toContain('GIZLI');
  }, 60000);

  it('🔴 OPERASYONEL ALANLAR DURUYOR — daraltma aşırıya kaçmadı', async () => {
    // Kapının kendi aşırı-daraltmasına karşı ölçüm: destek işi `email` ister.
    const r = await listele();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const satir = ((r as any).data as Array<Record<string, unknown>>).find(x => x.id === A)!;
    expect(satir).toHaveProperty('email');
    expect(satir).toHaveProperty('username');
    expect(satir).toHaveProperty('status');
    // Sıralama/cursor sözleşmesi: ikisi de listede olmak ZORUNDA.
    expect(satir).toHaveProperty('createdAt');
    expect(satir).toHaveProperty('id');
  }, 60000);

  it('🔴 LOG SATIRLARI DEĞİL SAYI YAZAR (K-9 sınıfı)', async () => {
    await listele();
    const iz = yakalanan.find(k => k.mesaj === 'user.list.success.cursor');
    expect(iz).toBeTruthy();
    const govde = JSON.stringify(iz!.meta ?? {});
    expect(govde).not.toContain('GIZLI'); // özne kimliği log'a düşmüyor
    expect(govde).not.toContain('@cryptohighway.test'); // e-posta da
    expect(iz!.meta).toMatchObject({ count: expect.any(Number) });
  }, 60000);

  it('🔴 YAPISAL: `select` KAYNAKTA açık liste, "hepsi" değil', () => {
    // Davranış testi bir alanın SESSİZCE geri eklenmesini görebilir ama
    // `select`in tamamen kaldırılmasını yalnız şekil ölçümü çiviler.
    // Çapa SEMBOL ([[feedback_satir_referansi_curur]]).
    const kaynak = fs.readFileSync(
      path.join(__dirname, '../../src/features/user/user.service.ts'),
      'utf-8',
    );
    const bas = kaynak.indexOf('export async function listUsers');
    expect(bas).toBeGreaterThan(-1);
    const govde = kaynak.slice(bas, bas + 2000);
    expect(govde).toMatch(/select:\s*LISTE_ALANLARI/);
    // Ve alan listesi `identities`/`birthDate` TAŞIMAZ.
    const liste = kaynak.slice(kaynak.indexOf('const LISTE_ALANLARI'), bas);
    expect(liste).not.toMatch(/identities:/);
    expect(liste).not.toMatch(/birthDate:/);
  });
});
