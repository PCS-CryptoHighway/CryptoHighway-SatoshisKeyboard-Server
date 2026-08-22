#!/usr/bin/env bash
#
# ═════════════════════════════════════════════════════════════════════════════
# MÜHÜRLENDİ — 2026-08-22 · BU YOL KAPALI. KANONİK DEPLOY: scripts/deploy.sh
# ═════════════════════════════════════════════════════════════════════════════
#
# NE İDİ
# Bu dosya İKİNCİ bir üretim deploy yoluydu ve tüm adımlarını uzak kabuğa
# STRING olarak gönderiyordu (`ssh_run "cd … && <komut>"`). İçinde derleme
# adımı vardı: üretim makinesinde tsc koşuyordu.
#
# NEDEN KAPATILDI — İKİ AYRI KUSUR, İKİSİ DE CANLI YAŞANDI
#
#  1) SUNUCUDA DERLEME = ÜRETİM ÖLÜMÜ. Üretim makinesi 911MB RAM; derleme
#     6144MB heap ister. SSH koptuğunda yetim bir derleme + yeniden başlatılan
#     ikincisi = aynı makinede İKİ derleme → OOM sarmalı. Bu sınıf ÜÇ kez
#     tekrarlandı (2026-07-20 · 2026-07-25 · 2026-08-09); son ikisi ~2 saat
#     ağ-seviyesi kilit, oyun offline. Kanonik deploy.sh bu dersi öğrendi —
#     build DAİMA Mac'te, sunucuya yalnız rsync gider. Bu ikiz öğrenmedi.
#
#  2) SESSİZ BAŞARI. Komut uzak kabuğa string olarak gittiği için bu dosyanın
#     `set -euo pipefail` satırı ORADA GEÇERSİZDİ. `<komut> 2>&1 | tail -N`
#     kalıbının çıkış kodu `tail`in çıkış kodudur → BAŞARISIZ bir `npm ci` ya
#     da `prisma migrate deploy` exit 0 döndürüyordu. Aracın BAŞARISIZLIĞI
#     başarısıyla AYNI ŞEKLE sahipti. (Aynı ders deploy.sh'ta S1 başlığında
#     ayrıca kayıtlı: "KAPININ ÇIKTISI KISALTILMAZ".)
#
# ÖLÇÜM (2026-08-22): bu dosyaya depoda hiçbir yerden referans YOKTU — tek
# isabetler kendi kullanım başlığıydı. Yani ölü, ama çalıştırılabilir bir
# ayak kapanıydı: `bash scripts/deploy-prod.sh` yazan biri üretimi düşürürdü.
#
# BİLGİ NEREYE GİTTİ (silinmedi, taşındı)
#   · Beş "ÖĞRENİLMİŞ TUZAK" → scripts/deploy.sh başlığı, "KURTARILAN BİLGİ"
#     bloğu, T1–T5 olarak adlandırılmış hâlde.
#   · İki salt-okunur ÖN KOŞUL denetimi (audit-underwater-positions.ts ·
#     audit-harvested-open-positions.ts) → aynı bloğun "ÖN KOŞUL" başlığı.
#   · Tam özgün gövde → git: blob 6e6b4cd, son commit 2575b51.
#     Geri okumak için:  git show 6e6b4cd
#
# NÖBET: tests/deploy/uzak-kabukta-build-yasagi.test.ts bu sınıfın geri
# dönmesini engeller — scripts/ altındaki HERHANGİ bir .sh dosyasında uzak
# kabuğa gönderilen bir derleme komutu görürse kırmızı yanar. Nöbet mantıksal
# satır okur (ters-bölü devamları birleştirilir), çünkü bu dosyadaki derleme
# komutu tam da bir devam satırında saklıydı ve "aynı satırda ssh" ölçütü onu
# GÖREMİYORDU.
#
# ⚠ Bu dosya SİLİNMEDİ, DÖNÜŞTÜRÜLDÜ: kas hafızasıyla ya da eski kabuk
# geçmişinden bu komutu çalıştıran biri "No such file" değil, NEDENİ ve doğru
# yolu görsün diye. Çalıştırılırsa hiçbir şey yapmaz ve exit 1 döner.
#
set -euo pipefail

cat >&2 <<'MUHUR'

  🔴 scripts/deploy-prod.sh MÜHÜRLÜ — bu yol 2026-08-22'de kapatıldı.

  Sebep : adımlarını uzak kabuğa string olarak gönderiyor ve ÜRETİM
          MAKİNESİNDE derleme yapıyordu. Bu mekanizma 2026-07-25 ve
          2026-08-09'da ~2 saat prod-down üretti (OOM sarmalı).
          Ayrıca `| tail` yüzünden başarısız adımlar exit 0 dönüyordu.

  Yerine: bash scripts/deploy.sh            # Mac: build + rsync + aktivasyon
          bash scripts/deploy.sh --server   # sunucu: yalnız aktivasyon

  Ön koşul (salt-okunur, deploy kararından ÖNCE):
          npx tsx scripts/audit-underwater-positions.ts
          npx tsx scripts/audit-harvested-open-positions.ts

  Özgün gövde git'te: git show 6e6b4cd

MUHUR

exit 1
