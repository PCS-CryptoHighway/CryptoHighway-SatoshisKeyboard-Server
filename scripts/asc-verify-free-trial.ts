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
      console.error(`🔴 ${next} → HTTP ${r.status}`);
      return out;
    }
    out.push(...(r.json?.data ?? []));
    const link: string | undefined = r.json?.links?.next;
    next = link ? link.replace(API, '') : null;
  }
  return out;
}

async function main(): Promise<void> {
  const t = token();
  const gruplar = await getAll(t, `/v1/apps/${APP_ID}/subscriptionGroups?limit=50`);

  const satirlar: Array<{ urun: string; ad: string; durum: string; teklif: string }> = [];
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
      if (teklifler.length > 0) {
        const turler = new Map<string, number>();
        for (const o of teklifler) {
          const a = o.attributes ?? {};
          const anahtar = `${a.offerMode ?? '?'} ${[a.numberOfPeriods, a.duration].filter(Boolean).join('×')}`;
          turler.set(anahtar, (turler.get(anahtar) ?? 0) + 1);
        }
        teklif = [...turler.entries()]
          .map(([k, n]) => `${k}  ×${n} ülke`)
          .join('  |  ');
      }
      satirlar.push({
        urun: s.attributes?.productId ?? s.id,
        ad: s.attributes?.name ?? '',
        durum: s.attributes?.state ?? '?',
        teklif,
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
}

main().catch(e => {
  console.error('🔴', e?.message ?? e);
  process.exit(1);
});
