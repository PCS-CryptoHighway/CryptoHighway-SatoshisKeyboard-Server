#!/bin/bash
# ═══════════════════════════════════════════════════════════════════════════
# SIM HESABI ÇÖZÜCÜ — tek kural, tek kaynak (#509)
# ═══════════════════════════════════════════════════════════════════════════
# Sim doğrulama hesabının e-postası DEPODA DURMAZ. Sıra:
#   1. `CHW_SIM_EMAIL` verildiyse o.
#   2. Yoksa depo DIŞINDAKİ yerel dosya: `${CHW_SIM_HESAP_DOSYASI:-~/sk-data/sim-hesap}`
#      (tek satır; git'e hiç girmez, gitignore gerekmez).
#   3. İkisi de yoksa AÇIK HATA (rc 3) — değer uydurulmaz, sabit varsayılan yok.
#
# Kullanan: scripts/mint-sim-token.sh · scripts/kapi-lfa-only.sh. iOS
# `sim-probe.sh` / `kof-avi.sh` mint'i çağırır → aynı kural, çift kaynak yok.
#
# Çözülen değer yalnız stdout'a (yakalayan değişkene) gider; HİÇBİR mesajda
# basılmaz. `sim_hesap_kaynak` kaynağın ADINI verir (değeri değil).
#
# Dosyayı oluşturmak (kendi terminalinde, değeri kendin yaz):
#   mkdir -p ~/sk-data && printf '%s\n' '<sim hesabı e-postası>' > ~/sk-data/sim-hesap && chmod 600 ~/sk-data/sim-hesap
# ═══════════════════════════════════════════════════════════════════════════

sim_hesap_dosyasi() { printf '%s' "${CHW_SIM_HESAP_DOSYASI:-$HOME/sk-data/sim-hesap}"; }

# Kaynağın ADI (değer değil): mesajlarda e-posta yerine bu basılır.
sim_hesap_kaynak() {
  if [ -n "${CHW_SIM_EMAIL:-}" ]; then printf 'CHW_SIM_EMAIL'
  else printf 'dosya %s' "$(sim_hesap_dosyasi | sed "s#^$HOME#~#")"; fi
}

sim_hesap_coz() {
  local dosya deger=""
  dosya="$(sim_hesap_dosyasi)"
  if [ -n "${CHW_SIM_EMAIL:-}" ]; then
    deger="$CHW_SIM_EMAIL"
  elif [ -f "$dosya" ]; then
    deger="$(head -n 1 "$dosya" | tr -d '[:space:]')"
    if [ -z "$deger" ]; then
      echo "🔴 sim hesabı dosyası BOŞ: $(sim_hesap_kaynak) (ilk satır e-posta olmalı)" >&2
      return 3
    fi
  else
    echo "🔴 sim hesabı yok: CHW_SIM_EMAIL verilmedi ve $(sim_hesap_kaynak | sed 's/^dosya //') bulunamadı." >&2
    echo "   Oluştur (değeri kendin yaz; depoya GİRMEZ):" >&2
    echo "     mkdir -p ~/sk-data && printf '%s\\n' '<sim hesabı e-postası>' > ~/sk-data/sim-hesap && chmod 600 ~/sk-data/sim-hesap" >&2
    echo "   ya da tek koşu için: CHW_SIM_EMAIL=<e-posta> bash <betik>" >&2
    return 3
  fi
  case "$deger" in
    *@*.*) ;;
    *) echo "🔴 sim hesabı e-posta biçiminde değil (kaynak: $(sim_hesap_kaynak))" >&2; return 3 ;;
  esac
  printf '%s' "$deger"
}

# Kuru kip: yalnız çöz, ağ/sunucu yok, değer BASILMAZ (kaynak + bayt).
sim_hesap_kuru() {
  local e
  e="$(sim_hesap_coz)" || return $?
  echo "== SİM HESABI ÇÖZÜLDÜ == kaynak: $(sim_hesap_kaynak) · ${#e} bayt (değer BASILMADI)"
}
