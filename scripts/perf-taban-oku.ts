/**
 * TABAN FPS/HITCH — prod'dan OKUMA (TALEP-05'in kapanış yarısı, 2026-08-24)
 *
 * ═══ NİYE VAR ═════════════════════════════════════════════════════════════
 * `karne/perf-taban-2026-08-22/OLCUM.md` bugüne dek `OLCULEMEDI` ile durdu.
 * Kural yazılıydı — *"taban alınmadan chrome/hareket dokunuşu land edilemez"* —
 * ve dosyanın kendi itirafı: **479 commit boyunca sessizce çiğnendi.**
 * Sebebi ölçümün zorluğu değildi: ölçüm birinin telefonda HUD'a bakıp sayıyı
 * ELLE YAZMASINA bağlıydı ve o adım hiç gelmedi.
 *
 * Bu turda iOS tarafı `perf_sample` olayı göndermeye başladı (HUD açıkken,
 * ~30 sn'de bir, ısınma penceresi hariç). Bu script o örnekleri okur ve
 * KAPI-1 ölçütünü uygular: **min fps ≥ 110 VE hitch ≤ 5 ms/s.**
 *
 * ═══ VAKUM KORUMASI ═══════════════════════════════════════════════════════
 * Sıfır örnek "performans iyi" DEĞİLDİR — "kimse HUD'u açmadı" demektir.
 * İkisi aynı şekle sahip olamaz, o yüzden örnek yoksa exit 1 + ÖLÇÜLEMEDİ.
 * Aynı sebeple az örnek de hüküm vermez: tek bir 30 sn'lik pencere bir
 * cihazın tabanı değildir.
 *
 * 🔴 VE BU SCRIPT İLK YAZIMINDA HANGİ VERİTABANINA BAKTIĞINI SÖYLEMİYORDU
 * (2026-08-24, aynı gün yakalandı). Yerel `.env` `localhost/chw-test-tmp`e
 * bakıyor — yani kapı prod'u değil TEST veritabanını okuyordu ve çıktısı
 * yine de "ölçüm" gibi görünüyordu. Sayının kendisi makuldü; kaynağı yanlıştı.
 * Artık hedef HER koşumda basılır ve yerel bir hedefte hüküm VERİLMEZ.
 *
 * Kullanım:
 *   npx tsx scripts/perf-taban-oku.ts                    (hedefi basar)
 *   PROD_OK=1 DATABASE_URL=<prod> npx tsx ...            (prod okuması)
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/** KAPI-1 ölçütü — plan §4.11, Apple'ın kendi hitch metriği. */
const MIN_FPS_ESIK = 110;
const HITCH_ESIK = 5.0;
/** Bir cihazın tabanı tek pencereden okunmaz. */
const EN_AZ_ORNEK = 3;

type Props = { minFps?: string; hitchMsPerSec?: string; windows?: string };

/** Hedef veritabanının HOST + DB adı — kimlik bilgisi ASLA basılmaz. */
function hedef(): { host: string; db: string; yerel: boolean } {
  const u = process.env.DATABASE_URL ?? '';
  const m = /@([^/:]+)(?::\d+)?\/([^?\s]+)/.exec(u);
  const host = m?.[1] ?? '(bilinmiyor)';
  return { host, db: m?.[2] ?? '(bilinmiyor)', yerel: host === 'localhost' || host === '127.0.0.1' };
}

async function main(): Promise<number> {
  // 🔴 KAYNAĞI ÖNCE BAS. Bir ölçümün sayısı doğru olsa bile YANLIŞ
  // veritabanından geliyorsa ölçüm değildir.
  const h = hedef();
  console.log(`\n   kaynak: ${h.host} / ${h.db}`);
  if (h.yerel && process.env.PROD_OK !== '1') {
    console.error('\n🔴 ÖLÇÜLEMEDİ: hedef YEREL veritabanı — prod tabanı buradan okunmaz.');
    console.error('   Yerel DB test verisi taşır; oradan çıkan sayı "taban" DEĞİLDİR.');
    console.error('   Prod için: DATABASE_URL=<prod> PROD_OK=1 npx tsx scripts/perf-taban-oku.ts');
    return 1;
  }

  const olaylar = await prisma.analyticsEvent.findMany({
    where: { name: 'perf_sample' },
    orderBy: { createdAt: 'desc' },
    take: 500,
    select: { createdAt: true, props: true, installId: true },
  });

  if (olaylar.length === 0) {
    console.error('🔴 ÖLÇÜLEMEDİ: hiç `perf_sample` yok.');
    console.error('   Bu "performans iyi" DEĞİLDİR — HUD hiç açılmamış demektir.');
    console.error('   Yapılacak: cihazda Ayarlar → Graphics → FPS sayacını AÇ, 1-2 dk gez.');
    return 1;
  }

  const okunan = olaylar
    .map((o) => {
      const p = (o.props ?? {}) as Props;
      const minFps = Number(p.minFps);
      const hitch = Number(p.hitchMsPerSec);
      return { minFps, hitch, windows: Number(p.windows), at: o.createdAt, id: o.installId };
    })
    .filter((x) => Number.isFinite(x.minFps) && Number.isFinite(x.hitch) && x.minFps > 0);

  if (okunan.length < EN_AZ_ORNEK) {
    console.error(`🔴 ÖLÇÜLEMEDİ: yalnız ${okunan.length} geçerli örnek (en az ${EN_AZ_ORNEK} gerek).`);
    console.error('   Tek bir 30 sn\'lik pencere bir cihazın TABANI değildir.');
    return 1;
  }

  // Taban = en kötü gözlenen değer. Ortalama YANILTIR: 120Hz'de tek bir
  // 40 ms takılma ortalamayı ancak birkaç fps düşürür ama oyuncunun gördüğü
  // şey tam olarak o takılmadır.
  const enKotuFps = Math.min(...okunan.map((x) => x.minFps));
  const enKotuHitch = Math.max(...okunan.map((x) => x.hitch));
  const cihazlar = new Set(okunan.map((x) => x.id)).size;

  console.log('\n═══ TABAN FPS / HITCH — prod örnekleri ═══\n');
  console.log(`   örnek     : ${okunan.length} · cihaz ${cihazlar}`);
  console.log(`   ilk/son   : ${okunan[okunan.length - 1].at.toISOString()} → ${okunan[0].at.toISOString()}`);
  console.log(`   min fps   : ${enKotuFps}   (eşik ≥ ${MIN_FPS_ESIK})`);
  console.log(`   hitch     : ${enKotuHitch.toFixed(1)} ms/s   (eşik ≤ ${HITCH_ESIK})`);
  console.log('');

  const fpsGecti = enKotuFps >= MIN_FPS_ESIK;
  const hitchGecti = enKotuHitch <= HITCH_ESIK;

  if (fpsGecti && hitchGecti) {
    console.log('✅ KAPI-1 AÇIK — min fps ve hitch ölçütü karşılanıyor.');
    console.log('   ⚠ Bu bir TABANDIR, garanti değil: yalnız HUD açıkken gezilen');
    console.log('     ekranları kapsar. Kapsanmayan ekran ölçülmemiştir.');
    return 0;
  }

  console.error('🔴 KAPI-1 KAPALI:');
  if (!fpsGecti) console.error(`   ✕ min fps ${enKotuFps} < ${MIN_FPS_ESIK}`);
  if (!hitchGecti) console.error(`   ✕ hitch ${enKotuHitch.toFixed(1)} > ${HITCH_ESIK} ms/s`);
  console.error('   ⇒ BLOK B (piksel-diff riskli kalemler) açılmaz; önce BLOK A.');
  return 1;
}

main()
  .then((c) => prisma.$disconnect().then(() => process.exit(c)))
  .catch(async (e) => {
    console.error(`🔴 ÖLÇÜLEMEDİ: ${e instanceof Error ? e.message : String(e)}`);
    await prisma.$disconnect();
    process.exit(1);
  });
