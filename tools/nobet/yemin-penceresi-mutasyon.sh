#!/usr/bin/env bash
# YEMİN PENCERESİ NÖBETİ — mutasyon koşumu.
#
# YEDEK ÖNCE DİSKE ([[bitiş tanımı]]: `finally` öldürülen süreçte KOŞMAZ —
# yedek bellekte tutulursa mutasyon yarıda kesildiğinde depo bozuk kalır).
#
# Her mutasyon KENDİ yasasını kırar; KONTROL zararsız değişiklikle YEŞİL kalır.
set -u

KOK="/Users/ustareader/Documents/CryptoH1/CryptoHighwayServer/.claude/worktrees/kusak-0"
HEDEF="$KOK/src/content/yemin-penceresi/yemin-penceresi.icerik.ts"
YEDEK="$KOK/tools/nobet/yedek/yemin-penceresi.icerik.ts.YEDEK"
KARNE="$KOK/tools/nobet/yemin-penceresi-mutasyon-karnesi.txt"
NOBET="tests/icerik/yemin-penceresi-nobet.test.ts"

mkdir -p "$KOK/tools/nobet/yedek"
cp "$HEDEF" "$YEDEK" || exit 1
: > "$KARNE"

kos() { # $1=ad $2=beklenen(KIRMIZI|YESIL) $3=kural
  local ham kod cikti
  # ⚠ Ajan/paralel koşumda test YALNIZ izole betikle (CLAUDE.md güvenlik çiti).
  ham=$(cd "$KOK" && bash scripts/test-izole.sh "$NOBET" 2>&1)
  kod=$?
  cikti=$(printf '%s' "$ham" | sed -E 's/'$'\x1b''\[[0-9;]*m//g')
  local sonuc="YESIL"; [ $kod -ne 0 ] && sonuc="KIRMIZI"
  local kirilan
  kirilan=$(echo "$cikti" | grep -oE '● YEMİN PENCERESİ NÖBETİ › [^›]+' \
    | sed 's/● YEMİN PENCERESİ NÖBETİ › //' | sort -u | tr '\n' '|')
  local hukum="TUTTU"; [ "$sonuc" != "$2" ] && hukum="!!! KACIRDI !!!"
  printf '%-8s %-46s bekle=%-8s sonuc=%-8s %s\n        kural: %s\n        kirilan: %s\n' \
    "$1" "$(echo "$cikti" | grep -oE 'Tests:.*' | head -1)" "$2" "$sonuc" "$hukum" "$3" "${kirilan:-—}" >> "$KARNE"
  cp "$YEDEK" "$HEDEF"
}

# ── M0 — taban
kos "M0" "YESIL" "mutasyonsuz taban"

# ── M1 — YASA-4: arma anahtarı DONUK state hash önekine kaydı
perl -0pi -e "s/export const ARMA_ANAHTAR_ONEKI = 'lfa:vow_armed:' as const;/export const ARMA_ANAHTAR_ONEKI = 'lfa:state:vow_' as const;/" "$HEDEF"
kos "M1" "KIRMIZI" "YASA-4 arma DONUK hash'e dokunmaz"

# ── M2 — YASA-3: pencere genişliği motordan KOPTU (kopya, ayna değil)
perl -0pi -e "s/export const PENCERE_MS = 3700 as const;/export const PENCERE_MS = 5000 as const;/" "$HEDEF"
kos "M2" "KIRMIZI" "YASA-3 PENCERE_MS ≡ OMEGATSU_PHASE_MS"

# ── M3 — YASA-5: açılış ucu tap yolunda BEKLENİR oldu (30-60 ms tap'e bindi)
perl -0pi -e "s/    tapYolunda: true,\n    beklenir: false,/    tapYolunda: true,\n    beklenir: true,/" "$HEDEF"
kos "M3" "KIRMIZI" "YASA-5 tap yoluna bekleme eklenmez"

# ── M4 — YASA-5: armasız oyuncu da sorgu ödemeye başladı
perl -0pi -e "s/  armasizSorgu: 0,/  armasizSorgu: 1,/" "$HEDEF"
kos "M4" "KIRMIZI" "YASA-5 armasiz oyuncu SIFIR oder"

# ── M5 — YASA-2: arma satırı (kazanım DEĞİL) altın giydi
perl -0pi -e "s/    rol: 'ARMA_SATIRI',\n    enMetin: 'Say it before the chain. The chain is the witness.',\n    trMetin: 'Zincirden önce söyle. Tanık zincirin kendisi.',\n    kanal: 'LFA_COMBO',\n    token: 'brandMuted',/    rol: 'ARMA_SATIRI',\n    enMetin: 'Say it before the chain. The chain is the witness.',\n    trMetin: 'Zincirden önce söyle. Tanık zincirin kendisi.',\n    kanal: 'LFA_COMBO',\n    token: 'brandGold',/" "$HEDEF"
kos "M5" "KIRMIZI" "YASA-2 kazanilan != satin alinan (altin yalniz kazanima)"

# ── M6 — YASA-11: sahte aciliyet dili sızdı
perl -0pi -e "s/enMetin: 'NOT YET — there is nothing here you could put down.',/enMetin: 'NOT YET — there is nothing here you could put down. LAST CHANCE.',/" "$HEDEF"
kos "M6" "KIRMIZI" "YASA-11 sahte aciliyet dili yok"

# ── M7 — YASA-10: hedef alanı 44pt'nin altına düştü
perl -0pi -e "s/    ne: 'Görevler panosunu aç',\n    hedefPt: 44,/    ne: 'Görevler panosunu aç',\n    hedefPt: 32,/" "$HEDEF"
kos "M7" "KIRMIZI" "YASA-10 hedef alani >=44pt"

# ── M8 — YASA-9: hareket RDL kapısını atladı (ham withAnimation)
perl -0pi -e "s/  kapi: 'RDLMotion.honest',/  kapi: 'withAnimation',/" "$HEDEF"
kos "M8" "KIRMIZI" "YASA-9 hareket RDLMotion.honest kapisindan gecer"

# ── M9 — YASA-8: ölçülmemiş maliyete ms UYDURULDU
perl -0pi -e "s/  kareButcesiMs: null as number \| null,/  kareButcesiMs: 8 as number | null,/" "$HEDEF"
kos "M9" "KIRMIZI" "YASA-8 olculmeden ms yazilmaz"

# ── M10 — YASA-6: bir dal SESSİZLEŞTİ (sebep cümlesi boşaldı)
perl -0pi -e "s/    en: 'One end of the window could not be read. Nothing is claimed.',/    en: '',/" "$HEDEF"
kos "M10" "KIRMIZI" "YASA-6 sessiz dal yok (her sebep cumle tasir)"

# ── M11 — YASA-6 (saf yasa): orta uç dalı SİLİNDİ, kırık yemin TUTULDU sayılır
perl -0pi -e "s/  if \(o\.ortaUcKirildi\) \{\n    return \{ okundu: true, hukum: 'TUTULMADI', sebep: 'ORTA_UC_KIRILDI' \};\n  \}\n//" "$HEDEF"
kos "M11" "KIRMIZI" "YASA-6 saf yasa her dalda sebep dondurur"

# ── M12 — YASA-1: kanal çapası uydurma bir sembole bağlandı
perl -0pi -e "s/    sembol: 'tickQuest',/    sembol: 'tickQuestOdulu',/" "$HEDEF"
kos "M12" "KIRMIZI" "YASA-1 kanal CANLI olmali (tanim rolu)"

# ── M13 — YASA-12: ilan edilen çağrı sayısı ölçümle ayrıştı (ham sayı yanıltır)
perl -0pi -e "s/  cagriSayisi: 4,/  cagriSayisi: 6,/" "$HEDEF"
kos "M13" "KIRMIZI" "YASA-12 ilan edilen sayi OLCULEN sayidir"

# ── M14 — YASA-13: yemin listesi burada İKİNCİ KEZ tanımlandı (iki kopya)
perl -0pi -e "s/export const KANAL: KazanimKanali = 'LFA_COMBO';/export const YEMINLER: readonly string[] = ['bareChain'];\nexport const KANAL: KazanimKanali = 'LFA_COMBO';/" "$HEDEF"
kos "M14" "KIRMIZI" "YASA-13 kardesi tekrar etmez (tek gercek kaynak)"

# ── M15 — YASA-12: park gerekçesi ÖLÇÜM değil "zaman yoktu" oldu
perl -0pi -e "s/      'Boğaz ÖLÇÜLDÜ ve TEKİL \(invalidateEquippedEffectsCache\); maliyet bir ' \+\n      'işarettir\. Ama boğaz bir SERVİS dosyasıdır ve bu kalem bir İÇERİK ' \+\n      'bildirimidir — kod, içerik kapandıktan sonra yazılır\. Delik İLAN ' \+\n      'EDİLDİ \(ORTA_UC\), gizlenmedi\.',/      'Bu turda zaman yoktu, sonra bakılır — kapatması kolay görünüyor.',/" "$HEDEF"
kos "M15" "KIRMIZI" "YASA-12 park gerekcesi OLCUM olmali"

# ── M16 — YASA-4: arma TTL'i pencereden DAR oldu (kapanmayan zincir armayı yakar)
perl -0pi -e "s/export const ARMA_TTL_SN = 900 as const;/export const ARMA_TTL_SN = 2 as const;/" "$HEDEF"
kos "M16" "KIRMIZI" "YASA-4 arma TTL pencereden genis"

# ── KONTROL — zararsız TR ifade değişikliği kuralı KIRMAZ
perl -0pi -e "s/    trMetin: 'Kuruldu\. Sıradaki zincirin iki ucundan okunacak\.',/    trMetin: 'Kuruldu. Sıradaki zincirin her iki ucundan okunacak.',/" "$HEDEF"
kos "KONTROL" "YESIL" "zararsiz TR ifade degisikligi kurali kirmaz"

# ── KONTROL-2 — gerekçeli YENİ bir PARK kalemi kuralı KIRMAZ
#    ⚠ İlk yazımda bu kontrol `Tests: 0 total` döndürdü (kesme işareti dizeyi
#    kırdı) — DERLENMEYEN MUTASYON KANIT DEĞİLDİR, körlüktür. Kesme işareti
#    taşımayan bir metinle yeniden yazıldı.
perl -0pi -e "s/export const PARK: readonly ParkKalemi\[\] = \[/export const PARK: readonly ParkKalemi[] = [\n  {\n    kimlik: 'kontrolKalemi',\n    ne: 'Arma satirinin gorev panosundaki sira yeri.',\n    sebep: 'Pano sirasi baska bir hattin olcumune bagli; bu turda olculmedi ve sira uydurulmaz. Kalem gerekcesiyle bekler.',\n  },/" "$HEDEF"
kos "KONTROL-2" "YESIL" "gerekceli yeni PARK kalemi kurali kirmaz"

echo "karne: $KARNE"
cat "$KARNE"
