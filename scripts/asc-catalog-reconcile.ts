/**
 * ASC ↔ YEREL KATALOG MUTABAKATI — SALT OKUR.
 *
 *   npm run kapi:asc     ← KANONİK YOL. Kimliği kendi source eder; yayın öncesi
 *                          ZORUNLU kapıdır (READER_RUNBOOK.md §4k).
 *
 * Elle koşmak gerekirse (aynı şey):
 *   set -a && . secrets/asc-auth.env && set +a && npx tsx scripts/asc-catalog-reconcile.ts
 *
 * ═══ NEDEN VAR: KALKANIN KAYITLI KÖR NOKTASI ══════════════════════════════
 * `storefront-guard` kataloğu denetler ama YALNIZ BACKEND'e bakar. Planın
 * kendi cümlesi: *"'backend hazır' ile 'Apple satabilir' AYNI ŞEY DEĞİL.
 * Kalkanın kör noktası budur."* Ve o kör nokta İKİ KEZ ısırdı:
 *   · `pack.starter` ($4.99) backend'de satılabilir TEK paketti ve Apple
 *     tarafında EKSİKTİ — kataloğun nakit tarafı fiilen kapalıydı;
 *   · `gold_tier2` ASC'de "5.000 Gold" derken sunucu 7.500 veriyordu.
 * İkisi de aylarca görünmedi çünkü hiçbir kapı ASC durumunu OKUMUYORDU.
 *
 * Bu script o kapıdır. Beş soruyu sorar ve ÜÇ kaynağı karşılaştırır
 * (Apple ASC · repo tohumu · `catalog-prices.config.ts`):
 *   1. Apple'da olup yerelde OLMAYAN ürün var mı? (hayalet SKU)
 *   2. Yerelde olup Apple'da OLMAYAN ürün var mı? (satılamaz ürün)
 *   3. Apple'da olup SATILABİLİR DURUMDA olmayan ürün var mı? (ölü buton)
 *   4. Apple'ın SATABİLDİĞİ ve reponun tohumladığı bir ürünün FİYAT KAYDI
 *      eksik mi? (2026-08-17'de ÜÇ SKU'da yaşandı — aşağıda)
 *   5. Fiyat tablosunda olup Apple'ın HİÇ TANIMADIĞI bir SKU var mı?
 *
 * ═══ 4. ve 5. SORU NEDEN EKLENDİ (PK-ekonomi-13) ══════════════════════════
 * Kusur: bu script iki kaynağı (Apple ↔ tohum) karşılaştırıyordu ama ÜÇÜNCÜ
 * kaynağa — fiyatın TEK GERÇEK KAYNAĞI olduğunu iddia eden
 * `catalog-prices.config.ts`'e — hiç bakmıyordu. O boşluğun bedeli ÖLÇÜLDÜ:
 * `pack.starter099` · `pack.hpremium.s1` · `pack.hpremium.s2` prod'da AKTİF
 * ve Apple satıyorken haritada YOKTU; seeder ile backfill YALNIZ o haritayı
 * gezdiği için yeni kurulan her ortam bu üçünü `defaultPrice 0 · P1X` doğuruyor,
 * `backfill-store-prices.ts` de onları HİÇ düzeltmiyordu. İki tarafı da temiz
 * olan bir SKU üçüncü tarafta sessizce fiyatsız kalabiliyordu — ve hiçbir kapı
 * bakmıyordu. (Kaynak: aynı dosyanın kendi `🔴 2026-08-17` bloğu.)
 *
 * NEDEN SAYI DEĞİL KÜME KARŞILAŞTIRILIYOR: "12 = 12" eşitliği bir TAKAS'ı
 * (bir SKU eklendi + bir SKU düştü) gizler; aracın başarısızlığı başarısıyla
 * aynı şekle bürünür. Bu yüzden sayılar AYRI AYRI BASILIR ama hüküm KÜME
 * FARKINDAN verilir ve eksik SKU ADIYLA yazılır.
 *
 * HİÇBİR ŞEY YAZMAZ. Yalnız GET; `ALLOW_WRITE` diye bir dalı yoktur.
 * Sır görmez: anahtar dosyadan okunur, JWT imzalanır, değer BASILMAZ.
 *
 * ⚠ İKİ SINIR — DÜRÜSTÇE YAZILIYOR, ÇÜNKÜ SÖYLEMEYEN KAPI YALAN SÖYLER:
 *
 *  1. FİYAT DEĞERİ KARŞILAŞTIRILMAZ. ASC fiyatları `priceSchedule` ilişkisinden
 *     ayrı sorgu ister ve tier→para birimi eşlemesi ülkeye göre değişir; yanlış
 *     eşleme YANLIŞ ALARM üretir ve yanlış alarm kapıyı öldürür (bu deponun
 *     iki kez öğrendiği ders). Burada VARLIK ve DURUM denetlenir — 4./5. soru
 *     da fiyatın DEĞERİNİ değil KAYDININ VARLIĞINI sorar; $4,99 mu $9,99 mu
 *     olduğuna bu kapı ASLA karışmaz.
 *
 *  2. "YEREL" = REPO TOHUMU, PROD DB DEĞİL. Karşılaştırma
 *     `storeproduct.seed.json` + `packdefinition.seed.json` ile yapılır. Yani
 *     bu script şunu sorar: *"repo, Apple'daki her üründen haberdar mı ve
 *     tersi?"* — YAPISAL bir soru. Çıktıdaki `active=` değeri TOHUMUN değeri;
 *     prod'daki canlı değer FARKLI olabilir ve olması normaldir (örn.
 *     `season_2__premium_pass` tohumda `active=false` doğar — açılış bir
 *     KARARDIR — ama prod'da 2026-08-16'da açıldı ve `true`). Canlı durum
 *     `storefront-guard` + `/health` işidir; bu script onun GÖREMEDİĞİ
 *     tarafı (Apple) görür. İkisi birlikte tam resmi verir.
 */

import fs from 'fs';
import path from 'path';
import jwt from 'jsonwebtoken';
// ÜÇÜNCÜ KAYNAK — fiyatın "tek gerçek kaynağı". `backfill-store-prices.ts` ve
// `src/seed/start.ts` de AYNI dosyayı okur; ikiz sözlük yaratılmıyor.
import { USD_BY_APPLE_PRODUCT_ID } from '../src/features/store-product/catalog-prices.config';

const API = 'https://api.appstoreconnect.apple.com';
const APP_ID = process.env.ASC_APP_ID ?? '6758083635'; // com.pcs.cryptohighway

/**
 * ÖLÇÜM KIRIK MI? — kapının BAŞARISIZLIĞINI BAŞARISINDAN ayıran bayrak.
 *
 * KUSUR (bu turda kapatıldı): `getAll` HTTP hatasında yalnız `console.error`
 * basıp O ANA KADAR TOPLADIĞINI döndürüyordu. Kimlik çürükse / ağ yoksa
 * Apple tarafı BOŞ dönüyor, `yerel` ise repodan okunduğu için hep dolu —
 * sonuç: script 12 ürünü de "🔴 SATILAMAZ — Apple'da YOK" diye raporluyordu.
 * exit 1 doğruydu ama TEŞHİS UYDURMAYDI: Apple'da eksik ürün yoktu, ÖLÇÜM
 * YAPILAMAMIŞTI. Sayfalama ortasında kopan bir istek ise DAHA SİNSİ — yarım
 * liste "eksik ürün" gibi görünür. Boş/yarım liste TEMİZ DEĞİLDİR ve
 * "SATILAMAZ" DA DEĞİLDİR; ÖLÇÜLEMEDİ'dir.
 */
let olcumKirik = false;

function token(): string {
  const keyId = process.env.ASC_KEY_ID;
  const issuerId = process.env.ASC_ISSUER_ID;
  if (!keyId || !issuerId) {
    console.error('🔴 ASC_KEY_ID / ASC_ISSUER_ID yok — auth env dosyasını source et.');
    process.exit(1);
  }
  const keyPath = path.resolve(
    process.cwd(),
    process.env.ASC_KEY_PATH ?? `secrets/AuthKey_${keyId}.p8`,
  );
  if (!fs.existsSync(keyPath)) {
    console.error(`🔴 Anahtar dosyası yok: ${keyPath}`);
    process.exit(1);
  }
  return jwt.sign(
    { iss: issuerId, aud: 'appstoreconnect-v1', exp: Math.floor(Date.now() / 1000) + 900 },
    fs.readFileSync(keyPath),
    { algorithm: 'ES256', keyid: keyId },
  );
}

async function get(t: string, url: string): Promise<{ status: number; json: any }> {
  const res = await fetch(API + url, { headers: { Authorization: `Bearer ${t}` } });
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : null };
}

/** Sayfalanmış ASC koleksiyonunu sonuna kadar toplar. */
async function getAll(t: string, url: string): Promise<any[]> {
  const out: any[] = [];
  let next: string | null = url;
  while (next) {
    const r: { status: number; json: any } = await get(t, next);
    if (r.status !== 200) {
      console.error(`🔴 ${next} → HTTP ${r.status}`);
      olcumKirik = true; // yarım liste "eksik ürün" diye okunmasın — bkz. `olcumKirik`
      return out;
    }
    out.push(...(r.json?.data ?? []));
    const link: string | undefined = r.json?.links?.next;
    next = link ? link.replace(API, '') : null;
  }
  return out;
}

const oku = <T>(p: string): T =>
  JSON.parse(fs.readFileSync(path.resolve(process.cwd(), p), 'utf-8')) as T;

/** Apple'da "satılabilir" sayılan durumlar. */
const SATILABILIR = new Set(['APPROVED', 'READY_TO_SUBMIT', 'WAITING_FOR_REVIEW', 'IN_REVIEW']);

async function main(): Promise<void> {
  const t = token();

  // ── YEREL KAYNAK ────────────────────────────────────────────────────────
  const urunler = oku<Array<{ appleProductId: string; status?: string }>>(
    'src/seed/storeproduct.seed.json',
  );
  const packler = oku<Array<{ key: string; appleProductId: string; active?: boolean }>>(
    'src/seed/packdefinition.seed.json',
  );
  const yerel = new Map<string, { kaynak: string; not: string }>();
  for (const u of urunler) {
    yerel.set(u.appleProductId, { kaynak: 'storeproduct.seed', not: u.status ?? 'ACTIVE' });
  }
  for (const p of packler) {
    const v = yerel.get(p.appleProductId);
    const not = `pack:${p.key} active=${p.active ?? false}`;
    yerel.set(p.appleProductId, {
      kaynak: v ? v.kaynak + '+pack' : 'packdefinition.seed',
      not: v ? `${v.not} · ${not}` : not,
    });
  }

  // ── APPLE TARAFI ────────────────────────────────────────────────────────
  const iaps = await getAll(
    t,
    `/v1/apps/${APP_ID}/inAppPurchasesV2?limit=200&fields[inAppPurchases]=productId,name,state,inAppPurchaseType`,
  );
  const gruplar = await getAll(t, `/v1/apps/${APP_ID}/subscriptionGroups?limit=50`);
  const abonelikler: any[] = [];
  for (const g of gruplar) {
    abonelikler.push(
      ...(await getAll(
        t,
        `/v1/subscriptionGroups/${g.id}/subscriptions?limit=200&fields[subscriptions]=productId,name,state`,
      )),
    );
  }

  const apple = new Map<string, { ad: string; durum: string; tip: string }>();
  for (const i of iaps) {
    apple.set(i.attributes?.productId, {
      ad: i.attributes?.name ?? '',
      durum: i.attributes?.state ?? '?',
      tip: i.attributes?.inAppPurchaseType ?? 'IAP',
    });
  }
  for (const s of abonelikler) {
    apple.set(s.attributes?.productId, {
      ad: s.attributes?.name ?? '',
      durum: s.attributes?.state ?? '?',
      tip: 'SUBSCRIPTION',
    });
  }

  // ── VAKUM KAPISI — HÜKÜMDEN ÖNCE ────────────────────────────────────────
  // "Boş liste temiz değildir" ve boş liste "hepsi satılamaz" da değildir.
  // Bu üç satır olmadan çürük kimlik/ağ hatası 12 UYDURMA ihlal üretiyordu.
  if (olcumKirik || apple.size === 0) {
    console.error(
      `\n═══ 🔴 ÖLÇÜLEMEDİ — Apple tarafı okunamadı ` +
        `(dönen ürün: ${apple.size}${olcumKirik ? ', en az bir istek 200 DÖNMEDİ' : ''}).\n` +
        `    Bu TEMİZ demek DEĞİLDİR ve "ürün Apple'da yok" demek de DEĞİLDİR.\n` +
        `    Sırayla bak: ASC_KEY_ID / ASC_ISSUER_ID doğru mu · anahtar süresi ` +
        `dolmuş mu · ağ var mı.\n`,
    );
    process.exit(1);
  }

  // ── RAPOR ───────────────────────────────────────────────────────────────
  // ÜÇ sayı AYRI AYRI basılır (hangi tarafın kaydığı tek bakışta görünsün),
  // ama hüküm sayı eşitliğinden DEĞİL küme farkından verilir.
  const fiyatliler = new Set(Object.keys(USD_BY_APPLE_PRODUCT_ID));
  console.log(
    `\n═══ APPLE'DA ${apple.size} ÜRÜN · YERELDE ${yerel.size} ÜRÜN · ` +
      `FİYAT KATALOĞUNDA ${fiyatliler.size} ÜRÜN\n`,
  );
  const hepsi = [...new Set([...apple.keys(), ...yerel.keys()])].sort();
  let ihlal = 0;

  for (const pid of hepsi) {
    const a = apple.get(pid);
    const y = yerel.get(pid);
    if (a && y) {
      const ok = SATILABILIR.has(a.durum);
      if (!ok) ihlal++;
      console.log(
        `  ${ok ? '✅' : '🔴'} ${pid}\n` +
          `       Apple: ${a.durum} (${a.tip})  ·  Yerel: ${y.not}`,
      );
    } else if (a && !y) {
      ihlal++;
      console.log(
        `  🔴 ${pid}\n       HAYALET SKU — Apple'da VAR, yerel tohumda YOK` +
          `  (Apple: ${a.durum})`,
      );
    } else if (!a && y) {
      ihlal++;
      console.log(`  🔴 ${pid}\n       SATILAMAZ — yerel tohumda VAR, Apple'da YOK  (${y.not})`);
    }
  }

  // ── 4./5. SORU — FİYAT KAYDI MUTABAKATI ─────────────────────────────────
  // Kapsam BİLEREK DAR: yanlış alarm kapıyı öldürür (dosya başlığındaki ders).
  //   · İHLAL-4 = Apple SATABİLİYOR **ve** repo TOHUMLUYOR **ama** fiyat kaydı
  //     YOK. 2026-08-17'de tam olarak bu yaşandı (üç SKU). Böyle bir ürün yeni
  //     kurulan ortamda ya `defaultPrice 0 · P1X` doğar ya da `seedStatusFor`
  //     onu INACTIVE'e düşürür — Apple ise onu satmaya DEVAM eder. İki taraf da
  //     ayrı ayrı "temiz" görünürken para tarafı sessizce ayrışır.
  //   · İHLAL-5 = fiyat kaydı VAR **ama** Apple o SKU'yu HİÇ tanımıyor. Ölü
  //     fiyat satırı: `segment.service.ts` ömür-boyu harcamayı onun üzerinden
  //     sayar, Apple'ın hiç satamadığı bir üründen gelir varsayar.
  // Apple'da olup repoda hiç olmayan SKU burada TEKRAR sayılmaz — yukarıdaki
  // "HAYALET SKU" dalı onu zaten yakaladı; çift sayım paydayı şişirir.
  const fiyatiYok = [...apple.keys()]
    .filter(pid => SATILABILIR.has(apple.get(pid)!.durum) && yerel.has(pid) && !fiyatliler.has(pid))
    .sort();
  const oluFiyat = [...fiyatliler].filter(pid => !apple.has(pid)).sort();

  if (fiyatiYok.length || oluFiyat.length) {
    console.log('  ── FİYAT KATALOĞU (catalog-prices.config.ts) ─────────────');
    for (const pid of fiyatiYok) {
      ihlal++;
      console.log(
        `  🔴 ${pid}\n       FİYATSIZ — Apple satabiliyor (${apple.get(pid)!.durum}) ve repo` +
          ` tohumluyor, ama USD_BY_APPLE_PRODUCT_ID'de YOK`,
      );
    }
    for (const pid of oluFiyat) {
      ihlal++;
      console.log(
        `  🔴 ${pid}\n       ÖLÜ FİYAT — USD_BY_APPLE_PRODUCT_ID'de VAR, Apple bu SKU'yu` +
          ` HİÇ tanımıyor`,
      );
    }
    console.log('');
  }

  console.log(
    ihlal === 0
      ? '\n═══ MUTABAKAT TEMİZ — her ürün ÜÇ tarafta da var ve Apple satabilir durumda.\n'
      : `\n═══ 🔴 ${ihlal} UYUŞMAZLIK — yukarıdaki 🔴 satırları.\n`,
  );
  console.log(
    '⚠ Bu script fiyatın DEĞERİNİ karşılaştırmaz (gerekçe dosya başlığında); ' +
      'VARLIK · DURUM · FİYAT KAYDININ VARLIĞI denetlenir.\n',
  );
  process.exit(ihlal === 0 ? 0 : 1);
}

main().catch(e => {
  console.error('HATA:', e);
  process.exit(1);
});
