/**
 * SİTE HUNİSİ RAPORU — §0'ın 4. ve 5. sayısı (2026-08-19).
 *
 *   set -a && . ./.env && set +a && npx tsx scripts/site-funnel-report.ts
 *   GUN=30 npx tsx scripts/site-funnel-report.ts
 *
 * ═══ NEDEN VAR ════════════════════════════════════════════════════════════
 * `strategic-marketing` §0: *"Hiçbir teşhis sayısız konulmaz."* Ve kalite
 * kontrolünün asgari 4. sorusu: *"proje MONEY IN mi — TRAFİK VE DÖNÜŞÜM
 * halkasına dokunuyor mu?"* Site inşa edildi ama iki sayı yoktu:
 *     4) Mevcut kanalda kaç kişi GÖRÜYOR?
 *     5) Gören kaç kişi AKSİYONA GEÇİYOR?
 * Ölçüm yazıldı (`site-telemetry`), bu script onu OKUNABİLİR kılar —
 * çünkü okunamayan ölçüm, olmayan ölçümle aynıdır.
 *
 * ═══ HUNİ — üç halka, üçü de AYRI soru ═══════════════════════════════════
 *     GÖSTERİM  → site_view (bot HARİÇ)
 *     İSTEK     → PreRegistrationRequest (form gönderildi)
 *     DOĞRULAMA → PreRegistration (mail açıldı, link tıklandı)
 * İkinci ile üçüncü arasındaki fark **teslim kalitesinin kendisidir** —
 * mail spam'e düşerse tam orada kanar.
 *
 * ⚠ DÜRÜST SINIR (rapor bunu KENDİSİ basar): GÖSTERİM sayılır, TEKİL
 * ZİYARETÇİ sayılmaz — çerez yok, parmak izi yok. "10 gösterim" 10 kişi
 * demek DEĞİLDİR. Oran yine de yönseldir (aynı sayaç, aynı sapma).
 */
import prisma from '../src/core/config/db';
import { SITE_VIEW } from '../src/features/app/site-telemetry';

const GUN = Number(process.env.GUN ?? 30);

type Sayim = Record<string, number>;

function art(o: Sayim, k: string, n = 1) {
  o[k] = (o[k] ?? 0) + n;
}

function yuzde(pay: number, payda: number): string {
  if (payda === 0) return '—';
  return `%${((pay / payda) * 100).toFixed(1)}`;
}

async function main(): Promise<void> {
  const bas = new Date(Date.now() - GUN * 86_400_000);

  const gorunumler = await prisma.analyticsEvent.findMany({
    where: { name: SITE_VIEW, createdAt: { gte: bas } },
    select: { props: true, createdAt: true },
  });

  const yolBazli: Sayim = {};
  const dilBazli: Sayim = {};
  const kanalBazli: Sayim = {};
  let bot = 0;
  let insan = 0;

  for (const g of gorunumler) {
    const p = (g.props ?? {}) as Record<string, unknown>;
    if (p.bot === true) {
      bot++;
      continue; // Bot ETİKETLİ tutulur ama huniye GİRMEZ.
    }
    insan++;
    art(yolBazli, String(p.path ?? '?'));
    art(dilBazli, String(p.lang ?? '?'));
    art(kanalBazli, String(p.ref ?? 'unknown'));
  }

  const istekler = await prisma.preRegistrationRequest.findMany({
    where: { createdAt: { gte: bas } },
    select: { source: true, status: true },
  });
  const kayitlar = await prisma.preRegistration.findMany({
    where: { createdAt: { gte: bas } },
    select: { source: true },
  });

  const istekKanal: Sayim = {};
  for (const i of istekler) art(istekKanal, i.source ?? 'null');
  const kayitKanal: Sayim = {};
  for (const k of kayitlar) art(kayitKanal, k.source ?? 'null');

  const sirala = (o: Sayim) =>
    Object.entries(o).sort((a, b) => b[1] - a[1]);

  console.log(`═══ SİTE HUNİSİ — son ${GUN} gün ═══\n`);

  console.log('  ── §0/4  KAÇ KİŞİ GÖRÜYOR ─────────────────────────────');
  console.log(`     gösterim (insan) : ${insan}`);
  console.log(`     gösterim (bot)   : ${bot}   ← huniye girmez, etiketli tutulur`);
  if (insan === 0) {
    console.log('     ⚠ HENÜZ GÖSTERİM YOK. Bu bir kusur değil — kimseye link');
    console.log('       gösterilmedi. Kova hazır, içine su dökülmedi.');
  }
  console.log('');
  if (sirala(yolBazli).length) {
    console.log('     sayfa bazlı:');
    for (const [k, v] of sirala(yolBazli)) console.log(`       ${k.padEnd(12)} ${v}`);
    console.log('     dil bazlı:');
    for (const [k, v] of sirala(dilBazli)) console.log(`       ${k.padEnd(12)} ${v}`);
    console.log('     kanal bazlı (?ref):');
    for (const [k, v] of sirala(kanalBazli)) console.log(`       ${k.padEnd(12)} ${v}`);
    console.log('');
  }

  console.log('  ── §0/5  GÖREN KAÇ KİŞİ AKSİYONA GEÇİYOR ──────────────');
  const dogrulanan = istekler.filter(i => i.status === 'COMPLETED').length;
  console.log(`     form isteği      : ${istekler.length}   (gösterimin ${yuzde(istekler.length, insan)}'i)`);
  console.log(`     doğrulanan       : ${kayitlar.length}   (isteğin ${yuzde(kayitlar.length, istekler.length)}'i)`);
  console.log(`     ↳ status=COMPLETED: ${dogrulanan}`);
  console.log('');
  console.log('     ⚠ İSTEK → DOĞRULAMA arasındaki kayıp TESLİM KALİTESİDİR:');
  console.log('       mail gelmezse ya da spam\'e düşerse tam burada kanar.');
  console.log('       (2026-08-19: SPF/DKIM/DMARC üçü de PASS, Gmail gelen kutusu.)');
  console.log('');

  if (sirala(istekKanal).length) {
    console.log('     kanal bazlı istek → kayıt:');
    const tumKanallar = new Set([...Object.keys(istekKanal), ...Object.keys(kayitKanal)]);
    for (const k of [...tumKanallar].sort()) {
      const i = istekKanal[k] ?? 0;
      const c = kayitKanal[k] ?? 0;
      console.log(`       ${k.padEnd(14)} istek ${String(i).padStart(3)} → kayıt ${String(c).padStart(3)}  (${yuzde(c, i)})`);
    }
    console.log('');
  }

  console.log('  ── DÜRÜST SINIR ───────────────────────────────────────');
  console.log('     GÖSTERİM sayılır, TEKİL ZİYARETÇİ SAYILMAZ — çerez yok,');
  console.log('     parmak izi yok (projenin gizlilik duruşu). Yani yukarıdaki');
  console.log('     "gösterim" sayısı KİŞİ SAYISI DEĞİLDİR; bir kişi üç sayfa');
  console.log('     gezerse üç sayılır. Oran yönseldir, mutlak değil.');
  console.log('     `null` kanal = alan eklenmeden ÖNCEKİ kayıt (geriye dönük');
  console.log('     etiket UYDURULMADI).');

  await prisma.$disconnect();
}

main().catch(async e => {
  console.error('🔴', e?.message ?? e);
  await prisma.$disconnect().catch(() => undefined);
  process.exit(1);
});
