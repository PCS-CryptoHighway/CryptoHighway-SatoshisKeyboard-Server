/**
 * KAVŞAK EŞİĞİ ÖLÇÜM ALETİ — SALT OKUR (2026-09-10).
 *
 *   set -a && . ./.env.test && set +a && npx tsx scripts/kavsak-esik-olcumu.ts
 *
 * ═══ NİYE VAR ══════════════════════════════════════════════════════════════
 * `src/features/season/kavsak.katalog.ts` dokuz kavşağın SINAV ŞARTINI
 * yazdı ama SAYISINI yazmadı: dokuz `esik` alanının dokuzu da `null` ve
 * `esikDurumu: 'PARK-OLCUM'`. Sebep tek cümle — **dağılım ölçülmedi.**
 *
 * Bu deponun en pahalı kayıtlı kusuru donmuş/bayat TEK SAYIYLA hüküm
 * vermektir ([[feedback_vakum_basari]] · [[feedback_dolu_alan_dogru_deger_degil]]).
 * Elimizdeki tek prod sayısı EN İYİ oyuncunun hızıydı (S2’nin 6. gününde
 * 8.840 HXP) ve o bir MEDYAN değildir. Bu alet o boşluğu kapatır: HAM
 * ORTALAMA basmaz, YÜZDELİK basar.
 *
 * ═══ NE YAPMAZ ═════════════════════════════════════════════════════════════
 * · HİÇBİR ŞEY YAZMAZ. Yalnız `count` + `findMany(select)` çağırır.
 * · Kimlik/e-posta/kullanıcı adı OKUMAZ ve BASMAZ — yalnız üç sayısal sütun.
 * · Bağlantı dizesinin PAROLASINI basmaz; yalnız host + veritabanı adını basar.
 * · N küçükse (< 30) EŞİK ÖNERMEZ. Az örnekten eşik uydurmak, ölçmemekten
 *   daha tehlikelidir çünkü ölçülmüş gibi görünür.
 *
 * ═══ ÖNERİ KURALI (eşik yazılırken uygulanacak) ════════════════════════════
 * Sınav bir DUVAR değil bir SINAVDIR: ilk çatalın şartı, o gün oynayan
 * oyuncuların en az yarısının ZATEN geçtiği bir değerdir (p50) ve sonraki
 * çatallar aynı dağılımın üst basamaklarına yürür (p60 → p75 → p90).
 * Ölçüm gelmeden bu kural bir SAYI üretmez — kural burada, sayı dağılımda.
 */
import prisma from '../src/core/config/db';
import { KAVSAKLAR, KAVSAK_HXP, KAVSAK_SAYISI } from '../src/features/season/kavsak.katalog';

/** En az kaç sıfır-olmayan örnekten sonra eşik önerisi basılır. */
const MIN_ORNEK = 30;

/** Yüzdelik — sıralı dizide en yakın-sıra (nearest-rank) yöntemi. */
function yuzdelik(sirali: number[], p: number): number {
  if (sirali.length === 0) return 0;
  const sira = Math.max(1, Math.ceil((p / 100) * sirali.length));
  return sirali[sira - 1];
}

interface Dagilim {
  ad: string;
  toplam: number;
  sifirOlmayan: number;
  p50: number;
  p60: number;
  p75: number;
  p90: number;
  enBuyuk: number;
}

function dagilim(ad: string, degerler: number[]): Dagilim {
  const toplam = degerler.length;
  const sirali = degerler.filter(d => d > 0).sort((a, b) => a - b);
  return {
    ad,
    toplam,
    sifirOlmayan: sirali.length,
    p50: yuzdelik(sirali, 50),
    p60: yuzdelik(sirali, 60),
    p75: yuzdelik(sirali, 75),
    p90: yuzdelik(sirali, 90),
    enBuyuk: sirali.length > 0 ? sirali[sirali.length - 1] : 0,
  };
}

function bas(d: Dagilim): void {
  if (d.sifirOlmayan === 0) {
    console.log(`  ▸ ${d.ad}: ${d.toplam} satır, SIFIR-OLMAYAN 0 ⇒ DAĞILIM YOK.`);
    console.log('      Bu bir başarı değil bir KÖRLÜKTÜR: bu veritabanında bu sütun hiç dolmamış.');
    return;
  }
  console.log(
    `  ▸ ${d.ad}: N=${d.toplam} (sıfır-olmayan ${d.sifirOlmayan}) · ` +
      `p50=${d.p50} · p60=${d.p60} · p75=${d.p75} · p90=${d.p90} · max=${d.enBuyuk}`,
  );
  if (d.sifirOlmayan < MIN_ORNEK) {
    console.log(
      `      ⚠ EŞİK ÖNERİSİ YOK — sıfır-olmayan örnek ${d.sifirOlmayan} < ${MIN_ORNEK}.`,
    );
  }
}

function veritabaniEtiketi(): string {
  const ham = process.env.DATABASE_URL;
  if (!ham) return '(DATABASE_URL yok)';
  try {
    const u = new URL(ham);
    return `${u.hostname}:${u.port || '5432'}${u.pathname}`;
  } catch {
    return '(çözülemeyen DATABASE_URL — değer BASILMAZ)';
  }
}

async function main(): Promise<void> {
  console.log('');
  console.log('═══ KAVŞAK EŞİĞİ ÖLÇÜMÜ — SALT OKUR ═══════════════════════════════');
  console.log(`  veritabanı : ${veritabaniEtiketi()}`);
  console.log(`  kavşak     : ${KAVSAK_SAYISI} çatal · ilk çatal ${KAVSAK_HXP} HXP`);
  console.log('');

  // ── ① SINAV SÜTUNLARI — UserMissionProgress (LFA’nın kalıcı kaydı) ────────
  const satirlar = await prisma.userMissionProgress.findMany({
    select: { bestPeakAps: true, longestChainCount: true, currentStreak: true },
  });

  console.log('① SINAV SÜTUNLARI (UserMissionProgress — LFA yalnız OKUNUR)');
  const dagilimlar: Record<string, Dagilim> = {
    bestPeakAps: dagilim(
      'bestPeakAps      ',
      satirlar.map(s => s.bestPeakAps),
    ),
    longestChainCount: dagilim(
      'longestChainCount',
      satirlar.map(s => s.longestChainCount),
    ),
    currentStreak: dagilim(
      'currentStreak    ',
      satirlar.map(s => s.currentStreak),
    ),
  };
  for (const d of Object.values(dagilimlar)) bas(d);
  console.log('');

  // ── ② KAVŞAK ÖNERİSİ — yalnız yeterli örnek varsa ────────────────────────
  console.log('② EŞİK ÖNERİSİ (p50 → p60 → p75 basamakları · ÖNERİ, uygulanmadı)');
  const basamak = [50, 60, 75] as const;
  let onerilenSayisi = 0;
  for (let i = 0; i < KAVSAKLAR.length; i++) {
    const k = KAVSAKLAR[i];
    const d = dagilimlar[k.sinav.olcu];
    if (!d || d.sifirOlmayan < MIN_ORNEK) {
      console.log(`  ▸ ${k.kod} (tier ${k.tier}, ${k.sinav.olcu}): ÖNERİ YOK — dağılım yetersiz.`);
      continue;
    }
    const p = basamak[Math.min(basamak.length - 1, Math.floor(i / 3))];
    const deger = p === 50 ? d.p50 : p === 60 ? d.p60 : d.p75;
    console.log(`  ▸ ${k.kod} (tier ${k.tier}, ${k.sinav.olcu}): p${p} = ${deger}`);
    onerilenSayisi++;
  }
  if (onerilenSayisi === 0) {
    console.log('     ⇒ Katalogdaki dokuz eşik `null` KALIR. Uydurma sayı yazılmaz.');
  }
  console.log('');

  // ── ③ SEZON HIZI — "ilk kavşak kaçıncı gün" sorusunun tek dürüst cevabı ──
  const sezon = await prisma.seasonDefinition.findFirst({
    where: { status: 'ACTIVE', active: true },
    select: { id: true, code: true, startsAt: true, xpPerTier: true },
    orderBy: [{ startsAt: 'desc' }],
  });
  console.log('③ SEZON HIZI (UserSeasonProgress.xp — medyan oyuncunun hızı)');
  if (!sezon) {
    console.log('  ▸ AKTİF SEZON YOK ⇒ hız ölçülemez. (Bu bir kusur değil bir DURUM olabilir.)');
  } else {
    const ilerlemeler = await prisma.userSeasonProgress.findMany({
      where: { seasonId: sezon.id },
      select: { xp: true },
    });
    const gun = Math.max(1, (Date.now() - sezon.startsAt.getTime()) / 86_400_000);
    const dx = dagilim(
      'xp               ',
      ilerlemeler.map(i => i.xp),
    );
    console.log(
      `  ▸ sezon ${sezon.code} · ${gun.toFixed(1)} gündür açık · xpPerTier=${sezon.xpPerTier}`,
    );
    bas(dx);
    if (dx.sifirOlmayan >= MIN_ORNEK) {
      const hiz = dx.p50 / gun;
      const gunSayisi = hiz > 0 ? KAVSAK_HXP / hiz : Infinity;
      console.log(
        `      medyan hız ≈ ${hiz.toFixed(0)} HXP/gün ⇒ ilk kavşak ≈ ${gunSayisi.toFixed(1)}. gün ` +
          '(ÖLÇÜM — hesap değil)',
      );
    } else {
      console.log(
        '      ⚠ MEDYAN HIZ YAZILMAZ — örnek yetersiz. "8. gün" bir HESAPTIR, ölçüm değil.',
      );
    }
  }
  console.log('');
  console.log('  Bu alet HİÇBİR ŞEY YAZMADI. Eşikler ancak bu çıktı bir hükme dönüşünce');
  console.log('  katalogda `esikDurumu: OLCULDU` ile birlikte yazılır.');
  console.log('');
}

main()
  .catch(err => {
    console.error('🔴 ÖLÇÜM DÜŞTÜ — SEBEP BASILIYOR (sessiz düşüş yok):');
    console.error(err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
  })
  .finally(() => {
    void prisma.$disconnect();
  });
