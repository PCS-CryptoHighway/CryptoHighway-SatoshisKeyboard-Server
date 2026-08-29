/**
 * MAĞAZA METNİNİ SPEC'TEN UYGULA — ön kontrol + tek komut.
 *
 *   fark raporu (HİÇBİR ŞEY YAZMAZ):
 *     npx tsx scripts/asc-apply-metadata.ts
 *   gerçek koşum:
 *     ALLOW_WRITE=1 npx tsx scripts/asc-apply-metadata.ts
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * NEDEN VAR (2026-08-16 ölçümü)
 *
 * Denklemin ilk terimi KURULUM ve mağaza sayfası o terimin TEK yüzeyi.
 * Skill koşusu (§4.5 ADIM 2) 16 rakip başlığı ölçüp Aşama-5 karşı-konumlamayı
 * seçti ve metni `AppStoreSubmission/app-store-metadata.md`'ye gerekçesiyle
 * yazdı. Ama ASC'de o metin YOK — canlı alt başlık hâlâ
 * "Billionaire Simulation", yani ölçümün "doymuş" dediği vaadin ta kendisi;
 * üstelik TR yerelinde de İNGİLİZCE duruyor. Karar verilmiş, uygulanmamış.
 *
 * TEK KAYNAK: bu script metni spec dosyasından OKUR. Elle yeniden yazmak
 * ikinci bir gerçek üretir; bu dosyanın tek işi spec ile ASC'yi eşitlemek.
 *
 * ⚠ KİLİT GÜVENCESİ: sürüm incelemedeyken (WAITING_FOR_REVIEW / IN_REVIEW)
 * ad·alt başlık·keywords·açıklama DEĞİŞTİRİLEMEZ ve bu script onları
 * ZORLAMAZ — sürümü incelemeden ÇEKMEZ. O bedel yalnız bir YASA için
 * ödenir (2026-08-16'da 3.1.5(a) için ödendi), ASO cilası için değil.
 * İncelemedeyken yalnız `promotionalText` yazılabilir; script de yalnız onu
 * dener ve kalanını "inceleme bitince" diye listeler.
 */

import fs from 'fs';
import path from 'path';
import { magazaSpecYolu } from '../src/test-support/ios-repo';
import jwt from 'jsonwebtoken';

const API = 'https://api.appstoreconnect.apple.com';
const APP_ID = '6758083635';
// 🔴 ELLE YAZILMIŞ MUTLAK EV DİZİNİ SÖKÜLDÜ (2026-08-29). Bu dosya
// çalışıyordu ama YEDİNCİ bir yol çözümüydü; kardeşi `asc-metadata-drift`
// başka bir yol kullanıyor ve worktree'de kırılıyordu. Tek kaynak:
// `src/test-support/ios-repo` ([[feedback_muhur_kapsami_tiptir]]).
const SPEC = magazaSpecYolu() ?? '';
/** İncelemedeyken Apple'ın yazmaya izin verdiği tek alan. */
const KILITSIZ = new Set(['promotionalText']);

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

async function call(t: string, method: string, url: string, body?: unknown) {
  const res = await fetch(API + url, {
    method,
    headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : null };
}

/**
 * Spec'i ayrıştır: `# LOCALE: … (kod)` blokları, içlerinde `### Alan` +
 * ``` çitli değer. Çit ilk satırdan alınır; altındaki gerekçe yorumu metnin
 * parçası DEĞİLDİR (spec'in kendi biçimi budur).
 */
function specOku(): Record<string, Record<string, string>> {
  const ham = fs.readFileSync(SPEC, 'utf8').split('\n');
  const cikti: Record<string, Record<string, string>> = {};
  let locale: string | null = null;
  let alan: string | null = null;
  let citte = false;
  let tampon: string[] = [];
  const ALAN: Record<string, string> = {
    'App Name': 'name',
    Subtitle: 'subtitle',
    'Promotional Text': 'promotionalText',
    Description: 'description',
    Keywords: 'keywords',
  };
  for (const l of ham) {
    const mLoc = l.match(/^#\s*LOCALE:.*\(([a-zA-Z-]+)\)/);
    if (mLoc) { locale = mLoc[1]; cikti[locale] = cikti[locale] ?? {}; alan = null; continue; }
    const mAlan = l.match(/^###\s+([A-Za-z' ]+?)\s*(\(limit|—|$)/);
    if (mAlan && locale) {
      const ad = ALAN[mAlan[1].trim()];
      alan = ad ?? null;
      continue;
    }
    if (l.trim().startsWith('```')) {
      if (citte && alan && locale) { cikti[locale][alan] = tampon.join('\n').trim(); alan = null; }
      citte = !citte;
      tampon = [];
      continue;
    }
    if (citte) tampon.push(l);
  }
  return cikti;
}

function fark(ad: string, spec?: string, canli?: string): boolean {
  const s = (spec ?? '').trim();
  const c = (canli ?? '').trim();
  if (!s) return false;
  const ayni = s === c;
  const kisalt = (x: string) => (x.length > 62 ? x.slice(0, 62) + '…' : x || '(boş)');
  console.log(`     ${ayni ? '·' : '🔴'} ${ad.padEnd(16)} spec: ${kisalt(s)}`);
  if (!ayni) console.log(`       ${' '.repeat(16)} canlı: ${kisalt(c)}`);
  return !ayni;
}

async function main(): Promise<void> {
  const write = process.env.ALLOW_WRITE === '1';
  console.log(
    write
      ? '== GERÇEK KOŞUM (ALLOW_WRITE=1) =='
      : '== FARK RAPORU — hiçbir şey yazılmaz (yazmak için ALLOW_WRITE=1) ==',
  );
  if (!fs.existsSync(SPEC)) { console.error(`🔴 Spec yok: ${SPEC}`); process.exit(1); }
  const spec = specOku();
  console.log(`   spec: ${SPEC}`);
  console.log(`   diller: ${Object.keys(spec).join(', ')}\n`);

  const t = token();

  const vers = await call(t, 'GET', `/v1/apps/${APP_ID}/appStoreVersions?limit=5`);
  const ver = (vers.json?.data ?? []).find((v: any) => v.attributes.appStoreState !== 'READY_FOR_SALE');
  if (!ver) { console.error('🔴 Açık sürüm yok.'); process.exitCode = 1; return; }
  const state = ver.attributes.appStoreState as string;
  const kilitli = ['WAITING_FOR_REVIEW', 'IN_REVIEW', 'PENDING_APPLE_RELEASE', 'PROCESSING_FOR_APP_STORE'].includes(state);
  console.log(`   sürüm ${ver.attributes.versionString} · state=${state}` +
              (kilitli ? '  🔒 KİLİTLİ (yalnız promotionalText yazılabilir)' : '  🔓 düzenlenebilir'));

  const bekleyen: Array<{ tip: 'appInfo' | 'version'; id: string; alan: string; deger: string; locale: string }> = [];

  const ai = await call(t, 'GET', `/v1/apps/${APP_ID}/appInfos?limit=2`);
  const info = (ai.json?.data ?? [])[0];
  const il = await call(t, 'GET', `/v1/appInfos/${info.id}/appInfoLocalizations?limit=10`);
  const vl = await call(t, 'GET', `/v1/appStoreVersions/${ver.id}/appStoreVersionLocalizations?limit=10`);

  for (const locale of Object.keys(spec)) {
    console.log(`\n  ── [${locale}]`);
    const iLoc = (il.json?.data ?? []).find((x: any) => x.attributes.locale === locale);
    const vLoc = (vl.json?.data ?? []).find((x: any) => x.attributes.locale === locale);
    if (!iLoc || !vLoc) { console.log('     ⚠ bu yerel ASC\'de yok — elle eklenmeli'); continue; }

    for (const alan of ['name', 'subtitle'] as const) {
      if (fark(alan, spec[locale][alan], iLoc.attributes[alan]))
        bekleyen.push({ tip: 'appInfo', id: iLoc.id, alan, deger: spec[locale][alan], locale });
    }
    for (const alan of ['promotionalText', 'keywords', 'description'] as const) {
      if (fark(alan, spec[locale][alan], vLoc.attributes[alan]))
        bekleyen.push({ tip: 'version', id: vLoc.id, alan, deger: spec[locale][alan], locale });
    }
    const setler = await call(t, 'GET', `/v1/appStoreVersionLocalizations/${vLoc.id}/appScreenshotSets?limit=10`);
    let kare = 0;
    for (const s of setler.json?.data ?? []) {
      const sc = await call(t, 'GET', `/v1/appScreenshotSets/${s.id}/appScreenshots?limit=10`);
      kare += (sc.json?.data ?? []).length;
    }
    console.log(`     ${kare > 0 ? '·' : '🔴'} ekran görüntüsü  ${kare} kare` +
                (kare === 0 ? '  (bu script GÖRSEL yüklemez — asc-upload-* ayrı iş)' : ''));
  }

  const yazilabilir = bekleyen.filter(b => !kilitli || KILITSIZ.has(b.alan));
  const erteli = bekleyen.filter(b => kilitli && !KILITSIZ.has(b.alan));

  console.log(`\n  ── ÖZET: ${bekleyen.length} fark · şimdi yazılabilir ${yazilabilir.length} · inceleme bitince ${erteli.length}`);
  for (const b of erteli) console.log(`     ⏳ [${b.locale}] ${b.alan}`);

  if (!write) {
    console.log(
      bekleyen.length
        ? '\n== Uygulamak için: ALLOW_WRITE=1 npx tsx scripts/asc-apply-metadata.ts'
        : '\n== SPEC İLE CANLI EŞİT — yapılacak bir şey yok. ==',
    );
    return;
  }

  for (const b of yazilabilir) {
    const url = b.tip === 'appInfo'
      ? `/v1/appInfoLocalizations/${b.id}`
      : `/v1/appStoreVersionLocalizations/${b.id}`;
    const tip = b.tip === 'appInfo' ? 'appInfoLocalizations' : 'appStoreVersionLocalizations';
    const r = await call(t, 'PATCH', url, {
      data: { type: tip, id: b.id, attributes: { [b.alan]: b.deger } },
    });
    console.log(`  [${b.locale}] ${b.alan} → HTTP ${r.status}` +
                (r.status >= 400 ? '  ' + String(r.json?.errors?.[0]?.detail).slice(0, 120) : ''));
  }
  console.log('\n== TAMAM. Doğrulama: npx tsx scripts/asc-apply-metadata.ts (fark raporu boş olmalı)');
  if (erteli.length) console.log(`   ⏳ ${erteli.length} alan inceleme bitince yazılacak — sürüm İNCELEMEDEN ÇEKİLMEDİ.`);
}

main().catch(e => {
  console.error('HATA:', e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
