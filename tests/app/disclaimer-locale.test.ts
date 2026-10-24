/**
 * DISCLAIMER DİLİ — NÖBET (2026-08-17).
 *
 * ═══ NEDEN VAR: DİL KUSURU DEĞİL, KONTROL KUSURU ═════════════════════════
 * `GET /app-disclaimer` handler'ı isteği `_req` ile ATIYORDU; yani
 * `resolveLocale`in yazdığı `req.locale` hiç okunmuyor, uç HER ZAMAN
 * İngilizce dönüyordu. F3.1: **tüm compliance metni [Ç]**.
 *
 * Türkçe metin EKSİK DEĞİLDİ — iOS `DisclaimerViewModel.fallbackTR` içinde
 * gömülüydü ve istemci `if lang == "tr"` dalında backend'i TAMAMEN yok
 * sayıyordu. Kusur buydu: hukuken zorunlu metnin UZAKTAN GÜNCELLEME YOLU
 * Türkçe için ÖLÜ. Apple bir düzeltme isterse `Configuration` satırı EN
 * oyuncuya ulaşır, TR oyuncuya ULAŞMAZ — yeni uygulama sürümü çıkmadan.
 *
 * Zincirin geri kalanı zaten canlıydı: iOS `Accept-Language` gönderiyor
 * (`APIClient.swift:168`) · `resolveLocale` global mount (`app.ts:116`) ·
 * `legal.route.ts:619` + `landing.route.ts:39` `req.locale` okuyor.
 *
 * ═══ NE ÇİVİLENİYOR ══════════════════════════════════════════════════════
 *  1. `tr` → Türkçe gövde · `en`/başlıksız/bilinmeyen → İngilizce (uydurma yok)
 *  2. `locale` alanı YANITTA VAR — istemcinin "backend gerçekten TR mi
 *     döndü" sorusunu TAHMİNLE değil BEYANLA yanıtlaması bu alana bağlı.
 *     Alan düşerse iOS'un TR dalı eski sunucuda İngilizce basar (regresyon).
 *  3. Override akışı: dil-farkında `{en,tr}` ve ESKİ düz şekil, İKİSİ birden.
 *  4. Düz override TR'ye DE gider — override bir ACİL KOLDUR; bilinen-yanlış
 *     metni "dili korumak için" TR'de tutmak, düzeltilmiş metni yanlış dilde
 *     göstermekten daha kötüdür. Çelişkide compliance yerelleştirmeyi yener.
 *  5. İKİ DİL AYNI MADDE SAYISINI taşır — birinden bir hüküm düşerse iki dil
 *     ürünü FARKLI anlatır ve bu ölçüldü: TR'de Gold maddesi "oyuncu
 *     pazarı"nı sayıyordu, EN'de saymıyordu.
 */
import {
  DEFAULT_DISCLAIMERS,
  DEFAULT_DISCLAIMERS_TR,
  defaultDisclaimersFor,
} from '../../src/features/app/disclaimer.config';
import { getDisclaimerHandler } from '../../src/features/app/disclaimer.controller';
import prisma from '../../src/core/config/db';

type Yanit = { data: Record<string, unknown> };

function sahteRes() {
  const kutu: { kod?: number; govde?: Yanit } = {};
  const res = {
    status(k: number) {
      kutu.kod = k;
      return res;
    },
    json(g: Yanit) {
      kutu.govde = g;
      return res;
    },
  };
  return { res, kutu };
}

async function cagir(locale: 'en' | 'tr' | undefined) {
  const { res, kutu } = sahteRes();
  await getDisclaimerHandler(
    { locale } as never,
    res as never,
    (e: unknown) => {
      throw e;
    },
  );
  return kutu;
}

describe('GET /app-disclaimer — dil nöbeti', () => {
  const KEY = 'app_disclaimer';

  // Override satırı testler arası SIZMAZ: her testten önce temizlenir.
  // (Bu oturumda bir fixture sızıntısı başka bir süiti kırmıştı.)
  beforeEach(async () => {
    await prisma.configuration.deleteMany({ where: { key: KEY } });
  });
  afterAll(async () => {
    await prisma.configuration.deleteMany({ where: { key: KEY } });
    await prisma.$disconnect();
  });

  it('statik seçici: tr → TR · en → EN · bilinmeyen → EN (uydurma yok)', () => {
    expect(defaultDisclaimersFor('tr')).toBe(DEFAULT_DISCLAIMERS_TR);
    expect(defaultDisclaimersFor('en')).toBe(DEFAULT_DISCLAIMERS);
    expect(defaultDisclaimersFor('de')).toBe(DEFAULT_DISCLAIMERS);
    expect(defaultDisclaimersFor(undefined)).toBe(DEFAULT_DISCLAIMERS);
  });

  it('locale=tr → TÜRKÇE gövde + locale alanı "tr"', async () => {
    const k = await cagir('tr');
    expect(k.kod).toBe(200);
    const d = k.govde!.data as { firstLaunch: { title: string }; locale: string };
    expect(d.locale).toBe('tr');
    expect(d.firstLaunch.title).toBe('Canlı veri · Sanal $');
    // Türkçe diakritikler KAYBOLMAMIŞ olmalı (kayıp = yarım yerelleştirme).
    expect(d.firstLaunch.title).toMatch(/ı/);
  });

  it('locale=en → İNGİLİZCE gövde + locale alanı "en"', async () => {
    const k = await cagir('en');
    const d = k.govde!.data as { firstLaunch: { title: string }; locale: string };
    expect(d.locale).toBe('en');
    expect(d.firstLaunch.title).toBe('Live Data · Virtual $');
  });

  it('locale hiç yok (eski istemci) → İNGİLİZCE, çökme yok', async () => {
    const k = await cagir(undefined);
    const d = k.govde!.data as { firstLaunch: { title: string }; locale: string };
    expect(k.kod).toBe(200);
    expect(d.locale).toBe('en');
    expect(d.firstLaunch.title).toBe('Live Data · Virtual $');
  });

  it('🔴 `locale` alanı YANITTA ZORUNLU — istemcinin TR dalı buna bağlı', async () => {
    // Alan düşerse iOS `backendTR` daima nil döner ve TR oyuncu uzaktan
    // güncellemeyi GÖREMEZ (sessiz regresyon: hiçbir şey patlamaz).
    for (const l of ['tr', 'en'] as const) {
      const k = await cagir(l);
      expect(Object.keys(k.govde!.data)).toContain('locale');
    }
  });

  it('🔴 2.0 METNİ (Reader "olur" 2026-09-25): iki düzeltme + canlı dil, iki dilde', () => {
    const en = DEFAULT_DISCLAIMERS.firstLaunch.body;
    const tr = DEFAULT_DISCLAIMERS_TR.firstLaunch.body;
    // Düzeltme 1: aynı şeye tek ad — "sahte" değil "sanal".
    expect(en).toContain('Real prices. Virtual money. The decisions are yours.');
    expect(tr).toContain('Gerçek fiyatlar. Sanal para. Kararlar senin.');
    expect(`${en}\n${tr}`).not.toMatch(/fake money|sahte para/i);
    // Düzeltme 2: iddia kanıttan uzun olamaz — kurallar oyunun, kaynak izi var.
    expect(en).toContain("follow the game's published rules, modeled on real exchange rules; each real-world number carries its source code (Source Trace)");
    expect(tr).toContain('oyunun yayımlanmış kurallarını izler; kurallar gerçek borsa kurallarından alınmıştır ve gerçek dünyadan gelen her sayı kaynak kodunu taşır (Kaynak İzi)');
    expect(en).not.toMatch(/follow real exchange rules/i);
    // Canlı dil: P1X adı görünmez (h.34). Reader 2026-10-06: simulated /
    // simüle / replayed price hiç geçmez, inkâr cümlesi de kurulmaz — ne olduğu
    // söylenir (Live Data · Virtual $ / Canlı veri · Sanal $).
    expect(`${en}\n${tr}`).not.toMatch(/P1X/);
    expect(en).toContain('If the connection drops, the app shows OFFLINE until the live price returns.');
    expect(tr).toContain('Bağlantı koparsa uygulama canlı fiyat dönene dek ÇEVRİMDIŞI gösterir.');
    for (const p of [DEFAULT_DISCLAIMERS, DEFAULT_DISCLAIMERS_TR]) {
      const metin = [p.firstLaunch.title, p.firstLaunch.body, p.tradingFooter.text, p.priceTag].join('\n');
      expect(metin).not.toMatch(/simulat|simül|simule|replayed|tekrar oynatılmış|\bdemo\b|\bstale\b|bayat/i);
    }
    expect([DEFAULT_DISCLAIMERS.priceTag, DEFAULT_DISCLAIMERS_TR.priceTag]).toEqual(['Live Data · Virtual $', 'Canlı veri · Sanal $']);
  });

  it('İKİ DİL AYNI MADDE SAYISI — bir hüküm tek dilde düşemez', () => {
    const say = (g: string) => g.split('\n\n').filter(s => s.startsWith('•')).length;
    const en = say(DEFAULT_DISCLAIMERS.firstLaunch.body);
    const tr = say(DEFAULT_DISCLAIMERS_TR.firstLaunch.body);
    expect(en).toBeGreaterThanOrEqual(10);
    expect(tr).toBe(en);
  });

  it('dil-farkında override: tr varyantı KAZANIR', async () => {
    await prisma.configuration.create({
      data: {
        key: KEY,
        data: {
          en: { ...DEFAULT_DISCLAIMERS, firstLaunch: { ...DEFAULT_DISCLAIMERS.firstLaunch, title: 'OVR-EN' } },
          tr: { ...DEFAULT_DISCLAIMERS_TR, firstLaunch: { ...DEFAULT_DISCLAIMERS_TR.firstLaunch, title: 'OVR-TR' } },
        } as never,
      },
    });
    expect(((await cagir('tr')).govde!.data as { firstLaunch: { title: string } }).firstLaunch.title).toBe('OVR-TR');
    expect(((await cagir('en')).govde!.data as { firstLaunch: { title: string } }).firstLaunch.title).toBe('OVR-EN');
  });

  it('ESKİ düz override kırılmaz VE TR\'ye de gider (acil kol > yerelleştirme)', async () => {
    await prisma.configuration.create({
      data: {
        key: KEY,
        data: { ...DEFAULT_DISCLAIMERS, firstLaunch: { ...DEFAULT_DISCLAIMERS.firstLaunch, title: 'FLAT' } } as never,
      },
    });
    // Düz satır yıllardır kullanılıyor; kırmak elimizdeki tek acil metin
    // kolunu kırmak olurdu.
    expect(((await cagir('en')).govde!.data as { firstLaunch: { title: string } }).firstLaunch.title).toBe('FLAT');
    // Ve TR de onu görür: bilinen-yanlış metni dili korumak için tutmak,
    // düzeltilmişi yanlış dilde göstermekten daha kötüdür.
    expect(((await cagir('tr')).govde!.data as { firstLaunch: { title: string } }).firstLaunch.title).toBe('FLAT');
  });

  it('bozuk/eksik override → STATİK varsayılana düşer, çökmez', async () => {
    await prisma.configuration.create({ data: { key: KEY, data: { sacma: true } as never } });
    const d = (await cagir('tr')).govde!.data as { firstLaunch: { title: string } };
    expect(d.firstLaunch.title).toBe('Canlı veri · Sanal $');
  });
});
