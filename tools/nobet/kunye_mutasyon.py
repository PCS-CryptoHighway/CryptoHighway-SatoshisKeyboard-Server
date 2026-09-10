"""KÜNYE NÖBETİ — MUTASYON KOŞUCUSU

Her mutasyon KENDİ yasasını kırmalı; kontrol örneği YEŞİL kalmalı.
Karne her adımdan SONRA diske yazılır — `finally` öldürülen süreçte koşmaz.
"""
import pathlib
import shutil
import subprocess
import sys

KOK = pathlib.Path(
    "/Users/ustareader/Documents/CryptoH1/CryptoHighwayServer/.claude/worktrees/kusak-0"
)
KATALOG = KOK / "src/features/items/kunye/kunye.katalog.ts"
DERLE = KOK / "src/features/items/kunye/kunye.derle.ts"
KARNE = pathlib.Path(
    "/Users/ustareader/.claude/plans/piksel/kunye-uc-blok-mutasyon-yedegi.md"
)
NOBET = "tests/kunye/kunye-uc-blok.test.ts"

MUTASYONLAR = [
    (
        "M1",
        "DAL_KAYDI'na blueprint'i OLMAYAN bir eşya eklenir (ITM_007)",
        "B · dal kaydı ≡ ITEM_BLUEPRINTS",
        KATALOG,
        "export const DAL_KAYDI: Record<string, DalKaydi> = {",
        """export const DAL_KAYDI: Record<string, DalKaydi> = {
  ITM_007: {
    statAnahtari: 'uydurmaStat',
    blueprintAnahtari: 'uydurmaStat',
    dosya: 'src/features/lfa/lfa.service.ts',
    sembol: 'applyItemEffect',
    oku: level => level,
    etkiliMi: () => true,
    sablonEN: 'Grants +{n} of something.',
    sablonTR: '+{n} bir şey verir.',
    uyuyanEN: '',
    uyuyanTR: '',
  },""",
    ),
    (
        "M2",
        "rozet HER kopyada brandGold basar (kazanılan≠satın alınan silinir)",
        "D · brandGold yalnız EARNED_*",
        DERLE,
        "      token: basar ? 'brandGold' : 'notr',",
        "      token: 'brandGold',",
    ),
    (
        "M3",
        "sessizlik cümlesine zımni VAAT eklenir ('soon')",
        "C · vaat/aciliyet dili yasak",
        KATALOG,
        "    EN: 'No working stat stands behind this one. Metal and history — nothing is hidden.',",
        "    EN: 'No working stat stands behind this one. A stat is coming soon.',",
    ),
    (
        "M4",
        "kilitli satır %100 değilse GİZLENİR (satır silinir)",
        "E · kilitli satır silinmez",
        DERLE,
        "    kilitli: {",
        "    kilitli: !p.isGuaranteed ? null : {",
    ),
    (
        "M5",
        "PRISM okuması motordan koparılır (10 tabanı düşürülür)",
        "B/H · sayı motorun okuduğu ifadenin aynası",
        KATALOG,
        "    oku: level => 10 + level,",
        "    oku: level => level,",
    ),
]

KONTROL = (
    "K",
    "yerel ad değişikliği + alan sırası (davranış aynı)",
    "—",
    DERLE,
    """  const deger = dal.oku(girdi.level);
  const kanit = { dosya: dal.dosya, sembol: dal.sembol };""",
    """  const okunanDeger = dal.oku(girdi.level);
  const deger = okunanDeger;
  const kanit = { sembol: dal.sembol, dosya: dal.dosya };""",
)


def kos() -> tuple[bool, str]:
    r = subprocess.run(
        ["npx", "jest", NOBET, "--silent"],
        cwd=KOK,
        capture_output=True,
        text=True,
    )
    cikti = r.stdout + r.stderr
    yesil = "Tests:" in cikti and "failed" not in cikti.split("Tests:")[1].split("\n")[0]
    derlendi = "Test suite failed to run" not in cikti
    return yesil and derlendi, cikti


def dusen_yasalar(cikti: str) -> list[str]:
    return sorted(
        {
            s.split("›")[-1].strip()
            for s in cikti.split("\n")
            if "●" in s and "›" in s and "Console" not in s
        }
    )


def yaz(satir: str) -> None:
    with KARNE.open("a", encoding="utf-8") as f:
        f.write(satir + "\n")
        f.flush()


def main() -> int:
    KARNE.parent.mkdir(parents=True, exist_ok=True)
    KARNE.write_text(
        "# KÜNYE — ÜÇ BLOK · MUTASYON KARNESİ\n\n"
        "Nöbet: `tests/kunye/kunye-uc-blok.test.ts` (28 test, DB'siz)\n"
        "Kural: her mutasyon KENDİ yasasını kırar; kontrol YEŞİL kalır.\n"
        "Karne her adımdan SONRA yazılır (öldürülen süreçte `finally` koşmaz).\n\n"
        "| # | Mutasyon | Kırması beklenen yasa | Sonuç | Düşen testler |\n"
        "|---|---|---|---|---|\n",
        encoding="utf-8",
    )

    tamam, ok0 = kos()
    yaz("| M0 | (mutasyonsuz taban) | — | %s | — |" % ("🟢 yeşil" if tamam else "🔴 KIRIK"))
    if not tamam:
        yaz("\n⚠ TABAN KIRIK — mutasyon koşulmadı.\n")
        print(ok0[-3000:])
        return 1

    for kod, ad, yasa, dosya, eski, yeni in MUTASYONLAR + [KONTROL]:
        yedek = dosya.with_suffix(dosya.suffix + ".yedek")
        shutil.copy(dosya, yedek)
        try:
            s = dosya.read_text(encoding="utf-8")
            if eski not in s:
                yaz("| %s | %s | %s | ⚠ DESEN BULUNAMADI | — |" % (kod, ad, yasa))
                continue
            dosya.write_text(s.replace(eski, yeni, 1), encoding="utf-8")
            yesil, cikti = kos()
            derlendi = "Test suite failed to run" not in cikti
            if not derlendi:
                sonuc = "⚠ DERLENMEDİ (kanıt DEĞİL)"
                dusenler = "—"
            elif kod == "K":
                sonuc = "🟢 yeşil kaldı" if yesil else "🔴 KONTROL DÜŞTÜ"
                dusenler = "—" if yesil else "; ".join(dusen_yasalar(cikti))
            else:
                sonuc = "🔴 kırıldı" if not yesil else "🟢 KAÇTI"
                dusenler = "; ".join(dusen_yasalar(cikti)) or "—"
            yaz("| %s | %s | %s | %s | %s |" % (kod, ad, yasa, sonuc, dusenler))
            print("%s -> %s" % (kod, sonuc))
        finally:
            shutil.copy(yedek, dosya)
            yedek.unlink()

    tamam2, _ = kos()
    yaz("| M0' | (geri yükleme sonrası taban) | — | %s | — |" % ("🟢 yeşil" if tamam2 else "🔴 KIRIK"))
    return 0


if __name__ == "__main__":
    sys.exit(main())
