"""DENEME OYUNDA · Blok 241 — mutasyon koşumu (2026-10-15; plan §0.3 Canlı dil).

Nöbetler: `tests/sk/deneme-oyunda-241.test.ts` (D1 EN · D2 TR · D3 gerçek kilidi)
+ `tests/sk/m4-bilgi-dogrulugu.test.ts` + `tests/sk/terminal-bilgi-dogrulugu.test.ts`
+ `tools/nobet/sk_icerik_guard.py` (İ1: katalog = `cikar.mjs` üretimi).

Her mutasyon bir bayat cümleyi geri yazar; BEKLENEN nöbet(ler)in HEPSİ kırmızı
olmalı. Kontroller (deneme sözü ayrı cümlede / tasarım işareti denemesiz) YEŞİL
kalmalı. Eşleşmeyen değiştirme "UYGULANMADI" yazar ve karne kırmızıdır. Ağaç
git ile değil yedekle geri alınır (`*.MUTYEDEK`, `finally`); yarım kalan koşunun
artık yedeği açılışta geri yüklenir.

Koşum (DB'siz nöbetler; jest `scripts/test-izole.sh` ile kendi DB'sinde açılır):
  python3 tools/nobet/deneme_oyunda_241_mutasyon.py
  MUT_SADECE=M1,C1 yalnız seçilenleri koşar. Karne: tools/nobet/deneme-oyunda-241-mutasyon-karnesi.txt
"""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
KARNE = Path(__file__).resolve().parent / "deneme-oyunda-241-mutasyon-karnesi.txt"
JEST = {
    "241": "tests/sk/deneme-oyunda-241.test.ts",
    "m4": "tests/sk/m4-bilgi-dogrulugu.test.ts",
    "terminal": "tests/sk/terminal-bilgi-dogrulugu.test.ts",
    "defter": "tests/sk/info-tr-onay-defteri.test.ts",
    "rol": "tests/sk/rol-sozu-241.test.ts",
}
GUARD = {"icerik": "tools/nobet/sk_icerik_guard.py"}
EN = "src/content/sk/info"
TR = "src/content/sk/info-tr"
DOG = "tools/sk-icerik/dogruluk.mjs"
DEFTER = "src/content/sk/info-tr-onay.json"

# (ad, bekle, kural, dosya, eski, yeni, kırmızı olması beklenen nöbetler)
MUTASYONLAR = [
    ("M1", "KIRMIZI", "EN katalog bar.trial bayat söze döner", f"{EN}/bar.icerik.json",
     "First Strike lends Paragon +30 for that strike alone.",
     "Today only First Strike lends a keyboard. The 30-minute trial and its clock aren't in the game yet.",
     {"241", "icerik"}),
    ("M2", "KIRMIZI", "TR strike.trial.prototip bayat", f"{TR}/strike.icerik.tr.json",
     "5,0x'iyle açar. 30 dakikalık deneme oyun sunucusunun saatiyle işler: bağlı bir hesap uyanışı bitirince ya da uyanıştan sonra bağlanınca başlar; yalnız oyun sunucusu denemeyi senin için açtıysa.",
     "5,0x'iyle açar. 30 dakikalık deneme saati ile Ancient ve Legendary denemeleri henüz oyunda değil.",
     {"241", "defter"}),
    ("M3", "KIRMIZI", "dogruluk.mjs düzeltmesi bayat (katalog aynı kalır)", DOG,
     "First Strike lends Paragon +30 for that strike alone. The 30-minute trial runs on the game server’s clock:",
     "First Strike lends Paragon +30 for that strike alone. The 30-minute trial and its clock aren’t in the game yet:",
     {"icerik"}),
    ("M4", "KIRMIZI", "EN overlay (el yazısı) trialend bayat", f"{EN}/overlay.icerik.json",
     "\"prototip\": \"At minute 30 the game server turns the keyboards to embers and equips your own keyboard again; the end cinematic isn't in the game yet.\"",
     "\"prototip\": \"The trial end cinematic isn't in the game yet.\"",
     {"241"}),
    ("M5", "KIRMIZI", "TR lfa: deneme sözü tasarım işaretine noktalı virgülle döner", f"{TR}/lfa.icerik.tr.json",
     "Deneme klavyeleri de sürdükleri sürece burada sayılır. Tasarım, henüz oyunda değil: tablonun H2O, gold ve kozmetik ödemesi.",
     "Tasarım, henüz oyunda değil: tablonun H2O, gold ve kozmetik ödemesi; deneme klavyelerinin sayılması.",
     {"241"}),
    ("M6", "KIRMIZI", "EN arena.page 1x today + tasarım", f"{EN}/arena.icerik.json",
     "Like every Fun module, a match takes the leverage of the keyboard you have equipped, trial keyboards included while they last. Until the game server switches keyboards on for you, every match trades at 1x.",
     "Every match trades at 1x today. Design, not in the game yet: each player's own keyboard leverage, trial keyboards included, like in every Fun module.",
     {"241", "m4", "icerik"}),
    ("M7", "KIRMIZI", "TR terminal.leaderboard bayat", f"{TR}/terminal.icerik.tr.json",
     "\"Deneme klavyesiyle açılan pozisyonlar da burada, Fun'da sayılır.\"",
     "\"Tasarım, henüz oyunda değil: deneme klavyelerinin burada, Fun'da sayılması.\"",
     {"241", "terminal"}),
    ("M8", "KIRMIZI", "TR sıra sayısı (\"10. dakikada\") cümleyi bölmez", f"{TR}/strike.icerik.tr.json",
     "Uyanıştan sonra 30 dakikalık deneme ayrı deneme klavyeleriyle başlar: Paragon hemen, Ancient 10. dakikada, Legendary 20. dakikada.",
     "Tasarım, henüz oyunda değil: 10. dakikada Ancient, 20. dakikada Legendary'li 30 dakikalık deneme.",
     {"241"}),
    ("M9", "KIRMIZI", "EN lfa.focus kaldıraç tasarıma döner", f"{EN}/lfa.icerik.json",
     "A session trades at your equipped keyboard's leverage, fixed when it starts; until the game server switches keyboards on for you, sessions trade at 1x, so it costs 1 gold.",
     "Sessions trade at 1x today, so it costs 1 gold. Design, not in the game yet: your keyboard's own leverage.",
     {"m4", "icerik"}),
    # ── Blok 241 eki: ⓘ TR onay defteri ──
    ("L1", "KIRMIZI", "defter · onaylı TR alanı deftere girmeden değişir", f"{TR}/arena.icerik.tr.json",
     "H2O yok; 1x'te 1 gold.", "H2O yok; bugün 1 gold.",
     {"defter"}),
    ("L2", "KIRMIZI", "defter · katalogda olmayan onaysız girdi", DEFTER,
     '"bar:bar.trial.prototip",', '"bar:bar.trial.prototip",\n   "bar:bar.yok.prototip",',
     {"defter"}),
    ("L3", "KIRMIZI", "defter · bir alanın mührü düşer", DEFTER,
     '"bar:bar.trial.prototip": ', '"bar:bar.trial.prototipX": ',
     {"defter"}),
    ("L4", "KIRMIZI", "onay 14 DÜZELT geri alınır (başlar, yalnız)", f"{TR}/bar.icerik.tr.json",
     "bağlanınca başlar; yalnız oyun", "bağlanınca başlar, yalnız oyun",
     {"defter"}),
    ("L5", "KIRMIZI", "strike EN ikinci başlangıç yolu düşer", f"{EN}/strike.icerik.json",
     "finishes the awakening, or connects after it, and only once",
     "finishes the awakening, and only once",
     {"defter", "icerik"}),
    # ── Blok 241 eki 2: ⓘ TR rol sözü (KARAR 98 · 99 · 101) ──
    ("R1", "KIRMIZI", "rol · button yeniden tuş", f"{TR}/agent.icerik.tr.json",
     "İmza düğmesini 1,2", "İmza tuşunu 1,2", {"rol", "defter"}),
    ("R2", "KIRMIZI", "rol · TR ⓘ'de buton", f"{TR}/agent.icerik.tr.json",
     "İmza düğmesini 1,2", "İmza butonunu 1,2", {"rol", "defter"}),
    ("R3", "KIRMIZI", "rol · tap yeniden bas", f"{TR}/train.icerik.tr.json",
     "Aç'a dokun:", "Aç'a bas:", {"rol", "defter"}),
    ("R4", "KIRMIZI", "rol · settled yeniden uzlaşan", f"{TR}/boards.icerik.tr.json",
     "(sonuçlanmış turların kârı)", "(uzlaşan turların kârı)", {"rol", "defter"}),
    ("R5", "KIRMIZI", "rol · yeni satır defterden düşer", DEFTER,
     '   "train:train.ders.p02.nasil[4]"\n  ]', '   "train:train.ders.p02.nasilX[4]"\n  ]', {"rol", "defter"}),
    ("C1", "YEŞİL", "kontrol: tasarım işareti denemesiz kendi cümlesinde (EN el yazısı; TR değişikliği deftere düşerdi — L1)", f"{EN}/overlay.icerik.json",
     "flowing back to Quantum Reforge.\"",
     "flowing back to Quantum Reforge. Trial keyboards end on the game server's clock.\"",
     set()),
    ("C2", "YEŞİL", "kontrol: EN sinematik cümlesi deneme sözsüz", f"{EN}/overlay.icerik.json",
     "the unlock cinematic isn't in the game yet.",
     "the unlock cinematic isn't in the game yet. Trial keyboards wake on the server's clock.",
     set()),
    ("C3", "YEŞİL", "kontrol: defter onaysız listesinin sırası", DEFTER,
     '"agent:agent.realtx.nasil[3]",\n   "arcade:arcade.board.prototip",', '"arcade:arcade.board.prototip",\n   "agent:agent.realtx.nasil[3]",',
     set()),
]

JEST_HEDEFLI = {"241", "m4", "terminal"}


def kos_jest(yol: str) -> bool:
    r = subprocess.run(["bash", "scripts/test-izole.sh", yol], cwd=KOK, capture_output=True, text=True)
    return r.returncode == 0


def kos_guard(yol: str) -> bool:
    r = subprocess.run([sys.executable, yol], cwd=KOK, capture_output=True, text=True)
    return r.returncode == 0


def kirmizilar(icerik_de: bool) -> set[str]:
    out = {ad for ad, yol in JEST.items() if not kos_jest(yol)}
    if icerik_de:
        out |= {ad for ad, yol in GUARD.items() if not kos_guard(yol)}
    return out


def artik_yedekleri_geri_yukle() -> None:
    for y in KOK.rglob("*.MUTYEDEK"):
        if "node_modules" in y.parts:
            continue
        shutil.move(str(y), str(y.with_suffix("")))
        print(f"artık yedek geri yüklendi: {y.relative_to(KOK)}")


def main() -> int:
    artik_yedekleri_geri_yukle()
    sadece = {s.strip() for s in os.environ.get("MUT_SADECE", "").split(",") if s.strip()}
    satirlar: list[str] = []
    basarisiz = 0
    taban = kirmizilar(True)
    satirlar.append(f"TABAN: {'yeşil' if not taban else 'KIRMIZI ' + ','.join(sorted(taban))}")
    if taban:
        basarisiz += 1
    for ad, bekle, kural, dosya, eski, yeni, beklenen in MUTASYONLAR:
        if sadece and ad not in sadece:
            continue
        p = KOK / dosya
        yedek = p.with_name(p.name + ".MUTYEDEK")
        metin = p.read_text(encoding="utf-8")
        if metin.count(eski) != 1:
            satirlar.append(f"{ad} ❌ UYGULANMADI ({metin.count(eski)} eşleşme) · {kural}")
            basarisiz += 1
            continue
        shutil.copy2(p, yedek)
        try:
            p.write_text(metin.replace(eski, yeni), encoding="utf-8")
            kirmizi = kirmizilar(True)
        finally:
            shutil.move(str(yedek), str(p))
        if bekle == "KIRMIZI":
            ok = beklenen <= kirmizi
        else:
            ok = not kirmizi
        if not ok:
            basarisiz += 1
        satirlar.append(
            f"{ad} {'✅' if ok else '❌'} {bekle} · {kural} · beklenen {sorted(beklenen) or '-'} · kırmızı {sorted(kirmizi) or '-'}"
        )
    son = kirmizilar(True)
    satirlar.append(f"GERİ ALMA: {'yeşil' if not son else 'KIRMIZI ' + ','.join(sorted(son))}")
    if son:
        basarisiz += 1
    toplam = len([m for m in MUTASYONLAR if not sadece or m[0] in sadece])
    satirlar.append(f"SONUÇ: {toplam - min(basarisiz, toplam)}/{toplam} · {'✅ TUTUYOR' if basarisiz == 0 else '❌ KIRMIZI'}")
    KARNE.write_text("\n".join(satirlar) + "\n", encoding="utf-8")
    print("\n".join(satirlar))
    return 0 if basarisiz == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
