#!/usr/bin/env python3
"""AV DEFTERİ (THE HUNT) — mutasyon koşumu (2026-09-12 · 21.19).

Nöbet: `tests/hunt/av-defteri.test.ts` (Y1…Y12).

Her mutasyon KENDİ yasasını kırmalı; KONTROL koşusu yeşil KALMALI.

⚠ YEDEK ÖNCE DİSKE · NO-OP KANIT DEĞİL · DERLENMEYEN MUTASYON KANIT DEĞİL.
⚠ İZOLE DB: `npm run test:izole` (CLAUDE.md güvenlik çiti) — betik kendi
  geçici kutusunu açar, bitince siler. Prod'a giden yol YAPISAL kapalı.
"""
import re
import shutil
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

KOK = Path("/Users/ustareader/Documents/CryptoH1/CryptoHighwayServer/.claude/worktrees/kusak-0")
HESAP = KOK / "src/features/hunt/hunt.hesap.ts"
SERVIS = KOK / "src/features/hunt/hunt.service.ts"
NOBET = "tests/hunt/av-defteri.test.ts"
YEDEK_DIZIN = KOK / "tools/nobet/yedek"
KARNE = KOK / "tools/nobet/av-defteri-hunt-mutasyon-karnesi.txt"

HEDEFLER = {"HESAP": HESAP, "SERVIS": SERVIS}

MUTASYONLAR = [
    ("M1", "HESAP",
     "  let n = 1;                              // ACIK — herkes",
     "  let n = 0;                              // ACIK — herkes",
     "KIRMIZI", "Y2 — taban slot 1'dir, boş durum kilitli kapı olamaz"),
    ("M2", "HESAP",
     "  if (seri && tahta) n += 1;              // HEPSI",
     "  if (seri || tahta) n += 1;              // HEPSI",
     "KIRMIZI", "Y2 — üçüncü slot İKİSİNİ BİRDEN ister"),
    ("M3", "HESAP",
     "  if (!g.slotDahaOnceKullanildi) return 'BEDELSIZ';\n"
     "  if (!g.bugunZincirVar) return 'HAK_YOK';",
     "  if (!g.bugunZincirVar) return 'HAK_YOK';\n"
     "  if (!g.slotDahaOnceKullanildi) return 'BEDELSIZ';",
     "KIRMIZI", "Y3 — bedelsiz dalı hak kapısının ÜSTÜNDE olmalı"),
    ("M4", "HESAP",
     "  if (ilkMesafe <= 0n) return false;",
     "  if (ilkMesafe < 0n) return false;",
     "KIRMIZI", "Y8 — ilk mesafe sıfırken haber doğmaz"),
    ("M5", "HESAP",
     "  return mesafe * 10n <= ilkMesafe;",
     "  return mesafe * 10n < ilkMesafe;",
     "KIRMIZI", "Y8 — eşik DAHİLDİR (tam %10 menzildir)"),
    ("M6", "SERVIS",
     "    hakGunu: harcar ? gunDamgasi(simdi) : null,",
     "    hakGunu: gunDamgasi(simdi),",
     "KIRMIZI", "Y3 — bedelsiz bildirim günün hakkını YEMEZ"),
    ("M7", "SERVIS",
     """  await prisma.userHunt.update({
    where: { userId_slot: { userId, slot } },
    data: {
      hedefTuru: null,
      hedefKodu: null,
      categoryId: null,
      ilkMesafe: null,
      ilanTarihi: null,
      menzilBildirildi: false,""",
     """  await prisma.userHunt.delete({
    where: { userId_slot: { userId, slot } },
  });
  await Promise.resolve({
    data: {
      hedefTuru: null,
      hedefKodu: null,
      categoryId: null,
      ilkMesafe: null,
      ilanTarihi: null,
      menzilBildirildi: false,""",
     "KIRMIZI", "Y6 — bırakılan satır SİLİNMEZ, boşalır"),
    ("M8", "SERVIS",
     "  const yazilan = await prisma.userHunt.updateMany({\n"
     "    where: { userId, slot, menzilBildirildi: false },\n"
     "    data: { menzilBildirildi: true },\n"
     "  });\n"
     "  return yazilan.count === 1;",
     "  return true;",
     "KIRMIZI", "Y8 — menzil haberi ömür boyu TEKTİR"),
]


def kos() -> tuple[str, str]:
    p = subprocess.run(
        ["npm", "run", "test:izole", "--", NOBET],
        cwd=str(KOK), capture_output=True, text=True,
    )
    ham = re.sub(r"\x1b\[[0-9;]*m", "", p.stdout + p.stderr)
    return ("YESIL" if p.returncode == 0 else "KIRMIZI"), ham


def ozet(ham: str) -> str:
    m = re.search(r"Tests:.*", ham)
    return m.group(0).strip() if m else "—"


def kirilanlar(ham: str) -> str:
    ad = sorted(set(re.findall(r"●\s+[^\n›]+›\s+([^\n]+)", ham)))
    return " | ".join(a.strip() for a in ad) or "—"


def main() -> int:
    YEDEK_DIZIN.mkdir(parents=True, exist_ok=True)
    yedekler = {}
    for ad, yol in HEDEFLER.items():
        y = YEDEK_DIZIN / (yol.name + ".YEDEK")
        shutil.copy2(yol, y)
        yedekler[ad] = y

    satirlar = [
        "AV DEFTERİ (THE HUNT) — mutasyon karnesi "
        + datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        f"nöbet: {NOBET}  ·  koşum: npm run test:izole (geçici DB, bitince silinir)",
        "",
    ]

    def geri_yaz():
        for ad, yol in HEDEFLER.items():
            shutil.copy2(yedekler[ad], yol)

    sonuc, ham = kos()
    satirlar.append(f"M0       {ozet(ham):<30} bekle=YESIL    sonuc={sonuc:<8} "
                    f"{'TUTTU' if sonuc == 'YESIL' else '!!! KACIRDI !!!'}")
    satirlar.append("        kural: mutasyonsuz taban yeşil olmalı")
    satirlar.append("")
    if sonuc != "YESIL":
        satirlar.append("🔴 TABAN KIRMIZI — mutasyon sınavı ANLAMSIZ, durduruldu.")
        KARNE.write_text("\n".join(satirlar) + "\n", encoding="utf-8")
        print("\n".join(satirlar))
        return 1

    tutan = 0
    for ad, hedef_ad, eski, yeni, beklenen, kural in MUTASYONLAR:
        yol = HEDEFLER[hedef_ad]
        metin = yol.read_text(encoding="utf-8")
        if metin.count(eski) != 1:
            satirlar.append(f"{ad}       ÇIPA YOK ({metin.count(eski)} eşleşme) — "
                            "!!! MUTASYON UYGULANMADI !!!")
            satirlar.append(f"        kural: {kural}")
            satirlar.append("")
            continue
        yol.write_text(metin.replace(eski, yeni, 1), encoding="utf-8")
        degisti = yol.read_text(encoding="utf-8") != metin

        sonuc, ham = kos()
        hukum = "TUTTU" if sonuc == beklenen else "!!! KACIRDI !!!"
        if not degisti:
            hukum = "!!! NO-OP !!!"
        if "Test suite failed to run" in ham:
            hukum = "!!! DERLENMEDI !!!"
        if hukum == "TUTTU":
            tutan += 1
        satirlar.append(f"{ad}       {ozet(ham):<30} bekle={beklenen:<8} "
                        f"sonuc={sonuc:<8} {hukum}")
        satirlar.append(f"        kural: {kural}")
        satirlar.append(f"        dosya: {yol.name} ({'değişti' if degisti else 'NO-OP'})")
        satirlar.append(f"        kırılan: {kirilanlar(ham)}")
        satirlar.append("")
        geri_yaz()

    sonuc, ham = kos()
    hukum = "TUTTU" if sonuc == "YESIL" else "!!! GERİ YAZIM BOZUK !!!"
    satirlar.append(f"KONTROL  {ozet(ham):<30} bekle=YESIL    sonuc={sonuc:<8} {hukum}")
    satirlar.append("        kural: mutasyonlar geri alındı, ağaç temiz")
    satirlar.append("")
    satirlar.append(f"SONUÇ: {tutan}/{len(MUTASYONLAR)} mutasyon kendi yasasını kırdı.")

    KARNE.write_text("\n".join(satirlar) + "\n", encoding="utf-8")
    print("\n".join(satirlar))
    return 0 if (tutan == len(MUTASYONLAR) and sonuc == "YESIL") else 1


if __name__ == "__main__":
    sys.exit(main())
