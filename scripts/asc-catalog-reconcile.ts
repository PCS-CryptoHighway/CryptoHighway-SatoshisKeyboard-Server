/**
 * ASC ↔ YEREL KATALOG MUTABAKATI — SALT OKUR.
 *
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
 * Bu script o kapıdır. Üç soruyu Apple'a sorar ve yerel kaynakla karşılaştırır:
 *   1. Apple'da olup yerelde OLMAYAN ürün var mı? (hayalet SKU)
 *   2. Yerelde olup Apple'da OLMAYAN ürün var mı? (satılamaz ürün)
 *   3. Apple'da olup SATILABİLİR DURUMDA olmayan ürün var mı? (ölü buton)
 *
 * HİÇBİR ŞEY YAZMAZ. Yalnız GET; `ALLOW_WRITE` diye bir dalı yoktur.
 * Sır görmez: anahtar dosyadan okunur, JWT imzalanır, değer BASILMAZ.
 *
 * ⚠ İKİ SINIR — DÜRÜSTÇE YAZILIYOR, ÇÜNKÜ SÖYLEMEYEN KAPI YALAN SÖYLER:
 *
 *  1. FİYAT KARŞILAŞTIRILMAZ. ASC fiyatları `priceSchedule` ilişkisinden ayrı
 *     sorgu ister ve tier→para birimi eşlemesi ülkeye göre değişir; yanlış
 *     eşleme YANLIŞ ALARM üretir ve yanlış alarm kapıyı öldürür (bu deponun
 *     iki kez öğrendiği ders). Burada VARLIK ve DURUM denetlenir.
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

const API = 'https://api.appstoreconnect.apple.com';
const APP_ID = process.env.ASC_APP_ID ?? '6758083635'; // com.pcs.cryptohighway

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

  // ── RAPOR ───────────────────────────────────────────────────────────────
  console.log(`\n═══ APPLE'DA ${apple.size} ÜRÜN · YERELDE ${yerel.size} ÜRÜN\n`);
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
      console.log(
        `  🔴 ${pid}\n       SATILAMAZ — yerel tohumda VAR, Apple'da YOK  (${y.not})`,
      );
    }
  }

  console.log(
    ihlal === 0
      ? '\n═══ MUTABAKAT TEMİZ — her ürün iki tarafta da var ve Apple satabilir durumda.\n'
      : `\n═══ 🔴 ${ihlal} UYUŞMAZLIK — yukarıdaki 🔴 satırları.\n`,
  );
  console.log(
    '⚠ Bu script FİYAT karşılaştırmaz (gerekçe dosya başlığında). ' +
      'VARLIK ve DURUM denetlenir.\n',
  );
  process.exit(ihlal === 0 ? 0 : 1);
}

main().catch(e => {
  console.error('HATA:', e);
  process.exit(1);
});
