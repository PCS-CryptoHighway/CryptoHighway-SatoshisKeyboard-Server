#!/usr/bin/env node
/**
 * TEST KAPISI HÜKMÜ — jest JSON + taban → karar, ve KANIT.
 *
 * ═══ NEDEN AYRI DOSYA (2026-09-05, 20.20) ═══════════════════════════════════
 * Hüküm eskiden `scripts/test-gate.sh` içinde bir heredoc'tu ve YALNIZ SAYI +
 * kırmızı süit ADI basıyordu. 2026-09-04'te deploy iki kez bu kapıya takıldı ve
 * ikisinde de NEDEN, okunamadan yok oldu: `/tmp/test-gate.log` sonraki koşuyla
 * ezildi, JSON `trap` ile silindi. Kararsız bir kapı bir şey söylemiyorsa
 * "kararsız" hükmü bile ölçülemez — kapı kanıt İMHA EDİYORDU.
 *
 * Bu dosya dört şeyi çiviler:
 *   1. SEBEP basılır: tabanda olmayan her kırmızı süit için süit-seviyesi
 *      `message` (import/runtime hatası) ve ilk düşen iddianın `failureMessages`
 *      başı (ANSI'siz). Üç şekil ayrılır — KOŞAMADI (assertionResults boş;
 *      import/ts hatası) · KURULUM (tüm iddialar aynı hatayla düştü = beforeAll)
 *      · İDDİA (karışık = regresyon şüphesi). İlk ikisi çoğunlukla ORTAM'dır.
 *   2. `numRuntimeErrorTestSuites` ve `wasInterrupted` ayrı kırmızıdır.
 *   3. VAKUM (lens 3, 2026-09-05): tabandaki kırmızı süit DERLENEMEZ hâle
 *      gelirse iddiaları kaybolur, `numFailedTests` DÜŞER ve eski hüküm
 *      "KIRMIZI DÜŞTÜ — iyi haber" basıp GEÇİYORDU. Artık: koşamayan süit
 *      tabanda olsa da kapı kapalı; tabandaki kırmızı süitin iddiaları
 *      kaybolduysa "TABAN SÜİTİ KAYBOLDU".
 *   4. Hüküm SINANABİLİR: sahte JSON ile `scripts/test-gate-selftest.sh` koşar.
 *
 * Kullanım: node scripts/test-gate-judge.js <jest.json> <taban.json>
 * Çıkış: 0 kapı açık · 1 kapı kapalı · 2 girdi hatası
 */
'use strict';
const fs = require('fs');

const ansisiz = (s) => String(s || '').replace(/\[[0-9;]*m/g, '');

function ilkSatirlar(metin, n) {
  return ansisiz(metin)
    .split('\n')
    .map((s) => s.trimEnd())
    .filter((s) => s.trim().length)
    .slice(0, n);
}

/** Süitin düşme ŞEKLİ: KOŞAMADI · KURULUM · İDDİA · GEÇTİ */
function sekil(s) {
  const iddialar = s.assertionResults ?? [];
  const dusen = iddialar.filter((a) => a.status === 'failed');
  if (s.status === 'failed' && iddialar.length === 0) return 'KOŞAMADI';
  if (!dusen.length) return 'GEÇTİ';
  if (dusen.length === iddialar.length && iddialar.length > 1) {
    const ilk = (a) => ansisiz((a.failureMessages || [])[0] || '').split('\n')[0].trim();
    const ayni = dusen.every((a) => ilk(a) === ilk(dusen[0]));
    if (ayni && ilk(dusen[0])) return 'KURULUM';
  }
  return 'İDDİA';
}

const ETIKET = {
  KOŞAMADI: 'KOŞAMADI (import/derleme/runtime — ortam ya da kırık dosya)',
  KURULUM: 'KURULUM DÜŞTÜ (beforeAll — çoğunlukla ORTAM: DB sıfırlama · kilit · bağlantı)',
  İDDİA: 'İDDİA DÜŞTÜ (regresyon şüphesi)',
};

function hukum(r, taban, cwd) {
  const satir = [];
  const gecen = r.numPassedTests ?? 0;
  const kirmizi = r.numFailedTests ?? 0;
  const runtimeHata = r.numRuntimeErrorTestSuites ?? 0;
  const kisalt = (ad) => (cwd && ad.startsWith(cwd + '/') ? ad.slice(cwd.length + 1) : ad);
  const suitler = r.testResults ?? [];
  const kirmiziSuitler = suitler.filter(
    (s) => s.status === 'failed' || (s.assertionResults ?? []).some((a) => a.status === 'failed'),
  );
  const kirmiziSuit = kirmiziSuitler.map((s) => kisalt(s.name)).sort();
  const kosamayan = suitler.filter((s) => sekil(s) === 'KOŞAMADI').map((s) => kisalt(s.name));

  satir.push(`   geçen   : ${gecen}   (taban en az ${taban.enAzGecen})`);
  satir.push(`   kırmızı : ${kirmizi}   (taban ${taban.kirmiziTest})`);
  satir.push(`   koşamayan süit : ${kosamayan.length} (jest runtime sayacı ${runtimeHata})`);
  kirmiziSuit.forEach((s) => satir.push(`             · ${s}`));

  const hatalar = [];
  if (gecen < taban.enAzGecen) {
    hatalar.push(
      `SÜİT EKSİK KOŞTU: ${gecen} geçen < taban ${taban.enAzGecen}. ` +
        `"0 kırmızı" burada kanıt değildir — testlerin çoğu hiç koşmamış olabilir.`,
    );
  }
  if (kirmizi > taban.kirmiziTest) {
    hatalar.push(`KIRMIZI ARTTI: ${kirmizi} > taban ${taban.kirmiziTest}. Bu bir REGRESYONDUR; deploy durdu.`);
  }
  const yeniKirmizi = kirmiziSuit.filter((s) => !taban.kirmiziSuit.includes(s));
  if (yeniKirmizi.length) {
    hatalar.push(`TABANDA OLMAYAN KIRMIZI SÜİT: ${yeniKirmizi.join(', ')}`);
  }
  if (kosamayan.length || runtimeHata > 0) {
    hatalar.push(
      `SÜİT BAŞINDA ÇÖKME: ${Math.max(kosamayan.length, runtimeHata)} süit hiç koşamadı (import/derleme/runtime). ` +
        `Tabanda olsa bile kapı kapalı — iddiaları KAYBOLAN bir süit "kırmızı düştü" sayılmaz. Sebebi aşağıda.`,
    );
  }
  if (r.wasInterrupted) {
    hatalar.push('KESİLDİ: jest koşusu yarıda kesildi (wasInterrupted) — sayılar bir ölçüm değildir.');
  }
  // Tabandaki kırmızı süit koştu mu ve hâlâ iddiaları var mı? (vakum: derlenemeyen taban süiti)
  const kayipTaban = (taban.kirmiziSuit || []).filter((ad) => {
    const s = suitler.find((x) => kisalt(x.name) === ad);
    return s && (s.assertionResults ?? []).length === 0;
  });
  if (kayipTaban.length) {
    hatalar.push(`TABAN SÜİTİ KAYBOLDU: ${kayipTaban.join(', ')} — iddiaları yok (derlenemedi?); "kırmızı düştü" bir iyileşme değil, bir kayıp.`);
  }

  // ── KANIT: tabanda olmayan ya da koşamayan her kırmızı süitin SEBEBİ ──
  const sebepler = [];
  for (const s of kirmiziSuitler) {
    const ad = kisalt(s.name);
    const sk = sekil(s);
    if (taban.kirmiziSuit.includes(ad) && sk !== 'KOŞAMADI') continue;
    sebepler.push(`   ▸ ${ad} — ${ETIKET[sk] || sk}`);
    ilkSatirlar(s.message, 12).forEach((l) => sebepler.push(`       ${l}`));
    const ilk = (s.assertionResults ?? []).find((a) => a.status === 'failed');
    if (ilk) {
      sebepler.push(`       ✕ ${ilk.fullName || ilk.title}`);
      ilkSatirlar((ilk.failureMessages || [])[0], 6).forEach((l) => sebepler.push(`         ${l}`));
    }
  }

  if (kirmizi < taban.kirmiziTest && !hatalar.length) {
    satir.push(
      `\n   ⚠ KIRMIZI DÜŞTÜ (${kirmizi} < ${taban.kirmiziTest}) — bu İYİ haber, ama\n` +
        `     tabanı AYNI COMMIT'te düşür, yoksa cırcır gevşer ve bir sonraki\n` +
        `     regresyon fark edilmez. Dosya: tools/test-baseline.json`,
    );
  }
  return { satir, hatalar, sebepler, acik: hatalar.length === 0 };
}

function main() {
  const [, , ciktiYolu, tabanYolu] = process.argv;
  if (!ciktiYolu || !tabanYolu) {
    console.error('kullanım: test-gate-judge.js <jest.json> <taban.json>');
    return 2;
  }
  let r, taban;
  try {
    r = JSON.parse(fs.readFileSync(ciktiYolu, 'utf-8'));
    taban = JSON.parse(fs.readFileSync(tabanYolu, 'utf-8'));
  } catch (e) {
    console.error(`!! JSON OKUNAMADI: ${e.message}`);
    return 2;
  }
  const h = hukum(r, taban, process.cwd());
  h.satir.forEach((l) => console.log(l));
  if (h.sebepler.length) {
    console.log('\n   SEBEP (kanıt, imha edilmez):');
    h.sebepler.forEach((l) => console.log(l));
  }
  if (!h.acik) {
    console.log('\n🔴 KAPI KAPALI:');
    h.hatalar.forEach((x) => console.log('   ✕ ' + x));
    return 1;
  }
  console.log('\n✓ KAPI AÇIK — taban korunuyor.');
  return 0;
}

if (require.main === module) process.exit(main());
module.exports = { hukum, ilkSatirlar, sekil };
