import { readFileSync } from 'fs';
import { resolve } from 'path';
import {
  ILAN_EDILEN_COINLER,
  CLASSIC_COINLER,
  PRO_COINLER,
  GECERLI_TEKLIF_YONLERI,
  coinKapsamda,
  classicKapsamda,
  teklifYonuGecerli,
} from '../../src/features/market/coin-kapsami';

/**
 * 🔴 KAPSAM NÖBETİ — İLAN EDİLMEMİŞ COIN KAPIDA KIRMIZI (0.14 · TALEP-10;
 * 2026-09-27 h.55: küme BTC·ETH·SOL·JUP, Classic fiyat yolu BTC·ETH·SOL alt kümesi).
 *
 * Oyunun uyum metinleri kapsamı SAYIYLA ilan ediyor ("BTC, ETH, SOL and JUP").
 * Bu bir pazarlama cümlesi değil bir UYUM İDDİASI: inceleme açıkken oyunun
 * hangi varlıkları gösterdiğini söyler.
 *
 * ⚠ ÖLÇÜLDÜ (2026-09-07): kapsam kodda DÖRT ayrı yerde ELLE yazılıydı ve
 * bunların birbiriyle ya da İDDİA ile uyumunu ölçen hiçbir şey yoktu.
 * 🔴 Ve bir VERİ yolu tamamen kapısızdı: `DailyMarketOffer.coin` — şemanın
 * kendi yorumu itiraf ediyordu (*"admin picks; backend doesn't validate
 * enum"*). Tek bir satırla, KOD DEĞİŞMEDEN, dördüncü bir coin her oyuncuya
 * gidebilirdi. (Prod'da bugün 2 satır var, ikisi de geçerli — yani ihlal
 * henüz OLMADI; bu kapı önleyicidir, ölçülmüş bir kayıp değil.)
 *
 * Bu nöbet iki şeyi birden çiviler:
 *   · ÇALIŞMA ZAMANI — yönetim ucu kapsam dışını REDDEDER (davranışsal).
 *   · KAYNAK — dört elle yazılmış liste ve uyum metinleri tek kaynakla
 *     AYNI şeyi söyler; biri sessizce genişlerse burası kırmızı yanar.
 */

const KOK = resolve(__dirname, '../..');
const oku = (yol: string): string => readFileSync(resolve(KOK, yol), 'utf8');

/**
 * ⚠ YORUMLAR AYIKLANIR. Bu deponun yorumları kusuru ANLATIYOR ve ham metin
 * taraması onları kanıt sanardı ([[feedback_yorum_kodu_taklit_eder]]) —
 * ㊺'de bir mühür mutasyonu tam olarak bu yüzden ısırmamıştı.
 */
const yorumsuz = (metin: string): string =>
  metin
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter(l => !l.trim().startsWith('//'))
    .join('\n');

describe('0.14 — ilan edilen coin kapsamı TEK ve ilan edilmemiş coin kapıda kırmızı', () => {
  it('🔴 VAKUM: kapsam gerçekten dört coin ve boş değil; Classic alt kümesi', () => {
    // Tarayıcının BAŞARISIZLIĞI başarısıyla aynı şekle sahiptir: küme boş
    // olsaydı aşağıdaki "her coin şurada geçiyor" iddiaları BOŞ KÜME üstünde
    // dolaşıp yeşil kalırdı ([[feedback_vakum_basari]]).
    expect(ILAN_EDILEN_COINLER.length).toBe(5);
    expect([...ILAN_EDILEN_COINLER]).toEqual(['BTC', 'ETH', 'SOL', 'JUP', 'PAXG']);
    // Classic fiyat yolu: ilan edilenin ALT kümesi (JUP yalnız canlı Binance tikiyle).
    expect([...CLASSIC_COINLER]).toEqual(['BTC', 'ETH', 'SOL']);
    for (const c of CLASSIC_COINLER) expect(ILAN_EDILEN_COINLER as readonly string[]).toContain(c);
    expect(GECERLI_TEKLIF_YONLERI.length).toBe(2);
  });

  it('🔴 KAPSAM SORUSU dış girdiyi DENETLER (susturmaz)', () => {
    expect(coinKapsamda('BTC')).toBe(true);
    expect(coinKapsamda(' eth ')).toBe(true); // kırpma + büyük harf
    expect(coinKapsamda('DOGE')).toBe(false);
    expect(coinKapsamda('')).toBe(false);
    expect(coinKapsamda(null)).toBe(false);
    expect(coinKapsamda(42)).toBe(false);
    expect(coinKapsamda('jup')).toBe(true);
    expect(classicKapsamda('JUP')).toBe(false); // ilan edildi ama Classic fiyatlamaz
    expect(classicKapsamda(' sol ')).toBe(true);
    expect(teklifYonuGecerli('ATTACK')).toBe(true);
    expect(teklifYonuGecerli('reinforce')).toBe(true);
    expect(teklifYonuGecerli('SELL')).toBe(false);
  });

  it('🔴 YÖNETİM UCU kapsam dışını REDDEDER — kod değişmeden genişleyemez', () => {
    // Handler'ın KAYNAĞI: kapsam kapısı çağrılıyor mu ve `typeof string`
    // gevşekliği geri gelmiş mi.
    const kod = yorumsuz(oku('src/features/daily-challenge/daily-challenge.controller.ts'));
    expect(kod).toMatch(/coinKapsamda\s*\(\s*coin\s*\)/);
    expect(kod).toMatch(/classicKapsamda\s*\(\s*coin\s*\)/);
    expect(kod).toMatch(/teklifYonuGecerli\s*\(\s*side\s*\)/);
    // Eski gevşek kapı GERİ GELMEMELİ.
    expect(kod).not.toMatch(/typeof\s+coin\s*!==\s*'string'/);
    expect(kod).not.toMatch(/typeof\s+side\s*!==\s*'string'/);
  });

  it('🔴 CANLI FİYAT AKIŞI tam olarak ilan edilen coinleri dinler', () => {
    const kod = yorumsuz(oku('src/features/market/binance.service.ts'));

    // (a) WS adresi — düz string, elle yazılı. Her coin GEÇMELİ...
    const adres = kod.match(/wss:\/\/[^\s'"`]+/)?.[0] ?? '';
    expect(adres.length).toBeGreaterThan(0);
    for (const c of ILAN_EDILEN_COINLER) {
      expect(adres).toContain(`${c.toLowerCase()}usdt@trade`);
    }
    // ...ve BAŞKA coin GEÇMEMELİ: akıştaki parite sayısı kapsamla aynı olmalı.
    // (Yalnız "hepsi var mı" diye sormak, dördüncüsünü GÖRMEZDİ.)
    const akislar = adres.match(/[a-z0-9]+usdt@trade/g) ?? [];
    expect(akislar.length).toBe(ILAN_EDILEN_COINLER.length);

    // (b) SYMBOL_MAP — anahtar sayısı ve içerik kapsamla birebir.
    const anahtarlar = (kod.match(/^\s*([A-Z]+USDT):/gm) ?? []).map(l => l.trim().replace(':', ''));
    expect(anahtarlar.sort()).toEqual(ILAN_EDILEN_COINLER.map(c => `${c}USDT`).sort());
  });

  it('🔴 FİYAT SAĞLAYICI (grid-feed) tam olarak Pro listesini tanır; yedek fiyat yalnız Classic', () => {
    const kod = yorumsuz(oku('src/features/leverage/data-provider/grid-feed.service.ts'));

    // SYMBOL_MAP: Pro coin × 3 sonek (USD · USDT · P1X) — fazlası da eksiği de kırmızı.
    // JUP burada OLMAMALI (yalnız SK terminali). PAXG VAR ama yedek fiyatı YOK (aşağıda).
    const semboller = (kod.match(/^\s*([A-Z]+(?:USD|USDT|P1X)):/gm) ?? []).map(l =>
      l.trim().replace(':', ''),
    );
    const beklenen = PRO_COINLER.flatMap(c => [`${c}USD`, `${c}USDT`, `${c}P1X`]);
    expect(semboller.sort()).toEqual(beklenen.sort());

    // FALLBACK_PRICES: coin kimlikleri — sayısı kapsamla aynı olmalı.
    const yedek = kod.slice(kod.indexOf('FALLBACK_PRICES'));
    const govde = yedek.slice(yedek.indexOf('{'), yedek.indexOf('}') + 1);
    const kimlikler = (govde.match(/^\s*([a-z]+):/gm) ?? []).map(l => l.trim().replace(':', ''));
    expect(kimlikler.length).toBe(CLASSIC_COINLER.length);
    // Classic dışındaki Pro coinin (PAXG) yedek fiyatı OLMAMALI: uydurma sayı.
    expect(kimlikler).not.toContain('pax-gold');
    expect(govde).not.toMatch(/pax/i);
  });

  /**
   * ⚠ BU KURAL BİR KEZ SÜSTÜ ve mutasyon onu yakaladı (MC8). İlk hâli
   * *"dosyada BTC/ETH/SOL geçiyor mu"* diye soruyordu. Bir cümleden "SOL"u
   * SİLEN mutasyon YEŞİL geçti — çünkü "SOL" aynı dosyanın BAŞKA bir
   * cümlesinde (TR karşılığı) hâlâ duruyordu. ㊺'nin dersiyle birebir aynı
   * sınıf: **bir jeton, iki geçiş** — "var mı" sorusu KAÇ KEZ ve NEREDE
   * geçtiğine kördür ([[feedback_mutasyon_yesil_kalirsa]]).
   *
   * Kural CÜMLEYE çekildi: kapsamı SAYAN bir satır (iki ya da daha fazla
   * ilan edilmiş coin geçen satır) kapsamın TAMAMINI saymak zorundadır.
   * Yarım sayan bir cümle, uyum iddiasını sessizce daraltır.
   */
  it('🔴 UYUM METİNLERİ aynı kapsamı ilan eder (dördüncü coin metni yalanlar)', () => {
    // Bu iddia bir "yazım denetimi" değil: metinler App Store incelemesine
    // giden UYUM CÜMLELERİ. Kod kapsamı büyürse bunlar sessizce yalan olur.
    const eksikSayanlar: string[] = [];
    let sayanSatir = 0;

    for (const yol of [
      'src/features/app/disclaimer.config.ts',
      'src/features/app/landing.route.ts',
      'src/features/app/site.route.ts',
    ]) {
      const metin = oku(yol); // burada yorum AYIKLANMAZ: metinler zaten içerik
      for (const c of ILAN_EDILEN_COINLER) {
        expect(metin.includes(c)).toBe(true);
      }
      for (const satir of metin.split('\n')) {
        // Kelime sınırıyla: 'SOL' bir başka kelimenin içinde yakalanmasın.
        const gecen = ILAN_EDILEN_COINLER.filter(c =>
          new RegExp(`\\b${c}\\b`).test(satir),
        );
        if (gecen.length < 2) continue; // kapsamı SAYAN bir cümle değil
        sayanSatir += 1;
        if (gecen.length !== ILAN_EDILEN_COINLER.length) {
          eksikSayanlar.push(`${yol}: ${gecen.join('/')} — eksik`);
        }
      }
    }

    // VAKUM: kapsamı sayan cümle GERÇEKTEN bulundu (0 satır → kural kör).
    expect(sayanSatir).toBeGreaterThan(3);
    expect(eksikSayanlar).toEqual([]);
  });
});
