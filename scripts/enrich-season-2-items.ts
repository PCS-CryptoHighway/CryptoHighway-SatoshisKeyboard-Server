/**
 * SEZON 2'YE ITEM EKLE — "satılabilir sezonun premium şeridi saf Gold" kusuru
 *
 * ═══ NEDEN ═══════════════════════════════════════════════════════════════
 * Ölçüldü (prod, 2026-08-23): **Sezon 2'nin 100 kademesinin 100'ünde
 * `itemsJson = []`.** Sezon 1'de 9 kademede item vardı. Yani:
 *
 *   · satılAMAyan sezonun (S1) vitrini VARDI
 *   · satılABİLİR pack'i açık olan sezonun (S2) premium şeridi SAF GOLD
 *
 * Kazanım yasası bunu doğrudan ihlal ediyor (The Reader, 2026-08-22):
 * *içerik kazanımla gelir* — ve **Gold bir içerik değil, bir SAYAÇTIR.**
 *
 * ═══ NE YAPAR / NE YAPMAZ ════════════════════════════════════════════════
 * · YALNIZ `itemsJson` ve `label` alanlarına dokunur.
 * · `deltaGold`a DOKUNMAZ — Gold eğrisi bir ekonomi kararıdır ve bu script
 *   bir içerik tamamlamasıdır, bir denge değişikliği değil.
 * · Sezon 2'nin penceresine, durumuna, `active` bayrağına DOKUNMAZ.
 * · Item deseni Sezon 1'den BİREBİR alınır (9 kademe) — uydurma YOK.
 *
 * 🔴 CLAIM EDİLMİŞ KADEMEYE DOKUNMAZ. Bir oyuncu bir kademeyi zaten claim
 * ettiyse, o kademenin ödülü ÖDENMİŞTİR; sonradan item eklemek "verdiğimizi
 * sandığımız ama vermediğimiz" bir borç yaratır. Script önce ölçer, claim
 * edilmiş kademeleri ATLAR ve hangilerini atladığını YAZAR.
 *
 * ⚠ Bu bir PROD VERİ işidir. Varsayılan SALT-OKURDUR ve neyin değişeceğini
 * tek tek basar.
 *
 * KULLANIM:
 *   npx tsx scripts/enrich-season-2-items.ts              # DRY RUN
 *   ALLOW_WRITE=1 npx tsx scripts/enrich-season-2-items.ts
 */

import prisma from '../src/core/config/db';

const SEASON_CODE = 'season_2';

type Odul = { level: number; itemCode: string; quantity: number };

/** Sezon 1'den BİREBİR (prod ölçümü 2026-08-23). */
function items(tier: number, track: 'FREE' | 'PREMIUM'): Odul[] {
  const boost = (q: number): Odul => ({ level: 0, itemCode: 'REFINEMENT_BOOST_SCROLL', quantity: q });
  const copy = (q: number): Odul => ({ level: 0, itemCode: 'REFINEMENT_COPY_SCROLL', quantity: q });
  if (track === 'FREE') {
    if (tier === 10) return [boost(1)];
    if (tier === 30) return [copy(1)];
    if (tier === 50) return [boost(2)];
    return [];
  }
  if (tier === 5) return [boost(2)];
  if (tier === 10) return [copy(2)];
  if (tier === 20) return [boost(3)];
  if (tier === 30) return [copy(3)];
  if (tier === 40) return [boost(3), copy(3)];
  if (tier === 50) return [{ level: 0, itemCode: 'ITM_001', quantity: 1 }, boost(3)];
  return [];
}

function etiket(track: string, gold: number, ods: Odul[]): string {
  const bas = `${track === 'PREMIUM' ? 'Premium' : 'Free'} · +${gold} Gold`;
  if (ods.length === 0) return bas;
  return `${bas} · ${ods.map(o => `${o.quantity}× ${o.itemCode}`).join(' + ')}`;
}

async function main() {
  const write = process.env.ALLOW_WRITE === '1';
  console.log(write ? '== YAZIM MODU ==' : '== DRY RUN (yazmaz) ==');

  const s = await prisma.seasonDefinition.findUnique({ where: { code: SEASON_CODE } });
  if (!s) {
    console.error(`DURDU: ${SEASON_CODE} bulunamadı.`);
    process.exit(1);
  }
  console.log(`\n${s.code} · ${s.status}${s.active ? ' ACTIVE' : ''} · "${s.title}"`);
  console.log(`  ${s.startsAt.toISOString()} → ${s.endsAt.toISOString()}`);

  // 🔴 VAKUM 1: item kodları katalogda gerçekten var mı?
  const gereken = new Set<string>();
  for (let t = 1; t <= s.maxTier; t++) {
    for (const tr of ['FREE', 'PREMIUM'] as const) for (const o of items(t, tr)) gereken.add(o.itemCode);
  }
  const katalog = await prisma.item.findMany({
    where: { itemCode: { in: [...gereken] } },
    select: { itemCode: true },
  });
  const eksik = [...gereken].filter(k => !katalog.some(c => c.itemCode === k));
  if (eksik.length > 0) {
    console.error(`DURDU: katalogda OLMAYAN item kodu: ${eksik.join(', ')}`);
    process.exit(1);
  }
  console.log(`✓ item kodları doğrulandı: ${[...gereken].join(' · ')}`);

  // 🔴 CLAIM EDİLMİŞ KADEMELER — ödenmiş ödüle sonradan içerik eklenmez.
  // ⚠ Model adı `UserSeasonRewardClaim` — `seasonClaim` DEĞİL. İlk yazımda
  // yanlış addı ve `tsc` bunu GÖRMEDİ: `tsconfig.json` `include: ["src"]`
  // diyor, yani `scripts/` tip denetiminden HİÇ geçmiyor. Hata ancak prod'da
  // çalışma anında çıktı (`Cannot read properties of undefined`).
  const claimler = await prisma.userSeasonRewardClaim.findMany({
    where: { seasonId: s.id },
    select: { tier: true, track: true },
  });
  const claimli = new Set(claimler.map(c => `${c.tier}:${c.track}`));
  console.log(`\n  claim edilmiş kademe: ${claimli.size}` +
    (claimli.size ? ` → ${[...claimli].slice(0, 10).join(' · ')}` : ' (yok)'));

  const hedefler = await prisma.seasonRewardTier.findMany({
    where: { seasonId: s.id },
    orderBy: [{ track: 'asc' }, { tier: 'asc' }],
  });

  // 🔴 VAKUM 2: kademe kümesi boşsa "değişecek bir şey yok" iyi haber DEĞİL.
  if (hedefler.length === 0) {
    console.error('DURDU: sezonun HİÇ kademesi yok — tarama yola çıkmamış.');
    process.exit(1);
  }

  const plan: string[] = [];
  const atlanan: string[] = [];
  for (const h of hedefler) {
    const ods = items(h.tier, h.track as 'FREE' | 'PREMIUM');
    if (ods.length === 0) continue;
    const mevcut = (h.itemsJson as unknown as Odul[]) ?? [];
    if (mevcut.length > 0) continue;                  // zaten dolu — idempotent
    if (claimli.has(`${h.tier}:${h.track}`)) {
      atlanan.push(`${h.track} t${h.tier} (CLAIM EDİLMİŞ)`);
      continue;
    }
    plan.push(`${h.track.padEnd(7)} t${String(h.tier).padStart(2)} → ${ods.map(o => `${o.quantity}× ${o.itemCode}`).join(' + ')}`);
  }

  console.log(`\n── DEĞİŞECEK: ${plan.length} kademe`);
  for (const p of plan) console.log(`   ${p}`);
  if (atlanan.length) {
    console.log(`\n── ATLANDI (ödenmiş ödüle içerik eklenmez): ${atlanan.length}`);
    for (const a of atlanan) console.log(`   ⓘ ${a}`);
  }

  if (!write) {
    console.log('\n== ÖN KONTROL (hiçbir şey yazılmadı). Uygulamak için:');
    console.log('   ALLOW_WRITE=1 npx tsx scripts/enrich-season-2-items.ts\n');
    return;
  }

  let n = 0;
  for (const h of hedefler) {
    const ods = items(h.tier, h.track as 'FREE' | 'PREMIUM');
    if (ods.length === 0) continue;
    if (((h.itemsJson as unknown as Odul[]) ?? []).length > 0) continue;
    if (claimli.has(`${h.tier}:${h.track}`)) continue;
    await prisma.seasonRewardTier.update({
      where: { id: h.id },
      data: { itemsJson: ods, label: etiket(h.track, h.deltaGold, ods) },
    });
    n++;
  }
  console.log(`\n✓ ${n} kademeye item eklendi · ${atlanan.length} kademe atlandı (claim edilmiş).`);
  console.log('  `deltaGold` HİÇ değişmedi — bu bir içerik tamamlaması, denge değişikliği değil.');
}

main()
  .catch(e => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
