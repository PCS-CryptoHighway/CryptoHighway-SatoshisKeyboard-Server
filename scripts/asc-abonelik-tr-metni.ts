/**
 * ABONELİKLERİN TÜRKÇE MAĞAZA METNİ — ön kontrol + tek komut (2026-09-17 · hüküm 21.277).
 *
 *   ölçüm (HİÇBİR ŞEY YAZMAZ, varsayılan):
 *     npm run kapi:abonelik-tr
 *   gerçek yazım (READER-EL):
 *     ALLOW_WRITE=1 npm run kapi:abonelik-tr
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * 2026-09-17'de `kapi:urun-metni` ilk kez canlı metni okudu ve şunu buldu:
 * dört aboneliğin de YALNIZ `en-US` yerelleştirmesi var. Gold paketlerinin
 * `tr` metni VAR, aboneliklerin YOK. Oyun TR+US'te yayında.
 *
 * ⚠ KAPSAM DÜRÜSTÇE: uygulama StoreKit'in ürün metnini EKRANA BASMIYOR
 * (kademe kartları `subs.*` dizelerinden gelir). Bu metnin görüldüğü iki yer:
 *   · App Store ürün sayfası (abonelik listesi)
 *   · iOS Ayarlar → Abonelikler (oyuncunun iptal/yönetim ekranı)
 * Yani bu bir paywall işi değil, SAHİCİLİK ve güven işidir: Türk oyuncu
 * ödediği şeyin adını kendi dilinde görmeli.
 *
 * ═══ METNİN KURALLARI (üçü de ÖLÇÜLMÜŞ, uydurulmamış) ════════════════════
 * 1. `description` EN FAZLA 55 KARAKTER. Apple'a sorularak öğrenildi
 *    ("Max number of characters is (55)") — `asc-fix-subscription-copy.ts`
 *    ilk yazımında dört PATCH de 409 TOO_LONG döndü ve hiçbiri yazılmadı.
 * 2. `name` EN FAZLA 30 KARAKTER (ASC alan sınırı, `docs/asc-product-metadata.md`).
 * 3. SAYI YAZILMAZ. Bu bilinçli bir karardır: ASC metni uygulama içi
 *    merdivenden bağımsız güncellenir; sayı yazmak yeni bir ayrışma kaynağı
 *    olur. Canlı EN metinleri de sayısızdır — TR onlara UYAR, yeni bir
 *    konvansiyon icat etmez.
 *
 * ⚠ AD ÇEVRİLMEZ: Basic · Premium · Pro · Ultimate kademe ADLARIDIR, sıfat
 *   değil. TR yerelinde de aynı kalır; çevrilen yalnız AÇIKLAMADIR.
 *
 * HİÇBİR ŞEY YAZMAZ — `ALLOW_WRITE=1` olmadan tek bir PATCH/POST çıkmaz.
 */

import fs from 'fs';
import path from 'path';
import jwt from 'jsonwebtoken';

const API = 'https://api.appstoreconnect.apple.com';
const APP_ID = '6758083635';

/* ═══ SAF ÇEKİRDEK — ağsız; nöbet bunları sınar ═══════════════════════════ */

/** ASC alan sınırları (ölçülmüş). */
export const SINIR = { ad: 30, aciklama: 55 } as const;

/**
 * Yazılacak TR metin. Kaynağı: canlı EN metninin ANLAMI + sunucunun
 * gerçekten verdiği şeyler (`TIER_GRANTS`) — yeni vaat EKLENMEZ.
 */
export const TR_METIN: Record<string, { ad: string; aciklama: string }> = {
  'com.cryptohighway.sub.basic': {
    ad: 'Basic',
    aciklama: 'Aylık Gold, Boost ve Copy Scroll, başlangıç eşyası.',
  },
  'com.cryptohighway.sub.premium': {
    ad: 'Premium',
    aciklama: 'Aylık Gold ve tüm taban teçhizat seti.',
  },
  'com.cryptohighway.sub.pro': {
    ad: 'Pro',
    aciklama: 'Aylık Gold, Paragon teçhizat ve iki Master.',
  },
  'com.cryptohighway.sub.ultimate': {
    ad: 'Ultimate',
    aciklama: 'Final: aylık Gold, her eşya, her Master.',
  },
};

/**
 * Bir metnin ihlalleri — BOŞ dizi "geçti" demektir.
 * Kural listesi burada TEK yerde yaşar; nöbet de kabuk da bunu sorar.
 */
export function ihlaller(ad: string, aciklama: string): string[] {
  const x: string[] = [];
  if (!ad.trim()) x.push('AD BOŞ');
  if (!aciklama.trim()) x.push('AÇIKLAMA BOŞ');
  if ([...ad].length > SINIR.ad) x.push(`AD ${[...ad].length} > ${SINIR.ad}`);
  if ([...aciklama].length > SINIR.aciklama)
    x.push(`AÇIKLAMA ${[...aciklama].length} > ${SINIR.aciklama}`);
  if (/\d/.test(ad)) x.push('AD SAYI TAŞIYOR');
  if (/\d/.test(aciklama)) x.push('AÇIKLAMA SAYI TAŞIYOR');
  return x;
}

/* ═══ KABUK ══════════════════════════════════════════════════════════════ */

function token(): string {
  const keyId = process.env.ASC_KEY_ID;
  const issuerId = process.env.ASC_ISSUER_ID;
  if (!keyId || !issuerId) {
    console.error('🔴 ASC_KEY_ID / ASC_ISSUER_ID yok — secrets/asc-auth.env source edilmedi.');
    process.exit(2);
  }
  const keyPath = path.resolve(process.cwd(), `secrets/AuthKey_${keyId}.p8`);
  if (!fs.existsSync(keyPath)) {
    console.error(`🔴 Anahtar dosyası yok: ${keyPath}`);
    process.exit(2);
  }
  return jwt.sign(
    { iss: issuerId, exp: Math.floor(Date.now() / 1000) + 900, aud: 'appstoreconnect-v1' },
    fs.readFileSync(keyPath, 'utf8'),
    { algorithm: 'ES256', header: { alg: 'ES256', kid: keyId, typ: 'JWT' } },
  );
}

// Tembel token + giriş kapısı: saf çekirdek ağın arkasında kalmaz (21.276 dersi).
let _token: string | null = null;
function T(): string {
  if (_token === null) _token = token();
  return _token;
}

async function api(
  method: string,
  yol: string,
  body?: unknown,
): Promise<{ status: number; json: any }> {
  const r = await fetch(API + yol, {
    method,
    headers: {
      Authorization: `Bearer ${T()}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const metin = await r.text();
  return { status: r.status, json: metin ? JSON.parse(metin) : null };
}

async function main(): Promise<void> {
  const yaz = process.env.ALLOW_WRITE === '1';
  console.log(
    yaz
      ? '\n== GERÇEK KOŞUM — ASC\'ye TR yerelleştirme YAZILACAK ==\n'
      : '\n== ÖN KONTROL — hiçbir şey yazılmaz (yazmak için ALLOW_WRITE=1) ==\n',
  );

  // Metin kurallardan geçmeden ağa ÇIKILMAZ.
  let hata = 0;
  for (const [pid, m] of Object.entries(TR_METIN)) {
    const x = ihlaller(m.ad, m.aciklama);
    if (x.length) {
      console.error(`🔴 ${pid} — ${x.join(' · ')}`);
      hata++;
    }
  }
  if (hata) {
    console.error('\n🔴 METİN KURALLARDAN GEÇMEDİ — ağa çıkılmadı.');
    process.exit(1);
  }

  const gruplar = await api('GET', `/v1/apps/${APP_ID}/subscriptionGroups?limit=10`);
  if (gruplar.status !== 200) {
    console.error(`🔴 ÖLÇÜLEMEDİ: abonelik grupları HTTP ${gruplar.status}`);
    process.exit(2);
  }

  let eksik = 0;
  let yazildi = 0;
  let bulundu = 0;

  for (const g of gruplar.json?.data ?? []) {
    const subs = await api(
      'GET',
      `/v1/subscriptionGroups/${g.id}/subscriptions?limit=50&fields[subscriptions]=productId,name`,
    );
    if (subs.status !== 200) {
      console.error(`🔴 ÖLÇÜLEMEDİ: abonelikler HTTP ${subs.status}`);
      process.exit(2);
    }
    for (const s of subs.json?.data ?? []) {
      const pid: string = s.attributes?.productId;
      const hedef = TR_METIN[pid];
      if (!hedef) continue;
      bulundu++;

      const locs = await api('GET', `/v1/subscriptions/${s.id}/subscriptionLocalizations?limit=10`);
      if (locs.status !== 200) {
        console.error(`🔴 ÖLÇÜLEMEDİ: ${pid} yerelleştirme HTTP ${locs.status}`);
        process.exit(2);
      }
      const yereller = (locs.json?.data ?? []) as Array<{ id: string; attributes: any }>;
      const mevcut = yereller.find(l => l.attributes?.locale === 'tr');
      const diller = yereller.map(l => l.attributes?.locale).join(', ') || '(hiç)';

      if (!mevcut) {
        eksik++;
        console.log(`  + ${pid} — TR YOK (mevcut: ${diller})`);
        console.log(`      ad      : ${hedef.ad}`);
        console.log(`      açıklama: ${hedef.aciklama}  (${[...hedef.aciklama].length}/${SINIR.aciklama})`);
        if (yaz) {
          const r = await api('POST', '/v1/subscriptionLocalizations', {
            data: {
              type: 'subscriptionLocalizations',
              attributes: { locale: 'tr', name: hedef.ad, description: hedef.aciklama },
              relationships: { subscription: { data: { type: 'subscriptions', id: s.id } } },
            },
          });
          const ok = r.status === 201;
          console.log(
            `      ${ok ? '✅ EKLENDİ' : '🔴 HTTP ' + r.status}` +
              (ok ? '' : ' ' + JSON.stringify(r.json?.errors?.[0] ?? {}).slice(0, 220)),
          );
          if (ok) yazildi++;
        }
        continue;
      }

      const ayni =
        mevcut.attributes?.name === hedef.ad && mevcut.attributes?.description === hedef.aciklama;
      if (ayni) {
        console.log(`  ✅ ${pid} — TR zaten doğru`);
        continue;
      }
      eksik++;
      console.log(`  ~ ${pid} — TR var ama farklı`);
      console.log(`      ESKİ: ${mevcut.attributes?.description}`);
      console.log(`      YENİ: ${hedef.aciklama}`);
      if (yaz) {
        const r = await api('PATCH', `/v1/subscriptionLocalizations/${mevcut.id}`, {
          data: {
            type: 'subscriptionLocalizations',
            id: mevcut.id,
            attributes: { name: hedef.ad, description: hedef.aciklama },
          },
        });
        const ok = r.status === 200;
        console.log(
          `      ${ok ? '✅ GÜNCELLENDİ' : '🔴 HTTP ' + r.status}` +
            (ok ? '' : ' ' + JSON.stringify(r.json?.errors?.[0] ?? {}).slice(0, 220)),
        );
        if (ok) yazildi++;
      }
    }
  }

  // VAKUM KAPISI: hiçbir abonelik bulunamadıysa bu "temiz" değil ARIZA'dır.
  if (bulundu === 0) {
    console.error('\n🔴 HİÇBİR ABONELİK BULUNAMADI — bu bir bulgu değil ARIZA.');
    process.exit(2);
  }

  console.log(`\n═══ ÖZET — abonelik: ${bulundu} · eksik/farklı TR: ${eksik} · yazılan: ${yazildi}`);
  if (eksik === 0) {
    console.log('✅ DÖRT ABONELİĞİN DE TÜRKÇE METNİ YERİNDE.\n');
    return;
  }
  if (!yaz) {
    console.log('\n⇒ Yazmak için (READER-EL):  ALLOW_WRITE=1 npm run kapi:abonelik-tr\n');
    process.exit(1);
  }
  process.exit(yazildi === eksik ? 0 : 1);
}

/** Kabuk yalnız DOĞRUDAN koşulunca çalışır — import çekirdeği getirir (21.276). */
if (require.main === module) {
  main().catch(e => {
    console.error('🔴 DÜŞTÜ:', e instanceof Error ? e.message : e);
    process.exit(2);
  });
}
