#!/usr/bin/env bash
# KÖKEN SİCİLİ — sunucu ↔ iOS etiket sözleşmesi nöbeti · mutasyon koşumu (2026-09-10)
#
# Kural: her mutasyon KENDİ yasasını kırar; KONTROL (zararsız düzenleme) YEŞİL
# kalır. Karne her adımdan SONRA diske yazılır — `finally` öldürülen süreçte
# KOŞMAZ.
#
# 🔴 CANLI AĞACA DOKUNULMAZ: her mutasyon bir SAHNE KOPYASI üstünde koşar
#   (tools/nobet/yedek/koken-sicili-sahne/{sunucu,ios}/…) ve nöbet o kopyayı
#   KOKEN_SOZLESME_KOK / KOKEN_SOZLESME_IOS ortam değişkenleriyle okur.
#   Sebep iki: (a) canlı dosyayı bozup çökersem geri alamam, (b) bu ağaçta ŞU
#   AN kardeş hatlar koşuyor — canlı dosyayı yedekleyip geri yazmak onların
#   içeriğini EZERDİ. Yedek bu yüzden ayrı bir kopya değil, sahnenin kendisidir.
#
# ⚠ DERLENMEYEN MUTASYON KANIT DEĞİLDİR — iki katman:
#   · jest çıktısında `Tests:` satırı yoksa süit hiç koşmamıştır → DERLENMEDI.
#   · mutasyona uğrayan DOSYANIN kendisi sözdizimsel olarak sağlam mı:
#     .swift → `swiftc -parse` · .ts → `ts.transpileModule(reportDiagnostics)`
#     (ikisi de PARSE düzeyi kanıttır; tip denetimi değil — iOS kardeş
#     karnesiyle aynı düzey).
set -u

KOK="$HOME/Documents/CryptoH1/CryptoHighwayServer/.claude/worktrees/kusak-0"
# #411: iOS kökü pre-push / src/core/ios-koku.ts ile aynı sıra (eski ev dizini kopyası çıktı).
_DEPO="$(cd "$(dirname "$0")/../.." && pwd)"
IOS="${CHW_IOS_KOK:-${CRYPTOHIGHWAY_IOS_KOK:-${CHW_IOS_DIR:-$(dirname "$_DEPO")/IOS}}}"
[ -d "$IOS" ] || { echo "IOS_KOKU_YOK: $IOS yok — CHW_IOS_KOK=<iOS sk ağacı> ver" >&2; exit 2; }
SAHNE="$KOK/tools/nobet/yedek/koken-sicili-sahne"
KARNE="$KOK/tools/nobet/koken-sicili-mutasyon-karnesi.txt"
NOBET="tests/user/koken-sicili-sozlesmesi.test.ts"

S_DOSYALAR=(
  src/features/lfa/lfa.drop.ts
  src/workers/lfa-leaderboard-reward.worker.ts
  src/features/reward/early-user-reward.service.ts
  src/features/subscription/grant/subscription-grant.service.ts
  src/features/lfa/lfa.waterfall.ts
)
I_DOSYALAR=(CryptoHighway/Components/Inventory/KokenKapisi.swift)

TAHTA="$SAHNE/sunucu/src/workers/lfa-leaderboard-reward.worker.ts"
DUSUS="$SAHNE/sunucu/src/features/lfa/lfa.drop.ts"
OLAY="$SAHNE/sunucu/src/features/reward/early-user-reward.service.ts"
ODEME="$SAHNE/sunucu/src/features/subscription/grant/subscription-grant.service.ts"
HUCRE="$SAHNE/ios/CryptoHighway/Components/Inventory/KokenKapisi.swift"

sahneyi_kur() {
  rm -rf "$SAHNE"
  local f
  for f in "${S_DOSYALAR[@]}"; do
    mkdir -p "$SAHNE/sunucu/$(dirname "$f")"
    cp "$KOK/$f" "$SAHNE/sunucu/$f" || { echo "🔴 sahne kurulamadı: $f"; exit 1; }
  done
  for f in "${I_DOSYALAR[@]}"; do
    mkdir -p "$SAHNE/ios/$(dirname "$f")"
    cp "$IOS/$f" "$SAHNE/ios/$f" || { echo "🔴 sahne kurulamadı (iOS): $f"; exit 1; }
  done
}

# $1=dosya $2=eski $3=yeni — ilk geçişi değiştirir; çapa yoksa 2 ile çıkar.
degistir() {
  python3 - "$1" "$2" "$3" <<'PY'
import sys, pathlib
p = pathlib.Path(sys.argv[1]); s = p.read_text(encoding='utf-8')
if sys.argv[2] not in s:
    print("!!! ÇAPA YOK:", sys.argv[2]); sys.exit(2)
p.write_text(s.replace(sys.argv[2], sys.argv[3], 1), encoding='utf-8')
PY
}

# Mutasyona uğrayan dosya PARSE ediliyor mu?
sozdizimi() {
  case "$1" in
    *.swift)
      if swiftc -parse "$1" >/dev/null 2>&1; then echo "swiftc -parse rc=0"; else echo "swiftc -parse rc=1 !!! DERLENMEDI"; fi ;;
    *.ts)
      node -e '
        const ts = require("typescript"), fs = require("fs");
        const r = ts.transpileModule(fs.readFileSync(process.argv[1], "utf8"), {
          reportDiagnostics: true,
          compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.CommonJS },
        });
        const n = (r.diagnostics || []).length;
        console.log("transpileModule diag=" + n + (n ? " !!! DERLENMEDI" : ""));
        process.exit(n ? 1 : 0);' "$1" ;;
    *) echo "sözdizimi denetimi yok" ;;
  esac
}

mkdir -p "$(dirname "$KARNE")"
{
  echo "KÖKEN SİCİLİ — SUNUCU ↔ iOS ETİKET SÖZLEŞMESİ · MUTASYON KARNESİ · $(date '+%Y-%m-%d %H:%M:%S')"
  echo "nöbet: $NOBET · sahne: tools/nobet/yedek/koken-sicili-sahne/ (canlı ağaca dokunulmadı)"
  echo "koşum: KOKEN_SOZLESME_KOK=<sahne>/sunucu KOKEN_SOZLESME_IOS=<sahne>/ios npx jest $NOBET"
  echo
} > "$KARNE"

# $1=ad $2=beklenen(KIRMIZI|YESIL) $3=kural $4=mutasyona uğrayan dosya ("" ise yok)
kos() {
  local ham kod cikti testler sonuc kirilan hukum parse
  ham=$(cd "$KOK" && KOKEN_SOZLESME_KOK="$SAHNE/sunucu" KOKEN_SOZLESME_IOS="$SAHNE/ios" npx jest "$NOBET" 2>&1)
  kod=$?
  cikti=$(printf '%s' "$ham" | sed -E 's/'$'\x1b''\[[0-9;]*m//g')
  testler=$(echo "$cikti" | grep -oE 'Tests:.*' | head -1)
  if [ -z "$testler" ]; then
    sonuc="DERLENMEDI"
    hukum="!!! KANIT DEGIL (suit kosmadi) !!!"
    testler="$(echo "$cikti" | grep -E 'error TS|Test suite failed' | head -2 | tr '\n' ' ')"
  else
    sonuc="YESIL"; [ $kod -ne 0 ] && sonuc="KIRMIZI"
    hukum="TUTTU"; [ "$sonuc" != "$2" ] && hukum="!!! KACIRDI !!!"
  fi
  kirilan=$(echo "$cikti" | grep -oE '● köken sicili — sunucu ↔ iOS etiket sözleşmesi › [^\n]+' \
    | sed 's/● köken sicili — sunucu ↔ iOS etiket sözleşmesi › //' | cut -c1-60 | sort -u | tr '\n' '|')
  parse="—"
  [ -n "$4" ] && parse=$(sozdizimi "$4")
  printf '%-9s %-44s bekle=%-8s sonuc=%-10s %s\n          kural   : %s\n          kirilan : %s\n          parse   : %s\n' \
    "$1" "$testler" "$2" "$sonuc" "$hukum" "$3" "${kirilan:-—}" "$parse" >> "$KARNE"
}

# ── M0 — taban (sahne, mutasyonsuz)
sahneyi_kur
kos "M0" "YESIL" "mutasyonsuz taban (sahne kopyası)" ""

# ── M1 — Y1: sunucu tahta ön ekini değiştirir ("Sıralama" → "Rütbe")
sahneyi_kur
degistir "$TAHTA" '`Sıralama · ${tier.tierName}`' '`Rütbe · ${tier.tierName}`' || exit 2
kos "M1" "KIRMIZI" "Y1 on ek birebir — sunucu 'Sıralama' yerine 'Rütbe' yazar; iOS hucresi tier'i kaybeder" "$TAHTA"

# ── M2 — Y1 (iOS ucu): ayraç değişir (" · " → " - ")
sahneyi_kur
degistir "$HUCRE" 'static let AYIRAC = " · "' 'static let AYIRAC = " - "' || exit 2
kos "M2" "KIRMIZI" "Y1 on ek birebir — iOS ayraci degisir; sunucunun ' · ' cumlesi artik ayrismaz" "$HUCRE"

# ── M3 — Y2: tahta tier adına alfabe dışı karakter girer
sahneyi_kur
degistir "$TAHTA" 'tierName: "Primal",' 'tierName: "Primal ★",' || exit 2
kos "M3" "KIRMIZI" "Y2 kuyruk alfabesi — 'Primal ★' iOS jeton suzgecinden gecmez, kuyruk ekranda DUSER" "$TAHTA"

# ── M4 — Y3: ödeme yazarı kazanım ön ekini taşır ('Abonelik' → 'LFA düşüşü')
sahneyi_kur
degistir "$ODEME" "'GRANT_SUB', 'Abonelik'," "'GRANT_SUB', 'LFA düşüşü'," || exit 2
kos "M4" "KIRMIZI" "Y3 odeme taninmaz — GRANT_SUB etiketi kazanim on eki giyer (kazanilan = satin alinan dili)" "$ODEME"

# ── M5 — Y4: kapalı kapının etiketine kuyruk eklenir
sahneyi_kur
degistir "$OLAY" "'EARNED_EVENT', 'İlk 10.000 oyuncu'," "'EARNED_EVENT', \`İlk 10.000 oyuncu · \${itemCode}\`," || exit 2
kos "M5" "KIRMIZI" "Y4 kapali kapi sabit — EVENT etiketi kuyruk alir; iOS 'FIRST 10,000' ayrintisini basamaz (Y2 de sozluksuz kuyruga kirmizi)" "$OLAY"

# ── M6 — Y1 (ters yön): drop yazarı ön eki İngilizceye çevirir; iOS 'LFA düşüşü' ölü vaat kalır
sahneyi_kur
degistir "$DUSUS" "'EARNED_DROP', 'LFA düşüşü')" "'EARNED_DROP', 'LFA drop')" || exit 2
degistir "$DUSUS" '`LFA düşüşü · ${dropTier}`' '`LFA drop · ${dropTier}`' || exit 2
kos "M6" "KIRMIZI" "Y1 on ek birebir (ters) — iki drop etiketi de degisir; iOS on ekinin canli yazari kalmaz" "$DUSUS"

# ── KONTROL-1 — log metni değişir (yasa yok)
sahneyi_kur
degistir "$TAHTA" '🏆 [LFA Reward]' '🏆 [LFA Ödül]' || exit 2
kos "KONTROL-1" "YESIL" "zararsiz: logger metni degisir" "$TAHTA"

# ── KONTROL-2 — iOS sicil satırı (mantra) değişir (yasa yok)
sahneyi_kur
degistir "$HUCRE" '"IT FELL WHEN THE CHAIN CLOSED."' '"IT FELL WHEN THE LOOP CLOSED."' || exit 2
kos "KONTROL-2" "YESIL" "zararsiz: iOS sicil satiri metni degisir" "$HUCRE"

rm -rf "$SAHNE"
echo >> "$KARNE"
echo "sahne temizlendi: $SAHNE" >> "$KARNE"
cat "$KARNE"
