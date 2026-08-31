/**
 * SAKLAMA METNİ ↔ KOD PARİTESİ (2026-08-21, envanter [93])
 *
 * ═══ KALEMİN İDDİASI KISMEN ÇÜRÜDÜ ═══════════════════════════════════════
 * Envanter [93] şunu istiyordu: *"30 gün hesap silme / 10 yıl satın alma /
 * 90 gün anti-cheat / 30 gün error log / 2 yıl destek pencereleri
 * operasyonel olarak uygulanmalı"* ve `remainingWork` *"legal.route.ts'te
 * saklama sürelerine dair isabet SIFIR — metin hiç yazılmamış"* diyordu.
 *
 * ÖLÇÜLDÜ (2026-08-21) ve iki şey çıktı:
 *   ✅ `DATA RETENTION` / `VERİ SAKLAMA` bölümü ZATEN VARDI ve gerçeği
 *      söylüyordu — "metin hiç yazılmamış" iddiası YANLIŞ.
 *   🔴 AMA istenen süreler KODDA YOK. Yazılsalardı UYDURMA olurlardı:
 *        30 gün hesap silme   → gerçek: ANINDA (`deleteUser` tek transaction,
 *                               gecikme yok, soft-delete yok)
 *        10 yıl satın alma    → gerçek: SÜRESİZ (`PurchaseArchive`i silen
 *                               kod 0; ve kayıt zaten kimliksiz)
 *        90 gün anti-cheat    → gerçek: SÜRESİZ (`lfa:flagged_users`
 *                               Redis kümesinde TTL YOK — elle kalkar)
 *        30 gün error log     → gerçek: hesap yaşadığı sürece (zamanlanmış
 *                               temizlik yok; hesapla birlikte silinir)
 *        2 yıl destek         → karşılığı olan bir sistem yok
 *   ✅ Ve KODDA OLAN tek somut pencere metinde ANILMIYORDU:
 *        `memoryCore.job.ts` → `MemoryCoreSnapshot` **90 gün**
 *
 * Yani doğru iş süre uydurmak değil, ÖLÇÜLENİ yazmaktı. Bu nöbet metnin
 * koda karşı doğru KALMASINI çiviler: kod değişirse metin de değişmeli.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 * 1. 🔴 90 gün penceresi metinde YAZILI ve KODDAKİ değerle AYNI.
 * 2. 🔴 Hesap silmenin ANINDA olduğu yazılı — "30 gün" gibi bekleme süresi
 *    metne giremez (kodda yok).
 * 3. 🔴 Anti-cheat işaretinin SÜRESİZ olduğu yazılı; kod TTL kazanırsa bu
 *    nöbet kırılır ve metin güncellenir.
 * 4. Satın alma kaydının KİMLİKSİZ olduğu yazılı (`PurchaseArchive`ta
 *    `userId` yok — şemadan doğrulanır).
 * 5. EN ve TR aynı gerçekleri söyler (lock-step).
 */
import fs from 'fs';
import path from 'path';

const LEGAL = path.join(process.cwd(), 'src/features/app/legal.route.ts');
const SEMA = path.join(process.cwd(), 'prisma/schema.prisma');
const SNAPSHOT_JOB = path.join(process.cwd(), 'src/jobs/memoryCore.job.ts');
const SILME = path.join(process.cwd(), 'src/features/user/user.service.ts');
const LFA_REDIS = path.join(process.cwd(), 'src/features/lfa/lfa.redis.ts');

const legal = fs.readFileSync(LEGAL, 'utf-8');
const sema = fs.readFileSync(SEMA, 'utf-8');
const job = fs.readFileSync(SNAPSHOT_JOB, 'utf-8');
const silme = fs.readFileSync(SILME, 'utf-8');
const lfaRedis = fs.readFileSync(LFA_REDIS, 'utf-8');

/** Politika bölümünün gövdesi (başlıktan bir sonraki `},`ya kadar). */
function bolum(baslik: string): string {
  const i = legal.indexOf(`title: '${baslik}'`);
  if (i < 0) return '';
  return legal.slice(i, legal.indexOf('\n  },', i));
}

const EN = bolum('DATA RETENTION');
const TR = bolum('VERİ SAKLAMA');

describe('Saklama metni — kodun söylediğini söyler', () => {
  it('🔴 VAKUM KORUMASI: iki bölüm de gerçekten bulundu', () => {
    expect(EN.length).toBeGreaterThan(400);
    expect(TR.length).toBeGreaterThan(400);
    expect(EN).toMatch(/retain/i);
    expect(TR).toMatch(/saklar/i);
  });

  it('🔴 90 GÜN PENCERESİ metinde ve KODDA AYNI', () => {
    // Koddaki gerçek: memoryCore.job.ts snapshot temizliği.
    const m = job.match(/setDate\(\s*\w+\.getDate\(\)\s*-\s*(\d+)\s*\)/);
    expect(m).not.toBeNull();
    const gun = m![1];
    expect(gun).toBe('90'); // bugünkü değer — değişirse metin de değişmeli
    expect(EN).toContain(`${gun} days`);
    expect(TR).toContain(`${gun} gün`);
  });

  it('🔴 HESAP SİLME ANINDA — metne bekleme süresi giremez', () => {
    // Kod: deleteUser tek transaction, soft-delete/gecikme yok.
    expect(silme).toMatch(/tx\.user\.delete\(\{ where: \{ id \} \}\)/);
    expect(silme).not.toMatch(/deletedAt|scheduledDeletion|pendingDeletion/);
    expect(EN).toMatch(/immediately/i);
    expect(TR).toMatch(/ANINDA|anında/);
    // "30 gün bekleme" gibi bir vaat metne giremez:
    expect(EN).not.toMatch(/\b30[- ]day (waiting|grace)/i);
    expect(TR).not.toMatch(/30 gün(lük)? (bekleme|süre)/i);
  });

  /**
   * 🪞 BU NÖBET DOĞRU SUÇLADI, AMA YANLIŞ SEBEPLE (2026-08-31) — ve iki
   * ayrı düzeltme doğurdu.
   *
   * AC-1 ile işaretin YANINA bir "sebep" anahtarı eklendi (`PACE`/`CADENCE`,
   * 7 gün TTL). Nöbet `sAdd`in ±200/+300 karakterlik penceresinde TTL arıyordu
   * ve **komşu anahtarın** TTL'ini yakaladı ⇒ kırmızı.
   *
   * · **Ölçüsü YANLIŞTI:** işaretin KENDİ yazımı hâlâ TTL'siz (`sAdd`, SET,
   *   süresiz) — iddia doğruydu, penceresi genişti. Artık `sAdd` çağrısının
   *   KENDİSİ ölçülüyor, komşusu değil ([[feedback_satir_referansi_curur]]).
   *
   * · **AMA HAKLIYDI:** saklanan YENİ bir veri doğmuştu ve saklama metni onu
   *   ANLATMIYORDU. Bu, nöbetin var oluş sebebinin ta kendisi — metin kodun
   *   söylediğini söylemeli. Metin düzeltildi (EN+TR) ve bu nöbet artık onu
   *   da çiviliyor.
   *
   * ⇒ Nöbet gevşetilmedi: bir iddiası daraltıldı, bir iddiası EKLENDİ.
   */
  it('🔴 ANTI-CHEAT İŞARETİ SÜRESİZ — kod TTL kazanırsa bu kırılır', () => {
    // `lfa:flagged_users` bir Redis SET'i ve TTL verilmiyor.
    expect(lfaRedis).toMatch(/sAdd\("lfa:flagged_users"/);
    // Çapa: ÇAĞRININ KENDİSİ. Aynı satırda `EX`/`setEx`/`expire` olamaz —
    // komşu satırlardaki başka anahtarların TTL'i bu iddiayı ilgilendirmez.
    for (const m of lfaRedis.matchAll(/^.*sAdd\("lfa:flagged_users".*$/gm)) {
      expect(m[0]).not.toMatch(/expire|EXPIRE|setEx|EX:|TTL/);
    }
    expect(EN).toMatch(/not time-limited/i);
    expect(TR).toMatch(/süreli DEĞİL|süresiz/i);
  });

  /**
   * 🔴 YENİ İDDİA — yukarıdaki kırmızının GERÇEK dersi.
   *
   * Saklanan her yeni veri metinde ANLATILMALIDIR. AC-1 bir "sebep" anahtarı
   * yarattı (kullanıcıya bağlı, süreli) ve metin bir tur boyunca ondan hiç
   * söz etmedi. Bir gizlilik metni, kodun sakladığı şeyi saymıyorsa yalnız
   * eksik değil YANLIŞTIR.
   */
  it('🔴 FLAG SEBEBİ METİNDE ANLATILIYOR — saklanan veri sessiz kalamaz', () => {
    // Kod gerçekten süreli bir sebep saklıyor mu (vakum koruması):
    expect(lfaRedis).toMatch(/FLAG_SEBEP_KEY\(userId\)/);
    expect(lfaRedis).toMatch(/EX: FLAG_SEBEP_TTL_SN/);
    // ⇒ öyleyse metin bunu SÖYLEMELİ, ve SÜRESİNİ söylemeli.
    expect(EN).toMatch(/which rule raised it/i);
    expect(EN).toMatch(/7 days/i);
    expect(TR).toMatch(/hangi kuralın koyduğu/i);
    expect(TR).toMatch(/7 gün/i);
    // Ve "işaret kalkınca silinir" sözü kodda karşılığı olan bir vaattir.
    expect(EN).toMatch(/cleared the moment the flag is lifted/i);
    expect(TR).toMatch(/işaret kalktığı anda silinir/i);
  });

  it('SATIN ALMA ARŞİVİ KİMLİKSİZ — şemadan doğrulanır', () => {
    const m = sema.match(/model\s+PurchaseArchive\s*\{([\s\S]*?)\n\}/);
    expect(m).not.toBeNull();
    expect(m![1]).not.toMatch(/^\s*userId\s/m); // kimlik YOK
    expect(EN).toMatch(/without your account identifier/i);
    expect(TR).toMatch(/hesap kimliğiniz OLMADAN|kimliğiniz olmadan/i);
  });

  it('ÇÖZÜLMEMİŞ BORÇ İSTİSNASI yazılı — kimlik çıkar, işlem referansı kalır', () => {
    expect(EN).toMatch(/charged but the item was not delivered/i);
    expect(TR).toMatch(/ücret alındığı hâlde ürün teslim edilmediyse/i);
    // Ve kod gerçekten kimliksizleştiriyor:
    expect(silme).toMatch(/purchaseIncident\.updateMany\([\s\S]{0,200}userId:\s*null/);
  });

  it('EN ve TR AYNI MADDE SAYISINI taşır (lock-step)', () => {
    const say = (t: string) => (t.match(/\n•/g) ?? []).length;
    expect(say(EN)).toBe(say(TR));
    expect(say(EN)).toBeGreaterThanOrEqual(6);
  });
});
