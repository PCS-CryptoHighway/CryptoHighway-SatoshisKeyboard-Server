/**
 * FREE TRIAL NÖBETİ — SALT OKUR (2026-08-18).
 *
 *   set -a && . secrets/asc-auth.env && set +a && npx tsx scripts/asc-verify-free-trial.ts
 *
 * ═══ NEDEN VAR ════════════════════════════════════════════════════════════
 * The Reader dört aboneliğe Free Trial kurduğunu söyledi. Bu deponun kayıtlı
 * dersi: **söz kanıt değildir** — `asc-resubmit.ts` bir kez "gönderdim" dedi
 * ve göndermemişti, `testflight.sh` "yüklendi" dedi ve Apple henüz işlememişti.
 * Bu yüzden burada Apple'ın KENDİSİNE sorulur.
 *
 * Ve doğrulanan şey "bir teklif var mı" değil, **DOĞRU TÜRDE mi**:
 *   · `FREE_TRIAL`   → ilk periyot hiç tahsil edilmez  ✅ istenen
 *   · `PAY_AS_YOU_GO` / `PAY_UP_FRONT` → indirimli AMA ÜCRETLİ giriş
 * İkincisi seçilseydi ilk N yenileme farklı fiyattan gelir ve
 * `Purchase.priceUsd` gerçek geliri YANLIŞ kaydederdi (Ö-2 hattı).
 *
 * ⚠ SINIR — dürüstçe yazılıyor: teklifin ÜLKE kapsamı burada sayılır ama
 * "tüm ülkeler" iddiası doğrulanmaz (ASC ülke listesi ayrı bir koleksiyon ve
 * eksik eşleme YANLIŞ ALARM üretir; yanlış alarm kapıyı öldürür — bu deponun
 * iki kez öğrendiği ders). Sayı basılır, yorum Reader'a bırakılır.
 *
 * HİÇBİR ŞEY YAZMAZ. Yalnız GET; `ALLOW_WRITE` diye bir dalı yoktur.
 *
 * ═══ AYRIŞMA KAPISI — 2026-08-22'de EKLENDİ ═══════════════════════════════
 * KUSUR NEYDİ: bu script Apple'ın gerçeğini biliyordu, iOS deposundaki
 * `.storekit` yerel yapılandırması KENDİ gerçeğini taşıyordu ve İKİSİNİ
 * KARŞILAŞTIRAN HİÇBİR ŞEY YOKTU. Ölçüldü: bu dosyada `storekit` 0 isabet,
 * iOS'taki `tools/storekit/catalog_parity.py` yalnız kimlik + fiyat bakıyor.
 * NASIL GÖRÜNÜYORDU: ASC 4/4 FREE_TRIAL derken `.storekit`te dört abonelikte
 * de `introductoryOffer: null`'dı — iki taraf da kendi içinde "yeşil"di.
 * Ayrışma yalnız İKİSİ YAN YANA KONUNCA görünür.
 *
 * NEDEN BURAYA: ASC gerçeğini zaten yalnız bu script çekiyor. Karşılaştırma
 * eklenen TEK şeydir; yazma yoktur, yukarıdaki mühür korunur.
 *
 * ⚠ VAKUM: "karşılaştıramadım" ile "ayrışma yok" ASLA aynı şekle sahip
 * olmamalı. Kimlik yoksa, HTTP hata dönerse, dosya verilmezse ya da
 * ayrıştırılamazsa çıkış kodu ≠ 0 ve sebep ADIYLA basılır.
 *
 * Karşılaştırılacak dosya ENV ile verilir (sabit kodlanmaz):
 *   STOREKIT_FILE=~/Documents/CryptoHighwayIOS/CryptoHighway/CryptoHighwaySynced.storekit
 */
import fs from 'fs';
import path from 'path';
import jwt from 'jsonwebtoken';

const API = 'https://api.appstoreconnect.apple.com';
const APP_ID = process.env.ASC_APP_ID ?? '6758083635';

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

async function getAll(t: string, url: string): Promise<any[]> {
  const out: any[] = [];
  let next: string | null = url;
  while (next) {
    const r: { status: number; json: any } = await get(t, next);
    if (r.status !== 200) {
      // 🔴 VAKUM (2026-08-22'de kapatıldı): burada eskiden `return out`
      // vardı — YARIM liste, TAM listeyle aynı şekle sahipti. 401/403
      // dönen bir çağrı "teklif yok" diye okunur, script yine exit 0
      // verirdi. "Apple cevap vermedi" ile "teklif yok" AYNI ŞEY DEĞİLDİR.
      throw new Error(`ASC çağrısı başarısız: ${next} → HTTP ${r.status}`);
    }
    out.push(...(r.json?.data ?? []));
    const link: string | undefined = r.json?.links?.next;
    next = link ? link.replace(API, '') : null;
  }
  return out;
}

// ═══ ASC ENUM → StoreKit yapılandırma şeması ═══════════════════════════════
// Eşlenmeyen bir değer SESSİZCE geçmez: bilinmeyen enum ADIYLA rapor edilir.
// (Apple yeni bir süre eklerse kapı "bilmiyorum" der, "eşit" demez.)
const SURE_HARITASI: Record<string, string> = {
  ONE_DAY: 'P1D',
  THREE_DAYS: 'P3D',
  ONE_WEEK: 'P1W',
  TWO_WEEKS: 'P2W',
  ONE_MONTH: 'P1M',
  TWO_MONTHS: 'P2M',
  THREE_MONTHS: 'P3M',
  SIX_MONTHS: 'P6M',
  ONE_YEAR: 'P1Y',
};
const MOD_HARITASI: Record<string, string> = {
  FREE_TRIAL: 'free',
  PAY_AS_YOU_GO: 'payAsYouGo',
  PAY_UP_FRONT: 'payUpFront',
};

type YerelTeklif = {
  paymentMode: unknown;
  subscriptionPeriod: unknown;
  numberOfPeriods: unknown;
} | null;

/**
 * `.storekit` dosyasından productID → introductoryOffer haritası.
 * Dosya okunamaz/ayrıştırılamazsa FIRLATIR — sessiz boş harita, "ayrışma
 * yok" sonucunu taklit ederdi.
 */
function storekitTeklifleri(yol: string): Map<string, YerelTeklif> {
  const ham = fs.readFileSync(yol, 'utf8');
  const d = JSON.parse(ham);
  const harita = new Map<string, YerelTeklif>();
  for (const g of d.subscriptionGroups ?? []) {
    for (const s of g.subscriptions ?? []) {
      if (s.productID) harita.set(s.productID, s.introductoryOffer ?? null);
    }
  }
  if (harita.size === 0) {
    throw new Error(`${path.basename(yol)} içinde HİÇ abonelik yok — ayrıştırıcı ya da dosya bozuk.`);
  }
  return harita;
}

async function main(): Promise<void> {
  const t = token();
  const gruplar = await getAll(t, `/v1/apps/${APP_ID}/subscriptionGroups?limit=50`);

  // `kombin`: ülke boyutu DÜŞÜRÜLMÜŞ ayrık teklif şekilleri. `.storekit`in
  // ülke kavramı yoktur; karşılaştırma ancak bu düzeyde dürüst olabilir.
  // Birden çok ayrık şekil çıkarsa bu KENDİ BAŞINA bulgudur — tek bir yerel
  // alan onları temsil edemez.
  const satirlar: Array<{
    urun: string;
    ad: string;
    durum: string;
    teklif: string;
    kombin: Array<{ mod: string; sure: string; sayi: unknown }>;
  }> = [];
  for (const g of gruplar) {
    const abonelikler = await getAll(
      t,
      `/v1/subscriptionGroups/${g.id}/subscriptions?limit=200&fields[subscriptions]=productId,name,state`,
    );
    for (const s of abonelikler) {
      const teklifler = await getAll(
        t,
        `/v1/subscriptions/${s.id}/introductoryOffers?limit=50`,
      );
      // ⚠ APPLE HER ÜLKE İÇİN AYRI KAYIT TUTUYOR — ham satır basmak
      // yanıltır (ilk yazımda 40+ özdeş satır bastı). Kayıtlar TÜRE göre
      // SINIFLANDIRILIR; ülke sayısı ayrı bir sütun olur.
      let teklif = '—  TEKLİF YOK';
      const kombin: Array<{ mod: string; sure: string; sayi: unknown }> = [];
      if (teklifler.length > 0) {
        const turler = new Map<string, number>();
        const gorulen = new Map<string, { mod: string; sure: string; sayi: unknown }>();
        for (const o of teklifler) {
          const a = o.attributes ?? {};
          const anahtar = `${a.offerMode ?? '?'} ${[a.numberOfPeriods, a.duration].filter(Boolean).join('×')}`;
          turler.set(anahtar, (turler.get(anahtar) ?? 0) + 1);
          if (!gorulen.has(anahtar)) {
            gorulen.set(anahtar, {
              mod: String(a.offerMode ?? '?'),
              sure: String(a.duration ?? '?'),
              sayi: a.numberOfPeriods,
            });
          }
        }
        teklif = [...turler.entries()]
          .map(([k, n]) => `${k}  ×${n} ülke`)
          .join('  |  ');
        kombin.push(...gorulen.values());
      }
      satirlar.push({
        urun: s.attributes?.productId ?? s.id,
        ad: s.attributes?.name ?? '',
        durum: s.attributes?.state ?? '?',
        teklif,
        kombin,
      });
    }
  }

  satirlar.sort((a, b) => a.urun.localeCompare(b.urun));
  console.log('\n═══ ABONELİK × GİRİŞ TEKLİFİ (Apple\'ın kendi kaydı) ═══\n');
  for (const r of satirlar) {
    const isaret = r.teklif.includes('FREE_TRIAL') ? '✅' : r.teklif.startsWith('—') ? '🔴' : '⚠️';
    console.log(`${isaret} ${r.urun.padEnd(42)} ${r.durum.padEnd(18)} ${r.teklif}`);
  }

  const toplam = satirlar.length;
  const serbest = satirlar.filter(r => r.teklif.includes('FREE_TRIAL')).length;
  const yanlisTur = satirlar.filter(r => !r.teklif.startsWith('—') && !r.teklif.includes('FREE_TRIAL')).length;
  console.log(
    `\nÖZET: ${serbest}/${toplam} abonelikte FREE_TRIAL` +
      (yanlisTur > 0 ? `  ·  🔴 ${yanlisTur} tanesinde ÜCRETLİ giriş teklifi var` : ''),
  );
  if (serbest !== toplam) {
    console.log(
      'ℹ️  Eksik olanlar için: ASC → ilgili abonelik → Subscription Pricing →\n' +
        '   Introductory Offers → (+) → Free → süre → All Countries.',
    );
  }

  // 🔴 VAKUM: ASC hiç abonelik döndürmediyse "0/0" bir BAŞARI değildir.
  if (toplam === 0) {
    console.error('\n🔴 VAKUM: ASC hiç abonelik döndürmedi — kimlik/uygulama kimliği yanlış olabilir.');
    console.error('   "Sıfır abonelikte sorun yok" cümlesi anlamsızdır.');
    process.exit(1);
  }

  // ═══ AYRIŞMA KAPISI — ASC ↔ .storekit ══════════════════════════════════
  const skYol = process.env.STOREKIT_FILE;
  if (!skYol) {
    console.error('\n🔴 AYRIŞMA KAPISI KOŞMADI: STOREKIT_FILE verilmedi.');
    console.error('   Karşılaştırma YAPILMADI — bu "ayrışma yok" DEĞİLDİR.');
    console.error('   Örn: STOREKIT_FILE=~/Documents/CryptoHighwayIOS/CryptoHighway/CryptoHighwaySynced.storekit');
    process.exit(1);
  }
  const cozulmus = skYol.startsWith('~')
    ? path.join(process.env.HOME ?? '', skYol.slice(1))
    : path.resolve(skYol);
  if (!fs.existsSync(cozulmus)) {
    console.error(`\n🔴 AYRIŞMA KAPISI KOŞMADI: dosya yok → ${cozulmus}`);
    process.exit(1);
  }

  const yerel = storekitTeklifleri(cozulmus); // bozuksa FIRLATIR (sessiz boş harita yok)
  console.log(`\n═══ AYRIŞMA: ASC ↔ ${path.basename(cozulmus)} (${yerel.size} abonelik) ═══\n`);

  const farklar: string[] = [];
  for (const r of satirlar) {
    const y = yerel.get(r.urun);

    // ASC'de teklif var, yerelde YOK → simülatör denemeyi hiç göremez.
    if (r.kombin.length === 0) {
      if (y) farklar.push(`${r.urun}: ASC'de teklif YOK ama .storekit'te VAR — yerel UYDURMA gösterir.`);
      continue;
    }
    if (r.kombin.length > 1) {
      farklar.push(
        `${r.urun}: ASC'de ${r.kombin.length} FARKLI teklif şekli var (ülkeye göre) — ` +
          'tek bir yerel alan bunu temsil EDEMEZ; elle karar gerekir.',
      );
      continue;
    }
    if (!y) {
      farklar.push(
        `${r.urun}: ASC'de ${r.kombin[0].mod} ${r.kombin[0].sure} var, ` +
          '.storekit\'te introductoryOffer NULL — simülatörde deneme satırı DOĞMAZ.',
      );
      continue;
    }

    const { mod, sure, sayi } = r.kombin[0];
    const beklenenMod = MOD_HARITASI[mod];
    const beklenenSure = SURE_HARITASI[sure];
    // Bilinmeyen enum SESSİZCE "eşit" sayılmaz.
    if (!beklenenMod) farklar.push(`${r.urun}: ASC offerMode bilinmiyor → ${mod} (eşleme tablosu güncellenmeli).`);
    if (!beklenenSure) farklar.push(`${r.urun}: ASC duration bilinmiyor → ${sure} (eşleme tablosu güncellenmeli).`);
    if (beklenenMod && y.paymentMode !== beklenenMod) {
      farklar.push(`${r.urun}: paymentMode ASC=${mod}→${beklenenMod} · yerel=${String(y.paymentMode)}`);
    }
    if (beklenenSure && y.subscriptionPeriod !== beklenenSure) {
      farklar.push(`${r.urun}: süre ASC=${sure}→${beklenenSure} · yerel=${String(y.subscriptionPeriod)}`);
    }
    if (sayi !== undefined && sayi !== null && y.numberOfPeriods !== sayi) {
      farklar.push(`${r.urun}: numberOfPeriods ASC=${String(sayi)} · yerel=${String(y.numberOfPeriods)}`);
    }
  }

  // ASC'de olmayan ama yerelde duran abonelikler de bir ayrışmadır.
  const ascKimlikleri = new Set(satirlar.map(r => r.urun));
  for (const [pid, t] of yerel) {
    if (!ascKimlikleri.has(pid) && t) {
      farklar.push(`${pid}: .storekit'te teklif var ama ASC bu aboneliği hiç bilmiyor.`);
    }
  }

  if (farklar.length === 0) {
    console.log('✅ AYRIŞMA YOK — yerel yapılandırma Apple\'ın kaydıyla aynı teklifi tarif ediyor.');
    console.log('   ⚠ `.storekit` YALNIZ simülatör/StoreKit-test içindir; canlı satın almayı etkilemez.');
  } else {
    for (const f of farklar) console.log(`🔴 ${f}`);
    console.log(`\n🔴 ${farklar.length} AYRIŞMA — yerel koşum Apple'ın gerçeğini göstermiyor.`);
  }

  if (farklar.length > 0 || serbest !== toplam) process.exit(1);
}

main().catch(e => {
  console.error('🔴', e?.message ?? e);
  process.exit(1);
});
