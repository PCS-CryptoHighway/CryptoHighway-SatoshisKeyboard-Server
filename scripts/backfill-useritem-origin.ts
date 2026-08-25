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

type Hedef = { userId: string; itemCode: string; mevcut: string };

/** Pack içeriğinden itemCode listesi — şekli DENETLENİR, cast edilmez. */
function itemKodlari(itemsJson: unknown): string[] {
  if (!Array.isArray(itemsJson)) return [];
  const kodlar: string[] = [];
  for (const kayit of itemsJson) {
    if (kayit && typeof kayit === 'object' && 'itemCode' in kayit) {
      const kod = (kayit as { itemCode: unknown }).itemCode;
      if (typeof kod === 'string' && kod.length > 0) kodlar.push(kod);
    }
  }
  return kodlar;
}

async function main() {
  const yaz = process.env.ALLOW === '1';
  console.log(yaz ? '🔴 YAZMA MODU (ALLOW=1)' : 'ⓘ DRY_RUN — hiçbir şey yazılmaz\n');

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

  // (userId, itemCode) → hangi pack'ten geldiği
  const kanit = new Map<string, { userId: string; itemCode: string; packKey: string }>();
  for (const a of alimlar) {
    const pack = a.packId ? packHarita.get(a.packId) : undefined;
    if (!pack) continue;
    for (const kod of itemKodlari(pack.itemsJson)) {
      kanit.set(`${a.userId}::${kod}`, { userId: a.userId, itemCode: kod, packKey: pack.key });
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
    const satir = await prisma.userItem.findFirst({
      where: { userId: k.userId, itemId },
      select: { origin: true },
    });
    if (!satir) continue; // kopya elde değil (harcanmış/satılmış) — dokunulmaz
    hedefler.push({ userId: k.userId, itemCode: k.itemCode, mevcut: satir.origin });
  }

  // ⚠ HER SATIR TEK TEK BASILIR — yön oyuncunun aleyhine, toplu sayı yetmez.
  console.log(`kanıtlı çift: ${kanit.size} · elde duran satır: ${hedefler.length}\n`);
  for (const h of hedefler) {
    const durum = h.mevcut === 'PURCHASE' ? 'zaten PURCHASE (no-op)' : `${h.mevcut} → PURCHASE`;
    console.log(`  ${h.userId.slice(0, 12)}… ${h.itemCode.padEnd(26)} ${durum}`);
  }

  const degisecek = hedefler.filter(h => h.mevcut !== 'PURCHASE');
  console.log(`\nDEĞİŞECEK: ${degisecek.length} satır`);

  if (!yaz) {
    console.log('\nⓘ Yazmak için: ALLOW=1 npx tsx scripts/backfill-useritem-origin.ts');
    return;
  }

  for (const h of degisecek) {
    const itemId = itemIdHarita.get(h.itemCode)!;
    await prisma.userItem.updateMany({
      where: { userId: h.userId, itemId },
      data: { origin: 'PURCHASE' },
    });
  }
  console.log(`✅ ${degisecek.length} satır PURCHASE olarak işaretlendi.`);
  console.log('\nGERİ ALMA (tek komut, veri kaybı yok):');
  degisecek.forEach(h =>
    console.log(`  UPDATE "UserItem" SET "origin"='EARNED' WHERE "userId"='${h.userId}' AND "itemId"='${itemIdHarita.get(h.itemCode)}';`),
  );
}

main()
  .catch(e => {
    console.error('HATA:', e instanceof Error ? e.message : e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
