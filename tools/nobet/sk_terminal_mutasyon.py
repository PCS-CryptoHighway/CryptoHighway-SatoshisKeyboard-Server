"""SK TERMİNALİ · GÖZCÜ + ÜÇ YOL · MUTASYON SINAVI (M1-D S1-c, 2026-09-27; not §7.5)

Gözcünün ve 1.3 yollarının SK_1 kararları geri alınırsa testler bunu
SÖYLEMELİ. Her mutasyon bir kararı bozar ve KENDİ testini kırmalıdır
(kırılan testin adı denetlenir; "bir şey kırıldı" yetmez).

  M1  ücret 0 bps'e çekilir                 → KARAR 3 · UCGHJ635       → perps · SK_1 tablosu
  M2  OFFLINE eşiği 5 s → 60 s               → §4.5 tek sayı            → G4
  M3  çapa DB'ye hiç yazılmaz                → §4.4 ≤ 1 yazma/s          → G2
  M4  çapa yazması koşulsuz                  → ratchet geri gitmez       → G2
  M5  boot yüklemesinde SK_1 gözcüye gitmez  → dağıtım                   → Y1
  M6  fiyat olayı gözcüye iletilmez          → dağıtım                   → Y1
  M7  worker SK_1'i de yükler                → worker filtresi           → Y6
  M8  harvest SK_1'i de hasat eder           → harvest filtresi          → Y5
  M9  "hepsini kapat" SK_1'i ayırmaz         → kural sürümüne göre       → Y4
  M10 toplu yolun SK_1 savunması sökülür     → CH_13 formülü SK_1'e      → Y4
  M11 Classic tekli kapanış SK_1'i ayırmaz   → CH_13 iadesi SK_1'e       → Y7
  M12 kapanış tekrarı sebebe döner           → S1-b.2 sapma iii          → G9
  M13 boot gözlem penceresi sökülür          → §4.4 pencere SK_1'de de   → G5
  M14 kapanış olayı yayınlanmaz              → §4.7 WS karnesi           → G6

KONTROL: yalnız yorum değişir — yeşil KALMALI.

Koşum:  python3 tools/nobet/sk_terminal_mutasyon.py
Karne:  tools/nobet/sk-terminal-mutasyon-karnesi.txt
Ortam:  `.env.test` depoda yoksa (worktree) `../Server/.env.test` okunur
        (değer okunmaz, yalnız `dotenv -e` ile sürece verilir).
"""
import os
import re
import shutil
import signal
import subprocess
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
GOZCU = KOK / "src/features/sk-terminal/terminal.gozcu.ts"
SERVIS = KOK / "src/features/sk-terminal/terminal.service.ts"
TABLO = KOK / "src/features/sk-cekirdek/sk.config.ts"
IZLEYICI = KOK / "src/features/leverage/activeMission/liquidation.watcher.ts"
WORKER = KOK / "src/workers/activeMission.worker.ts"
AM = KOK / "src/features/leverage/activeMission/activeMission.service.ts"
DOSYALAR = (GOZCU, SERVIS, TABLO, IZLEYICI, WORKER, AM)
SUITLER = [
    "tests/sk/sk-terminal-gozcu.test.ts",
    "tests/leverage/sk-terminal-uc-yol.test.ts",
    "tests/sk/perps.test.ts",
]
KARNE = Path(__file__).resolve().parent / "sk-terminal-mutasyon-karnesi.txt"
SURE_SINIRI_SN = 300
ENV = KOK / ".env.test" if (KOK / ".env.test").exists() else KOK.parent / "Server/.env.test"


def kos() -> tuple[str, str, list[str]]:
    p = subprocess.Popen(
        ["npx", "dotenv", "-e", str(ENV), "--", "node", "./node_modules/jest/bin/jest.js",
         *SUITLER, "--forceExit", "--runInBand"],
        cwd=KOK, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
        start_new_session=True,
    )
    try:
        cikti, _ = p.communicate(timeout=SURE_SINIRI_SN)
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGKILL)
        p.communicate()
        # Asılmanın en sık sebebi mutasyonun DERLENMEMESİ: zaman aşımı bir
        # KIRMIZI değil, bir KÖRLÜKTÜR.
        return "ZAMAN AŞIMI (muhtemelen DERLENMİYOR)", f"{SURE_SINIRI_SN} sn", []
    c = re.sub(r"\x1b\[[0-9;]*m", "", cikti or "")
    if "Tests:" not in c:
        return "DERLENMEDİ", c[-300:].replace("\n", " "), []
    satir = [l for l in c.splitlines() if "Tests:" in l][-1].strip()
    if " 0 total" in satir or "Test suite failed to run" in c:
        return "DERLENMEDİ", satir, []
    kirilanlar = [l.strip() for l in c.splitlines() if l.strip().startswith("● ") and "›" in l]
    return ("KIRMIZI" if "failed" in satir else "YEŞİL"), satir, kirilanlar


# (ad, dosya, eski, yeni, kırılması beklenen testin adından bir parça)
MUTASYONLAR = [
    ("M1 · ücret 0 bps", TABLO,
     "export const SK_UCRET_BPS = 10", "export const SK_UCRET_BPS = 0", "SK_1 tablosu"),
    ("M2 · OFFLINE eşiği 60 s", GOZCU,
     "now - metaTs <= TAZE_MS &&", "now - metaTs <= 60_000 &&", "G4"),
    ("M3 · çapa DB'ye yazılmaz", GOZCU,
     "          isler.push(this.cipaYaz(id, iz.pos));\n", "", "G2"),
    ("M4 · çapa yazması koşulsuz", GOZCU,
     "          OR: [{ trailAnchor: null }, { trailAnchor: pos.side === 'long' ? { lt: deger } : { gt: deger } }],\n",
     "", "G2"),
    ("M5 · boot yüklemesinde SK_1 gözcüye gitmez", IZLEYICI,
     "      if (pos.rulesVersion === 'SK_1') {\n        terminalGozcusu.ekle(pos);",
     "      if (pos.rulesVersion === 'SK_1') {\n        void terminalGozcusu;", "Y1"),
    ("M6 · fiyat olayı gözcüye iletilmez", IZLEYICI,
     "      .tik(prices, Number.isFinite(metaTs) ? metaTs : null, Date.now())",
     "      .tik({}, Number.isFinite(metaTs) ? metaTs : null, Date.now())", "Y1"),
    ("M7 · worker SK_1'i de yükler", WORKER,
     "      where: { status: 'OPEN', rulesVersion: 'CH_13' },", "      where: { status: 'OPEN' },", "Y6"),
    ("M8 · harvest SK_1'i de hasat eder", AM,
     "        rulesVersion: 'CH_13',\n      },\n    });\n\n    if (!candidates.length) return { harvested: 0",
     "      },\n    });\n\n    if (!candidates.length) return { harvested: 0", "Y5"),
    ("M9 · \"hepsini kapat\" SK_1'i ayırmaz", AM,
     "    const sk1 = positions.filter(p => p.rulesVersion === 'SK_1');",
     "    const sk1 = positions.filter(p => p.rulesVersion === ('SK_2' as string));", "Y4"),
    ("M10 · toplu yolun SK_1 savunması sökülür", AM,
     "  const positions = allPositions.filter(p => p.rulesVersion !== 'SK_1');",
     "  const positions = allPositions;", "Y4"),
    ("M11 · Classic tekli kapanış SK_1'i ayırmaz", AM,
     "    if (kural?.rulesVersion === 'SK_1') return sk1TekliKapanis(positionId, userId, closeReason);",
     "    if (kural?.rulesVersion === ('SK_2' as string)) return sk1TekliKapanis(positionId, userId, closeReason);", "Y7"),
    ("M12 · kapanış tekrarı sebebe döner", SERVIS,
     "    if (s.closeClientKey != null && s.closeClientKey === clientKey) return kapanisDto(s);",
     "    if (s.closeReason === 'MANUAL') return kapanisDto(s);", "G9"),
    ("M13 · boot gözlem penceresi sökülür", GOZCU,
     "      if (pencereAcik) {", "      if (pencereAcik && id === '') {", "G5"),
    ("M14 · kapanış olayı yayınlanmaz", SERVIS,
     "  if (kapanmis) terminalOlayiYayinla('CLOSED', kapanmis);", "  if (kapanmis) void terminalOlayiYayinla;", "G6"),
    ("KONTROL · yalnız yorum (yeşil KALMALI)", GOZCU,
     "/** Çapa yazma sınırı: pozisyon başına saniyede en fazla bir (not §4.4). */",
     "/** Çapa yazma sınırı: saniyede bir [kontrol mutasyonu]. */", None),
]


def main() -> int:
    yedekler = {}
    for d in DOSYALAR:
        y = d.with_suffix(d.suffix + ".MUTASYON_YEDEK")
        shutil.copy2(d, y)
        yedekler[d] = y
    satirlar, kotu = [], 0
    try:
        durum, ozet, _ = kos()
        satirlar.append(f"M0 · dokunulmamış ağaç → {durum}  ({ozet})")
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
            durum, ozet, kirilanlar = kos()
            if beklenen is None:
                iyi, ek = durum == "YEŞİL", ""
            else:
                kendi = any(beklenen in k for k in kirilanlar)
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
        "SK TERMİNALİ · GÖZCÜ + ÜÇ YOL · MUTASYON KARNESİ (M1-D S1-c, 2026-09-27)\n\n" + "\n".join(satirlar)
        + f"\n\nSONUÇ: {'✓ tüm mutasyonlar kendi testini kırdı, kontrol yeşil' if kotu == 0 else f'🔴 {kotu} sorunlu satır'}\n",
        encoding="utf-8",
    )
    return 0 if kotu == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
