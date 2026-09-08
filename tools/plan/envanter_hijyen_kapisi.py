#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""ENVANTER HİJYENİ — kova ↔ verdict ↔ sayaç ↔ route (indeks:0.17 · 0.6).

`autenticity-envanter-2026-08-16.json` bu planın en büyük tekil envanteri.
Üç ayrı gerçeklik taşıyor ve üçü BİRBİRİNİ TUTMUYOR:

  1. BEYAN EDİLEN SAYAÇLAR (`sayimlar`)
  2. KOVALARIN GERÇEK UZUNLUĞU (`ACIK` · `READER` · `BLOKLU` · `kapaliKalemler`)
  3. HER KALEMİN KENDİ `verdict` DEĞERİ

🔴 ÖLÇÜM (2026-09-08):
  · `ACIK` 471 kalem — ama **46'sı CLOSED verdict taşıyor**. Yani açık
    listesine bakan biri 471 iş görüyor, gerçekte 425.
  · `READER` 206 kalem — 171'i gerçekten READER; 10 STALE, 15 CLOSED.
  · `sayimlar.CLOSED = 973` ama `kapaliKalemler` gövdesi **135**.
    Sayaç bir İDDİA, gövde bir OLGU ([[feedback_dolu_alan_dogru_deger_degil]]).
  · `ACIK`ın **471'inin 471'i route DAMGASIZ (%100)** — oysa `READER`ın
    206'sının 206'sı damgalı. Kural (`feedback_route_at_birth`) yeni
    kalemler için yürürlükte; bu 471 kalem kuraldan ESKİ.

⚠ KAYNAK JSON'A YAZILMAZ. Motor kuralı: *"Kaynak TARİHTİR, hüküm BUGÜNDÜR."*
Bu kapı envanteri DÜZELTMEZ — ÖLÇER ve MANDALLAR. Temizlik, kalemler
hüküm defterine taşındıkça doğal olarak gerçekleşir; bu kapı o ilerlemenin
GERİ GİTMEDİĞİNİ garanti eder.

Üç yasa:
  Y1  `ACIK` kovasındaki YANLIŞ YERLEŞMİŞ (CLOSED verdict) kalem sayısı
      tabandan ARTAMAZ.
  Y2  `ACIK`taki route DAMGALI kalem sayısı tabandan DÜŞEMEZ (yalnız artar).
  Y3  Kovaların gövde uzunlukları tabandaki değerlerle AYNI olmalı — envanter
      sessizce küçülüp "temizlendi" gibi görünemez.

VAKUM: envanter okunamazsa / kova sayısı beklenenden azsa KIRMIZI.
"""
import json
import sys
from pathlib import Path

ENV = Path.home() / ".claude/plans/autenticity-envanter-2026-08-16.json"
TABAN = Path(__file__).with_name("envanter_hijyen_tabani.json")
KOVALAR = ["ACIK", "READER", "BLOKLU", "kapaliKalemler"]


def _verdict(x):
    return str(x.get("verdict") or x.get("durum") or "").strip()


def main() -> int:
    if not ENV.is_file():
        print("🔴 VAKUM: envanter yok — %s" % ENV)
        return 2
    try:
        d = json.load(open(ENV, encoding="utf-8"))
    except Exception as e:
        print("🔴 VAKUM: envanter okunamadı — %s" % e)
        return 2
    if not TABAN.is_file():
        print("🔴 VAKUM: taban yok — %s" % TABAN.name)
        return 2
    taban = json.load(open(TABAN, encoding="utf-8"))

    kova = {}
    for k in KOVALAR:
        v = d.get(k)
        if not isinstance(v, list):
            print("🔴 VAKUM: `%s` kovası liste değil — envanterin şekli "
                  "değişmiş." % k)
            return 2
        kova[k] = v
    if sum(len(v) for v in kova.values()) < 500:
        print("🔴 VAKUM: dört kovada toplam %d kalem — çok az, ölçüm kör."
              % sum(len(v) for v in kova.values()))
        return 2

    ihlal, satir = [], []

    # ═══ Y3 · GÖVDE UZUNLUKLARI ══════════════════════════════════════
    for k in KOVALAR:
        t = taban.get("govde_" + k)
        if t is None:
            ihlal.append("VAKUM: `%s` için gövde tabanı yok." % k)
        elif len(kova[k]) != t:
            ihlal.append(
                "`%s` gövdesi DEĞİŞTİ: %d ≠ taban %d. Envanter sessizce "
                "küçülüp 'temizlendi' gibi görünemez; değişim SEBEBİYLE "
                "yazılır." % (k, len(kova[k]), t))

    # ═══ Y1 · YANLIŞ YERLEŞMİŞ KALEM (ACIK'ta CLOSED) ════════════════
    yanlis = [x for x in kova["ACIK"] if _verdict(x).upper().startswith("CLOSED")]
    ty = taban.get("acik_yanlis_yerlesmis")
    satir.append("  ACIK %d kalem · CLOSED verdict taşıyan %d [taban %s] "
                 "⇒ gerçek açık iş %d"
                 % (len(kova["ACIK"]), len(yanlis), ty,
                    len(kova["ACIK"]) - len(yanlis)))
    if ty is None:
        ihlal.append("VAKUM: yanlış-yerleşme tabanı yok.")
    elif len(yanlis) > ty:
        ihlal.append(
            "ACIK kovasında YANLIŞ YERLEŞMİŞ kalem ARTTI: %d > taban %d. "
            "Açık listesine bakan, olmayan işi görür." % (len(yanlis), ty))

    # ═══ Y2 · ROUTE DAMGASI (yalnız ARTAR) ═══════════════════════════
    damgali = [x for x in kova["ACIK"] if str(x.get("route") or "").strip()]
    td = taban.get("acik_route_damgali")
    satir.append("  ACIK route damgalı %d [taban %s] · damgasız %d"
                 % (len(damgali), td, len(kova["ACIK"]) - len(damgali)))
    if td is None:
        ihlal.append("VAKUM: route damga tabanı yok.")
    elif len(damgali) < td:
        ihlal.append(
            "ACIK kovasında route DAMGASI DÜŞTÜ: %d < taban %d — damga "
            "geriye gidemez." % (len(damgali), td))
    elif len(damgali) > td:
        satir.append("     ⚠ YÜKSELDİ: %d > taban %d — tabanı AYNI COMMIT'te "
                     "güncelle." % (len(damgali), td))

    # ═══ SAYAÇ ↔ GÖVDE (rapor; kaynağı düzeltmiyoruz) ════════════════
    say = d.get("sayimlar") or {}
    if say:
        satir.append("  ⓘ BEYAN vs GÖVDE — CLOSED sayacı %s, `kapaliKalemler` "
                     "gövdesi %d. Sayaç bir İDDİA, gövde bir OLGU; kaynak "
                     "TARİH olduğu için düzeltilmez, GÖRÜNÜR kılınır."
                     % (say.get("CLOSED"), len(kova["kapaliKalemler"])))

    if ihlal:
        print("🔴 ENVANTER HİJYENİ — %d KUSUR" % len(ihlal))
        for i in ihlal:
            print("  ✕ " + i)
        return 1

    print("✅ ENVANTER HİJYENİ ÖLÇÜLÜ — 4 kova, %d kalem"
          % sum(len(v) for v in kova.values()))
    for s in satir:
        print(s)
    return 0


if __name__ == "__main__":
    sys.exit(main())
