/**
 * APP STORE ERİŞİMİ — SALT OKUR (2026-08-22).
 *
 *   set -a && . ./secrets/asc-auth.env && set +a && npx tsx scripts/asc-reach-report.ts
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * NEDEN VAR
 *
 * Denklemin ilk terimi KURULUM. `asc-app-status.ts` "kapı açık mı" sorusunu
 * cevaplıyor; bu script "kapı açılınca KAÇ KİŞİ görebilir" sorusunu cevaplıyor.
 * İki farklı sayı ve ikincisi hiç ölçülmemişti:
 *
 *   · availableTerritories → uygulama KAÇ ÜLKE mağazasında listelenecek.
 *     Bir ülke eksikse o ülkenin organik trafiği SIFIRDIR ve bu bir kod
 *     kusuru olarak hiçbir yerde görünmez.
 *   · appInfoLocalizations / appStoreVersionLocalizations → listing KAÇ DİLDE.
 *     App Store anahtar kelime indeksi YERELLEŞTİRME BAŞINA tutulur; bir dil
 *     eklenmemişse o dilin arama hacminin tamamı erişilemezdir.
 *
 * HİÇBİR ŞEY YAZMAZ. Yalnız GET.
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
  return jwt.sign(
    { iss: issuerId, aud: 'appstoreconnect-v1', exp: Math.floor(Date.now() / 1000) + 900 },
    fs.readFileSync(keyPath),
    { algorithm: 'ES256', keyid: keyId },
  );
}

async function get(t: string, url: string) {
  const res = await fetch(API + url, { headers: { Authorization: `Bearer ${t}` } });
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : null };
}

async function main(): Promise<void> {
  const t = token();

  // ── ÜLKE ERİŞİMİ ─────────────────────────────────────────────────────────
  // ⚠ İKİ AYRI UÇ VAR ve biri 404 dönerse "0 ülke" YAZILMAZ — bilinmeyen,
  // sıfır değildir. Önce v2 (appAvailabilityV2), olmazsa v1 availableTerritories.
  const ulkeler: string[] = [];
  let kaynak = '';
  const av = await get(t, `/v1/apps/${APP_ID}/appAvailabilityV2`);
  const avId = av.json?.data?.id;
  if (avId) {
    kaynak = 'v2/appAvailabilities';
    let url: string | null = `/v2/appAvailabilities/${avId}/territoryAvailabilities?limit=200`;
    while (url) {
      const p: any = await get(t, url);
      for (const x of p.json?.data ?? []) {
        if (x.attributes?.available === true) ulkeler.push(x.id);
      }
      const next: string | undefined = p.json?.links?.next;
      url = next ? next.replace(API, '') : null;
    }
  } else {
    const v1: any = await get(t, `/v1/apps/${APP_ID}/availableTerritories?limit=200`);
    if (v1.status === 200) {
      kaynak = 'v1/availableTerritories';
      let url: string | null = `/v1/apps/${APP_ID}/availableTerritories?limit=200`;
      while (url) {
        const p: any = await get(t, url);
        for (const x of p.json?.data ?? []) ulkeler.push(x.id);
        const next: string | undefined = p.json?.links?.next;
        url = next ? next.replace(API, '') : null;
      }
    } else {
      kaynak = `🔴 ÖLÇÜLEMEDİ — v2:${av.status} v1:${v1.status}`;
    }
  }
  console.log('\n═══ ÜLKE ERİŞİMİ (availableTerritories)');
  console.log(`  kaynak             : ${kaynak}`);
  console.log(
    `  AÇIK ülke sayısı   : ${kaynak.startsWith('🔴') ? 'ÖLÇÜLEMEDİ' : ulkeler.length}`,
  );
  if (ulkeler.length) console.log(`  örnek              : ${ulkeler.slice(0, 12).join(' ')} …`);

  // ── DİL ERİŞİMİ ──────────────────────────────────────────────────────────
  const infos = await get(t, `/v1/apps/${APP_ID}/appInfos`);
  const infoId = infos.json?.data?.[0]?.id;
  const il = infoId ? await get(t, `/v1/appInfos/${infoId}/appInfoLocalizations?limit=50`) : null;
  const infoDilleri = (il?.json?.data ?? []).map((x: any) => x.attributes.locale);

  const vs = await get(t, `/v1/apps/${APP_ID}/appStoreVersions?limit=1`);
  const vId = vs.json?.data?.[0]?.id;
  const vl = vId
    ? await get(t, `/v1/appStoreVersions/${vId}/appStoreVersionLocalizations?limit=50`)
    : null;
  const surumDilleri = (vl?.json?.data ?? []).map((x: any) => x.attributes.locale);

  // ── KAPIDAKİ TABELA — canlı ad/alt başlık (keşif kelimesi burada yaşar) ──
  console.log('\n═══ CANLI VİTRİN METNİ (App Store’dan okundu)');
  for (const l of il?.json?.data ?? []) {
    const a = l.attributes;
    console.log(`  [${String(a.locale).padEnd(6)}] name     : ${JSON.stringify(a.name)}`);
    console.log(`  [${String(a.locale).padEnd(6)}] subtitle : ${JSON.stringify(a.subtitle)}`);
  }

  console.log('\n═══ DİL ERİŞİMİ (listing yerelleştirmeleri)');
  console.log(`  appInfo dilleri    : ${infoDilleri.length}  [${infoDilleri.join(', ')}]`);
  console.log(`  sürüm dilleri      : ${surumDilleri.length}  [${surumDilleri.join(', ')}]`);

  // ── ANAHTAR KELİME İNDEKSİ — dil başına 100 karakter ─────────────────────
  console.log('\n═══ ANAHTAR KELİME ALANI (dil başına 100 karakter)');
  for (const l of vl?.json?.data ?? []) {
    const a = l.attributes;
    const kw = a.keywords ?? '';
    console.log(
      `  [${String(a.locale).padEnd(6)}] keywords ${String(kw.length).padStart(3)}/100 · ` +
        `promo ${String((a.promotionalText ?? '').length).padStart(3)}/170 · ` +
        `desc ${String((a.description ?? '').length).padStart(4)}/4000`,
    );
    // Uzunluk "aynı mı"yı söylemez — canlı dize BASILIR ki spec ile göz göze
    // karşılaştırılabilsin (bu depoda bir yazım hatası bir tur boyunca kaçtı).
    console.log(`           └─ ${JSON.stringify(kw)}`);
  }

  console.log(
    `\n  ⇒ toplam indekslenen anahtar kelime alanı: ` +
      `${surumDilleri.length} dil × 100 karakter\n`,
  );
}

main().catch(e => {
  console.error('🔴', e?.message ?? e);
  process.exit(1);
});
