"""SK DAVET + HEDİYE · MUTASYON SINAVI (M3-E, 2026-09-28, dal `sk-m3-buyume`)

Davet ve hediye kararları geri alınırsa `tests/sk/sk-buyume.test.ts` bunu
SÖYLEMELİ. Her mutasyon bir kararı bozar ve KENDİ testini kırmalıdır (kırılan
testin adı denetlenir; "bir şey kırıldı" yetmez).

  D1  misafire kod verilir                    → kod yalnız bağlı hesaba    → I2
  D2  kendi kodu kabul edilir                 → 409 INVITE_SELF            → I3
  D3  bağlanma şartı sökülür (misafir JOINED) → gerçek bağlama             → I4
  D4  kabulden önceki oyun sayılır            → yalnız kabulden sonrası    → I5
  D5  ödül JOINED'de ödenir                   → yalnız PLAYING             → I4
  D6  demo zamanı (`inviteStage`) geri gelir  → olgudan aşama (metin)      → I6
  D7  davet bayrağı sökülür                   → kapalı doğar               → I1
  D8  ödül 10 gold                            → 100/100                    → I5
  H1  arkadaş şartı sökülür                   → 409 NOT_FRIEND             → H2
  H2  engel denetimi sökülür                  → engelliye hediye yok       → H2
  H3  gold hediye edilir                      → yalnız eşya                → H2
  H4  H2O açılır                              → tavan kaynaklanana dek kapalı → H2
  H5  eşya gönderenden düşmez                 → emanet                     → H1
  H6  nakit kapısı sökülür                    → PURCHASED_ITEM_NOT_TRANSFERABLE → H4
  H7  iade 3 gün                              → KARAR D10: 7 gün           → H1
  H8  başkası kodla alır                      → yalnız alıcı               → H3
  H9  alınan kopya kazanılmış sayılır         → kazanım UNKNOWN            → H3
  H10 süresi dolan dönmez                     → 7 günde gönderene          → H5
  H11 hediye bayrağı sökülür                  → kapalı doğar               → I1

KONTROL: yalnız yorum değişir — yeşil KALMALI.
Bilinçli dışarıda: "ödül bir kez" üç katmanla korunur (bekleyen sorgusu
`rewardedAt: null` · satır başında erken dönüş · koşullu `updateMany`) +
idempotent anahtar; tek satırlık bir mutasyon çift ödeme AÇAMAZ — yazılı
sınır (arcade "ödeme bir kez" emsali). "Bir hesap bir davet" tekil indekstir.

Koşum:  python3 tools/nobet/sk_buyume_mutasyon.py
Karne:  tools/nobet/sk-buyume-mutasyon-karnesi.txt
"""
import os
import re
import shutil
import signal
import subprocess
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
DAVET = KOK / "src/features/sk-buyume/davet.service.ts"
DKURAL = KOK / "src/features/sk-buyume/davet.rules.ts"
HEDIYE = KOK / "src/features/sk-buyume/hediye.service.ts"
HKURAL = KOK / "src/features/sk-buyume/hediye.rules.ts"
ROTA = KOK / "src/features/sk/sk.kimlikli.route.ts"
SUIT = "tests/sk/sk-buyume.test.ts"
KARNE = Path(__file__).resolve().parent / "sk-buyume-mutasyon-karnesi.txt"
SURE_SINIRI_SN = 420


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
    ("D1 · misafire kod verilir", DAVET,
     "  const code = bagli ? await kodunuAl(uid) : null;",
     "  const code = await kodunuAl(uid);", "I2"),
    ("D2 · kendi kodu kabul edilir", DAVET,
     "  if (sahip.userId === uid) throw new HttpError(409, 'You cannot accept your own invite', undefined, 'INVITE_SELF');",
     "", "I3"),
    ("D3 · bağlanma şartı sökülür", DAVET,
     "  u != null && u.isGuest !== true && isRewardEligible(u);",
     "  u != null || isRewardEligible(u);", "I4"),
    ("D4 · kabulden önceki oyun sayılır", DAVET,
     "      where: { userId: uid, createdAt: { gte: since } },",
     "      where: { userId: uid },", "I5"),
    ("D5 · ödül JOINED'de", DAVET,
     "    if (r.count === 0 || hedef !== 'PLAYING') return false;",
     "    if (r.count === 0) return false;", "I4"),
    ("D6 · demo zamanı geri gelir", DAVET,
     "import { isRewardEligible } from '../user/account-link.guard';",
     "import { isRewardEligible } from '../user/account-link.guard';\nimport { inviteStage } from '../sk-ilerleme/growth.rules';\nvoid inviteStage;", "I6"),
    ("D7 · davet bayrağı sökülür", ROTA,
     "router.use('/invite', skModulKapisi(SK_DAVET_BAYRAGI), davetRouter);",
     "router.use('/invite', davetRouter);\nvoid SK_DAVET_BAYRAGI;", "I1"),
    ("D8 · ödül 10 gold", DKURAL,
     "  davetEden: DEMO.invite.inviterGold,", "  davetEden: 10,", "I5"),
    ("H1 · arkadaş şartı sökülür", HEDIYE,
     "  if (!(await arkadasVeEngelsiz(uid, toUserId))) {",
     "  if (uid === '' && !(await arkadasVeEngelsiz(uid, toUserId))) {", "H2"),
    ("H2 · engel denetimi sökülür", HEDIYE,
     "  return (await arkadasMi(a, b)) && !(await isBlockedEitherWay(a, b));",
     "  void isBlockedEitherWay;\n  return arkadasMi(a, b);", "H2"),
    ("H3 · gold hediye edilir", HKURAL,
     "  if (PARA_KODLARI.has(itemCode)) return 'GIFT_CURRENCY'\n", "", "H2"),
    ("H4 · H2O açılır", HKURAL,
     "  if (itemCode === H2O_KODU) return 'GIFT_H2O_CLOSED'\n", "", "H2"),
    ("H5 · eşya gönderenden düşmez", HEDIYE,
     "      data: { quantity: { decrement: qty } },",
     "      data: { quantity: { decrement: 0 } },", "H1"),
    ("H6 · nakit kapısı sökülür", HEDIYE,
     "    if (satir.origin === 'PURCHASE') {",
     "    if (satir.origin === 'NEVER') {", "H4"),
    ("H7 · iade 3 gün", HKURAL,
     "export const HEDIYE_IADE_MS = 7 * DAY_MS", "export const HEDIYE_IADE_MS = 3 * DAY_MS", "H1"),
    ("H8 · başkası kodla alır", HEDIYE,
     "  if (!h || h.toId !== uid) throw new HttpError(404, 'Gift not found', undefined, 'GIFT_NOT_FOUND');",
     "  if (!h) throw new HttpError(404, 'Gift not found', undefined, 'GIFT_NOT_FOUND');", "H3"),
    ("H9 · alınan kopya kazanılmış sayılır", HEDIYE,
     "      // Hediye edilen parça ALICI için kazanılmış değildir (CH transfer kuralı).\n      acquisition: 'UNKNOWN',",
     "      acquisition: 'EARNED_QUEST',", "H3"),
    ("H10 · süresi dolan dönmez", HEDIYE,
     "      expiresAt: { lte: now },", "      expiresAt: { lte: new Date(0) },", "H5"),
    ("H11 · hediye bayrağı sökülür", ROTA,
     "router.use(['/gift', '/gifts'], skModulKapisi(SK_HEDIYE_BAYRAGI));",
     "void SK_HEDIYE_BAYRAGI;", "I1"),
    ("KONTROL · yalnız yorum (yeşil KALMALI)", HKURAL,
     "/** Tavanı kaynaklanana dek kapalı eşya. */",
     "/** Tavanı kaynaklanana dek kapalı eşya [kontrol mutasyonu]. */", None),
]


def main() -> int:
    yedekler = {}
    for d in (DAVET, DKURAL, HEDIYE, HKURAL, ROTA):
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
        "SK DAVET + HEDİYE · MUTASYON KARNESİ (M3-E, 2026-09-28)\n\n" + "\n".join(satirlar)
        + f"\n\nSONUÇ: {'✓ tüm mutasyonlar kendi testini kırdı, kontrol yeşil' if kotu == 0 else f'🔴 {kotu} sorunlu satır'}\n",
        encoding="utf-8",
    )
    return 0 if kotu == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
