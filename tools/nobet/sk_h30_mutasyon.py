"""CLASSIC/PRO AÇILIŞI SK_1 · MUTASYON SINAVI (S1-h30, 2026-10-01; plan §0.4 h.30)

h.30 kararının her parçası geri alınırsa testler bunu SÖYLEMELİ. Her mutasyon
bir kararı bozar ve KENDİ testini kırmalıdır (kırılan testin adı denetlenir;
"bir şey kırıldı" yetmez). Test: `tests/leverage/klasik-sk1-acilis.test.ts`.

  H1  Classic MARKET yine CH_13 yazar             → h.30 tek kural seti        → K1
  H2  ücret eski formül (0 bps)                   → KARAR 3 · UCGHJ635         → K1
  H3  harvest SK_1'e dokunur                      → not §4.4 harvest yok       → K7
  H4  activeMission.worker SK_1'i yükler          → not §4.1 worker atlar      → K7
  H5  close-all SK_1'i ayırmaz                    → not §4.4 kural sürümü      → K7
  H6  LIMIT dolumu CH_13 açar                     → h.30 her yeni açılış       → K6
  H7  LIMIT dolum kararı grid fiyatından          → FK6JTC1W yedek fiyat yok   → K6
  H8  trailing alanı satıra taşınmaz              → LongShortSheet trailing    → K2
  H9  doğarken likit kapısı sökülür               → L241 bozuk başarı yok      → K4
  H10 terminal "tek açık" Classic satırını sayar  → not §3.5                   → K9
  H11 Classic DTO likidasyonu CH_13 formülü       → SK_1 bandı                 → K11
  H12 Classic listesi SK_1 PnL'ini hesaplamaz     → tek liste, NET             → K11
  H13 istisna büyür (JUP Classic'e girer)         → PRO_COINLER kapsamı        → K5
  H14 açık CH_13 satırı SK yoluna gider           → expand-contract            → K8
  H15 SK_1 MARKET'te rezerv de alınır             → para bir kez düşer         → K1

KONTROL: yalnız yorum değişir — yeşil KALMALI.

Koşum:  python3 tools/nobet/sk_h30_mutasyon.py
Karne:  tools/nobet/sk-h30-mutasyon-karnesi.txt
Ortam:  `.env.test` depoda yoksa (worktree) `../Server/.env.test` okunur
        (değer okunmaz, yalnız `dotenv -e` ile sürece verilir; süreç
        ortamında önceden verilmiş DATABASE_URL/REDIS_URL ezilmez).
"""
import os
import re
import shutil
import signal
import subprocess
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
DEPLOY = KOK / "src/features/leverage/deployment/deployment.service.ts"
KURAL = KOK / "src/features/sk-terminal/terminal.klasik.rules.ts"
PAZAR = KOK / "src/features/sk-terminal/terminal.klasik.pazar.ts"
DWORKER = KOK / "src/workers/deployment.worker.ts"
AMWORKER = KOK / "src/workers/activeMission.worker.ts"
AM = KOK / "src/features/leverage/activeMission/activeMission.service.ts"
CTRL = KOK / "src/features/leverage/activeMission/activeMission.controller.ts"
SERVIS = KOK / "src/features/sk-terminal/terminal.service.ts"
DOSYALAR = (DEPLOY, KURAL, PAZAR, DWORKER, AMWORKER, AM, CTRL, SERVIS)
SUITLER = ["tests/leverage/klasik-sk1-acilis.test.ts"]
KARNE = Path(__file__).resolve().parent / "sk-h30-mutasyon-karnesi.txt"
SURE_SINIRI_SN = 300
ENV = KOK / ".env.test" if (KOK / ".env.test").exists() else KOK.parent / "Server/.env.test"


def kos() -> tuple[str, str, list[str]]:
    p = subprocess.Popen(
        ["npx", "dotenv", "-e", str(ENV), "--", "node", "--max-old-space-size=4096", "./node_modules/jest/bin/jest.js",
         *SUITLER, "--forceExit", "--runInBand"],
        cwd=KOK, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
        stdin=subprocess.DEVNULL, start_new_session=True,
    )
    try:
        cikti, _ = p.communicate(timeout=SURE_SINIRI_SN)
    except subprocess.TimeoutExpired:
        # Yalnız kendi başlattığımız süreç grubu (start_new_session) kapatılır.
        os.killpg(p.pid, signal.SIGKILL)
        p.communicate()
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
    ("H1 · Classic MARKET yine CH_13 yazar", DEPLOY,
     "    const skPazar = cmd.source === DeploymentSource.MISSION ? null : klasikPazari(cmd.symbol);",
     "    const skPazar = cmd.source === DeploymentSource.MISSION ? null : (null as ReturnType<typeof klasikPazari>);",
     "K1"),
    ("H2 · ücret eski formül (0 bps)", KURAL,
     "  const pos = openPosition({\n    id: a.id,\n    market: a.market,",
     "  const pos = openPosition({\n    id: a.id,\n    market: { ...a.market, openFeeBps: 0, closeFeeBps: 0 },",
     "K1"),
    ("H3 · harvest SK_1'e dokunur", AM,
     "        rulesVersion: 'CH_13',\n      },\n    });\n\n    if (!candidates.length) return { harvested: 0",
     "      },\n    });\n\n    if (!candidates.length) return { harvested: 0", "K7"),
    ("H4 · activeMission.worker SK_1'i yükler", AMWORKER,
     "      where: { status: 'OPEN', rulesVersion: 'CH_13' },", "      where: { status: 'OPEN' },", "K7"),
    ("H5 · close-all SK_1'i ayırmaz", AM,
     "    const sk1 = positions.filter(p => p.rulesVersion === 'SK_1');",
     "    const sk1 = positions.filter(p => p.rulesVersion === ('SK_2' as string));", "K7"),
    ("H6 · LIMIT dolumu CH_13 açar", DWORKER,
     "      const skPazar = ord.source === 'MISSION' ? null : klasikPazari(ord.symbol);",
     "      const skPazar = ord.source === 'MISSION' ? null : (null as ReturnType<typeof klasikPazari>);", "K6"),
    ("H7 · LIMIT dolum kararı grid fiyatından", DWORKER,
     "        const skPazar = klasikPazari(symbol);",
     "        const skPazar = null as ReturnType<typeof klasikPazari>;", "K6"),
    ("H8 · trailing alanı satıra taşınmaz", DEPLOY,
     "          baseEnergyP1x: cmd.baseEnergy,\n          trailPct,\n          market: skPazar,",
     "          baseEnergyP1x: cmd.baseEnergy,\n          trailPct: null,\n          market: skPazar,", "K2"),
    ("H9 · doğarken likit kapısı sökülür", KURAL,
     "  if (dogarkenLikit(pos, a.now)) {", "  if (pos.collateral <= 0 && dogarkenLikit(pos, a.now)) {", "K4"),
    ("H10 · terminal \"tek açık\" Classic satırını sayar", SERVIS,
     "        where: { userId: uid, rulesVersion: 'SK_1', source: 'SK_TERMINAL', status: 'OPEN',",
     "        where: { userId: uid, rulesVersion: 'SK_1', status: 'OPEN',", "K9"),
    ("H11 · Classic DTO likidasyonu CH_13 formülü", CTRL,
     "    liquidation: sk1BantLikidasyonu(mission as unknown as ActiveMission),",
     "    liquidation: (sk1BantLikidasyonu(mission as unknown as ActiveMission), undefined),", "K11"),
    ("H12 · Classic listesi SK_1 PnL'ini hesaplamaz", AM,
     "        if (f) sk1Pnl.set(p.id, new Decimal(sk1NetP1x(p, f.price, now)));",
     "        if (f && f.price < 0) sk1Pnl.set(p.id, new Decimal(sk1NetP1x(p, f.price, now)));", "K11"),
    ("H13 · istisna büyür (JUP Classic'e girer)", PAZAR,
     "  if (!proKapsamda(taban)) return null", "  if (!proKapsamda(taban) && taban !== 'JUP') return null", "K5"),
    ("H14 · açık CH_13 satırı SK yoluna gider", AM,
     "    if (kural?.rulesVersion === 'SK_1') return sk1TekliKapanis(positionId, userId, closeReason);",
     "    if (kural) return sk1TekliKapanis(positionId, userId, closeReason);", "K8"),
    ("H15 · SK_1 MARKET'te rezerv de alınır", DEPLOY,
     "      if (!skTik) {\n        await reserveFunds(", "      if (skTik || !skTik) {\n        await reserveFunds(", "K1"),
    ("KONTROL · yalnız yorum (yeşil KALMALI)", PAZAR,
     "/** Classic sembolünün tabanı (`BTCUSDT` → `BTC`); sonek yoksa sembolün kendisi. */",
     "/** Classic sembolünün tabanı [kontrol mutasyonu]. */", None),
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
                kendi = any(beklenen + " " in k for k in kirilanlar)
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
        "CLASSIC/PRO AÇILIŞI SK_1 · MUTASYON KARNESİ (S1-h30, 2026-10-01)\n\n" + "\n".join(satirlar)
        + f"\n\nSONUÇ: {'✓ tüm mutasyonlar kendi testini kırdı, kontrol yeşil' if kotu == 0 else f'🔴 {kotu} sorunlu satır'}\n",
        encoding="utf-8",
    )
    return 0 if kotu == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
