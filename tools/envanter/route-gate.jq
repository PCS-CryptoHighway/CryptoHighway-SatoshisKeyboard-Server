# ═══════════════════════════════════════════════════════════════════════════
# ROUTE KAPISI — "Reader'a yönlendiren ama sınıflandırılmamış AÇIK karar var mı?"
#
#   jq -r -f tools/envanter/route-gate.jq ~/.claude/plans/autenticity-envanter-*.json
#
# ═══ NEDEN SİCİL ÜZERİNE KURULU, DESEN ÜZERİNE DEĞİL ══════════════════════
# İlk sürüm serbest metinde desen arıyordu ve KENDİ KUYRUĞUNU ISIRDI: denetim
# kaydının alanları da "Reader"/"KARAR:" taşıyor, yani kapı kendi kaydını ihlal
# sayıyordu. Kapı artık iki şeyi birlikte sorar:
#   (a) alan bir AÇIK KARAR deseni taşıyor mu,
#   (b) o alan SİCİLDE kayıtlı mı (routeDenetimi_*.atananlar).
#
# ═══ VE BLOK MUAFİYETİ İLKESELDİR, AD DEĞİL ══════════════════════════════
# İkinci sürüm tek bir blok adını sabit kodluyordu (`routeDenetimi_...`) ve bu
# KIRILGANDI: her yeni tarihli kayıt bloğu kapıyı tetikliyordu. Doğru ölçüt ad
# değil ŞEKİL — **kendi `route` alanını taşıyan blok, tanımı gereği zaten
# sınıflandırılmıştır** ([[feedback-route-at-birth]]: route doğumda atanır).
# Böylece kural kendini uygular: bloğuna `route` yazmayan biri kapıya yakalanır.
#
# ⚠ ALETİN İTİRAF EDİLEN KÖR NOKTASI: desen listesi ('Reader' · 'KARAR:' ·
# 'SEC-' · 'ONERIM') bir AÇIK KARARI kaçırabilir. Bir kez kaçırdı:
# `uiProbe_streak_olu` bir alet borcuydu ve metninde bu kelimelerin hiçbiri
# geçmiyordu. Kapı "0" derse bu "hiç açık kalem yok" DEĞİL, "bu desenlerle
# görünen açık kalem yok" demektir. Kapsam genişletilirse buraya yazılır.
# ═══════════════════════════════════════════════════════════════════════════

(   [ .. | objects | select(has("atananlar")) | .atananlar | keys ] | add // [] ) as $sicil
| [ to_entries[]
    | select(.value | type == "object")
    # kendi route'unu taşıyan blok = zaten sınıflandırılmış (ad değil ŞEKİL)
    | select(.value | has("route") | not)
    | .key as $blok
    | .value | to_entries[]
    | select(.value | type == "string")
    | select(.value | test("Reader"; "i") or test("KARAR:") or test("SEC-") or test("ONERIM"))
    | select(.value | test("^CLOSED") | not)
    | "\($blok).\(.key)"
    | select(. as $x | ($sicil | index($x)) == null)
  ] as $acik
| if ($acik | length) == 0
  then "OK — sicile kayitli olmayan acik karar: 0   (sicil: \($sicil | length) kalem)"
  else "ACIK \($acik | length):\n  " + ($acik | join("\n  "))
  end
