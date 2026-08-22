import {
  NOTIFICATION_TEMPLATES,
  NotificationTemplateSeed,
} from '../../src/seed/notification-template.seed';

/**
 * HATIRLATMA BİLDİRİMLERİNDE SAYI YASAĞI — KİLİT EKRANI.
 *
 * KUSUR NEYDİ: şablon hattında içerik kuralı ölçen HİÇBİR kapı yoktu.
 * tests/notification/ altındaki dört nöbet (device-revoke ·
 * pazarlama-rizasi-tek-kaynak · push-master-toggle · template-locale-resolve)
 * ile tests/seed/notification-template-contract.test.ts'in tamamı ANAHTAR
 * varlığını, izni ya da teslimat adresini çiviliyor — GÖVDENİN NE YAZDIĞINI
 * hiçbiri okumuyordu.
 *
 * NASIL GÖRÜNÜYORDU: bugün temiz. `daily_reward_reminder` gövdesi tek bir
 * rakam taşımıyor. Kusur yazılmış bir metinde değil, AÇIK DURAN KAPIDA:
 *
 *   SEMBOL `processDailyRewardReminders` (src/jobs/reward.job.ts) hatırlatmayı
 *   gönderirken `data` içinde `dayIndex` ve `remainingDays` ZATEN hesaplayıp
 *   YOLLUYOR — şablon ikisini de KULLANMIYOR. Yani fitil kurulu: gövdeye
 *   `{{remainingDays}}` yazan bir satır, ek hiçbir sunucu işi gerektirmeden
 *   kilit ekranına bir GERİ SAYIM basar ("2 gün kaldı!"). Bu, oyuncunun
 *   telefonuna gönderilen sayısal aciliyet baskısıdır; hatırlatma bir davet
 *   olmaktan çıkıp sayaca döner.
 *
 * NEDEN BU ÇÖZÜM: kural metnin kendisinde ölçülür, gönderim anında değil —
 * seed kataloğu tek kaynaktır ve statik okunabilir (DB gerekmez, contract
 * testinin emsali). Kapsam DAR tutuldu: yalnız hatırlatma sınıfı
 * (`_reminder` / `_remind` / `streak`). Ham sayı yanıltır — kataloğun 35
 * varyantının ÇOĞU meşru `{{}}` taşır: `early_user_reward` gerçek bir
 * kıtlığı (#{{playerNumber}} / {{cap}}) bildirir, `marketplace_*` ve
 * `trade_*` GERÇEKLEŞMİŞ işlemi bildirir. Bunlar olan biteni ANLATIR;
 * hatırlatma ise oyuncuyu geri çağırır — sayı orada baskıya dönüşür.
 * Bu yüzden yasak sınıfa göre süzülür, katalog geneline DEĞİL.
 */

// Hatırlatma sınıfı: oyuncuyu geri çağıran, bir olayı bildirmeyen şablonlar.
const HATIRLATMA_SINIFI = /(_reminder|_remind|streak)/i;

/**
 * Sayı-alanı: gövdeye SAYISAL bir değer basacak placeholder. Sınıf zaten dar
 * olduğu için token listesi geniş tutulabilir — sızıntı riski yok, çünkü
 * süzgeç ÖNCE anahtara bakar. `day` tekil biçimi BİLEREK: canlı iş
 * `dayIndex` ve `remainingDays` gönderiyor, ikisi de yakalanmalı.
 */
const SAYI_ALANI =
  /\{\{[^}]*(count|streak|day|gun|gün|remaining|kalan|index|total|adet|sayi|sayı|num)[^}]*\}\}/i;

/** Çıplak sayaç: placeholder olmadan gövdeye yazılmış rakam ("son 2 gün"). */
const CIPLAK_SAYAC_ONDE = /\d+\s*[-–—]?\s*(günlük|gunluk|gün|gun|days?|daily|saat|hours?|hafta|weeks?)\b/i;
const CIPLAK_SAYAC_ARKADA = /\b(son|kalan|sadece|only|last|remaining|just)\s+\d+/i;

type Ihlal = {
  key: string;
  locale: string;
  alan: 'title' | 'body';
  kural: string;
  parca: string;
};

const hatirlatmaSinifi: NotificationTemplateSeed[] = NOTIFICATION_TEMPLATES.filter((t) =>
  HATIRLATMA_SINIFI.test(t.key),
);

function ihlalleriTopla(): Ihlal[] {
  const ihlaller: Ihlal[] = [];

  for (const sablon of hatirlatmaSinifi) {
    for (const varyant of sablon.variants) {
      const alanlar: { alan: 'title' | 'body'; metin: string }[] = [
        { alan: 'title', metin: varyant.title },
        { alan: 'body', metin: varyant.body },
      ];

      for (const { alan, metin } of alanlar) {
        const kurallar: { kural: string; desen: RegExp }[] = [
          { kural: 'sayı-alanı placeholder', desen: SAYI_ALANI },
          { kural: 'çıplak sayaç (rakam+süre)', desen: CIPLAK_SAYAC_ONDE },
          { kural: 'çıplak sayaç (süre+rakam)', desen: CIPLAK_SAYAC_ARKADA },
        ];

        for (const { kural, desen } of kurallar) {
          const eslesme = metin.match(desen);
          if (eslesme) {
            ihlaller.push({
              key: sablon.key,
              locale: varyant.locale,
              alan,
              kural,
              parca: eslesme[0],
            });
          }
        }
      }
    }
  }

  return ihlaller;
}

describe('hatırlatma bildirimlerinde SAYI YASAĞI', () => {
  /**
   * VAKUM KORUMASI — ÖNCE.
   * Bu kapı olmadan "hiç şablon bulunamadı" ile "hepsi temiz" AYNI ŞEKLE
   * sahip olur: süzgeç boş dizi döner, yasak döngüsü hiç dönmez, süit yeşil
   * yanar. Anahtar yeniden adlandırılırsa (ör. `daily_reward_reminder` →
   * `daily_reward_nudge`) nöbet sessizce körleşeceğine KIRILIR.
   */
  it('🔴 VAKUM: hatırlatma sınıfı BOŞ DEĞİL — üyeler adıyla sayılır', () => {
    const uyeler = hatirlatmaSinifi.map((t) => t.key).sort();

    expect(NOTIFICATION_TEMPLATES.length).toBeGreaterThan(10);
    expect(uyeler.length).toBeGreaterThan(0);
    // Bugünkü tek üye — süzgecin gerçekten BU şablonu tuttuğunu çivile.
    expect(uyeler).toContain('daily_reward_reminder');

    // Varyant tarafı da boş olmamalı: variants=[] olsaydı içerik döngüsü
    // hiç dönmez, yine sahte yeşil çıkardı.
    const varyantSayisi = hatirlatmaSinifi.reduce((n, t) => n + t.variants.length, 0);
    expect(varyantSayisi).toBeGreaterThanOrEqual(uyeler.length * 2);
  });

  it('hiçbir hatırlatma varyantı sayı-alanı ya da çıplak sayaç taşımaz', () => {
    expect({ ihlaller: ihlalleriTopla() }).toEqual({ ihlaller: [] });
  });

  /**
   * KAPSAM SIZINTISI NÖBETİ.
   * Yasak katalog geneline uygulansaydı MEŞRU bildirimleri kırardı. Burada
   * iki şey birden çivilenir: (1) `early_user_reward` sınıf DIŞINDA,
   * (2) gövdesi yasak desenlere GERÇEKTEN takılıyor. İkincisi olmadan test
   * kendi kendini kandırırdı — desen hiçbir şeye uymuyorsa "sızmadı" demek
   * bedava olur. Yani süzgecin taşıdığı yük ÖLÇÜLÜR.
   */
  it('KAPSAM: gerçekleşmiş-olay bildirimleri yasağın DIŞINDA (early_user_reward)', () => {
    const erken = NOTIFICATION_TEMPLATES.find((t) => t.key === 'early_user_reward');
    expect(erken).toBeDefined();

    // (1) Sınıf süzgeci onu almıyor.
    expect(HATIRLATMA_SINIFI.test(erken!.key)).toBe(false);
    expect(hatirlatmaSinifi.map((t) => t.key)).not.toContain('early_user_reward');

    // (2) Süzgeç kaldırılsaydı KIRARDI — demek ki dar kapsam yük taşıyor.
    const trGovde = erken!.variants.find((v) => v.locale === 'tr-TR')!.body;
    expect(SAYI_ALANI.test(trGovde)).toBe(true);
  });
});
