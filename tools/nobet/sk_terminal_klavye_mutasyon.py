"""SK TERMİNALİ · KUŞANILMIŞ KLAVYE + FUN TAHTASI GERÇEĞİ · MUTASYON SINAVI (S2-b', 2026-10-01)

Dilimin kararları geri alınırsa testler bunu SÖYLEMELİ. Her mutasyon bir
kararı bozar ve KENDİ testini kırmalıdır (kırılan testin adı denetlenir;
"bir şey kırıldı" yetmez). Orkestranın istediği beş mutasyon M1–M5'tir.

  M1  kaldıraç sabit 1 (klavye okunmaz)          → G3 leverageOf          → K1
  M2  seri çağrısı silindi                       → M2 notu :129           → K6
  M3  tahta son kapanan sembolü geri getirir     → fake_data/high          → K10
  M4  EMBER kapanışı silindi (trialIsle kancası) → DURUM :888             → K7
  M5  blockCopy yok sayıldı                      → craftPrivacy           → K10
  M6  gözcü deneme süpürmesi boşa döner          → oyuncu dönmese de      → K8
  M7  hideLive yok sayıldı                       → craftPrivacy           → K10
  M8  deneme klavyesi Ranked kapısı sökülür      → "Trial stays in Play"  → K4
  M9  tek açık yuvası varsayılana döner          → klavye başına tek açık → K3
  M10 deneme kapanış fiyatı bitiş yerine şimdi   → bitiş anının tiki      → K7
  M11 First Strike imzası yazılmaz               → imzalı kayıt           → K9
  M12 kilit altı klavye denetimi yalnız id       → KEYBOARD_CHANGED       → K5
  M13 batarya kaldıraçtan değil, sabit 1         → K1 batarya             → K1
  M14 kaybedilmiş efsane LEGEND_LOST'a düşmez    → KARAR 28               → E5
  M15 bitişi geçmiş deneme kuşanılır             → deneme kuralı          → E5
  M16 defter strike tablosunu okumaz             → First Strike satırı    → K9

KONTROL: yalnız yorum değişir — yeşil KALMALI.

Koşum:  python3 tools/nobet/sk_terminal_klavye_mutasyon.py
Karne:  tools/nobet/sk-terminal-klavye-mutasyon-karnesi.txt
Ortam:  `.env.test` depoda yoksa (worktree) `../Server/.env.test` okunur
        (değer okunmaz, yalnız `dotenv -e` ile sürece verilir). Kendi test
        DB'si/Redis'i için DATABASE_URL · REDIS_URL ÖNCEDEN export edilir;
        dotenv var olanı ezmez.
"""
import os
import re
import shutil
import signal
import subprocess
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
KURAL = KOK / "src/features/sk-terminal/terminal.rules.ts"
SERVIS = KOK / "src/features/sk-terminal/terminal.service.ts"
GOZCU = KOK / "src/features/sk-terminal/terminal.gozcu.ts"
DENEME_KAPANIS = KOK / "src/features/sk-terminal/terminal.deneme.ts"
DENEME = KOK / "src/features/sk-ilerleme/deneme.service.ts"
STRIKE = KOK / "src/features/sk-onboarding/strike.service.ts"
KUSANMA = KOK / "src/features/sk-klavye/kusanma.service.ts"
DOSYALAR = (KURAL, SERVIS, GOZCU, DENEME_KAPANIS, DENEME, STRIKE, KUSANMA)
SUITLER = [
    "tests/sk/sk-terminal-klavye.test.ts",
    "tests/sk/sk-kusanma.test.ts",
]
KARNE = Path(__file__).resolve().parent / "sk-terminal-klavye-mutasyon-karnesi.txt"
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
    ("M1 · kaldıraç sabit 1", KURAL,
     "  return kb ? leverageOf(kb.tier, kb.plus) : FUN_KALDIRACI",
     "  return kb ? FUN_KALDIRACI : FUN_KALDIRACI", "K1 ·"),
    ("M2 · seri çağrısı silindi", SERVIS,
     "  await seriyiIsle(uid, id);\n", "", "K6 ·"),
    ("M3 · tahta son kapanan sembolü geri getirir", SERVIS,
     "      marketId: c.marketId,\n",
     "      marketId: c.marketId ?? (ozet.get(x.id)?.son.symbol as MarketId),\n", "K10 ·"),
    ("M4 · EMBER kapanışı silindi (trialIsle kancası)", DENEME,
     "      await denemesiBitenleriKapat(now, { uid });",
     "      void denemesiBitenleriKapat;", "K7 ·"),
    ("M5 · blockCopy yok sayıldı", KURAL,
     "    copyable: !g.blockCopy,", "    copyable: true,", "K10 ·"),
    ("M6 · gözcü deneme süpürmesi boşa döner", GOZCU,
     "      return await this.denemeKapat(new Date(now), { ids });",
     "      return await this.denemeKapat(new Date(now), { ids: [] });", "K8 ·"),
    ("M7 · hideLive yok sayıldı", KURAL,
     "  if (g.hideLive) return", "  if (g.hideLive && now < 0) return", "K10 ·"),
    ("M8 · deneme klavyesi Ranked kapısı sökülür", KURAL,
     "  return mode === 'ranked' && kb != null && kb.trialEndsAt != null ? 'TRIAL_IN_RANKED' : null",
     "  return mode === 'ranked' && kb != null && kb.trialEndsAt != null && mode.length < 0 ? 'TRIAL_IN_RANKED' : null", "K4 ·"),
    ("M9 · tek açık yuvası varsayılana döner", SERVIS,
     "...klavyeYuvasiKosulu(keyboardId) },", "...klavyeYuvasiKosulu(VARSAYILAN_KLAVYE) },", "K3 ·"),
    ("M10 · deneme kapanış fiyatı bitiş yerine şimdi", DENEME_KAPANIS,
     "  const o = await kaynak.olc(sym, an);", "  const o = await kaynak.olc(sym, now.getTime());", "K7 ·"),
    ("M11 · First Strike imzası yazılmaz", STRIKE,
     "    if (imza) await tx.skStrike.update({ where: { id: s.id }, data: imza });",
     "    void imza;", "K9 ·"),
    ("M12 · kilit altı klavye denetimi yalnız id", SERVIS,
     "if (kb && (kilitli?.id !== kb.id || kilitli.tier !== kb.tier || kilitli.plus !== kb.plus)) throw klavyeDegisti();",
     "if (kb && kilitli?.id !== kb.id) throw klavyeDegisti();", "K5 ·"),
    ("M13 · batarya kaldıraçtan değil, sabit 1", SERVIS,
     "  const gold = funBataryasi(leverage).gold;", "  const gold = funBataryasi(1).gold;", "K1 ·"),
    ("M14 · kaybedilmiş efsane LEGEND_LOST'a düşmez", KUSANMA,
     "      if (k.legend && k.status === SkKeyboardStatus.EMBER) {",
     "      if (k.legend && k.status === SkKeyboardStatus.EMBER && k.plus < 0) {", "E5 ·"),
    ("M15 · bitişi geçmiş deneme kuşanılır", KUSANMA,
     "k.kind === 'KEYBOARD' && k.status === SkKeyboardStatus.ACTIVE && (k.trialEndsAt == null || k.trialEndsAt > now);",
     "k.kind === 'KEYBOARD' && k.status === SkKeyboardStatus.ACTIVE && (k.trialEndsAt == null || k.trialEndsAt > now || now.getTime() > 0);",
     "E5 ·"),
    ("M16 · defter strike tablosunu okumaz", SERVIS,
     "      where: { ...strikeNerede, ...sonra },", "      where: { ...strikeNerede, ...sonra, id: '' },", "K9 ·"),
    ("KONTROL · yalnız yorum (yeşil KALMALI)", KURAL,
     "/** Pozisyonun kaldıracı: kuşanılmış klavyenin `leverageOf(tier, plus)`ı; yoksa K3 (1,0×). */",
     "/** Pozisyonun kaldıracı [kontrol mutasyonu]. */", None),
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
        "SK TERMİNALİ · KUŞANILMIŞ KLAVYE + FUN TAHTASI · MUTASYON KARNESİ (S2-b', 2026-10-01)\n\n" + "\n".join(satirlar)
        + f"\n\nSONUÇ: {'✓ tüm mutasyonlar kendi testini kırdı, kontrol yeşil' if kotu == 0 else f'🔴 {kotu} sorunlu satır'}\n",
        encoding="utf-8",
    )
    return 0 if kotu == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
