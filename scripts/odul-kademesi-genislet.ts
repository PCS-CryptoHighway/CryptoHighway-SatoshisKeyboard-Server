/**
 * ÖDÜL KADEMESİ GENİŞLETME — dar, kayıtlı, DRY-RUN varsayılan.
 *
 * ═══ NEDEN AYRI BİR BETİK ═════════════════════════════════════════════════
 * Yeni ödül kademeleri `src/seed/leaderboard-rewards.seed.json` içinde ve
 * `seedLeaderboardRewards` onları artık indirebiliyor. Ama prod'da **tüm
 * seed'i koşmak** gereksiz geniş bir yüzeydir: onlarca seeder'ın hepsinin
 * create-only olduğu **ölçülmedi**, ve ölçülmemiş bir kapsam bu deponun en
 * pahalı hata sınıfıdır ([[feedback_arac_kapsami]]).
 *
 * ⇒ Bu betik YALNIZ ödül kademelerine dokunur. Emsal: `scripts/reader-kovasi.ts`
 * — dar komut · DRY-RUN varsayılan · önce OKU, sonra yaz, sonra BAĞIMSIZ
 * yeniden oku.
 *
 * ═══ İHLAL EDİLEMEZ KURAL ════════════════════════════════════════════════
 * **YALNIZ GENİŞLETİR, ASLA DARALTMAZ.** Mevcut kademe sayısı tohumdakinden
 * az DEĞİLSE dokunulmaz. Bir operatörün elle eklediği LiveOps kademesi bir
 * betik koşumuyla kaybolamaz.
 *
 * ═══ KULLANIM ════════════════════════════════════════════════════════════
 *   npx tsx scripts/odul-kademesi-genislet.ts          # DRY-RUN (yazmaz)
 *   ALLOW_WRITE=1 npx tsx scripts/odul-kademesi-genislet.ts
 */
import { PrismaClient, Prisma, LeaderboardPeriodType } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();
const YAZ = process.env.ALLOW_WRITE === '1';

type Kademe = { minRank: number; maxRank: number; rewards: unknown };
type Config = {
  leaderboardId: string;
  periodType: LeaderboardPeriodType;
  isActive: boolean;
  tiers: Kademe[];
};

function ozet(rewards: unknown): string {
  if (!Array.isArray(rewards)) return '?';
  return rewards
    .map(r => {
      const o = r as { type?: string; amount?: number; itemCode?: string };
      return o.type === 'ITEM' ? `${o.itemCode}` : `${o.amount} ${o.type}`;
    })
    .join(' + ');
}

async function main() {
  const tohum = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, '../src/seed/leaderboard-rewards.seed.json'), 'utf-8'),
  ) as Config[];

  console.log(`\n${YAZ ? '🔴 YAZMA MODU' : '🔎 DRY-RUN (hiçbir şey yazılmaz)'}`);
  console.log(`Tohum: ${tohum.length} konfigürasyon\n`);

  let genisletilecek = 0;
  let dokunulmayan = 0;
  let eksik = 0;

  for (const cfg of tohum) {
    const mevcut = await prisma.leaderboardRewardConfig.findUnique({
      where: {
        leaderboardId_periodType: {
          leaderboardId: cfg.leaderboardId,
          periodType: cfg.periodType,
        },
      },
      include: { tiers: { orderBy: { minRank: 'asc' } } },
    });

    const ad = `${cfg.leaderboardId}/${cfg.periodType}`;

    if (!mevcut) {
      eksik++;
      console.log(`  ⊘ ${ad} — konfigürasyon YOK (bu betik yaratmaz; seed işi)`);
      continue;
    }

    if (mevcut.tiers.length >= cfg.tiers.length) {
      dokunulmayan++;
      console.log(`  = ${ad} — ${mevcut.tiers.length} kademe (tohumda ${cfg.tiers.length}) → DOKUNULMAZ`);
      continue;
    }

    genisletilecek++;
    console.log(`  ↑ ${ad} — ${mevcut.tiers.length} → ${cfg.tiers.length} kademe`);
    for (const t of mevcut.tiers) {
      console.log(`      ÖNCE: ${t.minRank}-${t.maxRank} → ${ozet(t.rewards)}`);
    }
    for (const t of cfg.tiers) {
      console.log(`      SONRA: ${t.minRank}-${t.maxRank} → ${ozet(t.rewards)}`);
    }

    if (!YAZ) continue;

    await prisma.$transaction(async tx => {
      await tx.leaderboardRewardTier.deleteMany({ where: { configId: mevcut.id } });
      await tx.leaderboardRewardTier.createMany({
        data: cfg.tiers.map(t => ({
          configId: mevcut.id,
          minRank: t.minRank,
          maxRank: t.maxRank,
          rewards: t.rewards as Prisma.InputJsonArray,
        })),
      });
    });
  }

  console.log(
    `\nÖZET: genişletilecek ${genisletilecek} · dokunulmayan ${dokunulmayan} · eksik ${eksik}`,
  );

  if (!YAZ) {
    console.log('\n⚠ DRY-RUN — hiçbir şey yazılmadı. Yazmak için: ALLOW_WRITE=1\n');
    await prisma.$disconnect();
    return;
  }

  // ── BAĞIMSIZ DOĞRULAMA: "yazdım" bir kanıt değildir. Yeniden OKU.
  console.log('\n🔎 BAĞIMSIZ DOĞRULAMA (yazımdan sonra yeniden okundu):');
  const sonra = await prisma.leaderboardRewardConfig.findMany({
    include: { tiers: true },
    orderBy: [{ leaderboardId: 'asc' }, { periodType: 'asc' }],
  });
  const tekKademeli = sonra.filter(c => c.tiers.length < 2);
  const enUzak = Math.max(0, ...sonra.flatMap(c => c.tiers.map(t => t.maxRank)));
  console.log(`  konfigürasyon ${sonra.length} · toplam kademe ${sonra.reduce((a, c) => a + c.tiers.length, 0)}`);
  console.log(`  tek kademeli kalan: ${tekKademeli.length} ${tekKademeli.length === 0 ? '✅' : '🔴'}`);
  console.log(`  ödülün ulaştığı en uzak sıra: ${enUzak}`);

  await prisma.$disconnect();
}

main().catch(async e => {
  console.error('🔴 HATA:', String(e).slice(0, 300));
  await prisma.$disconnect();
  process.exit(1);
});
