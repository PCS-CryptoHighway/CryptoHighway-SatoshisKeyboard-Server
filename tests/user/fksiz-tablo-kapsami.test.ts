/**
 * FK'SIZ TABLO KAPSAMI — hesap silindiğinde geride kimlik KALMAZ
 * (2026-08-21, envanter [93])
 *
 * ═══ KAPATILAN KUSUR ═════════════════════════════════════════════════════
 * `guest-prune.service.ts`in `FKLESS_USER_TABLES` listesi kendi başlığında
 * şunu yazıyor: *"Yeni FK'sız tablo eklenirse BURAYA da eklenmek zorunda;
 * check-user-cascade bu listeden beslendiği için unutulan tablo denetimde
 * kırmızı görünür."*
 *
 * Ama o denetim de AYNI ELLE YAZILMIŞ LİSTEDEN besleniyor — yani liste
 * eksikse denetim de kör. ŞEMAYA karşı ölçüldü (2026-08-21):
 *   `userId` taşıyan ama `User` FK'sı OLMAYAN model : 23
 *   `FKLESS_USER_TABLES`ta kayıtlı                  : 22
 *   🔴 LİSTEDE OLMAYAN                              : PurchaseIncident
 *
 * `PurchaseIncident` bu oturumda eklenmişti ve FK'sı BİLEREK yoktu ("para
 * alındı, ürün yok" izinin hesap silinse de yaşaması için). Ama kural
 * ihlal edilmişti: satır, hesap silindikten sonra oyuncunun `userId`si ile
 * duruyordu ve Gizlilik Politikası'nın *"kişisel verileriniz kalıcı olarak
 * silinir"* cümlesi o satır için KARŞILIKSIZDI.
 *
 * ⚠ BU NÖBET ELLE LİSTEYE GÜVENMEZ — ŞEMADAN TÜRETİR. Bu oturumun tekrar
 * eden dersi: *manuel bir liste sessizce küçülür ve kimse fark etmez.*
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 * `userId` taşıyan ve `User` FK'sı OLMAYAN her model, İKİSİNDEN BİRİNDE
 * olmak ZORUNDA:
 *   (a) `FKLESS_USER_TABLES` → hesap silinince satır SİLİNİR, ya da
 *   (b) `KIMLIKSIZLESTIRILEN` → satır yaşar ama `userId` NULL'a çekilir.
 * Üçüncü bir yol yok: sessizce kalan kimlik, gizlilik taahhüdünü çürütür.
 */
import fs from 'fs';
import path from 'path';

const SEMA = path.join(process.cwd(), 'prisma/schema.prisma');
const PRUNE = path.join(process.cwd(), 'src/features/user/guest-prune.service.ts');
const SILME = path.join(process.cwd(), 'src/features/user/user.service.ts');

/**
 * Hesap silinince SİLİNMEK yerine KİMLİKSİZLEŞTİRİLEN tablolar.
 * Her giriş GEREKÇELİ olmak zorunda — gerekçesiz muafiyet, kuralın
 * sessizce delinmesidir.
 */
const KIMLIKSIZLESTIRILEN: Record<string, string> = {
  PurchaseIncident:
    'Çözülmemiş borcun izi ("para alındı, ürün yok"); mali eşleştirme ' +
    'transactionId/originalTransactionId ile yapılır, kişisel bağ koparılır.',
};

const sema = fs.readFileSync(SEMA, 'utf-8');
const prune = fs.readFileSync(PRUNE, 'utf-8');
const silme = fs.readFileSync(SILME, 'utf-8');

/** Şemadan: `userId` taşıyan ama `User` FK'sı olmayan modeller. */
function fksizModeller(): string[] {
  const bulunan: string[] = [];
  const re = /model\s+(\w+)\s*\{([\s\S]*?)\n\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(sema)) !== null) {
    const [, ad, govde] = m;
    if (!/^\s*userId\s/m.test(govde)) continue;
    if (/@relation\([^)]*fields:\s*\[userId\]/.test(govde)) continue; // FK var
    bulunan.push(ad);
  }
  return bulunan.sort();
}

describe('FK\'sız userId tabloları — hepsi bir kovada', () => {
  it('🔴 VAKUM KORUMASI: şema okundu ve tarayıcı gerçekten model buluyor', () => {
    expect(sema.length).toBeGreaterThan(10_000);
    const hepsi = fksizModeller();
    // Bugün 23; sayı büyüyebilir ama SIFIR olamaz — sıfır, regex'in kör
    // olduğu anlamına gelir ve aşağıdaki her iddia boşa döner.
    expect(hepsi.length).toBeGreaterThanOrEqual(20);
    // Bilinen bir üye gerçekten yakalanıyor mu:
    expect(hepsi).toContain('AnalyticsEvent');
    // Ve FK'sı OLAN bir model yanlışlıkla girmiyor mu:
    expect(hepsi).not.toContain('Purchase');
  });

  it('🔴 HER FK\'SIZ TABLO YA SİLİNİR YA KİMLİKSİZLEŞTİRİLİR — üçüncü yol yok', () => {
    const sahipsiz = fksizModeller().filter(
      ad => !prune.includes(`'${ad}'`) && !(ad in KIMLIKSIZLESTIRILEN),
    );
    // Sahipsiz tablo = hesap silindikten sonra userId ile KALAN satır.
    expect(sahipsiz).toEqual([]);
  });

  it('🔴 KİMLİKSİZLEŞTİRME GERÇEKTEN KODDA — liste bir niyet beyanı değil', () => {
    for (const ad of Object.keys(KIMLIKSIZLESTIRILEN)) {
      const alan = ad.charAt(0).toLowerCase() + ad.slice(1);
      // `deleteUser` o tabloyu updateMany ile NULL'a çekmeli.
      const desen = new RegExp(`${alan}\\.updateMany\\([\\s\\S]{0,200}userId:\\s*null`);
      expect(silme).toMatch(desen);
    }
  });

  it('KİMLİKSİZLEŞTİRİLEN ALAN ŞEMADA NULLABLE — yoksa NULL yazılamaz', () => {
    for (const ad of Object.keys(KIMLIKSIZLESTIRILEN)) {
      const m = sema.match(new RegExp(`model\\s+${ad}\\s*\\{([\\s\\S]*?)\\n\\}`));
      expect(m).not.toBeNull();
      expect(m![1]).toMatch(/^\s*userId\s+String\?/m);
    }
  });

  it('MUAFİYET GEREKÇESİZ OLAMAZ', () => {
    for (const [ad, gerekce] of Object.entries(KIMLIKSIZLESTIRILEN)) {
      expect(`${ad}:${gerekce.trim().length > 40}`).toBe(`${ad}:true`);
    }
  });

  it('🔴 SİLME İLE KİMLİKSİZLEŞTİRME AYNI TABLODA OLAMAZ (çelişki)', () => {
    for (const ad of Object.keys(KIMLIKSIZLESTIRILEN)) {
      // Hem silinip hem kimliksizleştirilen bir tablo, hangisinin
      // kazandığına sıraya bırakılmış demektir.
      expect(`${ad}:${prune.includes(`'${ad}'`)}`).toBe(`${ad}:false`);
    }
  });
});
