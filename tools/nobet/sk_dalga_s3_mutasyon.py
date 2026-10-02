"""SERVER-3 DALGASI · BİRLEŞİM BAĞLARI · MUTASYON SINAVI (2026-10-02)

Birleşim satırları geri alınırsa `tests/sk/sk-dalga-s3-entegrasyon.test.ts`
bunu SÖYLEMELİ. Her mutasyon bir bağı bozar ve KENDİ testini kırmalıdır
(kırılan testin adı denetlenir; "bir şey kırıldı" yetmez). Her mutant önce
`tsc` ile derlenir (derlenmeyen mutant sayılmaz, askıda kalmaz).

  A1  LSA klavyesi kendi okuması (trialIsle yok)      → kusanilmisKlavye      → E1
  A2  FOCUS maç kaldıracı kuşanılı klavyeden          → odakKaldiraci         → E2
  A3  DUEL maç kaldıracı kuşanılı klavyeden           → duelloKaldiraci       → E4
  A4  maç dalı kaldıracı S2-b′ hâli (kb null → 1,0×)  → macKaldiraci          → E2
  B1  düello klavyesi bayrağa bakmaz                  → S2-b′ bayrağı         → E3
  B2  düello kuruluşu biten denemeyi işlemez          → macKlavyesiHazirla    → E7
  G1  kuşanma ekranı Classic SK_1 satırını sayar      → source SK_TERMINAL    → E5
  G2  terminal yuvası maç pozisyonunu sayar           → matchId: null         → E6
  F1  maç pozisyonu seriyi ayrıca işler               → tek Daily Streak      → E6
  C1  Classic kapanış yan etkileri hiç çağrılmaz       → 1.3 kapanış           → E8
  C2  Classic tek elle kapanışta seri (REACTION) yok   → 1.3 seri günü         → E8
  C3  TP bildirimi yok                                 → trade_tp_hit          → E9
  C4  "hepsini kapat" toplu bayrağı geçmez             → seri yok, tek tik     → E10
  C5  toplu Classic hareketi TrueMind'a katılmaz       → hacim N, crest 1      → E10
  C6  her SK_1 satırı Classic sayılır                  → kaynak MARKETPLACE    → E11
  J1  strike dökümü Prisma Json ile yazılır            → ham ::jsonb           → J1 (strike süiti)
  J2  eski hâl: Prisma Json + imza bellekteki `d`den   → imza satırdan         → J1 (strike süiti)

KONTROL: yalnız yorum değişir — yeşil KALMALI.

Ortam: koşu çağıranın ortamını devralır (`DATABASE_URL` bir `*_test` DB'ye,
`REDIS_URL` kendi Redis'ine). `.env` KOPYALANMAZ, değeri basılmaz.

Koşum:  python3 tools/nobet/sk_dalga_s3_mutasyon.py
Karne:  tools/nobet/sk-dalga-s3-mutasyon-karnesi.txt
"""
from __future__ import annotations

import os
import re
import shutil
import signal
import subprocess
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
LFK = KOK / "src/features/sk-lfk/lfk.klavye.ts"
TERMINAL = KOK / "src/features/sk-terminal/terminal.service.ts"
MAC = KOK / "src/features/sk-arena/mac.klavye.ts"
DUEL = KOK / "src/features/sk-arena/duel.ts"
KUSANMA = KOK / "src/features/sk-klavye/kusanma.service.ts"
KLASIK = KOK / "src/features/sk-terminal/terminal.klasik.kapanis.ts"
AM = KOK / "src/features/leverage/activeMission/activeMission.service.ts"
STRIKE = KOK / "src/features/sk-onboarding/strike.service.ts"
DOSYALAR = (LFK, TERMINAL, MAC, DUEL, KUSANMA, KLASIK, AM, STRIKE)
SUIT = "tests/sk/sk-dalga-s3-entegrasyon.test.ts"
STRIKE_SUIT = "tests/sk/sk-strike-imza-json.test.ts"
KARNE = Path(__file__).resolve().parent / "sk-dalga-s3-mutasyon-karnesi.txt"
SURE_SINIRI_SN = 600


def surec(komut: list[str]) -> tuple[int | None, str]:
    p = subprocess.Popen(komut, cwd=KOK, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
                         stdin=subprocess.DEVNULL, start_new_session=True)
    try:
        cikti, _ = p.communicate(timeout=SURE_SINIRI_SN)
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGKILL)  # yalnız bu sınavın kendi süreç grubu
        p.communicate()
        return None, f"ZAMAN AŞIMI {SURE_SINIRI_SN} sn"
    return p.returncode, re.sub(r"\x1b\[[0-9;]*m", "", cikti or "")


def derlenir() -> tuple[bool, str]:
    kod, cikti = surec(["npx", "tsc", "--noEmit", "-p", "tsconfig.json"])
    hatalar = [l for l in cikti.splitlines() if "error TS" in l]
    return kod == 0 and not hatalar, (hatalar[0] if hatalar else cikti[-200:]).strip()


def kos(suit: str = SUIT) -> tuple[str, str, list[str]]:
    url = os.environ.get("DATABASE_URL", "")
    if not (url.endswith("_test") or "_test?" in url):
        return "ORTAM YOK", "DATABASE_URL bir *_test DB değil", []
    kod, c = surec(["node", "--max-old-space-size=4096", "./node_modules/jest/bin/jest.js", "--verbose=false", suit])
    if kod is None:
        return "ZAMAN AŞIMI", c, []
    if "Tests:" not in c:
        return "DERLENMEDİ", c[-300:].replace("\n", " "), []
    satir = [l for l in c.splitlines() if "Tests:" in l][-1].strip()
    kirilanlar = [l.strip() for l in c.splitlines() if l.strip().startswith("● ") and "›" in l]
    return ("KIRMIZI" if "failed" in satir else "YEŞİL"), satir, kirilanlar


# (ad, [(dosya, eski, yeni), ...], kırılması beklenen testin önekı)
MUTASYONLAR = [
    ("A1 · LSA klavyesi kendi okuması (trialIsle yok)", [
        (LFK, "import { kusanilmisKlavye, SK_TERMINAL_KLAVYE_BAYRAGI, type KusanilmisKlavye } from '../sk-klavye/kusanma.service';\n",
         "import { kusanilmisKlavye, kusanilmisKilitli, SK_TERMINAL_KLAVYE_BAYRAGI, type KusanilmisKlavye } from '../sk-klavye/kusanma.service';\nimport { skModulAcikMi } from '../sk/sk.service';\n"),
        (LFK, "  const k = await kusanilmisKlavye(uid, now);\n  return k ? klavyeden(k) : varsayilan();\n",
         "  void kusanilmisKlavye;\n  const k = (await skModulAcikMi(uid, KLAVYE_BAG_BAYRAGI)) ? await kusanilmisKilitli(prisma, uid, now) : null;\n  return k ? klavyeden(k) : varsayilan();\n"),
    ], "E1"),
    ("A2 · FOCUS maç kaldıracı kuşanılı klavyeden", [
        (TERMINAL, "  if (mac.context === 'FOCUS') return (await odakKaldiraci(mac.matchId)) ?? FUN_KALDIRACI;\n",
         "  if (mac.context === 'FOCUS') return klavyeKaldiraci(await kusanilmisKlavye(uid, new Date()));\n"),
    ], "E2"),
    ("A3 · DUEL maç kaldıracı kuşanılı klavyeden", [
        (TERMINAL, "  if (mac.context === 'DUEL') return (await duelloKaldiraci(mac.matchId, uid)) ?? FUN_KALDIRACI;\n",
         "  if (mac.context === 'DUEL') return klavyeKaldiraci(await kusanilmisKlavye(uid, new Date()));\n"),
    ], "E4"),
    ("A4 · maç dalı kaldıracı S2-b′ hâli (kb null → 1,0×)", [
        (TERMINAL, "  const leverage = mac ? await macKaldiraci(uid, mac) : klavyeKaldiraci(kb);\n",
         "  void macKaldiraci;\n  const leverage = klavyeKaldiraci(kb);\n"),
    ], "E2"),
    ("B1 · düello klavyesi bayrağa bakmaz", [
        (MAC, "  const k = (await skModulAcikMi(uid, SK_TERMINAL_KLAVYE_BAYRAGI)) ? await kusanilmisKilitli(tx, uid, now) : null;\n",
         "  const k = await kusanilmisKilitli(tx, uid, now);\n"),
    ], "E3"),
    ("B2 · düello kuruluşu biten denemeyi işlemez", [
        (DUEL, "  await Promise.all([macKlavyesiHazirla(a.userId, now), macKlavyesiHazirla(b.userId, now)]);\n",
         "  void macKlavyesiHazirla;\n"),
    ], "E7"),
    ("G1 · kuşanma ekranı Classic SK_1 satırını sayar", [
        (KUSANMA, "    where: { userId: uid, rulesVersion: 'SK_1', source: 'SK_TERMINAL', status: 'OPEN', matchId: null },\n",
         "    where: { userId: uid, rulesVersion: 'SK_1', status: 'OPEN', matchId: null },\n"),
    ], "E5"),
    ("G2 · terminal yuvası maç pozisyonunu sayar", [
        (TERMINAL, "        where: { userId: uid, rulesVersion: 'SK_1', source: 'SK_TERMINAL', status: 'OPEN', matchId: null, ...klavyeYuvasiKosulu(keyboardId) },\n",
         "        where: { userId: uid, rulesVersion: 'SK_1', source: 'SK_TERMINAL', status: 'OPEN', ...klavyeYuvasiKosulu(keyboardId) },\n"),
    ], "E6"),
    ("F1 · maç pozisyonu seriyi ayrıca işler", [
        (TERMINAL, "  if (!mac) await seriyiIsle(uid, id);\n", "  await seriyiIsle(uid, id);\n"),
    ], "E6"),
    ("C1 · Classic kapanış yan etkileri hiç çağrılmaz", [
        (TERMINAL, "    klasikKapanisYanEtkileri(kapanmis, reason, price, toplu);\n", "    void klasikKapanisYanEtkileri;\n"),
    ], "E8"),
    ("C2 · Classic tek elle kapanışta seri (REACTION) yok", [
        (KLASIK, "      void recordActivity(r.userId, 'REACTION', 0).catch((err) =>\n",
         "      void Promise.resolve(recordActivity).catch((err) =>\n"),
    ], "E8"),
    ("C3 · TP bildirimi yok", [
        (KLASIK, "      templateKey: tp ? 'trade_tp_hit' : 'trade_sl_hit',\n", "      templateKey: tp ? 'trade_sl_hit' : 'trade_sl_hit',\n"),
    ], "E9"),
    ("C4 · \"hepsini kapat\" toplu bayrağı geçmez", [
        (TERMINAL, "    const k = await pozisyonuKapat(r.id, f.price, now, 'manual', null, true);\n",
         "    const k = await pozisyonuKapat(r.id, f.price, now, 'manual', null, false);\n"),
    ], "E10"),
    ("C5 · toplu Classic hareketi TrueMind'a katılmaz", [
        (AM, "    if (!ch13.length && klasikHareket > 0) {\n", "    if (!ch13.length && klasikHareket > 99) {\n"),
    ], "E10"),
    ("C6 · her SK_1 satırı Classic sayılır", [
        (KLASIK, "  r.rulesVersion === 'SK_1' && r.source === 'MARKETPLACE' && r.skMode == null && r.matchId == null;\n",
         "  r.rulesVersion === 'SK_1' && r.matchId == null;\n"),
    ], "E11"),
    ("J1 · strike dökümü Prisma Json ile yazılır", [
        (STRIKE, "    await tx.$executeRaw`UPDATE \"SkStrike\" SET \"result\" = ${JSON.stringify(d)}::jsonb WHERE \"id\" = ${s.id}`;\n",
         "    await tx.skStrike.update({ where: { id: s.id }, data: { result: d as unknown as Prisma.InputJsonValue } });\n"),
    ], "J1", STRIKE_SUIT),
    ("J2 · eski hâl: Prisma Json + imza bellekteki d'den", [
        (STRIKE, "    await tx.$executeRaw`UPDATE \"SkStrike\" SET \"result\" = ${JSON.stringify(d)}::jsonb WHERE \"id\" = ${s.id}`;\n",
         "    await tx.skStrike.update({ where: { id: s.id }, data: { result: d as unknown as Prisma.InputJsonValue } });\n"),
        (STRIKE, "    const imza = kaydiImzalaVarsa(strikeKaydiSatirdan(yazilan).t);\n",
         "    const imza = kaydiImzalaVarsa(strikeKaydiSatirdan({ ...yazilan, result: d as unknown as Prisma.JsonValue }).t);\n"),
    ], "J1", STRIKE_SUIT),
    ("KONTROL · yalnız yorum (yeşil KALMALI)", [
        (MAC, "/** Düelloda bir tarafın kaldıracı (maç başındaki anlık görüntü; eski satırda Fun 1,0×). */",
         "/** Düelloda bir tarafın kaldıracı [kontrol mutasyonu]. */"),
    ], None),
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
        d2, o2, _ = kos(STRIKE_SUIT)
        if d2 != "YEŞİL":
            durum = d2
        satirlar.append(f"M0 · dokunulmamış ağaç → {durum}  ({ozet} · strike {o2})")
        print(satirlar[-1], flush=True)
        if durum != "YEŞİL":
            satirlar.append("🔴 M0 YEŞİL DEĞİL — mutasyonlar anlamsız, sınav durduruldu.")
            print(satirlar[-1])
            return 1

        for ad, degisimler, beklenen, *ek in MUTASYONLAR:
            for d, y in yedekler.items():
                shutil.copy2(y, d)
            tutmadi = None
            for dosya, eski, yeni in degisimler:
                metin = dosya.read_text(encoding="utf-8")
                if metin.count(eski) != 1:
                    tutmadi = f"{dosya.name}: {metin.count(eski)} eşleşme"
                    break
                dosya.write_text(metin.replace(eski, yeni, 1), encoding="utf-8")
            if tutmadi:
                satirlar.append(f"{ad}\n    🔴 ÇAPA TUTMADI ({tutmadi}) — UYGULANMADI")
                print(satirlar[-1], flush=True); kotu += 1
                continue
            ok, hata = derlenir()
            if not ok:
                satirlar.append(f"{ad}\n    🔴 MUTANT DERLENMEDİ — {hata}")
                print(satirlar[-1], flush=True); kotu += 1
                continue
            durum, ozet, kirilanlar = kos(ek[0] if ek else SUIT)
            if beklenen is None:
                iyi, ek = durum == "YEŞİL", ""
            else:
                # Test adı "E6 · …" ya doğrudan ("● E6 ·") ya iç içe describe altında ("› E8 ·") durur.
                kendi = any(re.search(rf"(● |› ){re.escape(beklenen)} ", k) for k in kirilanlar)
                iyi = durum == "KIRMIZI" and kendi
                ek = f"\n    kendi testi kırıldı mı ('{beklenen}'): {'EVET' if kendi else 'HAYIR'}"
                ek += "".join(f"\n      {k}" for k in kirilanlar[:4])
            kotu += 0 if iyi else 1
            satirlar.append(f"{ad}\n    {'✓' if iyi else '🔴'} derlendi · {durum} — {ozet}{ek}")
            print(satirlar[-1], flush=True)
    finally:
        for d, y in yedekler.items():
            shutil.copy2(y, d)
            y.unlink()

    KARNE.write_text(
        "SERVER-3 DALGASI · BİRLEŞİM BAĞLARI · MUTASYON KARNESİ (2026-10-02)\n\n" + "\n".join(satirlar)
        + f"\n\nSONUÇ: {'✓ tüm mutasyonlar kendi testini kırdı, kontrol yeşil' if kotu == 0 else f'🔴 {kotu} sorunlu satır'}\n",
        encoding="utf-8",
    )
    return 0 if kotu == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
