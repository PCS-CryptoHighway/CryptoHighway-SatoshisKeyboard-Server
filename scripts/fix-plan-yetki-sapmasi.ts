/**
 * PLAN YETKİ SAPMASI ONARIMI — "VIP Lifetime" prod'da SUPER_ADMIN atıyor.
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════════
 * `src/seed/start.ts` VIP Lifetime'ı `role-user` + `tierLevel: 99` ile tanımlar
 * ve hemen üstündeki yorum riski yazar: *"subscription planı ASLA SUPER_ADMIN
 * atamamalı — satın alma/grant ile yetki yükseltme riski."*
 *
 * 🔴 Ama karar VERİYE hiç ulaşmamıştı. Prod ölçümü (2026-08-22, salt-okur):
 *     "VIP Lifetime" → rol **SUPER_ADMIN** · tierLevel **2**
 * Sebep: seed'in onarım dalı mevcut satırda YALNIZ `storeProductId` yaması
 * yapıp `continue` ediyordu. VIP Lifetime'ın SKU'su null olduğu için o yama da
 * hiç çalışmıyordu — satır sonsuza kadar sapmış kalıyordu. (Seed artık rol/tier
 * sapmasını da onarıyor; bu script seed'i prod'da koşturmadan aynı işi HEDEFLİ
 * ve görünür biçimde yapar.)
 *
 * ⚠ BUGÜN KİMSE ETKİLENMİYOR: o planı taşıyan abonelik 0, SUPER_ADMIN rolü
 * taşıyan kullanıcı 0. Ama Reader §11'de *"VIP Lifetime KAZANILIR"* dedi —
 * o kapı açıldığı an ödülü kazanan oyuncuya **admin yetkisi** geçerdi.
 *
 * ═══ KULLANIM ════════════════════════════════════════════════════════════════
 *   npx tsx scripts/fix-plan-yetki-sapmasi.ts            # SALT-OKUR (varsayılan)
 *   ALLOW_WRITE=1 npx tsx scripts/fix-plan-yetki-sapmasi.ts
 *
 * ⚠ Varsayılan salt-okurdur. Yazmadan ÖNCE neyin neye döneceğini basar ve
 * o planı taşıyan abonelik sayısını sayar — sayı 0 değilse YAZMAYI REDDEDER
 * (kullanıcı hakkını sessizce değiştirmek ayrı bir karardır).
 */
import prisma from '../src/core/config/db';

const YAZ = process.env.ALLOW_WRITE === '1';
const YETKILI = /ADMIN|SUPER/i;
const HEDEF_ROL = 'USER';

async function main() {
  const planlar = await prisma.subscriptionPlan.findMany({
    include: { roleToAssign: { select: { id: true, name: true } } },
  });

  // 🔴 VAKUM: tablo boşsa "sapma yok" iyi haber DEĞİLDİR.
  if (planlar.length === 0) {
    console.log('🔴 VAKUM: SubscriptionPlan tablosu BOŞ — bağlantı ya da veri şüpheli.');
    process.exitCode = 1;
    return;
  }

  const sapan = planlar.filter(p => YETKILI.test(p.roleToAssign?.name ?? ''));
  console.log(`\n═══ ${planlar.length} plan tarandı · yetkili rol atayan: ${sapan.length}\n`);

  if (sapan.length === 0) {
    console.log('✅ SAPMA YOK — hiçbir abonelik planı yetkili rol atamıyor.');
    return;
  }

  const hedef = await prisma.role.findFirst({ where: { name: HEDEF_ROL } });
  if (!hedef) {
    console.log(`🔴 ÖLÇÜLEMEDİ: "${HEDEF_ROL}" rolü bulunamadı — onarım hedefi yok.`);
    process.exitCode = 1;
    return;
  }

  let engel = false;
  for (const p of sapan) {
    const tasiyan = await prisma.userSubscription.count({ where: { subscriptionPlanId: p.id } });
    console.log(`  "${p.name}"`);
    console.log(`     rol   : ${p.roleToAssign?.name}  →  ${HEDEF_ROL}`);
    console.log(`     bu planı taşıyan abonelik: ${tasiyan}`);
    if (tasiyan > 0) {
      console.log('     🔴 SIFIR DEĞİL — yazma REDDEDİLDİ. Bir kullanıcının mevcut');
      console.log('        yetkisini sessizce düşürmek ayrı bir karardır; Reader\'a sorulur.');
      engel = true;
    }
  }

  if (!YAZ) {
    console.log('\n== ÖN KONTROL (hiçbir şey yazılmadı). Uygulamak için:');
    console.log('   ALLOW_WRITE=1 npx tsx scripts/fix-plan-yetki-sapmasi.ts\n');
    return;
  }
  if (engel) {
    console.log('\n🔴 YAZILMADI — yukarıdaki engel(ler) yüzünden.\n');
    process.exitCode = 1;
    return;
  }

  for (const p of sapan) {
    await prisma.subscriptionPlan.update({
      where: { id: p.id },
      data: { roleToAssignId: hedef.id },
    });
    console.log(`  ✅ "${p.name}" → ${HEDEF_ROL}`);
  }
  console.log('\n✅ ONARILDI. Doğrulama:');
  console.log('   npx jest tests/subscription/plan-yetki-sizintisi --runInBand\n');
}

main()
  .catch(e => {
    console.error('🔴 ÖLÇÜLEMEDİ:', e instanceof Error ? e.message : String(e));
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
