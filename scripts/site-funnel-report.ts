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
  // ZİYARETÇİ PAYDASI (2026-08-21) — `vd` = ziyaretçi-gün özeti.
  // Gösterim ≠ kişi; bu küme "kaç ayrı tarayıcı-gün" sorusunu cevaplar.
  const ziyaretciGun = new Set<string>();
  let ozetsiz = 0;
  let insan = 0;

  for (const g of gorunumler) {
    const p = (g.props ?? {}) as Record<string, unknown>;
    if (typeof p.vd === 'string' && p.vd) ziyaretciGun.add(p.vd);
    else ozetsiz++;
    if (p.bot === true) {
      bot++;
      continue; // Bot ETİKETLİ tutulur ama huniye GİRMEZ.
    }
    insan++;
    art(yolBazli, String(p.path ?? '?'));
    art(dilBazli, String(p.lang ?? '?'));
    art(kanalBazli, String(p.ref ?? 'unknown'));
  }

  // ═══ ORAN PENCERESİ — İKİ TABAN AYNI OLMALI (2026-08-19) ═══
  //
  // İlk yazımda istekler `bas`tan (30 gün) sayılıyordu ama GÖRÜNTÜLEME
  // ölçümü bugün doğdu. Sonuç: "3 istek = gösterimin %75'i" gibi ANLAMSIZ
  // bir oran — pay ve payda FARKLI zaman tabanlarından. Bu, bu deponun
  // kayıtlı hatası: *"pay ve payda iki farklı tabloda, iki farklı kimlikle"*
  // (huninin ortadan ikiye bölünmesi).
  //
  // Doğrusu: oran YALNIZ ölçümün başladığı andan itibaren hesaplanır.
  // Öncesi "bilinmiyor"dur ve öyle YAZILIR — sıfır sayılmaz.
  const ilkGorunum = await prisma.analyticsEvent.findFirst({
    where: { name: SITE_VIEW },
    orderBy: { createdAt: 'asc' },
    select: { createdAt: true },
  });
  const olcumBasi = ilkGorunum?.createdAt ?? null;

  const istekler = await prisma.preRegistrationRequest.findMany({
    where: { createdAt: { gte: bas } },
    select: { source: true, status: true, createdAt: true },
  });
  const kayitlar = await prisma.preRegistration.findMany({
    where: { createdAt: { gte: bas } },
    select: { source: true, createdAt: true },
  });
  // Oranın payı: yalnız ölçüm penceresine düşenler.
  const istekOlculen = olcumBasi ? istekler.filter(i => i.createdAt >= olcumBasi) : [];
  const kayitOlculen = olcumBasi ? kayitlar.filter(k => k.createdAt >= olcumBasi) : [];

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
  console.log(`     ziyaretçi-gün    : ${ziyaretciGun.size}   ← ASIL PAYDA (tekil tarayıcı-gün)`);
  if (ozetsiz > 0) {
    console.log(`     ↳ özetsiz kayıt  : ${ozetsiz}   ← ölçümden ÖNCE doğdu; paydaya GİRMEZ`);
    console.log('       (geriye dönük özet UYDURULMADI — bilinmeyen, sıfır değil)');
  }
  if (ziyaretciGun.size === 0 && insan > 0) {
    console.log('     ⚠ GÖSTERİM VAR AMA ZİYARETÇİ SAYILAMIYOR — hepsi ölçümden');
    console.log('       önceki kayıt. Oran hesaplanamaz; "%0" yazmak YALAN olurdu.');
  }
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
  console.log(`     form isteği (${GUN}g) : ${istekler.length}`);
  console.log(`     doğrulanan  (${GUN}g) : ${kayitlar.length}   (isteğin ${yuzde(kayitlar.length, istekler.length)}'i)`);
  console.log(`     ↳ status=COMPLETED  : ${dogrulanan}`);
  console.log('');
  if (!olcumBasi) {
    console.log('     🔴 DÖNÜŞÜM ORANI HESAPLANAMAZ: hiç görüntüleme ölçümü yok.');
  } else {
    console.log(`     ── ORAN — yalnız ölçüm penceresinden (${olcumBasi.toISOString()} sonrası)`);
    console.log(`        gösterim ${insan} → istek ${istekOlculen.length} (${yuzde(istekOlculen.length, insan)})`);
    console.log(`        istek ${istekOlculen.length} → kayıt ${kayitOlculen.length} (${yuzde(kayitOlculen.length, istekOlculen.length)})`);
    if (istekOlculen.length === 0) {
      console.log('        ⚠ Ölçüm penceresinde HENÜZ İSTEK YOK — oran anlamlı değil,');
      console.log('          "%0" bir sonuç DEĞİL, veri yokluğudur.');
    }
    if (istekler.length > istekOlculen.length) {
      console.log(`        ℹ ${istekler.length - istekOlculen.length} istek ölçümden ÖNCE geldi;`);
      console.log('          orana KATILMADI (payda bilinmiyor, sıfır değil).');
    }
  }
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
  console.log('     GÖSTERİM ile ZİYARETÇİ AYRI sayılır (2026-08-21\'den beri).');
  console.log('     `ziyaretçi-gün` = tekil TARAYICI-GÜN; çerez ya da parmak izi');
  console.log('     KULLANILMAZ — IP+UA yalnız hesapta kullanılıp TUZLU ve GÜNLÜK');
  console.log('     DÖNEN bir özete indirgenir, hiçbir yere yazılmaz. Aynı kişi');
  console.log('     YARIN FARKLI sayılır: bu bir KİŞİ sayacı değil, GÜNLÜK tekil');
  console.log('     sayaçtır — izlenebilir kimlik üretmemek için kasıtlı böyle.');
  console.log('     Bir kişi üç sayfa gezerse GÖSTERİM üç, ZİYARETÇİ-GÜN birdir.');
  console.log('     `null` kanal = alan eklenmeden ÖNCEKİ kayıt (geriye dönük');
  console.log('     etiket UYDURULMADI).');

  await prisma.$disconnect();
}

main().catch(async e => {
  console.error('🔴', e?.message ?? e);
  await prisma.$disconnect().catch(() => undefined);
  process.exit(1);
});
