#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""İKİ ORTAM NÖBETİ — MUTASYON KARNESİ (2026-09-15 · hüküm 21.267).

On bir mutasyon + üç KONTROL. Her mutasyon KENDİ yasasını kırar ve kırdığı
yasa ADIYLA doğrulanır: "kırmızı yandı" yetmez, DOĞRU yasada yanmalı.
Kontroller yalnız günlük/not CÜMLESİNİ değiştirir ve YEŞİL kalmalıdır —
nöbet metni değil DAVRANIŞI sınıyor.

⚠ NİYE VAR: satın alma doğrulaması tek ortamlıydı; oyun App Store'a çıktığı
  gün canlı ayar sandbox'tı ve mağazadan gelen her gerçek satın alma
  reddedilirdi. İki ortamlı doğrulama PARA YOLUNUN kendisidir — yeşil bir
  nöbetin kırılabildiği gösterilmeden "korunuyor" denmez.

⚠ HEDEFLER CANLI PARA KODU. Bu yüzden:
  · yedek ÖNCE diske (`.mutbak`): `finally` öldürülen süreçte KOŞMAZ.
    Süreç ölürse geri alma (her hedef için):
        mv <hedef>.mutbak <hedef>
  · her hedefin sha256'sı ÖNCE ve SONRA basılır: geri alım İDDİA değil ÖLÇÜM.
  · testler İZOLE DB ile koşar (`scripts/test-izole.sh`) — prod'a yol yok.

⚠ DERLENMEYEN MUTASYON KANIT DEĞİLDİR: süit hiç koşmadıysa (`Test suite failed
  to run` · `Tests: 0 total` · hiç `Tests:` satırı yok) kırmızı "yasa ısırdı"
  demek değildir. Karne bunu AYRI işaretler.

Kullanım:
    python3 tools/nobet/apple_iki_ortam_mutasyon.py            # tam karne
    python3 tools/nobet/apple_iki_ortam_mutasyon.py --liste    # yalnız listele
"""
import hashlib
import re
import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
TESTLER = [
    "tests/store-provider/apple-iki-ortam.test.ts",
    "tests/app/apple-hazirlik.test.ts",
]
DOGRULAYICI = "src/features/store-provider/apple.jws-verifier.ts"
ADAPTOR = "src/features/store-provider/apple.adapter.ts"
SAGLIK = "src/features/health/health.servise.ts"
HEDEFLER = [DOGRULAYICI, ADAPTOR, SAGLIK]
KARNE_YOLU = KOK / "tools/nobet/apple-iki-ortam-mutasyon-karnesi.txt"

# (ad, dosya, eski, yeni, kırılması BEKLENEN yasanın deseni)
MUTASYONLAR = [
    (
        "M1 · öteki ortam HİÇ denenmez (tek ortamlı eski hâl)",
        DOGRULAYICI,
        "  VerificationStatus.INVALID_ENVIRONMENT,\n"
        "  VerificationStatus.INVALID_APP_IDENTIFIER,\n"
        "]);",
        "]);",
        r"YASA-1 —",
    ),
    (
        # Kütüphane production doğrulayıcıda kimliği ortamdan ÖNCE sorar.
        "M2 · KİMLİK hatası öteki ortama düşmez (sandbox bildirimi kaybolur)",
        DOGRULAYICI,
        "  VerificationStatus.INVALID_APP_IDENTIFIER,\n]);",
        "]);",
        r"YASA-3 —",
    ),
    (
        "M3 · HER doğrulama hatası öteki ortama düşer (sahte imza iki kez denenir)",
        DOGRULAYICI,
        "return hata instanceof VerificationException && OTEKI_ORTAMA_DUSEN.has(hata.status);",
        "return hata instanceof VerificationException;",
        r"YASA-4 —",
    ),
    (
        "M4 · KURULUM hatası da öteki ortama kaçar (yapılandırma 'bazen çalışır')",
        DOGRULAYICI,
        "return hata instanceof VerificationException && OTEKI_ORTAMA_DUSEN.has(hata.status);",
        "return hata !== undefined;",
        r"YASA-5 —",
    ),
    (
        "M5 · öteki kurulamazsa KURULUM hatası fırlar (yükün hükmü kaybolur)",
        DOGRULAYICI,
        "      throw birincilHata;\n    }\n\n    try {\n      const sonuc = await dogrula(oteki);",
        "      throw kurulumHatasi;\n    }\n\n    try {\n      const sonuc = await dogrula(oteki);",
        r"YASA-6 —",
    ),
    (
        "M6 · hüküm DAİMA ötekinin (bozuk APPLE_APP_ID 'yanlış ortam' diye maskelenir)",
        DOGRULAYICI,
        "throw yukBirincilin ? birincilHata : otekiHata;",
        "throw otekiHata;",
        r"YASA-7 —",
    ),
    (
        "M7 · hüküm DAİMA birincilin (ötekinin gerçek sebebi kaybolur)",
        DOGRULAYICI,
        "throw yukBirincilin ? birincilHata : otekiHata;",
        "throw birincilHata;",
        r"YASA-7 —",
    ),
    (
        "M8 · 404'te öteki uca GİDİLMEZ (canlı satın alma 'bulunamadı')",
        ADAPTOR,
        "if (error?.response?.status !== 404) throw error;",
        "if (error) throw error;",
        r"YASA-8 —",
    ),
    (
        "M9 · HER hata öteki uca gider (anahtar sorunu gizlenir)",
        ADAPTOR,
        "if (error?.response?.status !== 404) throw error;",
        "if (!error) throw error;",
        r"YASA-9 —",
    ),
    (
        "M10 · consumption cevabı öteki uca GİTMEZ (iade sorusu cevapsız)",
        ADAPTOR,
        "if (error?.response?.status !== 404) break;",
        "if (error) break;",
        r"YASA-10 —",
    ),
    (
        # Tarihî kusur şekli: sağlık probunun 2026-09-15 öncesi hâli.
        "M11 · sağlık probu sandbox ayarında APPLE_APP_ID'ye BAKMAZ (eski hâl)",
        SAGLIK,
        "    if (!appleAppIdHam) eksikler.push('APPLE_APP_ID');\n"
        "    else if (!/^\\d+$/.test(appleAppIdHam)) {",
        "    if (!sandbox && !appleAppIdHam) eksikler.push('APPLE_APP_ID');\n"
        "    else if (!sandbox && !/^\\d+$/.test(appleAppIdHam)) {",
        r"SANDBOX \+ APPLE_APP_ID YOK",
    ),
]

KONTROLLER = [
    (
        "K1 · doğrulayıcı günlük CÜMLESİ değişir (davranış aynı)",
        DOGRULAYICI,
        "'[apple-jws] imzalı yük ÖTEKİ ortamda doğrulandı'",
        "'[apple-jws] imzalı yük öteki ortamın doğrulayıcısından geçti'",
    ),
    (
        "K2 · adaptör günlük CÜMLESİ değişir (davranış aynı)",
        ADAPTOR,
        "'[apple-adapter] işlem ayardaki ortamda yok (404) — öteki ortamda aranıyor'",
        "'[apple-adapter] işlem ayardaki uçta bulunamadı (404) — öteki uç deneniyor'",
    ),
    (
        "K3 · sağlık notunun CÜMLESİ değişir ('APPLE_IAP production' kalır)",
        SAGLIK,
        "'production ucunda doğrulanır (her alımda +1 Apple çağrısı) — App Store yayınında '",
        "'production ucunda doğrulanır (her alım bir Apple çağrısı uzar) — App Store yayınında '",
    ),
]

ANSI = re.compile(r"\x1b\[[0-9;]*m")


def sha(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()[:16]


def jest() -> tuple[int, str]:
    r = subprocess.run(
        ["bash", "scripts/test-izole.sh", *TESTLER],
        cwd=KOK, capture_output=True, text=True,
    )
    return r.returncode, ANSI.sub("", r.stdout + r.stderr)


def hukum(kod: int, cikti: str) -> str:
    """Üç hâl: RED · GREEN · DERLENMEDI. "failed yok" YEŞİL DEMEK DEĞİL."""
    if "Test suite failed to run" in cikti:
        return "DERLENMEDI"
    m = re.search(r"Tests:[^\n]*?(\d+) total", cikti)
    if not m or int(m.group(1)) == 0:
        return "DERLENMEDI"
    if re.search(r"Tests:[^\n]*failed", cikti):
        return "RED"
    return "GREEN" if kod == 0 else "BELIRSIZ"


def kirilanlar(cikti: str) -> list[str]:
    """Kırmızı yanan testlerin `●` başlıkları (tekil, sıralı)."""
    satirlar: list[str] = []
    for s in cikti.splitlines():
        s = s.strip()
        if s.startswith("●") and "›" in s and s not in satirlar:
            satirlar.append(s)
    return satirlar


def uygula(dosya: str, eski: str, yeni: str) -> None:
    p = KOK / dosya
    yedek = p.with_suffix(p.suffix + ".mutbak")
    if yedek.exists():
        sys.exit(f"AÇIK MUTASYON VAR: {yedek} — önce elle geri al.")
    shutil.copy2(p, yedek)  # ← YEDEK ÖNCE DİSKE
    src = p.read_text(encoding="utf-8")
    if src.count(eski) != 1:
        shutil.move(str(yedek), str(p))
        sys.exit(f"MUTASYON KURULAMADI: '{eski[:60]}' {src.count(eski)} kez geçiyor ({dosya})")
    p.write_text(src.replace(eski, yeni), encoding="utf-8")


def geri_al(dosya: str) -> None:
    p = KOK / dosya
    yedek = p.with_suffix(p.suffix + ".mutbak")
    if yedek.exists():
        shutil.move(str(yedek), str(p))


def main() -> int:
    if "--liste" in sys.argv:
        for ad, dosya, _, _, desen in MUTASYONLAR:
            print(f"{ad:74s} {desen:28s} {dosya}")
        for ad, dosya, _, _ in KONTROLLER:
            print(f"{ad:74s} {'— (YEŞİL kalır)':28s} {dosya}")
        return 0

    satirlar: list[str] = []

    def yaz(s: str = "") -> None:
        print(s, flush=True)
        satirlar.append(s)

    def karne_yaz() -> None:
        KARNE_YOLU.write_text("\n".join(satirlar) + "\n", encoding="utf-8")

    once = {h: sha(KOK / h) for h in HEDEFLER}
    yaz("═══ İKİ ORTAM NÖBETİ — MUTASYON KARNESİ ═══")
    yaz("nöbetler: " + " · ".join(TESTLER) + "  (izole DB: scripts/test-izole.sh)")
    for h, s in once.items():
        yaz(f"kaynak sha256 (ÖNCE): {h}={s}")

    kod, cikti = jest()
    if hukum(kod, cikti) != "GREEN":
        yaz(f"🔴 M0 {hukum(kod, cikti)} — mutasyondan ÖNCE süit yeşil değil. Karne geçersiz.")
        yaz(cikti[-3000:])
        karne_yaz()
        return 1
    sayim = re.search(r"Tests:[^\n]*", cikti)
    yaz(f"M0 · YEŞİL — {sayim.group(0) if sayim else '?'}")
    yaz()

    hepsi_dogru = True
    for ad, dosya, eski, yeni, desen in MUTASYONLAR:
        uygula(dosya, eski, yeni)
        try:
            kod, cikti = jest()
        finally:
            geri_al(dosya)
        h = hukum(kod, cikti)
        kirilan = kirilanlar(cikti)
        yasada = any(re.search(desen, k) for k in kirilan)
        dogru = h == "RED" and yasada
        hepsi_dogru = hepsi_dogru and dogru
        yaz(f"{'✅' if dogru else '❌'} {ad}")
        ek = " · 🔴 DERLENMEDİ (kanıt değil)" if h == "DERLENMEDI" else ""
        yaz(f"   beklenen '{desen}' · hüküm={h} · doğru yasada={yasada}{ek}")
        for k in kirilan:
            yaz(f"     {k[:150]}")

    yaz()
    for ad, dosya, eski, yeni in KONTROLLER:
        uygula(dosya, eski, yeni)
        try:
            kod, cikti = jest()
        finally:
            geri_al(dosya)
        h = hukum(kod, cikti)
        dogru = h == "GREEN"
        hepsi_dogru = hepsi_dogru and dogru
        yaz(f"{'✅' if dogru else '❌'} {ad}")
        yaz(f"   beklenen: YEŞİL kalır · hüküm={h}")

    yaz()
    birebir = True
    for h in HEDEFLER:
        sonra = sha(KOK / h)
        esit = sonra == once[h]
        birebir = birebir and esit
        yaz(f"kaynak sha256 (SONRA): {h}={sonra} {'✅ birebir' if esit else '🔴 DOSYA DEĞİŞMİŞ'}")
    hepsi_dogru = hepsi_dogru and birebir
    yaz(f"KARNE: {'✅ TAM' if hepsi_dogru else '❌ EKSİK'}")

    karne_yaz()
    return 0 if hepsi_dogru else 1


if __name__ == "__main__":
    sys.exit(main())
