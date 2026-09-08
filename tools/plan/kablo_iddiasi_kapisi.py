#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""KABLO İDDİASI — *"bu kod çağrılmıyor"* diyen yorum DOĞRU MU?

🔴 NİYE VAR: aynı sınıf yalan TEK DOSYADA ÜÇ KEZ çıktı (2026-09-08,
`tme.service.ts`):

  1. başlık: *"FAZ 1a-i servisi … KABLO YOK"*
  2. başlık: *"`tickTme` hiçbir yerden çağrılmaz, route mount edilmez,
     cron kayıtlı değil. Canlı davranış değişimi: SIFIR."*
  3. `tickTme` doc'u: *"Şu an HİÇBİR yerden çağrılmaz (FAZ 1a-ii kablo)."*

Üçü de yanlıştı: `tickTme`in DÖRT çağıranı var, route `app.ts`te mount
edilmiş, cron `scheduler.ts`te kayıtlı. Ve bu bir süs kusuru değildi —
üçüncü yalan yüzünden bir CTA rotası "TME hareketi ticarettir" varsayımıyla
sabit kaldı ve oyuncu yanlış kapıya gönderildi (indeks:5.1).

Kusur İKİNCİ kez olduysa ilk çözüm YORUMDU ([[feedback_hatirlamak_mekanizma_degil]]).
Üçüncüde mekanizma yazılır. Bu kapı ondan ibarettir:

    Bir yorum *"X çağrılmıyor / mount edilmiyor / kayıtlı değil"* diyorsa,
    X'in GERÇEKTEN çağrılmadığı ÖLÇÜLÜR. Ölçüm çürütürse KIRMIZI.

Üç yasa:
  Y1  ÇAĞRI İDDİASI: *"<sembol> … çağrılmaz"* diyen yorumun sembolü, kendi
      dosyası DIŞINDA çağrılıyorsa iddia YALANDIR.
  Y2  MOUNT İDDİASI: *"route mount edilmez"* diyen bir dosyanın router'ı
      `app.ts`te `app.use(...)` ile bağlıysa iddia YALANDIR.
  Y3  CRON İDDİASI: *"cron kayıtlı değil"* diyen bir dosyanın job'u
      `jobs/scheduler.ts` tarafından import ediliyorsa iddia YALANDIR.

⚠ VAKUM: kaynak ağacı beklenenden küçükse ya da hiçbir iddia deseni
tanınmıyorsa KIRMIZI. "Hiç iddia bulamadım" ile "iddiaların hepsi doğru"
aynı şekle sahip olamaz ([[feedback_vakum_basari]]) — bu yüzden kapı, kendi
desenini bir ÖRNEK ÜZERİNDE sınar (aşağıda `_kendini_sina`).
"""
import re
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
SRC = KOK / "src"
APP = SRC / "app.ts"
SCHEDULER = SRC / "jobs/scheduler.ts"

# *"… `tickTme` … çağrılmaz"* — sembol yorumun İÇİNDE backtick'li.
CAGRI_IDDIA = re.compile(
    r"`([A-Za-z_][A-Za-z0-9_]*)`[^\n]{0,120}?"
    r"(?:hiçbir yerden çağrılmaz|HİÇBİR yerden çağrılmaz|çağrılmıyor|"
    r"hiç çağrılmaz)")
MOUNT_IDDIA = re.compile(r"route mount edilmez|router mount edilmiyor")
CRON_IDDIA = re.compile(r"cron kayıtlı değil|cron kaydı yok")

# 🔴 ALINTI CANLI İDDİA DEĞİLDİR. İlk koşuda kapı KENDİ DÜZELTME NOTUMU
#    yakaladı: not eski yalanı deponun alıntı biçimiyle (`*"…"*`) AKTARIYOR
#    ve regex alıntıyı canlı bir iddia sandı. Kusuru ANLATAN yorum kusurun
#    metnini zorunlu olarak taşır ([[feedback_yorum_kodu_taklit_eder]]).
#
#    ⚠ Ve bu bir MUAFİYET DEĞİL bir AYIRT ETMEDİR: yalnız `*"` ile `"*`
#    arasındaki span düşer. Alıntı işaretlerinin DIŞINDA yazılan bir iddia
#    tam olarak eskisi gibi ölçülür — yani kural gevşemiyor, kapsamı
#    doğru yere oturuyor.
ALINTI = re.compile(r'\*"(?:[^"]|"(?!\*))*"\*', re.S)


def _alintisiz(yorum: str) -> str:
    """Alıntı spanlarını BOŞLUKLA değiştirir (satır sayısı korunur)."""
    return ALINTI.sub(lambda m: " " * len(m.group(0)), yorum)


def _yorumlar(kaynak: str):
    """(satir_no, yorum_metni) — YALNIZ yorumlar; kodun kendisi değil."""
    out = []
    i, n, satir = 0, len(kaynak), 1
    durum = "normal"
    tampon, bas = [], 1
    tirnak = ""
    while i < n:
        ch = kaynak[i]
        iki = kaynak[i:i + 2]
        if ch == "\n":
            satir += 1
        if durum == "normal":
            if iki == "/*":
                durum, bas, tampon, i = "blok", satir, [], i + 2
                continue
            if iki == "//":
                durum, bas, tampon, i = "satir", satir, [], i + 2
                continue
            if ch in "\"'`":
                durum, tirnak, i = "dize", ch, i + 1
                continue
            i += 1
            continue
        if durum == "blok":
            if iki == "*/":
                out.append((bas, "".join(tampon)))
                durum, i = "normal", i + 2
                continue
            tampon.append(ch)
            i += 1
            continue
        if durum == "satir":
            if ch == "\n":
                out.append((bas, "".join(tampon)))
                durum = "normal"
                i += 1
                continue
            tampon.append(ch)
            i += 1
            continue
        # dize
        if ch == "\\":
            i += 2
            continue
        if ch == tirnak:
            durum = "normal"
        i += 1
    if durum in ("blok", "satir") and tampon:
        out.append((bas, "".join(tampon)))
    return out


def _kod(kaynak: str) -> str:
    """Yorumsuz kod — çağrı sayımı yalnız burada yapılır."""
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


def _kendini_sina() -> bool:
    """Desen gerçekten ısırıyor mu? Yalan bir örnek YAKALANMALI, doğru
    bir örnek GEÇMELİ. Isırmayan bir kapı süstür."""
    yalan = "/** `foo` hiçbir yerden çağrılmaz. */"
    y = _yorumlar(yalan)
    if not y or not CAGRI_IDDIA.search(y[0][1]):
        return False
    kod_ornegi = "const s = '`bar` hiçbir yerden çağrılmaz';"
    if _yorumlar(kod_ornegi):
        return False  # dize İÇİ iddia yorum sayılmamalı
    # ALINTI düşmeli: düzeltme notu eski yalanı aktarınca kapı ötmemeli…
    alinti = '/** Eskiden *"`baz` hiçbir yerden çağrılmaz"* diyordu; YANLIŞ. */'
    a = _yorumlar(alinti)
    if not a or CAGRI_IDDIA.search(_alintisiz(a[0][1])):
        return False
    # …ama alıntı DIŞINDAKİ aynı cümle hâlâ yakalanmalı (kural gevşemedi).
    if not CAGRI_IDDIA.search(_alintisiz(y[0][1])):
        return False
    return True


def main() -> int:
    if not SRC.exists():
        print(f"🔴 VAKUM: kaynak dizini yok — {SRC}")
        return 2
    dosyalar = sorted(SRC.rglob("*.ts"))
    if len(dosyalar) < 200:
        print(f"🔴 VAKUM: src ağacında {len(dosyalar)} .ts — çok az, tarama kör.")
        return 2
    if not _kendini_sina():
        print("🔴 VAKUM: kapı KENDİ SINAVINI geçemedi — desen ısırmıyor ya da "
              "dize içi metni yorum sanıyor. Ölçemeyen kapı yeşil yanmaz.")
        return 2

    metinler = {f: f.read_text(encoding="utf-8", errors="ignore") for f in dosyalar}
    kodlar = {f: _kod(m) for f, m in metinler.items()}

    ihlal = []
    iddia_sayisi = 0

    for f, metin in metinler.items():
        for no, ham_yorum in _yorumlar(metin):
            yorum = _alintisiz(ham_yorum)
            # ═══ Y1 · ÇAĞRI ═══════════════════════════════════════════════
            for m in CAGRI_IDDIA.finditer(yorum):
                sembol = m.group(1)
                iddia_sayisi += 1
                cagiranlar = []
                desen = re.compile(r"\b" + re.escape(sembol) + r"\s*\(")
                for g, kod in kodlar.items():
                    if g == f:
                        continue
                    if desen.search(kod):
                        cagiranlar.append(str(g.relative_to(KOK)))
                if cagiranlar:
                    ihlal.append(
                        f"{f.relative_to(KOK)}:{no} — yorum `{sembol}` "
                        f"çağrılmıyor diyor, ama {len(cagiranlar)} dosya "
                        f"çağırıyor: {cagiranlar[:4]}. Yalan söyleyen bir "
                        "yorum, okuyanı ölçüm yapmadan karar vermeye çağırır.")

            # ═══ Y2 · MOUNT ═══════════════════════════════════════════════
            if MOUNT_IDDIA.search(yorum):
                iddia_sayisi += 1
                if APP.exists():
                    app = _kod(APP.read_text(encoding="utf-8"))
                    ad = f.stem.replace(".route", "")
                    if re.search(r"app\.use\([^)]*" + re.escape(ad), app, re.I):
                        ihlal.append(
                            f"{f.relative_to(KOK)}:{no} — yorum route'un mount "
                            f"EDİLMEDİĞİNİ söylüyor ama `app.ts` `{ad}`i "
                            "mount ediyor.")

            # ═══ Y3 · CRON ════════════════════════════════════════════════
            if CRON_IDDIA.search(yorum):
                iddia_sayisi += 1
                if SCHEDULER.exists():
                    sch = _kod(SCHEDULER.read_text(encoding="utf-8"))
                    ad = f.stem
                    if ad and ad in sch:
                        ihlal.append(
                            f"{f.relative_to(KOK)}:{no} — yorum cron'un KAYITLI "
                            f"OLMADIĞINI söylüyor ama `jobs/scheduler.ts` "
                            f"`{ad}`i import ediyor.")

    if ihlal:
        print("🔴 KABLO İDDİASI KAPISI — %d YALAN YORUM" % len(ihlal))
        for i in ihlal:
            print("  ✕ " + i)
        return 1

    print(f"✅ KABLO İDDİASI TEMİZ — {len(dosyalar)} .ts tarandı · "
          f"{iddia_sayisi} kablosuzluk iddiası ÖLÇÜLDÜ, hepsi doğru "
          "(kapı kendi sınavını da geçti)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
