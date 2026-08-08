#!/usr/bin/env bash
#
# MUTASYON DİSİPLİNİ YARDIMCISI — kır/geri-al güvenli hale gelir.
#
# 2026-08-08 dersi: mutasyon geri-alımı `git checkout -- <dosya>` ile
# yapılınca COMMIT'LENMEMİŞ değişiklikler de silindi (S3 reward kodu elle
# yeniden inşa edilmek zorunda kaldı). İkinci ders: string-replace ile
# geri-alım, aynı kalıp dosyada birden çok kez geçince YANLIŞ satırı
# değiştirdi. Bu yardımcı iki hata sınıfını da kapatır: mutasyondan önce
# birebir kopya alınır, geri-alım kopyayı geri koymaktır.
#
# Kullanım:
#   scripts/mutate.sh apply  src/x.ts   # yedek al → sonra dosyayı bilerek boz
#   scripts/mutate.sh revert src/x.ts   # yedeği geri koy (bozulma tamamen gider)
#   scripts/mutate.sh status            # açık .mutbak yedeklerini listele
#
set -euo pipefail
cmd="${1:-}"

case "$cmd" in
  apply)
    f="$2"
    [ -f "$f" ] || { echo "yok: $f"; exit 1; }
    [ -f "$f.mutbak" ] && { echo "zaten açık mutasyon var: $f.mutbak — önce revert"; exit 1; }
    cp "$f" "$f.mutbak"
    echo "yedek alındı: $f.mutbak — dosyayı şimdi bilerek boz, testin KIZARDIĞINI gör"
    ;;
  revert)
    f="$2"
    [ -f "$f.mutbak" ] || { echo "yedek yok: $f.mutbak"; exit 1; }
    mv "$f.mutbak" "$f"
    echo "geri alındı: $f (yedekten birebir)"
    ;;
  status)
    found=$(find src tests -name "*.mutbak" 2>/dev/null || true)
    if [ -n "$found" ]; then
      echo "AÇIK MUTASYONLAR (commit'ten önce kapat):"
      echo "$found"
      exit 1
    fi
    echo "açık mutasyon yok"
    ;;
  *)
    echo "kullanım: scripts/mutate.sh apply|revert <dosya> | status"
    exit 2
    ;;
esac
