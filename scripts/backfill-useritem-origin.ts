/**
 * GERİYE DÖNÜK KÖKEN YAZIMI — nakit→Gold rayının GEÇMİŞ yarısı (GEREK-1353)
 *
 * ═══ NEDEN BU SCRIPT VAR ══════════════════════════════════════════════════
 * `UserItem.origin` alanı 2026-08-25'te indi ve rayı BUGÜNDEN İLERİYE kapattı.
 * Ama prod ölçümü deliğin öbür yarısını gösterdi:
 *
 *     768 UserItem satırının 768'i `EARNED`  ← kolonun varsayılanı
 *     13 COMPLETED satın almanın 2'si ITEM VERDİ (starter_099 · starter_499)
 *     ⇒ NAKİTLE gelen kopyalar bugün "kazanılmış" görünüyor ve İLAN EDİLEBİLİR
 *
 * Yani kural yazıldı ama geçmişte açık bir kapı bıraktı. Bu script onu kapatır.
 *
 * ═══ NEDEN MIGRATION DEĞİL, SCRIPT ════════════════════════════════════════
 * Bu bir şema değişikliği değil, bir HAK KISITLAMASIDIR: iki oyuncunun bugün
 * ilan edebildiği bir kopya, bu koştuktan sonra ilan edilemez. Migration
 * sessizce ve otomatik koşar; hak kısıtlaması **görünür ve onaylı** koşmalı.
 * ⇒ DRY_RUN varsayılan; yazmak için açık `ALLOW=1`.
 *
 * ═══ KANIT ZİNCİRİ — "bilinmeyen köken" gerekçesi BURADA GEÇERSİZ ═════════
 * Migration'ın yazılı kararı şuydu: *"bilinmeyen köken oyuncunun LEHİNE
 * yorumlanır; bir hakkı kısıtlamak KANIT ister."* Bu script tam olarak o
 * kanıtı taşıyor ve yalnız onun kadarını yazıyor:
 *
 *     Purchase(status=COMPLETED, type=PACK) → packId
 *       → PackDefinition.itemsJson → itemCode listesi
 *         ⇒ (userId, itemCode) çifti NAKİTLE gelmiştir
 *
 * Kanıtı olmayan tek satıra dokunulmaz. TOPUP satın almaları (9 adet) item
 * vermez — kapsam dışıdır ve öyle bırakılır.
 *
 * ⚠ YAZILI SINIR — bu script bir hakkı FAZLADAN kısıtlayabilir: `UserItem`
 * kullanıcı+item için TEK satırdır. Bir oyuncu aynı item'ı hem satın alıp hem
 * kazandıysa, satır PURCHASE olur ve DÜRÜST KAZANILMIŞ kopya da ilan edilemez
 * hâle gelir. Bu, alanın kendi yapısal sınırı (migration'da da yazılı) ve bu
 * script onu üretmez, MİRAS ALIR. Yön oyuncunun aleyhine olduğu için çıktı
 * her satırı tek tek basar — toplu bir sayı "N satır güncellendi" demez.
 *
 * ⚠ GERİ ALMA tek komut ve çıktıda basılır: etkilenen (userId,itemCode)
 * çiftleri `EARNED`a döndürülür. Hiçbir veri silinmez, hiçbir miktar değişmez.
 *
 * KULLANIM
 *   npx tsx scripts/backfill-useritem-origin.ts          # DRY_RUN (varsayılan)
 *   ALLOW=1 npx tsx scripts/backfill-useritem-origin.ts  # yazar
 */
import prisma from '../src/core/config/db';

type Hedef = { id: string; userId: string; itemCode: string; level: number; mevcut: string };

/**
 * Pack içeriğinden (itemCode, level) çiftleri — şekli DENETLENİR, cast edilmez.
 *
 * ⚠ `level` DE OKUNUR ve varsayılanı 0'dır: paketin verdiği kopya `itemsJson`da
 * açıkça `"level": 0` taşıyor. Kanıt yalnız O SEVİYEYE aittir — oyuncunun aynı
 * item'ı forge'da yükselttiği satırlar (level>0) nakitle GELMEMİŞTİR.
 */
function itemGirdileri(itemsJson: unknown): Array<{ itemCode: string; level: number }> {
  if (!Array.isArray(itemsJson)) return [];
  const out: Array<{ itemCode: string; level: number }> = [];
  for (const kayit of itemsJson) {
    if (!kayit || typeof kayit !== 'object' || !('itemCode' in kayit)) continue;
    const kod = (kayit as { itemCode: unknown }).itemCode;
    if (typeof kod !== 'string' || kod.length === 0) continue;
    const ham = (kayit as { level?: unknown }).level;
    out.push({ itemCode: kod, level: typeof ham === 'number' ? ham : 0 });
  }
  return out;
}

/**
 * İADE MODU — kanıtı OLMAYAN `PURCHASE` satırlarını `EARNED`a döndürür.
 *
 * Neden bu mod var: bu script bir HAK KISITLAMASI uyguluyor ve 2026-08-26'da
 * kısıtlama **kanıtın ötesine taştı** (level filtresi yoktu ⇒ oyuncunun forge
 * emeğiyle yükselttiği üç kopya da damgalandı). Kısıtlamayı uygulayan aracın,
 * onu **geri alan** yolu da taşıması gerekir — aksi hâlde düzeltme elle SQL'e
 * kalır ve elle SQL'in kaydı olmaz.
 *
 * Ölçüt tek: bir `PURCHASE` satırının (userId, itemCode, level) üçlüsü kanıt
 * kümesinde YOKSA, o satır kanıtsız damgalanmıştır ve iade edilir.
 */
async function iade(kanitAnahtarlari: Set<string>, yaz: boolean): Promise<number> {
  const satirlar = await prisma.userItem.findMany({
    where: { origin: 'PURCHASE' },
    select: { id: true, userId: true, level: true, item: { select: { itemCode: true } } },
  });
  const kanitsiz = satirlar.filter(
    s => !kanitAnahtarlari.has(`${s.userId}::${s.item?.itemCode ?? '?'}::${s.level}`),
  );

  console.log(`\n═══ İADE TARAMASI — ${satirlar.length} PURCHASE satırı ═══`);
  if (kanitsiz.length === 0) {
    console.log('✅ Kanıtsız damga YOK — her PURCHASE satırının bir satın alma karşılığı var.');
    return 0;
  }
  for (const s of kanitsiz) {
    console.log(
      `  🔴 ${s.userId.slice(0, 12)}… ${(s.item?.itemCode ?? '?').padEnd(26)} lvl=${String(s.level).padEnd(6)} ` +
        'KANITSIZ — bu seviye hiçbir pakette yok',
    );
  }
  if (!yaz) {
    console.log(`\nⓘ İade için: IADE=1 ALLOW=1 npx tsx scripts/backfill-useritem-origin.ts`);
    return 0;
  }
  const r = await prisma.userItem.updateMany({
    where: { id: { in: kanitsiz.map(s => s.id) } },
    data: { origin: 'EARNED' },
  });
  console.log(`\n✅ İADE: ${r.count} satır EARNED'a döndü (hedeflenen ${kanitsiz.length}).`);
  return r.count;
}

async function main() {
  const yaz = process.env.ALLOW === '1';
  const iadeModu = process.env.IADE === '1';
  console.log(yaz ? '🔴 YAZMA MODU (ALLOW=1)' : 'ⓘ DRY_RUN — hiçbir şey yazılmaz\n');
  if (iadeModu) console.log('↩ İADE MODU — kanıtsız PURCHASE damgaları geri alınır\n');

  const alimlar = await prisma.purchase.findMany({
    where: { status: 'COMPLETED', type: 'PACK' },
    select: { userId: true, packId: true },
  });

  const packIdler = [...new Set(alimlar.map(a => a.packId).filter((x): x is string => !!x))];
  const packler = await prisma.packDefinition.findMany({
    where: { id: { in: packIdler } },
    select: { id: true, key: true, itemsJson: true },
  });
  const packHarita = new Map(packler.map(p => [p.id, p]));

  // (userId, itemCode, LEVEL) → hangi pack'ten geldiği.
  // ⚠ Anahtara `level` DAHİL: şemanın unique'i de (userId, itemId, level).
  // Anahtarı daha geniş tutmak, kanıtı olmayan seviyelere taşan bir kısıtlama
  // üretiyordu (2026-08-26 prod ölçümü — üç satır fazladan damgalandı).
  const kanit = new Map<
    string,
    { userId: string; itemCode: string; level: number; packKey: string }
  >();
  for (const a of alimlar) {
    const pack = a.packId ? packHarita.get(a.packId) : undefined;
    if (!pack) continue;
    for (const g of itemGirdileri(pack.itemsJson)) {
      kanit.set(`${a.userId}::${g.itemCode}::${g.level}`, {
        userId: a.userId,
        itemCode: g.itemCode,
        level: g.level,
        packKey: pack.key,
      });
    }
  }

  // 🔴 VAKUM KORUMASI: kanıt kümesi boşsa bu bir BAŞARI DEĞİL, bir arıza
  // işaretidir — "onarılacak bir şey yok" ile "sorgu yanlış alanı okudu"
  // aynı şekle sahiptir (`feedback_vakum_basari`).
  if (kanit.size === 0) {
    console.log('⚠ KANIT KÜMESİ BOŞ. İki ihtimal var ve ayrılmadan hüküm verilmez:');
    console.log(`  · gerçekten item veren PACK satın alması yok (alım=${alimlar.length}, pack=${packler.length})`);
    console.log('  · ya da itemsJson şekli beklenenden farklı — o zaman bu script SESSİZCE hiçbir şey yapmaz');
    packler.forEach(p => console.log(`    pack ${p.key}: itemsJson=${JSON.stringify(p.itemsJson).slice(0, 120)}`));
    return;
  }

  // İade modu kanıt kümesi kurulur kurulmaz koşar ve BİTER — ileri yazım yapmaz.
  // (Aynı koşuda hem kısıtlayıp hem iade etmek, iki hükmü tek çıktıya karıştırır.)
  if (iadeModu) {
    await iade(new Set(kanit.keys()), yaz);
    return;
  }

  const kodlar = [...new Set([...kanit.values()].map(k => k.itemCode))];
  const itemler = await prisma.item.findMany({
    where: { itemCode: { in: kodlar } },
    select: { id: true, itemCode: true },
  });
  const itemIdHarita = new Map(itemler.map(i => [i.itemCode, i.id]));

  const hedefler: Hedef[] = [];
  for (const k of kanit.values()) {
    const itemId = itemIdHarita.get(k.itemCode);
    if (!itemId) {
      console.log(`  ⚠ ATLANDI ${k.itemCode} — Item tablosunda YOK (pack ${k.packKey})`);
      continue;
    }
    // 🔴 `level: PAKET_SEVIYESI` — VE BU FİLTRE BİR KUSURDAN DOĞDU (2026-08-26).
    //
    // İlk yazım `findFirst({ userId, itemId })` + `updateMany({ userId, itemId })`
    // yapıyordu ve dosyanın kendi başlığı "UserItem kullanıcı+item için TEK
    // satırdır" diye yazılı bir sınır taşıyordu. **O SINIR YANLIŞTI.** Şemanın
    // gerçek anahtarı `@@unique([userId, itemId, level])` — yani aynı item'ın
    // HER SEVİYESİ ayrı satır.
    //
    // Prod'da bedeli ölçüldü: script "4 satır" dedi, **7 satır** değişti. Bir
    // oyuncunun `ITM_001`'i dört seviyede duruyordu (0 · 10 · 1010 · 11010) ve
    // `updateMany` DÖRDÜNÜ birden damgaladı. level>0 olan üçü oyuncunun
    // **forge emeğiyle** yükselttiği kopyalardı — nakitle GELMEMİŞLERDİ.
    // Yani hak kısıtlaması, kanıtı olmayan üç satıra taştı.
    //
    // Paketin verdiği kopya `itemsJson`da açıkça `"level": 0` taşıyor; kanıt
    // yalnız o seviyeye ait. ⇒ Filtre artık seviyeye kadar dar.
    const satirlar = await prisma.userItem.findMany({
      where: { userId: k.userId, itemId, level: k.level },
      select: { id: true, origin: true, level: true },
    });
    if (satirlar.length === 0) continue; // kopya elde değil (harcanmış/satılmış)
    for (const s of satirlar) {
      hedefler.push({
        id: s.id,
        userId: k.userId,
        itemCode: k.itemCode,
        level: s.level,
        mevcut: s.origin,
      });
    }
  }

  // ⚠ HER SATIR TEK TEK BASILIR — yön oyuncunun aleyhine, toplu sayı yetmez.
  console.log(`kanıtlı çift: ${kanit.size} · elde duran satır: ${hedefler.length}\n`);
  for (const h of hedefler) {
    const durum = h.mevcut === 'PURCHASE' ? 'zaten PURCHASE (no-op)' : `${h.mevcut} → PURCHASE`;
    console.log(`  ${h.userId.slice(0, 12)}… ${h.itemCode.padEnd(26)} lvl=${String(h.level).padEnd(6)} ${durum}`);
  }

  const degisecek = hedefler.filter(h => h.mevcut !== 'PURCHASE');
  console.log(`\nDEĞİŞECEK: ${degisecek.length} satır`);

  if (!yaz) {
    console.log('\nⓘ Yazmak için: ALLOW=1 npx tsx scripts/backfill-useritem-origin.ts');
    return;
  }

  // 🔴 `id` İLE YAZILIR ve `count` RAPORLANIR. İlk yazım (userId,itemId) ile
  // yazıp "N satır" diye NİYETİ basıyordu; gerçekte kaç satırın değiştiğini
  // hiç sormuyordu. Niyet ile sonuç ayrışınca kimse görmedi
  // ([[feedback_vakum_basari]]: aracın başarısı başarısızlığıyla aynı şekle sahipti).
  let toplam = 0;
  for (const h of degisecek) {
    const r = await prisma.userItem.updateMany({
      where: { id: h.id },
      data: { origin: 'PURCHASE' },
    });
    toplam += r.count;
  }
  console.log(`✅ ${toplam} satır PURCHASE olarak işaretlendi (hedeflenen ${degisecek.length}).`);
  if (toplam !== degisecek.length) {
    // Bu satır bir daha sessiz kalmasın diye var.
    console.log('🔴 NİYET ≠ SONUÇ — hedeflenen ile yazılan AYRIŞTI. Dağılımı oku.');
  }
  console.log('\nGERİ ALMA (satır satır, veri kaybı yok):');
  degisecek.forEach(h =>
    console.log(`  UPDATE "UserItem" SET "origin"='EARNED' WHERE "id"='${h.id}';`),
  );
}

main()
  .catch(e => {
    console.error('HATA:', e instanceof Error ? e.message : e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
