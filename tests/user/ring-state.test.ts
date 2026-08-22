/**
 * HALKA (RING) MÜHRÜ — "yok" ile "unutuldu" aynı şekle sahip olamaz
 * (2026-08-22, envanter PK-doktrin-18)
 *
 * ═══ NİYE VAR ════════════════════════════════════════════════════════════
 * Tören yasalarının çapası olması gereken kullanıcı-başına monotonik sunucu
 * durumu ("halka": `UserRingState.deepestIndex`) BU DEPODA YOKTUR. Ölçüldü
 * (2026-08-22): `UserRingState|deepestIndex|crossedNow|getRingState` → src/ +
 * prisma/ + tests/ üzerinde 0 isabet; iOS deposunda da 0. VAKUM KONTROLÜ:
 * `grep -c '^model ' prisma/schema.prisma` = 129, yani tarama gerçekten koştu.
 *
 * Yokluğu KARARDIR (zincirin yarısı hiç yoktan kötüdür — şemada duran ama
 * hiçbir servisin yazmadığı bir tablo, sonraki denetimce "kurulmuş" sayılır).
 * Ama karar YALNIZ METİN olarak yaşarsa bir sonraki elde buharlaşır: mühür
 * silinir, kimse fark etmez, kalem "hiç düşünülmemiş" diye yeniden açılır.
 *
 * 🔴 VE YOKLUK SESSİZ DEĞİL: iOS'ta iki tören oyuncuya açık bir "İLK" beyanı
 * yapıyor ("THE FIRST FALL" / "THE FIRST EDGE") ve çapaları CİHAZ YERELİ
 * (`hasSeenFirstLiquidation` · `hasSeenFirstTriumph`). İki yönde de yanlış:
 *   A · yeniden kurulum / ikinci cihaz, AYNI hesap → "İLK" İKİNCİ KEZ denir.
 *   B · aynı cihazda ikinci hesap → gerçekten ilk düşüş töreni HİÇ oynamaz.
 * Bu nöbet o gerçeğin şemada YAZILI kalmasını mekanik olarak zorlar.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 * İKİ DURUMDAN BİRİ, üçüncüsü yok:
 *   (a) HALKA YOK  → `prisma/schema.prisma` sonundaki mühür DURUR ve üç
 *       kaldırma koşulunu + canlı kusuru + iOS çapa adlarını taşır.
 *   (b) HALKA VAR  → `model UserRingState` `deepestIndex` taşır, yazım
 *       MONOTONİKTİR (`GREATEST`), geçiş anı YALNIZ sunucuda üretilir ve
 *       mühür GÜNCELLENMİŞTİR (artık "KURULMADI" diyemez).
 * Yarım halka = kırmızı. Mührü silip halkayı kurmamak = kırmızı.
 */
import fs from 'fs';
import path from 'path';

const KOK = process.cwd();
const SEMA_YOL = path.join(KOK, 'prisma/schema.prisma');
const SRC = path.join(KOK, 'src');

const MUHUR_DAMGA = 'MÜHÜR — HALKA (RING) KURULMADI';

const semaHam = fs.readFileSync(SEMA_YOL, 'utf-8');

/**
 * Prisma yorum satırlarını (`//` ve `///`) DÜŞÜR. Mühür metni `UserRingState`
 * · `deepestIndex` · `GREATEST` kelimelerini ZORUNLU olarak içerir; yorumları
 * ayıklamayan bir tarayıcı mührün KENDİSİNİ "halka kurulmuş" sanır — bu
 * dosyanın kapatabileceği en kolay yalan budur.
 */
function yorumsuz(src: string): string {
  return src
    .split('\n')
    .map(l => (l.trimStart().startsWith('//') ? '' : l))
    .join('\n');
}

const sema = yorumsuz(semaHam);

/** Şemada (yorumlar hariç) bu adda bir model tanımı var mı? */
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

const halkaVar = modelVar('UserRingState');

describe('Halka (ring) mührü — karar metin olarak buharlaşamaz', () => {
  it('🔴 VAKUM KORUMASI: şema ve kaynaklar GERÇEKTEN okundu, tarayıcı kör değil', () => {
    // 1. Dosya boş/kırpık değil.
    expect(semaHam.length).toBeGreaterThan(50_000);
    // 2. Model tarayıcısı bilinen bir modeli buluyor…
    expect(modelVar('User')).toBe(true);
    // 3. …ve olmayan bir modeli UYDURMUYOR.
    expect(modelVar('AsslaOlmayanTablo')).toBe(false);
    // 4. Yorum ayıklayıcı GERÇEKTEN ayıklıyor. ⚠ Çapa olarak MÜHÜR METNİ
    //    KULLANILMAZ: mühür (b) dalında bilerek kaldırılacak, o gün bu vakum
    //    satırı da düşer ve "araç bozuldu" ile "karar değişti" aynı kırmızıyı
    //    verirdi. Prisma'nın kendi doğuştan yorumu her iki dalda da durur.
    const DAIMI_YORUM = 'This is your Prisma schema file';
    expect(semaHam).toContain(DAIMI_YORUM);
    expect(sema).not.toContain(DAIMI_YORUM);
    // 5. Ama ayıklayıcı HER ŞEYİ silmiyor.
    expect((sema.match(/^model\s+\w+\s*\{/gm) || []).length).toBeGreaterThanOrEqual(100);
    // 6. src/ taraması boş dönmedi — "0 isabet" aracın susmasından olamaz.
    expect(KAYNAK_METNI.length).toBeGreaterThan(200_000);
  });

  it('🔴 İKİ DURUMDAN BİRİ: ya mühür DURUR ya halka TAM kurulur', () => {
    if (!halkaVar) {
      // (a) HALKA YOK → mühür ZORUNLU ve KONUŞMAK ZORUNDA.
      expect(semaHam).toContain(MUHUR_DAMGA);
      return;
    }
    // (b) HALKA VAR → mühür artık yalan söylüyor demektir; güncellenmeli.
    expect(semaHam).not.toContain(MUHUR_DAMGA);
  });

  it('🔴 MÜHÜR ÜÇ KALDIRMA KOŞULUNU DA TAŞIR (halka yokken)', () => {
    if (halkaVar) return; // (b) dalında bu mühür zaten kalkmıştır.
    // Koşulsuz bir "yapılmadı" notu, bir sonraki eli yönlendirmez; kalemi
    // yeniden AÇAR. Üç koşul, halkanın zincir olduğunu hatırlatır.
    expect(semaHam).toContain('KALDIRMA KOŞULU');
    expect(semaHam).toContain('deepestIndex'); // 1 · alan
    expect(semaHam).toContain('GREATEST'); // 2 · monotonik yazım
    expect(semaHam).toMatch(/YALNIZ sunucuda üretilir/); // 3 · geçiş anı
  });

  it('🔴 MÜHÜR CANLI KUSURU ADIYLA SAYAR — "yok" demek yetmez', () => {
    if (halkaVar) return;
    // Halkanın yokluğu boşluk değil, iki yönlü YANLIŞ bir iddia üretiyor.
    // Bu satırlar silinirse kalem zararsız bir "eksik özellik" gibi okunur.
    expect(semaHam).toContain('hasSeenFirstLiquidation');
    expect(semaHam).toContain('hasSeenFirstTriumph');
    expect(semaHam).toContain('PnLCelebrationOverlay.swift');
  });

  it('🔴 YARIM HALKA YASAK: tablo varsa monotonik yazım ve sunucu-üretimi ŞART', () => {
    if (!halkaVar) {
      // Bugünkü gerçek: sunucuda halka izi YOK. Bu satır o gerçeği ÖLÇER
      // (mühür metni yorumlarda kalır, `sema` yorumsuzdur).
      expect(sema).not.toContain('deepestIndex');
      return;
    }
    const govde = modelGovde('UserRingState');
    expect(govde).not.toBeNull();
    // 1 · alan + kullanıcı-başına teklik (satır başına değil — aynı kullanıcı
    //     iki satır taşırsa "en derin halka" iki farklı cevap verir).
    expect(govde!).toMatch(/^\s*deepestIndex\s+Int/m);
    expect(govde!).toMatch(/userId\s+String\s+@unique|@@unique\(\[userId\]\)/);
    // 2 · yazım MONOTONİK: düz atama, ilk kaybedilen turda halkayı geri alır.
    expect(KAYNAK_METNI).toMatch(/GREATEST[\s\S]{0,200}deepestIndex|deepestIndex[\s\S]{0,200}GREATEST/);
    // 3 · geçiş anı YALNIZ sunucuda üretilir (istemci "ilk kez" diyemez).
    expect(KAYNAK_METNI).toContain('crossedNow');
  });
});
