/**
 * ZİYARETÇİ PAYDASI — kimlik saklamadan sayma (2026-08-21).
 *
 * ═══ KAPATTIĞI SORUN ═════════════════════════════════════════════════════
 * Skill §0'ın İLK sorusu: *"Mevcut kanalda kaç kişi GÖRÜYOR?"* Bugüne dek
 * cevaplanamıyordu — GÖSTERİM sayılıyor, ZİYARETÇİ sayılmıyordu. Canlı
 * ölçümde `/` 147 gösterim, `/how` 10; bu bir avuç kişi de olabilir yüz kişi
 * de. **Paydası bilinmeyen bir oran, oran değildir** — ve dönüşüm oranının
 * tamamı o paydaya dayanıyor.
 *
 * ⚠ ŞİMDİ YAPILDI, TRAFİKTEN SONRA DEĞİL: planın kayıtlı kuralı *"ilk kohort
 * BİR KEZ gelir; ölçüsüz karşılanan ilk kohort geri getirilemez."*
 *
 * ═══ ÇİVİLENEN GİZLİLİK SÖZLEŞMESİ ══════════════════════════════════════
 * `site-telemetry.ts`in kendi kuralı: *"SAKLANMAYANLAR: IP · tam User-Agent ·
 * çerez · kullanıcı kimliği."* Bu süit o kuralın ihlal EDİLMEDİĞİNİ ölçer:
 * 1. Aynı ziyaretçi + aynı gün → AYNI özet (sayılabilir).
 * 2. Aynı ziyaretçi + FARKLI gün → FARKLI özet (günler arası İZLENEMEZ).
 * 3. Farklı ziyaretçi → farklı özet.
 * 4. Özet, IP'yi ya da UA'yı İÇERMEZ (ham değer sızmaz).
 * 5. IP yoksa `null` — uydurma payda YERİNE bilinmeyen.
 */
import prisma from '../../src/core/config/db';
import { ziyaretciGunOzeti, botMu, kanalEtiketi } from '../../src/features/app/site-telemetry';
import { resetDatabase } from '../utils/resetDatabase';

const IP_A = '203.0.113.7';
const IP_B = '203.0.113.9';
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/605.1.15';
const GUN1 = new Date('2026-08-21T09:00:00Z');
const GUN1_AKSAM = new Date('2026-08-21T23:30:00Z');
const GUN2 = new Date('2026-08-22T01:00:00Z');

beforeAll(async () => {
  await resetDatabase();
  process.env.SITE_VISITOR_SALT = 'test-salt-abcdefghijklmnop';
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('Ziyaretçi-gün özeti — sayılabilir ama izlenemez', () => {
  it('🔴 VAKUM KORUMASI: fonksiyon GERÇEKTEN özet üretiyor', async () => {
    const v = await ziyaretciGunOzeti(IP_A, UA, GUN1);
    expect(typeof v).toBe('string');
    expect(v).toHaveLength(16);
    expect(v).toMatch(/^[0-9a-f]{16}$/);
  });

  it('AYNI ziyaretçi + AYNI gün → AYNI özet (sayılabilir)', async () => {
    const a = await ziyaretciGunOzeti(IP_A, UA, GUN1);
    const b = await ziyaretciGunOzeti(IP_A, UA, GUN1_AKSAM);
    expect(a).toBe(b);
  });

  it('🔴 AYNI ziyaretçi + FARKLI gün → FARKLI özet (günler arası İZLENEMEZ)', async () => {
    const a = await ziyaretciGunOzeti(IP_A, UA, GUN1);
    const b = await ziyaretciGunOzeti(IP_A, UA, GUN2);
    expect(a).not.toBe(b);
    // Bu, "kalıcı ziyaretçi kimliği" ile bu mekanizma arasındaki TEK farktır.
  });

  it('FARKLI ziyaretçi → farklı özet', async () => {
    const a = await ziyaretciGunOzeti(IP_A, UA, GUN1);
    const b = await ziyaretciGunOzeti(IP_B, UA, GUN1);
    expect(a).not.toBe(b);
  });

  it('🔴 ÖZET IP\'yi ya da UA\'yı İÇERMEZ — ham değer sızmaz', async () => {
    const v = (await ziyaretciGunOzeti(IP_A, UA, GUN1))!;
    expect(v).not.toContain('203');
    expect(v).not.toContain('113');
    expect(v.toLowerCase()).not.toContain('mozilla');
    expect(v.toLowerCase()).not.toContain('iphone');
    // Ve tersine çevrilemez: 16 hex, sha256 kısaltması.
    expect(v).not.toBe(IP_A);
  });

  it('🔴 TUZ ÖZETE GERÇEKTEN GİRİYOR — tuzsuz özet kaba kuvvete açık olurdu', async () => {
    // ⚠ İLK YAZIMDA BU TEST HİÇBİR ŞEY İDDİA ETMİYORDU (`expect(a).toBeTruthy()`):
    // modül tuzu önbelleklediği için aynı süreçte değişmiyordu ve ben testi
    // "sözleşmeyi ölçüyoruz" diyerek boş bıraktım. Bir şey iddia etmeyen test,
    // olmayan testten kötüdür — kapsam varmış gibi görünür.
    // Doğru yol: modülü İZOLE edip farklı tuzla YENİDEN yükle.
    const eski = process.env.SITE_VISITOR_SALT;
    const olc = async (tuz: string): Promise<string | null> => {
      process.env.SITE_VISITOR_SALT = tuz;
      let sonuc: string | null = null;
      await jest.isolateModulesAsync(async () => {
        const mod = await import('../../src/features/app/site-telemetry');
        sonuc = await mod.ziyaretciGunOzeti(IP_A, UA, GUN1);
      });
      return sonuc;
    };
    const a = await olc('tuz-bir-abcdefghijklmnop');
    const b = await olc('tuz-iki-qrstuvwxyz012345');
    process.env.SITE_VISITOR_SALT = eski;

    expect(a).toMatch(/^[0-9a-f]{16}$/); // vakum: ikisi de gerçekten hesaplandı
    expect(b).toMatch(/^[0-9a-f]{16}$/);
    expect(a).not.toBe(b); // 🔴 asıl iddia
  });

  it('IP YOKSA null — uydurma payda yerine BİLİNMEYEN', async () => {
    expect(await ziyaretciGunOzeti(undefined, UA, GUN1)).toBeNull();
    expect(await ziyaretciGunOzeti('', UA, GUN1)).toBeNull();
  });

  it('UA yoksa yine sayılır — payda kaybedilmez', async () => {
    const v = await ziyaretciGunOzeti(IP_A, undefined, GUN1);
    expect(v).toMatch(/^[0-9a-f]{16}$/);
  });

  it('MEVCUT SÖZLEŞME BOZULMADI — bot tespiti ve kanal etiketi aynı', () => {
    expect(botMu('curl/8.0')).toBe(true);
    expect(botMu(undefined)).toBe(true);
    expect(botMu(UA)).toBe(false);
    expect(kanalEtiketi('  Twitter-Kampanya! ')).toBe('twitter-kampanya');
    expect(kanalEtiketi(undefined)).toBe('unknown');
  });
});

describe('🔴 GİZLİLİK SÖZLEŞMESİ — kaynak KODDA ham değer yazılmıyor', () => {
  it('recordSiteView `props`una ip ya da userAgent YAZMAZ', () => {
    const fs = require('fs') as typeof import('fs');
    const path = require('path') as typeof import('path');
    const ham = fs.readFileSync(
      path.join(process.cwd(), 'src/features/app/site-telemetry.ts'),
      'utf-8',
    );
    // Yorumlar sökülür: gizlilik kuralını ANLATAN satır ihlal sayılmasın.
    const src = ham
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n')
      .map(l => {
        const i = l.indexOf('//');
        return i < 0 ? l : l.slice(0, i);
      })
      .join('\n');
    // Sökücü kör değil:
    expect(ham).toMatch(/SAKLANMAYANLAR/);
    expect(src).not.toMatch(/SAKLANMAYANLAR/);

    // `props` bloğunda ip/userAgent alanı OLMAMALI.
    const propsBloklari = [...src.matchAll(/props:\s*\{([\s\S]*?)\}/g)].map(m => m[1]);
    expect(propsBloklari.length).toBeGreaterThan(0); // vakum koruması
    propsBloklari.forEach(b => {
      expect(b).not.toMatch(/\bip\b\s*[,:]/);
      expect(b).not.toMatch(/userAgent\s*[,:]/);
    });
  });
});
