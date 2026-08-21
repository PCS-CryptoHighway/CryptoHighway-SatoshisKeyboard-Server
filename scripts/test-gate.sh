#!/usr/bin/env bash
#
# TEST KAPISI — prod'a giden yolun tek nöbeti.
#
# ═══ NEDEN VAR ═══════════════════════════════════════════════════════════════
# 2026-08-21'de ölçüldü: bu depoda **CI YOK · precommit kancası YOK · deploy.sh
# test KOŞMUYOR**. Yani 142 test süiti ve içindeki ~40 mutasyon-kanıtlı nöbet
# yalnız biri elle `npx jest` yazdığında koşuyordu. Kırmızı bir süitle prod'a
# deploy etmek TEK KOMUTLUK bir işti ve hiçbir şey uyarmazdı.
#
# Bu, bu oturumun kendi omurgasının ihlaliydi: *"iddiasını doğrulamayan kapı
# yoktur"* — ama kapıların KENDİSİ kapıda değildi.
#
# ═══ NEDEN "SIFIR KIRMIZI" DEĞİL ═════════════════════════════════════════════
# `tests/store/` süitleri belgeli, bilinçli bir borç (HTTP sözleşmesi asenkron
# emir defterine taşındı). Sıfır dayatmak ya bu kapıyı hiç kurdurmaz ya o
# testleri sildirir — ikisi de yanlış. Bunun yerine C8/C9 dil borcuyla AYNI
# desen: **CIRCIR**. Taban artamaz; düşerse aynı commit'te tabana işlenir.
#
# ═══ VAKUM KORUMASI — bu kapının İLK işi ════════════════════════════════════
# Bir test koşucusunun BAŞARISIZLIĞI başarısıyla aynı şekle sahip olabilir:
# jest hiç koşmazsa (DB yok, config kırık, yol yanlış) çıktı "0 kırmızı"dır ve
# kapı SEVİNEREK geçirir. Bu yüzden `enAzGecen` eşiği var: yeterince test
# GEÇMEDİYSE kapı, kırmızı olmasa bile DURDURUR.
#
# Kullanım:  bash scripts/test-gate.sh
#            ALLOW_RED=1 bash scripts/test-gate.sh   # bilinçli geçiş (BAĞIRIR)
set -euo pipefail
cd "$(dirname "$0")/.."

TABAN=tools/test-baseline.json
CIKTI=$(mktemp -t chw-jest-XXXXXX.json)
trap 'rm -f "$CIKTI"' EXIT

echo "== TEST KAPISI =="
if [ ! -f "$TABAN" ]; then
  echo "!! $TABAN YOK — kapı tabansız çalışamaz."
  exit 1
fi

# ═══ ORTAM KONTROLÜ — kirli ortamda alınan ölçüm, ölçüm değildir ═══
#
# 🔴 BU KAPI İLK GERÇEK KULLANIMINDA YANLIŞ ALARM VERDİ (2026-08-21) ve sebep
# ölçüldü: arka planda 5 eşzamanlı `jest` süreci koşuyordu (paralel ajanlar).
# Hepsi AYNI test veritabanını paylaşıyor ve `test:prepare` onu `migrate reset`
# ile sıfırlıyor → benim koşum ortasında zemin kaydı. Sonuç: **153 kırmızı, 15
# süit** — oysa tek başına koşturulunca hepsi YEŞİL.
#
# Bu ayrım kapının hayatta kalması için şart: "REGRESYON VAR" ile "ÖLÇÜM
# GÜVENİLMEZ" aynı şey değildir. Yanlış alarm veren bir kapıya kimse güvenmez;
# birkaç turda `ALLOW_RED=1` bir alışkanlığa döner ve kapı fiilen ölür.
# ⚠ `|| echo 0` BİLEREK: `pgrep` HİÇBİR süreç bulamayınca exit 1 döner ve
# `set -o pipefail` + `set -e` birleşimi script'i SESSİZCE öldürür. Yani kapı
# tam da ORTAM TEMİZKEN ölüyordu: hiçbir şey basmadan exit 1. Kirli ortamda
# sınamıştım (orada pgrep bir şey buluyor ve 0 dönüyor), temizde sınamamıştım —
# kapının kendi mutasyon turundaki boşluk buydu.
#
# ⚠ İKİNCİ TUZAK, AYNI SATIRDA: ilk düzeltme `grep -vc ... || echo 0` idi ve
# `grep -c` eşleşme bulamayınca HEM `0` basıp HEM exit 1 döndüğü için çıktı
# `"0\n0"` oluyordu → `[: integer expression expected`. Sayı üreten bir satır,
# iki sayı üretiyordu. Doğrusu: hatayı KAYNAĞINDA yut, sonra say.
BASKA=$( { pgrep -f "jest/bin/jest.js" 2>/dev/null || true; } | wc -l | tr -d ' ')
if [ "${BASKA:-0}" -gt 0 ]; then
  echo "!! ORTAM PAYLAŞIMLI — $BASKA adet jest süreci ZATEN koşuyor."
  echo "!! Hepsi aynı test DB'sini kullanır ve \`test:prepare\` onu SIFIRLAR;"
  echo "!! bu koşunun sonucu bir REGRESYON değil, bir YARIŞ ölçer."
  echo "!! Onlar bitince tekrar dene:  pgrep -fl jest/bin/jest.js"
  echo ""
  echo "   (ortam paylaşımını bilerek görmezden gelmek için: ALLOW_DIRTY_ENV=1)"
  if [ "${ALLOW_DIRTY_ENV:-}" != "1" ]; then exit 1; fi
  echo "⚠ ALLOW_DIRTY_ENV=1 — kirli ortamda ölçülüyor, sonuç GÜVENİLMEZ."
fi

# Jest'in kendi çıkış kodunu KULLANMIYORUZ: belgeli kırmızılar yüzünden daima
# 1 döner. Karar JSON özetinden verilir. `|| true` bu yüzden BİLEREK burada.
npm run test:full -- --json --outputFile="$CIKTI" > /tmp/test-gate.log 2>&1 || true

if [ ! -s "$CIKTI" ]; then
  echo "!! JEST JSON ÜRETMEDİ — süit hiç koşmamış olabilir. Son 25 satır:"
  tail -25 /tmp/test-gate.log
  exit 1
fi

# ⚠ `set -e` TUZAĞI — bu satır BİLEREK `|| DURUM=$?` ile yazıldı ve bir
# mutasyon turunda kanıtlandı: düz `node ... <<NODE` yazıldığında node exit 1
# verince `set -e` script'i ANINDA öldürüyor, aşağıdaki `DURUM=$?` satırına
# HİÇ GELİNMİYOR → `ALLOW_RED=1` kaçış kapısı sessizce ÖLÜ oluyordu (yazılmış
# ama çalışmayan kod: bu oturumun kovaladığı sınıfın ta kendisi).
DURUM=0
node - "$CIKTI" "$TABAN" <<'NODE' || DURUM=$?
const fs = require('fs');
const [, , ciktiYolu, tabanYolu] = process.argv;
const r = JSON.parse(fs.readFileSync(ciktiYolu, 'utf-8'));
const taban = JSON.parse(fs.readFileSync(tabanYolu, 'utf-8'));

const gecen = r.numPassedTests ?? 0;
const kirmizi = r.numFailedTests ?? 0;
const kirmiziSuit = (r.testResults ?? [])
  .filter(s => s.status === 'failed' || (s.assertionResults ?? []).some(a => a.status === 'failed'))
  .map(s => s.name.replace(process.cwd() + '/', ''))
  .sort();

console.log(`   geçen   : ${gecen}   (taban en az ${taban.enAzGecen})`);
console.log(`   kırmızı : ${kirmizi}   (taban ${taban.kirmiziTest})`);
kirmiziSuit.forEach(s => console.log(`             · ${s}`));

const hatalar = [];

// 🔴 VAKUM: yeterince test koşmadıysa "0 kırmızı" bir şey KANITLAMAZ.
if (gecen < taban.enAzGecen) {
  hatalar.push(
    `SÜİT EKSİK KOŞTU: ${gecen} geçen < taban ${taban.enAzGecen}. ` +
      `"0 kırmızı" burada kanıt değildir — testlerin çoğu hiç koşmamış olabilir.`,
  );
}

// CIRCIR: kırmızı sayısı artamaz.
if (kirmizi > taban.kirmiziTest) {
  hatalar.push(
    `KIRMIZI ARTTI: ${kirmizi} > taban ${taban.kirmiziTest}. ` +
      `Bu bir REGRESYONDUR; deploy durdu.`,
  );
}

// CIRCIR: yeni bir süit kırmızıya düşemez (sayı aynı kalsa bile).
const yeniKirmizi = kirmiziSuit.filter(s => !taban.kirmiziSuit.includes(s));
if (yeniKirmizi.length) {
  hatalar.push(`TABANDA OLMAYAN KIRMIZI SÜİT: ${yeniKirmizi.join(', ')}`);
}

// Cırcır GEVŞEMESİN: borç kapandıysa taban aynı commit'te düşürülmeli.
if (kirmizi < taban.kirmiziTest) {
  console.log(
    `\n   ⚠ KIRMIZI DÜŞTÜ (${kirmizi} < ${taban.kirmiziTest}) — bu İYİ haber, ama\n` +
      `     tabanı AYNI COMMIT'te düşür, yoksa cırcır gevşer ve bir sonraki\n` +
      `     regresyon fark edilmez. Dosya: tools/test-baseline.json`,
  );
}

if (hatalar.length) {
  console.log('\n🔴 KAPI KAPALI:');
  hatalar.forEach(h => console.log('   ✕ ' + h));
  process.exit(1);
}
console.log('\n✓ KAPI AÇIK — taban korunuyor.');
NODE

if [ "$DURUM" -ne 0 ]; then
  if [ "${ALLOW_RED:-}" = "1" ]; then
    echo ""
    echo "⚠⚠⚠ ALLOW_RED=1 — KAPI BİLEREK GEÇİLDİ. Bu bir karardır ve kayda geçer."
    echo "⚠⚠⚠ Deploy sonrası tabanı düzeltmek ya da regresyonu kapatmak ZORUNLU."
    exit 0
  fi
  echo ""
  echo "   (bilinçli geçiş gerekiyorsa: ALLOW_RED=1 bash scripts/deploy.sh)"
  exit 1
fi
