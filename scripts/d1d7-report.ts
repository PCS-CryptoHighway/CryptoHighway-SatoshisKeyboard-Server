/**
 * D1 / D7 TUTMA (PROXY) — SALT OKUR.
 *
 *   sunucuda:  set -a && . ./.env && set +a && npx tsx scripts/d1d7-report.ts
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * NEDEN VAR (2026-08-17)
 *
 * `plan-authenticity-true-power-chain §4` bu kalemi AÇIK taşıyordu:
 * *"AnalyticsManager eventlerinden D1/D7 proxy funnel tanımları
 * (session_start→ilk_claim→zincir→dönüş) TestFlight kohortu için yazılacak."*
 *
 * Denklemdeki yeri net: `Gelir = Kurulum × Aktivasyon% × Ödeyen% × ARPPU ×
 * **TEKRAR**`. Tekrar terimi bugüne dek HİÇ okunmadı; iki tekrarlayan gelir
 * hattının (abonelik + sezon) üstüne kurulacağı taban budur.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * 🔴 KİRLİLİK — VE BU TABLODA DAHA ZOR
 *
 * `AnalyticsEvent`te `sim`/`dbg` bayrağı **YOK**; o bayraklar yalnız
 * `UiErrorLog.meta`da. Yani bu tabloya tek başına bakmak, bir kez
 * *"oturumların %70'i ölüyor"* diye raporlanan hatanın aynısını üretir
 * (ölçülen şey ürünün kaybı değil, ölçüm aletinin kendisiydi).
 *
 * Çözüm: `UiErrorLog`tan **KİRLİ KURULUM KÜMESİ** çıkarılır (bir kez bile
 * `sim=1` ya da `dbg=1` görülen `install_id`) ve o kurulumlar bu rapordan
 * TAMAMEN düşülür. Bayraksız kurulumlar sessizce dâhil edilmez — sayılır
 * ve ayrı basılır.
 *
 * ⚠ PROXY olduğu adında yazılı: "D1" = kurulumun İLK gününün ertesi gün
 * (UTC takvim günü) herhangi bir `app_open`. Gerçek retention kohort
 * analizi değildir; trafik gelene kadar YÖN gösterir.
 *
 * HİÇBİR ŞEY YAZMAZ.
 */

import prisma from '../src/core/config/db';

const GUN = 86_400_000;
/** Altında karar dayanağı OLMAZ. */
const MIN_KOHORT = 20;

const gunKey = (d: Date) => d.toISOString().slice(0, 10);

function pct(a: number, b: number): string {
  return b > 0 ? `%${Math.round((100 * a) / b)}` : '—';
}

async function main(): Promise<void> {
  // 1) KİRLİ KURULUM KÜMESİ — UiErrorLog bayraklarından
  const loglar = (await prisma.uiErrorLog.findMany({
    select: { meta: true },
  })) as unknown as Array<{ meta: Record<string, string> | null }>;

  const kirli = new Set<string>();
  const bayrakli = new Set<string>();
  const gorulen = new Set<string>();
  for (const l of loglar) {
    const m = l.meta ?? {};
    const id = m.install_id;
    if (!id) continue;
    gorulen.add(id);
    if (m.sim === '1' || m.dbg === '1') kirli.add(id);
    if (m.sim !== undefined || m.dbg !== undefined) bayrakli.add(id);
  }

  // 2) app_open olayları — kurulum × gün
  const acilislar = await prisma.analyticsEvent.findMany({
    where: { name: 'app_open' },
    select: { installId: true, createdAt: true },
    orderBy: { createdAt: 'asc' },
  });

  const gunler = new Map<string, Set<string>>(); // install → gün kümesi
  const ilkGun = new Map<string, Date>();
  for (const a of acilislar) {
    const id = a.installId;
    if (!id || kirli.has(id)) continue;
    if (!gunler.has(id)) gunler.set(id, new Set());
    gunler.get(id)!.add(gunKey(a.createdAt));
    if (!ilkGun.has(id)) ilkGun.set(id, a.createdAt);
  }

  const kurulumlar = [...gunler.keys()];
  const bayraksiz = kurulumlar.filter(id => !bayrakli.has(id)).length;

  // 🔴 PAYDANIN İKİ YAPISAL SINIRI — ÖLÇÜLDÜ (2026-08-17), gizlenmez.
  //
  // (1) `AnalyticsEvent.installId` 2026-08-12 11:01'den ÖNCE YOKTU (Ö-1 o gün
  //     indi): tablonun %73'ünde installId NULL. Yani bu rapor YALNIZ 12
  //     Ağustos sonrası kurulumları görebilir — "D7 paydası 0" bir ürün
  //     sinyali DEĞİL, kohortun henüz 7 günlük olmamasıdır.
  // (2) `POST /analytics/events` Bearer token İSTER (tablodaki 4.994 satırın
  //     %100'ünde userId dolu). Yani payda "kurulum" değil **KİMLİK DOĞRULAMIŞ
  //     kurulum**tur. Kapıda takılan oyuncu bu tabloda HİÇ görünmez —
  //     `UiErrorLog` hattındaki 41 kurulumla arasındaki fark budur.
  //
  // Bu iki satır olmadan sayı "tutma oranı" sanılır; oysa okunan şey
  // "içeri girebilmiş oyuncunun tutulma oranı".
  const ANALYTICS_ID_BASLANGIC = '2026-08-12';

  console.log(`\n═══ D1 / D7 TUTMA (PROXY)  ·  ${kurulumlar.length} kurulum`);
  console.log(
    `    🖥🛠 dışlanan kirli kurulum (sim/dbg): ${kirli.size}` +
      `  ·  ⚠ bayraksız (eski build): ${bayraksiz}`,
  );
  console.log(
    `    ⓘ PAYDA SINIRI: bu tablo YALNIZ kimlik doğrulamış kurulumu görür` +
      ` (uç Bearer ister) VE \`installId\` ${ANALYTICS_ID_BASLANGIC}'den önce yoktu.` +
      '\n       Kapıda takılan oyuncu burada HİÇ görünmez — "tutma" değil,' +
      '\n       "İÇERİ GİREBİLMİŞ oyuncunun tutulması" okunuyor.',
  );
  if (bayraksiz > kurulumlar.length / 2) {
    console.log(
      `    🔴 UYARI: kurulumların ${pct(bayraksiz, kurulumlar.length)}'i BAYRAKSIZ —` +
        ' simülatör/geliştirme gürültüsü İÇERİYOR OLABİLİR.' +
        '\n       Sayılar YÖN gösterir; karar dayanağı için yeni build yayılmalı.',
    );
  }

  // 3) D1 / D7 / herhangi bir dönüş
  const simdi = Date.now();
  let d1Payda = 0, d1 = 0, d7Payda = 0, d7 = 0, herhangiPayda = 0, herhangi = 0;
  for (const id of kurulumlar) {
    const bas = ilkGun.get(id)!;
    const set = gunler.get(id)!;
    // Payda dürüstlüğü: D1 ancak kurulumun üstünden 1 gün GEÇTİYSE sorulabilir.
    if (simdi - bas.getTime() >= GUN) {
      d1Payda++;
      if (set.has(gunKey(new Date(bas.getTime() + GUN)))) d1++;
    }
    if (simdi - bas.getTime() >= 7 * GUN) {
      d7Payda++;
      if (set.has(gunKey(new Date(bas.getTime() + 7 * GUN)))) d7++;
    }
    herhangiPayda++;
    if (set.size > 1) herhangi++;
  }

  console.log('\n─── DÖNÜŞ\n');
  console.log(`  D1 (ertesi gün açtı)        ${d1}/${d1Payda}  ${pct(d1, d1Payda)}`);
  console.log(`  D7 (7. gün açtı)            ${d7}/${d7Payda}  ${pct(d7, d7Payda)}`);
  console.log(`  HERHANGİ bir gün geri döndü ${herhangi}/${herhangiPayda}  ${pct(herhangi, herhangiPayda)}`);
  console.log(
    '\n  ⓘ D1/D7 paydası, kurulumun üstünden o kadar gün GEÇMİŞ olanlardır —' +
      '\n    dün kurulmuş bir kurulum D7 paydasına girmez (sahte düşük oran üretirdi).',
  );

  // 4) ZİNCİR — plan §4'ün tanımı: session_start → ilk_claim → zincir → dönüş
  const CLAIM = ['quest_claimed', 'daily_return_claim'];
  const ZINCIR = ['trade_submit'];
  const digerler = await prisma.analyticsEvent.findMany({
    where: { name: { in: [...CLAIM, ...ZINCIR, 'store_view', 'purchase_success'] } },
    select: { installId: true, name: true },
  });
  const sahip = new Map<string, Set<string>>();
  for (const e of digerler) {
    const id = e.installId;
    if (!id || kirli.has(id) || !gunler.has(id)) continue;
    if (!sahip.has(id)) sahip.set(id, new Set());
    sahip.get(id)!.add(e.name);
  }
  const sayi = (adlar: string[]) =>
    kurulumlar.filter(id => adlar.some(n => sahip.get(id)?.has(n))).length;

  const nClaim = sayi(CLAIM);
  const nZincir = sayi(ZINCIR);
  const nStore = sayi(['store_view']);
  const nOde = sayi(['purchase_success']);

  console.log('\n─── ZİNCİR (plan §4: açılış → ilk claim → zincir → dönüş)\n');
  const satir = (ad: string, n: number) =>
    console.log(`  ${String(n).padStart(4)} kurulum  ${pct(n, kurulumlar.length).padStart(5)}  ${ad}`);
  satir('app_open (taban)', kurulumlar.length);
  satir('ilk claim (quest/daily)', nClaim);
  satir('zincir (trade_submit)', nZincir);
  satir('store_view', nStore);
  satir('purchase_success', nOde);
  satir('geri döndü (>1 gün)', herhangi);

  if (kurulumlar.length < MIN_KOHORT) {
    console.log(
      `\n  ⚠ Kohort ${kurulumlar.length} kurulum. ≥${MIN_KOHORT} olmadan bu sayılar` +
        ' KARAR DAYANAĞI değildir.',
    );
  }
  console.log('');
}

main()
  .catch(e => {
    console.error('HATA:', e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
