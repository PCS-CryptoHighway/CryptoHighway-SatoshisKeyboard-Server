"""SK STREAK GÜN DEFTERİ · MUTASYON SINAVI (dal `sk-streak-gunler`, 2026-10-08)

`PLAN-STREAK-GUNLER-2026-10-08.md` K1–K5 kararları geri alınırsa
`tests/sk/sk-ilerleme.test.ts` (G1–G7) bunu SÖYLEMELİ. Her mutasyon bir kararı
bozar ve KENDİ testini kırmalıdır (kırılan testin adı denetlenir).

  M1  defter yazımı sökülür (recordActivity satır yazmaz)   → K1 tek yazar         → G2
  M2  bilinmeyen gün `false` olur (null yok)                 → K2 açık "ölçülemedi" → G1
  M3  sayaç penceresi sökülür                                → K3 kazanılmış günler → G3
  M4  `all` pencereye düşer (tam liste yok)                  → K5 tam liste          → G5
  M5  sayacı olmayan sistem `false` olur (null yok)          → K4 üç hâl             → G6
  M6  28 → 27                                                → M0/prototip sayısı    → G1
  M7  sıra ters (yeniden eskiye)                             → sözleşme sırası       → G1
  M8  `rewards` gerçek satırdan değil, 0                     → K4 inanılır iddia     → G7

KONTROL: yalnız yorum değişir — yeşil KALMALI.

Koşum:  REDIS_URL=redis://127.0.0.1:<kendi redis>/1 python3 tools/nobet/sk_streak_gunler_mutasyon.py
Karne:  tools/nobet/sk-streak-gunler-mutasyon-karnesi.txt
Not: `npm run test:izole` süreç başına izole DB açar; REDIS_URL dışarıdan verilirse
`.env.test` onu ezmez (dotenv-cli kuralı) — eşzamanlı başka koşuyla bayrak önbelleği paylaşılmaz.
"""
import os
import re
import shutil
import signal
import subprocess
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
MISSION = KOK / "src/features/mission/mission.progress.service.ts"
GUNLER = KOK / "src/features/sk-ilerleme/gunler.rules.ts"
YOL = KOK / "src/features/sk-ilerleme/yol.service.ts"
GOREV = KOK / "src/features/sk-ilerleme/gorev.service.ts"
SUIT = "tests/sk/sk-ilerleme.test.ts"
KARNE = Path(__file__).resolve().parent / "sk-streak-gunler-mutasyon-karnesi.txt"
SURE_SINIRI_SN = 600


def kos(suit: str) -> tuple[str, str, list[str]]:
    p = subprocess.Popen(
        ["npm", "run", "test:izole", "--", suit],
        cwd=KOK, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
        start_new_session=True,
    )
    try:
        cikti, _ = p.communicate(timeout=SURE_SINIRI_SN)
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGKILL)
        p.communicate()
        # Zaman aşımı KIRMIZI değil KÖRLÜKTÜR (çoğu kez derlenmeyen mutasyon).
        return "ZAMAN AŞIMI (muhtemelen DERLENMİYOR)", f"{SURE_SINIRI_SN} sn", []
    c = re.sub(r"\x1b\[[0-9;]*m", "", cikti or "")
    # DERLENMEYEN MUTASYON KANIT DEĞİLDİR ("Tests: 0 total" bir körlüktür).
    if "Tests:" not in c:
        return "DERLENMEDİ", c[-300:].replace("\n", " "), []
    satir = [l for l in c.splitlines() if "Tests:" in l][-1].strip()
    if " 0 total" in satir or "Test suite failed to run" in c:
        return "DERLENMEDİ", satir, []
    kirilanlar = [l.strip() for l in c.splitlines()
                  if l.strip().startswith("✕") or (l.strip().startswith("● ") and "›" in l)]
    return ("KIRMIZI" if "failed" in satir else "YEŞİL"), satir, kirilanlar


# (ad, dosya, eski, yeni, kırılması beklenen testin adından bir parça)
MUTASYONLAR = [
    ("M1 · defter yazımı sökülür", MISSION,
     "            data: [{ userId, day: Math.floor(today.getTime() / DAY_MS), source: type }],",
     "            data: [],", "G2"),
    ("M2 · bilinmeyen gün false olur", GUNLER,
     "    const kept: boolean | null = kayit.has(gun) || penceredeMi ? true : g.kapsamBaslangici != null && gun >= g.kapsamBaslangici ? false : null",
     "    const kept: boolean | null = kayit.has(gun) || penceredeMi ? true : false", "G1"),
    ("M3 · sayaç penceresi sökülür", GUNLER,
     "    const penceredeMi = pencere != null && gun >= pencere.ilk && gun <= pencere.son",
     "    const penceredeMi = pencere != null && gun > pencere.son", "G3"),
    ("M4 · all pencereye düşer", YOL,
     "    all: gorunur.map((adim) => satir(adim, adim.id === siradaki, bitti(adim))),",
     "    all: pencere.map(({ adim, current }) => satir(adim, current, false)),", "G5"),
    ("M5 · sayacı olmayan sistem false olur", GUNLER,
     "    return { day: d.day, id: `week-${d.day}`, title: d.title, done: alt === ust ? alt : null }",
     "    return { day: d.day, id: `week-${d.day}`, title: d.title, done: alt === ust ? alt : false }", "G6"),
    ("M6 · 28 → 27", GUNLER,
     "export const SON_GUN_SAYISI = 28", "export const SON_GUN_SAYISI = 27", "G1"),
    ("M7 · sıra ters", GUNLER,
     "  for (let geri = SON_GUN_SAYISI - 1; geri >= 0; geri--) {",
     "  for (let geri = 0; geri <= SON_GUN_SAYISI - 1; geri++) {", "G1"),
    ("M8 · rewards gerçek satırdan değil", GOREV,
     "    prisma.skCutoff.count({ where: { userId: uid, OR: [{ totalKey: { gt: 0 } }, { h2oCenti: { gt: 0 } }, { goldPaid: { gt: 0 } }] } }),",
     "    Promise.resolve(0),", "G7"),
    ("KONTROL · yalnız yorum (yeşil KALMALI)", GUNLER,
     "/** M0 · prototip: LAST 28 DAYS. */",
     "/** M0 · prototip: LAST 28 DAYS. [kontrol mutasyonu] */", None),
]


def main() -> int:
    yedekler = {}
    for d in (MISSION, GUNLER, YOL, GOREV):
        y = d.with_suffix(d.suffix + ".MUTASYON_YEDEK")
        shutil.copy2(d, y)
        yedekler[d] = y
    satirlar, kotu = [], 0
    try:
        durum, ozet, _ = kos(SUIT)
        satirlar.append(f"M0 · dokunulmamış ağaç · {SUIT} → {durum}  ({ozet})")
        print(satirlar[-1], flush=True)
        if durum != "YEŞİL":
            satirlar.append("🔴 M0 YEŞİL DEĞİL — mutasyonlar anlamsız, sınav durduruldu.")
            print(satirlar[-1])
            return 1

        for ad, dosya, eski, yeni, beklenen in MUTASYONLAR:
            for d, y in yedekler.items():
                shutil.copy2(y, d)
            metin = yedekler[dosya].read_text(encoding="utf-8")
            if metin.count(eski) != 1:
                satirlar.append(f"{ad}\n    🔴 ÇAPA TUTMADI ({metin.count(eski)} eşleşme) — UYGULANMADI")
                print(satirlar[-1], flush=True); kotu += 1
                continue
            dosya.write_text(metin.replace(eski, yeni, 1), encoding="utf-8")
            durum, ozet, kirilanlar = kos(SUIT)
            if beklenen is None:
                iyi, ek = durum == "YEŞİL", ""
            else:
                kendi = any(f"{beklenen} ·" in k for k in kirilanlar)
                iyi = durum == "KIRMIZI" and kendi
                ek = f"\n    kendi testi kırıldı mı ('{beklenen}'): {'EVET' if kendi else 'HAYIR'}"
                ek += "".join(f"\n      {k}" for k in kirilanlar[:4])
            kotu += 0 if iyi else 1
            satirlar.append(f"{ad}\n    {'✓' if iyi else '🔴'} {durum} — {ozet}{ek}")
            print(satirlar[-1], flush=True)
    finally:
        for d, y in yedekler.items():
            shutil.copy2(y, d)
            y.unlink()

    KARNE.write_text(
        "SK STREAK GÜN DEFTERİ · MUTASYON KARNESİ (sk-streak-gunler, 2026-10-08)\n\n" + "\n".join(satirlar)
        + f"\n\nSONUÇ: {'✓ tüm mutasyonlar kendi testini kırdı, kontrol yeşil' if kotu == 0 else f'🔴 {kotu} sorunlu satır'}\n",
        encoding="utf-8",
    )
    return 0 if kotu == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
