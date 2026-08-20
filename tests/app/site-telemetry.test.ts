/**
 * SİTE TELEMETRİSİ — §0'ın 4. ve 5. sayısı ölçülebiliyor mu (2026-08-19).
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * `strategic-marketing` §0: *"Hiçbir teşhis sayısız konulmaz."* Site inşa
 * edilmişti ama "kaç kişi görüyor / kaçı aksiyona geçiyor" ölçülmüyordu —
 * bir DÖNÜŞÜM YÜZEYİ, dönüşümü ölçülemez hâlde. Motorun kalite kontrolü
 * bunu doğrudan reddediyor (asgari soru 4).
 *
 * ÇİVİLENEN:
 *  1. Dört sayfa da görüntülenince kayıt DÜŞÜYOR.
 *  2. Kanal (`?ref`) kayda TAŞINIYOR — hangi linkin getirdiği bilinsin.
 *  3. BOT etiketleniyor (atılmıyor) — "kaç bot geldi" de cevaplanabilsin.
 *  4. PII YOK: IP ve tam User-Agent SAKLANMIYOR.
 *  5. Telemetri sayfayı DÜŞÜRMÜYOR — DB patlasa bile sayfa 200 döner.
 */
import request from 'supertest';
import app from '../../src/app';
import prisma from '../../src/core/config/db';
import { SITE_VIEW, botMu, kanalEtiketi } from '../../src/features/app/site-telemetry';

/** Fire-and-forget yazımın oturmasını bekler (await edilmiyor). */
const bekle = () => new Promise(r => setTimeout(r, 350));

async function gorunumler() {
  return prisma.analyticsEvent.findMany({
    where: { name: SITE_VIEW },
    select: { props: true, platform: true, userId: true },
    orderBy: { createdAt: 'desc' },
  });
}

beforeEach(async () => {
  await prisma.analyticsEvent.deleteMany({ where: { name: SITE_VIEW } });
});

describe('site telemetrisi', () => {
  it('dört sayfa da görüntülenince kayıt düşüyor', async () => {
    for (const yol of ['/', '/how', '/honest', '/founders']) {
      await request(app).get(yol).set('User-Agent', 'Mozilla/5.0 (Macintosh) Safari/605');
    }
    await bekle();
    const g = await gorunumler();
    const yollar = g.map(x => (x.props as any)?.path).sort();
    expect(yollar).toEqual(['/', '/founders', '/honest', '/how']);
    expect(g.every(x => x.platform === 'web')).toBe(true);
    // Ziyaretçi anonim — kullanıcı kimliği YOK.
    expect(g.every(x => x.userId === null)).toBe(true);
  });

  it('kanal (?ref) kayda TAŞINIYOR', async () => {
    await request(app).get('/how?ref=Instagram').set('User-Agent', 'Mozilla/5.0 Safari/605');
    await bekle();
    const g = await gorunumler();
    // Landing formuyla AYNI normalizasyon: küçük harf, yalnız [a-z0-9_-].
    expect((g[0].props as any).ref).toBe('instagram');
  });

  it('kanal yoksa `unknown` — NULL bırakılmaz', async () => {
    await request(app).get('/honest').set('User-Agent', 'Mozilla/5.0 Safari/605');
    await bekle();
    const g = await gorunumler();
    expect((g[0].props as any).ref).toBe('unknown');
  });

  it('🔴 BOT etiketleniyor (atılmıyor) — "kaç bot geldi" de cevaplanabilsin', async () => {
    await request(app).get('/').set('User-Agent', 'Googlebot/2.1 (+http://www.google.com/bot.html)');
    await bekle();
    const g = await gorunumler();
    expect((g[0].props as any).bot).toBe(true);
  });

  it('UA yoksa bot sayılır (UA\'sız istek neredeyse her zaman otomattır)', () => {
    expect(botMu(undefined)).toBe(true);
    expect(botMu('curl/8.4.0')).toBe(true);
    expect(botMu('Mozilla/5.0 (iPhone) Safari/605.1')).toBe(false);
  });

  it('🔴 PII SAKLANMIYOR — IP ve tam User-Agent kayda GİRMİYOR', async () => {
    await request(app)
      .get('/founders')
      .set('User-Agent', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) SECRET-FINGERPRINT-XYZ');
    await bekle();
    const g = await gorunumler();
    const metin = JSON.stringify(g[0].props);
    // ⚠ İşaret ASCII: HTTP başlıkları ASCII'dir; ilk yazımda Türkçe
    // karakter kullandım ve supertest 'Invalid character in header'
    // fırlattı — testin kendi hatasıydı, kodun değil.
    expect(metin).not.toMatch(/SECRET-FINGERPRINT-XYZ/);
    expect(metin).not.toMatch(/Mozilla/);
    expect(metin).not.toMatch(/\d+\.\d+\.\d+\.\d+/); // IP kalıbı
    // Saklananlar YALNIZ bunlar:
    //
    // ⚠ `vd` 2026-08-21'de EKLENDİ ve bu izin listesi bilerek genişletildi —
    // kapı işini yaptı: yeni alan sessizce sızamadı, karar VERİLEREK girdi.
    // `vd` = ziyaretçi-gün ÖZETİ. Var oluş sebebi skill §0'ın ilk sorusu
    // (*"kaç KİŞİ görüyor"*): gösterim sayılıyordu, ziyaretçi sayılmıyordu ve
    // paydası bilinmeyen bir oran, oran değildir.
    // Gizlilik duruşu BOZULMADI: IP ve UA yalnız HESAPTA kullanılır, hiçbir
    // yere yazılmaz; özet TUZLU ve GÜNLÜK DÖNER (aynı ziyaretçi yarın farklı
    // özet üretir → günler arası izlenemez). Ayrıntı ve mutasyon kanıtı:
    // `tests/app/site-visitor-denominator.test.ts`.
    expect(Object.keys(g[0].props as object).sort()).toEqual([
      'bot',
      'lang',
      'path',
      'ref',
      'vd',
    ]);
    // Ve `vd` HAM VERİ DEĞİL, özet olmalı — izin listesini genişletmek
    // yetmez, GİRENİN NE OLDUĞU da çivilenir.
    const vd = (g[0].props as { vd?: unknown }).vd;
    if (vd != null) {
      expect(typeof vd).toBe('string');
      expect(vd as string).toMatch(/^[0-9a-f]{16}$/);
    }
  });

  it('kanal normalizasyonu landing formuyla AYNI sözlüğü kullanıyor', () => {
    expect(kanalEtiketi('  Instagram.COM ')).toBe('instagramcom');
    expect(kanalEtiketi('!!! ///')).toBe('unknown');
    expect(kanalEtiketi(undefined)).toBe('unknown');
    expect(kanalEtiketi('x'.repeat(50)).length).toBe(32);
  });

  it('🔴 telemetri SAYFAYI DÜŞÜRMÜYOR — DB patlasa bile 200', async () => {
    // Ölçüm, ölçtüğü şeyi bozamaz. Yazım fire-and-forget ve hata yutuluyor
    // (ama `logger.warn` ile İZ BIRAKARAK — izsiz yutma yasaktır).
    const orj = prisma.analyticsEvent.create;
    (prisma.analyticsEvent as any).create = jest.fn().mockRejectedValue(new Error('DB down'));
    const res = await request(app).get('/how');
    expect(res.status).toBe(200);
    expect(res.text).toContain('One loop. Four turns.');
    (prisma.analyticsEvent as any).create = orj;
  });
});
