#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""TEK SAYAÇ — üç eğitim tek MOVEMENT defterine yazar (indeks:8.4 · L4).

Zincirin tezi `LFA( ItemTerminal( CryptoMarket ) )`: odak kazanılır,
ekonomide test edilir, bedeli hissedilir. L4 bunun ÖLÇÜSÜDÜR — üç eğitimin
üçü de TEK bir hareket defterine yazmalı. Üç ayrı sayaç, üç ayrı gerçek
demektir ve o gerçekler kaçınılmaz olarak ayrışır.

🔴 KURAL BUGÜN TUTUYOR AMA HİÇBİR KAPI ONU TUTMUYORDU (20.5'in aynısı):
  LFA        → `lfa.socket.ts`                 `tickTme(…, 'OMEGATSU_COMPLETE')`
  ItemTerminal → `market.deployment.service.ts` `tickTme(…, 'TRADE_COMPLETE')`
  CryptoMarket → `activeMission.service.ts`     `tickTme(…, 'POSITION_CLOSE')`
Üçünden biri sessizce kaldırılsa TME karnesi eksik bir hayat gösterirdi ve
hiçbir şey kırmızı yanmazdı — oyuncunun antrenmanının bir bölümü defterden
düşerdi. Bu bir SESSİZ KAYIPTIR.

Dört yasa:
  Y1  TAŞIYICI: `TME_MOVEMENT_METRICS` içindeki HER metrik, `tme.service.ts`
      DIŞINDA en az bir `tickTme(…, '<METRİK>')` çağrısıyla besleniyor.
      Girdisi olmayan bir metrik, sayacı olmayan bir eğitimdir.
  Y2  Beslemeler EN AZ ÜÇ AYRI dosyadan gelir — tek dosyadan üç çağrı, üç
      eğitim değil tek eğitimin üç adıdır.
  Y3  TEK DEFTER: `tickTme` yalnız BİR yerde tanımlıdır. İkinci bir tanım,
      iki defter demektir ve iki defter er geç ayrışır.
  Y4  VAKUM: metrik listesi okunamaz ya da boşsa KIRMIZI — boş kümede her
      iddia doğrudur.

⚠ Kural LİSTEDEN değil METRİK DİZİSİNDEN türetilir: listeye yeni bir metrik
girerse kapı onu da arar ([[feedback_hatirlamak_mekanizma_degil]]).
"""
import re
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
SRV = KOK / "src/features/tme/tme.service.ts"
KAYNAK = KOK / "src"


def _yorum_soy(kaynak: str) -> str:
    """TS yorumlarını siler, dizeleri KORUR — bu kapının kendi gerekçesi
    yasaklı biçimleri ALINTILIYOR ([[feedback_yorum_kodu_taklit_eder]])."""
    cikti, i, n = [], 0, len(kaynak)
    durum, tirnak = "normal", ""
    while i < n:
        ch = kaynak[i]
        iki = kaynak[i:i + 2]
        if durum == "normal":
            if iki == "/*":
                durum, i = "blok", i + 2
                continue
            if iki == "//":
                durum, i = "satir", i + 2
                continue
            if ch in "\"'`":
                durum, tirnak = "dize", ch
                cikti.append(ch)
                i += 1
                continue
            cikti.append(ch)
            i += 1
            continue
        if durum == "blok":
            if iki == "*/":
                durum, i = "normal", i + 2
            else:
                if ch == "\n":
                    cikti.append(ch)
                i += 1
            continue
        if durum == "satir":
            if ch == "\n":
                durum = "normal"
                cikti.append(ch)
            i += 1
            continue
        if ch == "\\":
            cikti.append(kaynak[i:i + 2])
            i += 2
            continue
        if ch == tirnak:
            durum = "normal"
        cikti.append(ch)
        i += 1
    return "".join(cikti)


def main() -> int:
    if not SRV.exists():
        print("🔴 VAKUM: `tme.service.ts` yok — kapı ölçemez.")
        return 2
    tme = _yorum_soy(SRV.read_text(encoding="utf-8"))

    m = re.search(r"TME_MOVEMENT_METRICS\s*=\s*\[(?P<g>.*?)\]", tme, re.S)
    if not m:
        print("🔴 VAKUM: `TME_MOVEMENT_METRICS` dizisi bulunamadı.")
        return 2
    metrikler = re.findall(r"'([A-Z_]+)'", m.group("g"))
    if not metrikler:
        print("🔴 VAKUM: metrik listesi BOŞ — boş kümede her iddia doğrudur.")
        return 2

    ihlal = []
    besleyen = {mtr: set() for mtr in metrikler}

    for ts in KAYNAK.rglob("*.ts"):
        if ts.resolve() == SRV.resolve():
            continue
        govde = _yorum_soy(ts.read_text(encoding="utf-8", errors="replace"))
        for mtr in metrikler:
            if re.search(r"tickTme\s*\([^)]*'" + re.escape(mtr) + r"'", govde):
                besleyen[mtr].add(str(ts.relative_to(KOK)))

    # ═══ Y1 · her metriğin BİR girdisi var ═══════════════════════════════
    for mtr in metrikler:
        if not besleyen[mtr]:
            ihlal.append(
                "`%s` metriği hiçbir yerden `tickTme` ile BESLENMİYOR — "
                "girdisi olmayan bir metrik, sayacı olmayan bir eğitimdir; "
                "oyuncunun antrenmanının o bölümü defterden düşer." % mtr)

    # ═══ Y2 · en az ÜÇ ayrı besleyici dosya ══════════════════════════════
    tum_dosyalar = set().union(*besleyen.values()) if besleyen else set()
    if len(tum_dosyalar) < 3:
        ihlal.append(
            "Hareket defterini besleyen dosya sayısı %d (en az 3 bekleniyor) — "
            "tek dosyadan gelen çağrılar üç EĞİTİM değil, tek eğitimin üç "
            "adıdır. Zincir LFA( ItemTerminal( CryptoMarket ) ) üç ayrı yerden "
            "yazmak zorundadır." % len(tum_dosyalar))

    # ═══ Y3 · TEK DEFTER ═════════════════════════════════════════════════
    tanim = len(re.findall(
        r"(export\s+)?(async\s+)?function\s+tickTme\b|const\s+tickTme\s*=",
        tme))
    disari = 0
    for ts in KAYNAK.rglob("*.ts"):
        if ts.resolve() == SRV.resolve():
            continue
        g = _yorum_soy(ts.read_text(encoding="utf-8", errors="replace"))
        disari += len(re.findall(
            r"(export\s+)?(async\s+)?function\s+tickTme\b|const\s+tickTme\s*=",
            g))
    if tanim == 0:
        ihlal.append("`tickTme` `tme.service.ts` içinde TANIMLI DEĞİL.")
    if tanim + disari > 1:
        ihlal.append(
            "`tickTme` %d yerde tanımlı — iki defter iki gerçek demektir ve "
            "o gerçekler er geç ayrışır." % (tanim + disari))

    if ihlal:
        print("🔴 TEK SAYAÇ KIRIK — %d kusur" % len(ihlal))
        for i in ihlal:
            print("  ✕ " + i)
        return 1

    print("✅ TEK SAYAÇ — %d metrik, %d ayrı eğitim dosyasından besleniyor · "
          "defter TEK (`tickTme` bir yerde tanımlı)"
          % (len(metrikler), len(tum_dosyalar)))
    for mtr in metrikler:
        print("   · %-18s ← %s" % (mtr, ", ".join(sorted(besleyen[mtr]))))
    return 0


sys.exit(main())
