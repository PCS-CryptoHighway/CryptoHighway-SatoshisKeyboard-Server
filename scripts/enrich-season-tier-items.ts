/**
 * SEZON ŞERİDİNE ITEM EKLE — desen PARAMETRELİ, karar READER'IN
 *
 * ═══ NEDEN ═══════════════════════════════════════════════════════════════
 * Prod ölçümü (2026-08-25): season_2 ve season_3'ün PREMIUM şeridinde **50
 * kademenin 44'ü ITEMSİZ** — yalnız Gold taşıyor. Ve tek item de
 * `REFINEMENT_BOOST_SCROLL`, yani bir SARF malzemesi.
 *
 * KAZANIM YASASI (The Reader, 2026-08-22): *"biz parayla değil… lfa combo,
 * ödül, zincir, streak, sıralama, quest, highwaypass, vip, etkinlik vb.
 * şekilde oyuncular elde edecekti."* Highway Pass o kanallardan **biridir**
 * ve bugün o kanaldan akan tek şey bir SAYIDIR (Gold).
 *
 * ═══ NEDEN PARAMETRELİ — VE NEDEN DESENİ BEN SEÇMİYORUM ══════════════════
 * "Hangi item hangi kademeye" bir İÇERİK + EKONOMİ kararıdır ve ölçüm bugün
 * onu veremez: premium alıcı sayısı **0-1**, yani dağılım verisi YOK. Bir
 * desen uydurmak, bu deponun en sert kuralını çiğnerdi (*"uydurma sayı yok"*).
 *
 * ⇒ Script üç ÖLÇÜLMÜŞ seçeneği uygular; hangisinin koşacağını Reader söyler.
 * Reçetesi `READER_RUNBOOK.md §4l`de ADIM ADIM yazılı.
 *
 * ═══ NE YAPAR / NE YAPMAZ ════════════════════════════════════════════════
 * · YALNIZ `itemsJson`a dokunur. `deltaGold`a DOKUNMAZ — Gold eğrisi ayrı bir
 *   ekonomi kararıdır ve bu bir içerik tamamlamasıdır.
 * · Sezonun penceresine, durumuna, `active` bayrağına, `xpPerTier`ına DOKUNMAZ.
 * · 🔴 DOKTRİN PARÇALARINA (BUSHIDO_* · TEMPEST_* · TETSU_*) HİÇ DOKUNMAZ.
 *   Kimlik parçası satın alınan bir şerittEN gelemez: `IdentitySet` 5/5
 *   tamamlama töreni ve %92'lik kuşanmamış kohort bunun üstüne kurulu.
 *   Kimlik KAZANILIR (LFA drop · set tamamlama), bir kademeden düşmez.
 * · 🔴 ZATEN DOLU KADEMEYE DOKUNMAZ — mevcut 6 kademe (5·10·20·30·40·50)
 *   olduğu gibi kalır.
 * · 🔴 CLAIM EDİLMİŞ KADEMEYE DOKUNMAZ. Bir oyuncu o kademeyi almışsa ödülü
 *   ÖDENMİŞTİR; sonradan item eklemek "verdiğimizi sandığımız ama vermediğimiz"
 *   bir borç yaratır. Script önce ölçer, atladıklarını YAZAR.
 *
 * ⚠ PROD VERİ İŞİ. Varsayılan SALT-OKURDUR.
 *
 * KULLANIM:
 *   SEASON=season_3 DESEN=seyrek npx tsx scripts/enrich-season-tier-items.ts
 *   SEASON=season_3 DESEN=seyrek ALLOW_WRITE=1 npx tsx scripts/enrich-season-tier-items.ts
 */
import prisma from '../src/core/config/db';

const SEASON = process.env.SEASON ?? '';
const DESEN = (process.env.DESEN ?? '') as 'seyrek' | 'orta' | 'sik';
const YAZ = process.env.ALLOW_WRITE === '1';

/**
 * ÜÇ DESEN — üçü de aynı havuzdan, farklı sıklıkta.
 *
 * Havuz `ITM_*` — **13 jenerik item** (kodlar atlamalı: ITM_001 … ITM_015).
 * Neden bu havuz: doktrin parçaları dışarıda (yukarıya bak), master'lar
 * abonelik grant'ında da dağıtılıyor (çift kanal = enflasyon riski,
 * ölçülmemiş), sarf scroll'lar mevcut 6 kademede zaten var.
 *
 * ⇒ PROD DRY RUN ile ÖLÇÜLDÜ (season_3, 2026-08-25) — tahmin DEĞİL:
 *   seyrek — her 5 kademede bir  → **+4**  kademe (toplam 10/50 dolu)
 *   orta   — her 3 kademede bir  → **+15** kademe (toplam 21/50)
 *   sik    — her 2 kademede bir  → **+20** kademe (toplam 26/50, yarısı)
 *
 * ⚠ HİÇBİRİ 50/50 YAPMAZ. "Her kademede item" ölçülmemiş bir enflasyondur;
 * üç seçenek de yarıyı ancak geçer ve etkisi bir sezon sonra ÖLÇÜLEBİLİR.
 *
 * ⚠ Sayılar sabit değil TÜRETİLİR: dolu ve claim edilmiş kademeler atlandığı
 * için aynı desen farklı sezonda farklı sayı verir. Her koşu kendi DRY RUN'ını
 * basar — bu docstring bir ÖRNEKTİR, bir söz değil.
 */
const ADIM: Record<string, number> = { seyrek: 5, orta: 3, sik: 2 };

async function main() {
  if (!SEASON || !ADIM[DESEN]) {
    console.log('KULLANIM: SEASON=season_3 DESEN=seyrek|orta|sik npx tsx scripts/enrich-season-tier-items.ts');
    process.exit(1);
  }
  console.log(YAZ ? '== YAZMA MODU ==' : '== DRY RUN (yazmaz) ==');

  const s = await prisma.seasonDefinition.findFirst({ where: { code: SEASON } });
  if (!s) { console.log(`🔴 sezon yok: ${SEASON}`); process.exit(1); }
  console.log(`\n${s.code} · ${s.status} · "${s.title}"`);
  if (s.status === 'ENDED') { console.log('🔴 BİTMİŞ sezona dokunulmaz.'); process.exit(1); }
  if (s.status === 'ACTIVE') {
    console.log('⚠ AKTİF SEZON — claim edilmiş kademeler atlanacak (aşağıda yazılı).');
  }

  // Havuz gerçekten var mı: uydurma itemCode yazmak, decode eden istemcide
  // sessiz bir boşluk üretir.
  const havuz = (await prisma.item.findMany({
    where: { itemCode: { startsWith: 'ITM_' } },
    select: { itemCode: true },
    orderBy: { itemCode: 'asc' },
  })).map(i => i.itemCode);
  if (havuz.length === 0) { console.log('🔴 ITM_* havuzu BOŞ — yazılacak item yok.'); process.exit(1); }
  console.log(`✓ havuz doğrulandı: ${havuz.length} item (${havuz[0]} … ${havuz[havuz.length - 1]})`);

  const tiers = await prisma.seasonRewardTier.findMany({
    where: { seasonId: s.id, track: 'PREMIUM' },
    orderBy: { tier: 'asc' },
  });

  // ⚠ Claim kaydı `tierId` DEĞİL (seasonId, tier, track) üçlüsüyle tutulur —
  // ilk yazım `tierId` varsaydı ve Prisma reddetti. Şema tahminle okunmaz.
  const claimli = new Set(
    (await prisma.userSeasonRewardClaim.findMany({
      where: { seasonId: s.id, track: 'PREMIUM' },
      select: { tier: true },
    })).map(c => c.tier),
  );
  if (claimli.size) {
    console.log(`  claim edilmiş kademe (ATLANIR): ${[...claimli].sort((a, b) => a - b).join(', ')}`);
  }

  const adim = ADIM[DESEN];
  const plan: { tier: number; item: string }[] = [];
  let havuzIdx = 0;
  for (const t of tiers) {
    if (t.tier % adim !== 0) continue;
    const mevcut = typeof t.itemsJson === 'string' ? JSON.parse(t.itemsJson) : t.itemsJson;
    if (Array.isArray(mevcut) && mevcut.length > 0) continue;   // dolu — dokunma
    if (claimli.has(t.tier)) continue;                           // ödenmiş — dokunma
    plan.push({ tier: t.tier, item: havuz[havuzIdx++ % havuz.length] });
  }

  console.log(`\n── DESEN "${DESEN}" (her ${adim} kademede bir) · DEĞİŞECEK: ${plan.length} kademe`);
  for (const p of plan) console.log(`   tier ${String(p.tier).padStart(2)} → ${p.item} ×1`);

  if (!YAZ) {
    console.log('\n== ÖN KONTROL (hiçbir şey yazılmadı). Uygulamak için:');
    console.log(`   SEASON=${SEASON} DESEN=${DESEN} ALLOW_WRITE=1 npx tsx scripts/enrich-season-tier-items.ts`);
    process.exit(0);
  }

  for (const p of plan) {
    const t = tiers.find(x => x.tier === p.tier)!;
    await prisma.seasonRewardTier.update({
      where: { id: t.id },
      data: { itemsJson: [{ level: 0, itemCode: p.item, quantity: 1 }] as any },
    });
  }
  console.log(`\n✅ ${plan.length} kademe güncellendi.`);
  process.exit(0);
}

main().catch(e => { console.error(e); process.exit(1); });
