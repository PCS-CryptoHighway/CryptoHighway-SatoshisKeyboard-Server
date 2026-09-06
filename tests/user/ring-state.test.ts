/**
 * HALKA (RING) MÜHRÜ — "yok" ile "unutuldu" aynı şekle sahip olamaz
 * (2026-08-22 · **KURULDU ve DAMGALANDI 2026-09-06**, envanter PK-doktrin-18)
 *
 * ═══ NİYE VAR ════════════════════════════════════════════════════════════
 * Tören yasalarının çapası olması gereken kullanıcı-başına monotonik sunucu
 * durumu ("halka") 2026-08-22'de bu depoda YOKTU ve yokluğu bir KARARDI.
 * Bu nöbet o kararın metin olarak buharlaşmasını engelliyordu.
 *
 * 🔴 VE YOKLUK SESSİZ DEĞİLDİ: iOS'ta iki tören oyuncuya açık bir "İLK"
 * beyanı yapıyor ("THE FIRST FALL" / "THE FIRST EDGE") ve çapaları CİHAZ
 * YERELİYDİ (`hasSeenFirstLiquidation` · `hasSeenFirstTriumph`):
 *   A · yeniden kurulum / ikinci cihaz, AYNI hesap → "İLK" İKİNCİ KEZ denir.
 *   B · aynı cihazda ikinci hesap → gerçekten ilk düşüş töreni HİÇ oynamaz.
 *
 * ═══ 2026-09-06 — HALKA KURULDU, BİÇİMİ DEĞİŞTİ ══════════════════════════
 * 08-22'nin üç kaldırma koşulu karşılandı; ama halka AYRI bir `UserRingState`
 * tablosu olarak DEĞİL, 20.46'da inen GENEL monotonik defterle (`UserRecord`,
 * `ON CONFLICT … GREATEST`) kuruldu. İkinci bir monotonik tablo açmak "aynı
 * gerçeğin iki kopyası" olurdu — bu deponun üç ayrı yerde ödediği kusur.
 * ⇒ Halka = KAPALI iki anahtar: `ceremony.firstFall` · `ceremony.firstEdge`.
 *
 * ⚠ BU TESTİN İDDİASI DEĞİŞTİ VE DEĞİŞMESİ TASARIMDI (M-2 emsali: bir kapı
 * gerçeği ölçer, gerçek değişince kapı kırmızı yanar ve kaydı GÜNCELLETİR).
 * Eski hâli "İKİ DURUMDAN BİRİ: ya mühür durur ya `model UserRingState` var"
 * diyordu; bugünkü gerçek üçüncü bir şey değil, İKİNCİ durumun farklı bir
 * BİÇİMİ — ve mühür artık onu anlatıyor.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME (bugün) ══════════════════════════════════════════
 *   1. İki tören anahtarı `REKOR_ANAHTARLARI` KAPALI kümesinde.
 *   2. Yazım MONOTONİK (`GREATEST`) — geri gitmek imkânsız.
 *   3. `ceremony.firstFall`in geçiş anı SUNUCUDA üretilir (gerçek LIQUIDATION
 *      kapanışı). `firstEdge` istemcide üretilir ve bu mühürde AÇIK YAZILIDIR.
 *   4. Mühür GÜNCEL: "KURULMADI" demiyor, ama canlı kusuru ve iOS çapa adlarını
 *      HÂLÂ adıyla sayıyor (kalem "zararsız bir eksik" gibi okunamaz).
 *   5. YARIM HALKA YASAK: `UserRingState` diye YAZICISI OLMAYAN bir tablo
 *      doğarsa kırmızı (sonraki denetim onu "kurulmuş" sayardı).
 */
import fs from 'fs';
import path from 'path';

const KOK = process.cwd();
const SEMA_YOL = path.join(KOK, 'prisma/schema.prisma');
const SRC = path.join(KOK, 'src');

const ESKI_DAMGA = 'MÜHÜR — HALKA (RING) KURULMADI';
const YENI_DAMGA = 'MÜHÜR — HALKA (RING) KURULDU';

const semaHam = fs.readFileSync(SEMA_YOL, 'utf-8');

/** Prisma yorum satırlarını (`//` ve `///`) DÜŞÜR — mühür metni model sanılmasın. */
function yorumsuz(src: string): string {
  return src
    .split('\n')
    .map(l => (l.trimStart().startsWith('//') ? '' : l))
    .join('\n');
}

const sema = yorumsuz(semaHam);

function modelVar(ad: string): boolean {
  return new RegExp(`^model\\s+${ad}\\s*\\{`, 'm').test(sema);
}

function modelGovde(ad: string): string | null {
  const m = sema.match(new RegExp(`^model\\s+${ad}\\s*\\{([\\s\\S]*?)\\n\\}`, 'm'));
  return m ? m[1] : null;
}

/** src/ altındaki TÜM .ts kaynakları (test değil) — tek seferlik. */
function kaynaklar(): string[] {
  const bulunan: string[] = [];
  const gez = (dizin: string) => {
    for (const g of fs.readdirSync(dizin, { withFileTypes: true })) {
      const tam = path.join(dizin, g.name);
      if (g.isDirectory()) {
        if (g.name === 'node_modules' || g.name === 'dist') continue;
        gez(tam);
      } else if (g.name.endsWith('.ts')) {
        bulunan.push(tam);
      }
    }
  };
  gez(SRC);
  return bulunan;
}

const KAYNAK_METNI = kaynaklar()
  .map(y => fs.readFileSync(y, 'utf-8'))
  .join('\n');

describe('Halka (ring) mührü — karar metin olarak buharlaşamaz', () => {
  it('🔴 VAKUM KORUMASI: şema ve kaynaklar GERÇEKTEN okundu, tarayıcı kör değil', () => {
    expect(semaHam.length).toBeGreaterThan(50_000);
    expect(modelVar('User')).toBe(true);
    expect(modelVar('AsslaOlmayanTablo')).toBe(false);
    // Yorum ayıklayıcı çalışıyor — çapa olarak Prisma'nın DOĞUŞTAN yorumu
    // kullanılır (mühür metni değil: mühür bir gün yine değişebilir).
    const DAIMI_YORUM = 'This is your Prisma schema file';
    expect(semaHam).toContain(DAIMI_YORUM);
    expect(sema).not.toContain(DAIMI_YORUM);
    expect((sema.match(/^model\s+\w+\s*\{/gm) || []).length).toBeGreaterThanOrEqual(100);
    expect(KAYNAK_METNI.length).toBeGreaterThan(200_000);
  });

  it('🔴 MÜHÜR GÜNCEL: "KURULMADI" artık YALAN olurdu', () => {
    expect(semaHam).toContain(YENI_DAMGA);
    expect(semaHam).not.toContain(ESKI_DAMGA);
  });

  it('🔴 KOŞUL 1 — iki tören anahtarı KAPALI kümede', () => {
    const defter = fs.readFileSync(
      path.join(SRC, 'features/user/user-record.service.ts'),
      'utf-8',
    );
    // VAKUM: dosya gerçekten kapalı kümeyi taşıyor.
    expect(defter).toContain('REKOR_ANAHTARLARI');
    expect(defter).toContain("'ceremony.firstFall'");
    expect(defter).toContain("'ceremony.firstEdge'");
  });

  it('🔴 KOŞUL 2 — yazım MONOTONİK (GREATEST); geri gitmek imkânsız', () => {
    const defter = fs.readFileSync(
      path.join(SRC, 'features/user/user-record.service.ts'),
      'utf-8',
    );
    expect(defter).toMatch(/GREATEST\(EXCLUDED\."value", "UserRecord"\."value"\)/);
  });

  it('🔴 KOŞUL 3 — `firstFall` geçiş anı SUNUCUDA (gerçek LIQUIDATION kapanışında)', () => {
    const kapanis = fs.readFileSync(
      path.join(SRC, 'features/leverage/activeMission/activeMission.service.ts'),
      'utf-8',
    );
    // Yazım LIQUIDATION dalının İÇİNDE olmalı: dışarıda olsaydı HER kapanış
    // "ilk düşüş" sayılır ve tören bir daha HİÇ oynamazdı (sessiz kayıp).
    // ⚠ MESAFE ÖLÇMEK YETMEZ: yazımı hemen bitişikteki `if (false)` bloğuna
    //   taşıyan bir mutasyon mesafe kapısını GEÇTİ. Blok PARANTEZ DENGESİYLE
    //   çıkarılır (aracın kendi mutasyonu bu kuralı düzeltti).
    const kosul = 'if (closeReason === ActiveMissionCloseReason.LIQUIDATION) {';
    const bas = kapanis.indexOf(kosul);
    expect(bas).toBeGreaterThan(-1); // VAKUM: dal gerçekten var
    let derinlik = 0;
    let son = bas + kosul.length - 1;
    for (let k = bas + kosul.length - 1; k < kapanis.length; k++) {
      if (kapanis[k] === '{') derinlik++;
      else if (kapanis[k] === '}') {
        derinlik--;
        if (derinlik === 0) {
          son = k;
          break;
        }
      }
    }
    const dalGovdesi = kapanis.slice(bas, son + 1);
    expect(dalGovdesi.length).toBeGreaterThan(80); // VAKUM: gövde gerçekten okundu
    expect(dalGovdesi).toContain("yuksekSuIsaretiYaz(userId, 'ceremony.firstFall'");
  });

  it('🔴 KOŞUL 4 — mühür canlı kusuru ADIYLA sayar ve açık kalanı SÖYLER', () => {
    expect(semaHam).toContain('hasSeenFirstLiquidation');
    expect(semaHam).toContain('hasSeenFirstTriumph');
    expect(semaHam).toContain('PnLCelebrationOverlay.swift');
    // `firstEdge`in geçiş anı hâlâ istemcide — bu AÇIK yazılmalı, gizlenmemeli.
    expect(semaHam).toMatch(/firstEdge[\s\S]{0,200}İSTEMCİDE/);
  });

  it('🔴 KOŞUL 5 — YARIM HALKA YASAK: yazıcısı olmayan `UserRingState` doğamaz', () => {
    if (!modelVar('UserRingState')) {
      // Bugünkü gerçek: ayrı tablo YOK ve olmamalı (gerekçe mühürde).
      expect(sema).not.toContain('deepestIndex');
      return;
    }
    // Biri yine de açtıysa: yazıcısı ve monotonik yazımı OLMAK ZORUNDA.
    const govde = modelGovde('UserRingState');
    expect(govde).not.toBeNull();
    expect(KAYNAK_METNI).toMatch(/GREATEST[\s\S]{0,200}deepestIndex|deepestIndex[\s\S]{0,200}GREATEST/);
  });
});
