/**
 * "P1X IS NEVER SOLD" — OYUNUN EN YÜKSEK BAHİSLİ İDDİASININ NÖBETİ (2026-08-17).
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * Bu cümle en az BEŞ oyuncu yüzeyinde yazılı:
 *   `start_description`      "Nothing here is real money. P1X is never sold…"
 *   `currency.rule.strip`    "GOLD · BOUGHT   ·   P1X · EARNED IN PLAY"
 *   `currency.rule.wallet`   "Never sold — earned in play."
 *   `currency.p1x.desc`      "Never sold. No exceptions."
 *   `carousel.trust.body`    "Gold can be bought. P1X is never sold."
 * ve Apple inceleme notunda TAAHHÜT: *"P1X is earned exclusively through
 * gameplay (LFA combo loops). It cannot be purchased."*
 *
 * 🔴 AMA 2026-08-17'de ölçüldü: iddiayı koruyan hiçbir KAPI yoktu.
 *   · `applyGrantContent` P1X vermeye TAM YETKİLİYDİ (`p1xBalance` increment)
 *   · `TierGrantContent.p1x` tipi `string`di
 *   · koruma YALNIZCA sekiz config satırının `'0'` yazılı olması + bir yorum
 *   · ve HİÇBİR test bunu çivilemiyordu (tests/ içindeki `p1x` isabetlerinin
 *     tamamı marketplace/bid bakiyeleriyle ilgiliydi — ölçüldü)
 * Bir satır yanlışlıkla `'1000'` olsa oyun sessizce P1X satardı ve beş
 * yüzeydeki cümle AYNI ANDA yalana dönerdi — para yüzeyinde, inceleme
 * taahhüdüne karşı. **Kural vardı, KAPI yoktu.**
 *
 * ═══ ÜÇ KATMAN (bu dosya üçüncüsü) ═══════════════════════════════════════
 *  1. DERLEME: `TierGrantContent.p1x: '0'` literal tipi → non-zero satır
 *     `tsc`den GEÇMEZ (kanıtlandı: `TS2322: Type '"1000"' is not assignable
 *     to type '"0"'`). En güçlü katman.
 *  2. ÇALIŞMA ZAMANI: `refuseP1xGrant(userId, p1x)` — ADLI ve DIŞA AÇIK bir
 *     kapı; `applyGrantContent` onu çağırır. Atmaz, REDDEDER + `logger.error`
 *     basar: atmak ÖDEMİŞ oyuncunun Gold+item grant'ını da düşürürdü, yani
 *     bir config hatasının bedelini oyuncu öderdi.
 *     ⚠ Bu kapı ÖNCE gömülü bir `if`ti ve TEST EDİLEMİYORDU — mutasyonla
 *     ölçüldü (reddi sildim, süit 33/33 YEŞİL kaldı). Adlandırılıp dışa
 *     açıldı; artık aşağıdaki "KATMAN 2" testi onu çiviliyor.
 *  3. BU TEST: kataloğu satır satır çiviler, KATMAN 2'yi koşturur, VE
 *     bundle'a YENİ bir grant alanı eklenirse kırılır (yeni alan
 *     denetlenmeden P1X taşıyamaz).
 *
 * ⚠ VE BİR ARAÇ GERÇEĞİ (bu dosyayı yazarken ölçüldü): `npx tsc --noEmit`
 * test dosyalarını TARAMIYOR. Bu dosyanın ilk sürümü bir `TS2352` cast
 * hatası taşıyordu; `tsc` TEMİZ dedi ama `ts-jest` derleyemedi ve süit
 * "Tests: 0 total" bastı — yani nöbet HİÇ KOŞMADI ve yeşil görünmedi bile.
 * Ders: test dosyasının tip sağlığı YALNIZ jest koşarak doğrulanır.
 */
import { TIER_GRANTS, TierGrantBundle } from '../../src/features/subscription/grant/tier-grant.config';
import { refuseP1xGrant } from '../../src/features/subscription/grant/subscription-grant.service';
import logger from '../../src/core/config/logger';

/** Bundle'ın P1X taşıyabilen TÜM alanları — tip güvenli, cast YOK. */
const GRANT_ALANLARI: Array<keyof TierGrantBundle> = ['firstGrant', 'monthly'];
const TIERLER = [1, 2, 3, 4] as const;

describe('P1X ASLA SATILMAZ — grant kataloğu nöbeti', () => {
  it('katalog BOŞ DEĞİL ve dört tier de tanımlı (vakum kanıtı)', () => {
    // Bu satır olmadan aşağıdaki döngüler boş katalogda sessizce geçerdi.
    // (Aynı gün başka bir nöbette tam o kusuru yazdım ve ölçümle yakaladım —
    // yeşil test, çalışan test demek değildir.)
    for (const t of TIERLER) {
      expect(TIER_GRANTS[t]).toBeDefined();
    }
    expect(Object.keys(TIER_GRANTS)).toHaveLength(4);
  });

  it('HER tier × HER grant alanının p1x değeri kesin "0"', () => {
    const ihlal: string[] = [];
    for (const t of TIERLER) {
      for (const alan of GRANT_ALANLARI) {
        const p1x: string = TIER_GRANTS[t][alan].p1x;
        if (p1x !== '0') {
          ihlal.push(`tier ${t} · ${alan}.p1x = ${JSON.stringify(p1x)} (olmalı: "0")`);
        }
      }
    }
    // 4 tier × 2 alan = 8 satır; hepsi tarandı.
    expect(ihlal).toEqual([]);
  });

  it('8 satırın 8’i GERÇEKTEN tarandı (döngü boşa dönmedi)', () => {
    // Yukarıdaki test, döngü hiç girmese de yeşil kalırdı. Bu satır taramanın
    // çalıştığını ölçer — nöbetin kendi iddiasını doğrulaması.
    let sayilan = 0;
    for (const t of TIERLER) {
      for (const alan of GRANT_ALANLARI) {
        if (typeof TIER_GRANTS[t][alan].p1x === 'string') sayilan++;
      }
    }
    expect(sayilan).toBe(8);
  });

  it('KATMAN 2 — forge edilmiş non-zero P1X ÇALIŞMA ZAMANINDA reddedilir', () => {
    // 🔴 BU TEST BİR MUTASYON SONUCU DOĞDU. Reddi tamamen kaldırdım ve süit
    // 33/33 YEŞİL kaldı → "üç katmanlı koruma" iddiasının 2. katmanı test
    // EDİLMEMİŞTİ, yani bir iddiaydı. Kapı adlandırılıp dışa açıldı.
    //
    // Senaryonun kendisi tip kapısını AŞMAK zorunda (`'0'` literali non-zero
    // yazılmasına izin vermez) — ve tam bu yüzden 2. katman var: veri bir gün
    // DB/JSON/`as any` yolundan gelirse derleyici SUSAR.
    const spy = jest.spyOn(logger, 'error').mockImplementation((() => logger) as never);
    try {
      expect(refuseP1xGrant('u-test', '0')).toBe(false);
      expect(spy).not.toHaveBeenCalled();

      expect(refuseP1xGrant('u-test', '1000')).toBe(true);
      expect(spy).toHaveBeenCalledTimes(1);
      // `logger.error`ın tip imzası tek-argümanlı bir AŞIRI YÜKLEME
      // (`[infoObject: object]`) — çağrı iki argümanla yapılıyor (winston bunu
      // destekler) ama spy'ın tuple tipi bunu bilmiyor. `unknown` üzerinden
      // geçmek zorunlu; doğrudan cast `TS2352` verir ve süiti 0 teste düşürür
      // (bu dosyada tam olarak yaşandı, başlıktaki ARAÇ GERÇEĞİ notuna bak).
      const [olay, meta] = spy.mock.calls[0] as unknown as [string, Record<string, unknown>];
      expect(olay).toBe('subscription.grant.p1xRefused');
      // Log SEBEBİ de söyler — "bir şey oldu" yetmez.
      expect(meta.attempted).toBe('1000');
      expect(String(meta.why)).toContain('ASLA');
    } finally {
      spy.mockRestore();
    }
  });

  it('bundle’a YENİ bir grant alanı eklenirse bu nöbet KIRILIR', () => {
    // EKSİKSİZLİK KAPISI: bugün bundle iki alan taşıyor (`firstGrant`,
    // `monthly`). Yarın biri `quarterly` eklerse yukarıdaki döngü onu
    // GÖRMEZ ve o alan sessizce P1X taşıyabilir. Bu test o günü yakalar:
    // yeni alan eklenince kırılır, geliştirici `GRANT_ALANLARI`ya eklemek
    // zorunda kalır. (Sessiz kapsam kaybı = kapının görünmez ölümü.)
    const gercekAlanlar = Object.keys(TIER_GRANTS[1]).sort();
    expect(gercekAlanlar).toEqual([...GRANT_ALANLARI].sort());
  });
});
