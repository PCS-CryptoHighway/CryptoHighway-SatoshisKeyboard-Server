"""DENEME OYUNDA · Blok 241 — mutasyon koşumu (2026-10-15; plan §0.3 Canlı dil).

Nöbetler: `tests/sk/deneme-oyunda-241.test.ts` (D1 EN · D2 TR · D3 gerçek kilidi)
+ `tests/sk/m4-bilgi-dogrulugu.test.ts` + `tests/sk/terminal-bilgi-dogrulugu.test.ts`
+ `tools/nobet/sk_icerik_guard.py` (İ1: katalog = `cikar.mjs` üretimi).

Her mutasyon bir bayat cümleyi geri yazar; BEKLENEN nöbet(ler)in HEPSİ kırmızı
olmalı. Kontroller (deneme sözü ayrı cümlede / tasarım işareti denemesiz) YEŞİL
kalmalı. Eşleşmeyen değiştirme "UYGULANMADI" yazar ve karne kırmızıdır. Ağaç
git ile değil yedekle geri alınır (`*.MUTYEDEK`, `finally`); yarım kalan koşunun
artık yedeği açılışta geri yüklenir.

Blok 241 eki 3 (KARAR 103 + onay 20): K1–K12 TR işlem sözü (`tests/sk/islem-sozu-241.test.ts` +
`tools/nobet/sk_tr_islem_sozu_guard.py`, Python re) · L6 onay 20 geri alınır · C4/C5 kontrol.
Onay 25 (10/10 ONAY): K12 boş i18n listesine, L7 onay 25 geri alınır. Blok 289: Z1–Z9 realize = kapat ·
künye TR (`tests/sk/realize-kunye-289.test.ts` + guard T4–T6) · C6 kontrol; L2 · L6 · L7 · C3 çapası 289'un
7 alanlı listesine (`"tr": [` başına ekler; C3 ilk iki satırın sırası). Blok 289 eki: Z10–Z13 seed + site
T5 · T6 · C7 kontrol. Eki 2: Z14–Z17 site T1 · T3 · T7 · C8 kontrol.
Onay 32: Z3 · Z8 · C3 yeni hâl, Z22 onay 32 geri alınır; Z23 · Z24 seed T7 item (+ `tr-pano` istisna baytı).
Eki 3: Z18–Z21 site eşya kodu (`tests/app/site-esya-kodu-289.test.ts` + guard T8) · C9 kontrol.
Blok 321 (KARAR 110 L3): Y1–Y11 kapı · düşüş · sonuçlanmış · dokunuş zinciri (`tests/sk/rol-sozu-321.test.ts` +
guard T9–T12, landing kapsamı) · C10 · C11 kontrol. Defter artık boş değil (321'in 4 ⓘ + 1 i18n satırı):
L2 · L6 · L7 · Z22 · K12 listeye BAŞA ekler, C3 ilk satırın yazımı; Z3 yeni manip baytına; Z8 "onay 37 geri alınır"
anlamını yitirdi (alan yeniden yazıldı) → "yazan onaylar: 321'in alanı listeden çıkar"; C6 "gerçekleşen serbest"
artık yanlış (T11) → "gerçek sözü serbest".
Onay 41 (`DENETIM-TR-ONAY-41-SERVER-WEB-2026-10-15.md`, 10/10 ONAY): 321'in 4 ⓘ + 1 i18n satırı onaylandı → iki defter
yine boş. L2 · L6 · L7 · Z22 · K12 · C3 boş listeye döner; Z8 "onay 41 geri alınır" (manip.board.prototip listeye
döner); Y13 i18n karşılığı (`m3:piyasa.board.bos` listeye döner).
Blok 335 (KARAR 104 b; web 325 açığı): ⓘ `ch.item.offers` nedir · nasil[1] «teklif» (`tests/sk/teklif-335.test.ts` +
guard T13) → ⓘ defteri yine dolu (bu 2 alan): L2 · L6 · L7 · Z22 · Z8 listeye BAŞA ekler, C3 ilk satırın yazımı;
V1–V4 + C12 kontrol. Onay 45 D-5: şirketin KEYS geri alımı «alış emri» (`transparency.buyback` nedir · nasil[1] +
`wallet.keys` nasil[3]; guard T14 USDC'li satırda «teklif» 0) → V5–V8.
Onay 48 (`DENETIM-TR-ONAY-48-SERVER-RN-2026-10-15.md`, 5/5 ONAY): ⓘ defteri yine boş → L2 · L6 · L7 · Z22 · Z8 · C3
boş listeye döner; V4 "onay 48 geri alınır" (offers.nedir listeye döner).
Blok 346 (onay 47 D-8 + KARAR 109/111): KEYBOARD seed EN+TR = motor (`tests/kunye/keyboard-seed-346.test.ts`;
`resolveKeyboardMultiplier` min(level, 11010) + 1, kademe tabanları) → W1–W6 + C13. 346 eki: yorum + metadata
(K6: `metadata.maxLevel` = 11010, docstring/blueprint 1000x 0) → W7–W9; C13 artık yorumun serbest kısmını dener.
Blok 352 (KARAR 114): SK LFK koşusunun tek adı LASER (`tests/sk/lfk-ad.test.ts` L7; EN `dogruluk.mjs` → `cikar`,
TR elle + defter) → X1–X6 + C14. Defter çapaları artık defterin o anki biçiminden türer (boş/dolu).
352 eki (KARAR 114 a): küçük harf "reflex run(s)/drop/score" · «refleks koşu-/düşüş/puan-» koşunun adı olarak
→ LASER (lfk-ad L8; ch modules satırında LFA → LFK) → X7–X10 + C15.
Onay 57 (`DENETIM-TR-ONAY-57-2026-10-16.md` §A.1, 10/10 ONAY): ⓘ defteri yine boş → X6 "yazan onaylar: alan listeden
çıkar" anlamını yitirdi → "onay 57 geri alınır" (lfa.reflex.baslik listeye döner; çapa defterin o anki biçiminden).
Onay 57 D-4 (orkestra KARARI, KARAR 52 g + 58 emsali): ⓘ `bar.usd.baslik` «Sanal dolar» → «Sanal $», EN "Virtual dollars" →
"Virtual $" (`dogruluk.mjs` → `cikar`; `tests/sk/sanal-baslik-57.test.ts` D1–D4; defter yine dolu: bu 1 alan) → X11–X14 + C16.
Onay 58 (1/1 ONAY): ⓘ defteri yine boş → X14 "yazan onaylar" → "onay 58 geri alınır" (bar.usd.baslik listeye döner).
Jest nöbetleri mutasyon başına TEK `test-izole.sh` koşusunda (`--json`), kırmızı süit adla eşlenir.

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
    "islem": "tests/sk/islem-sozu-241.test.ts",
    "o206": "tests/sk/tr-onay-206.test.ts",
    "realize": "tests/sk/realize-kunye-289.test.ts",
    "kod": "tests/app/site-esya-kodu-289.test.ts",
    "sayfa": "tests/app/site-pages.test.ts",
    "pano": "tests/sk/tr-pano.test.ts",
    "r321": "tests/sk/rol-sozu-321.test.ts",
    "t335": "tests/sk/teklif-335.test.ts",
    "k346": "tests/kunye/keyboard-seed-346.test.ts",
    "lfkad": "tests/sk/lfk-ad.test.ts",
    "d57": "tests/sk/sanal-baslik-57.test.ts",
}
GUARD = {"icerik": "tools/nobet/sk_icerik_guard.py", "islemGuard": "tools/nobet/sk_tr_islem_sozu_guard.py"}
EN = "src/content/sk/info"
TR = "src/content/sk/info-tr"
DOG = "tools/sk-icerik/dogruluk.mjs"
DEFTER = "src/content/sk/info-tr-onay.json"
I18N = "src/content/sk/i18n/tr"
SEED = "src/seed/content-translation.seed.ts"
KIZ = "src/content/sk/kaynak-izi/kayit.json"
MANIFEST = "src/content/sk/index.json"
SITE = "src/features/app/site.route.ts"
LANDING = "src/features/app/landing.route.ts"
# ⓘ defteri onay okumalarıyla boşalıp dolar (241 → 321 → 41 → 335 → 48 → 352); çapa defterin O ANKİ biçiminden
# türer: boşsa `"tr": []`, doluysa `--yaz` biçimi `"tr": [\n   "…",` (BAŞA eklenir). Kural aynı kalır, yalnız bayt değişir.
_DEFTER_METNI = (KOK / "src/content/sk/info-tr-onay.json").read_text(encoding="utf-8")
ONAYSIZ_DOLU = '"onaysiz": {\n  "tr": [\n'
ONAYSIZ_BOS = '"onaysiz": {\n  "tr": []' if '"onaysiz": {\n  "tr": []' in _DEFTER_METNI else ONAYSIZ_DOLU
I18N_ONAYSIZ_BOS = '"onaysiz": {\n   "tr": []'


def onaysiz_ek(ad: str, bos: str = I18N_ONAYSIZ_BOS) -> str:
    """Boş i18n onaysız listesine tek ad koyan yeni bayt (onay geri alınır)."""
    return bos[:-1] + f'"{ad}"]'


def onaysiz_basa(ad: str) -> str:
    """ⓘ onaysız listesine tek ad koyan yeni bayt (onay geri alınır): boşsa tek elemanlı, doluysa BAŞA."""
    if ONAYSIZ_BOS == ONAYSIZ_DOLU:
        return ONAYSIZ_DOLU + f'   "{ad}",\n'
    return onaysiz_ek(ad, ONAYSIZ_BOS)


# C3 kontrolü: listenin yazımı değişir, JSON aynı kalır (boş: `[ ]`; dolu: ilk satır aynı satıra çekilir).
if ONAYSIZ_BOS == ONAYSIZ_DOLU:
    _ilk = _DEFTER_METNI.split(ONAYSIZ_DOLU, 1)[1].split("\n", 1)[0]
    C3_ESKI, C3_YENI = ONAYSIZ_DOLU + _ilk, '"onaysiz": {\n  "tr": [ ' + _ilk.strip()
else:
    C3_ESKI, C3_YENI = ONAYSIZ_BOS, '"onaysiz": {\n  "tr": [ ]'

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
     ONAYSIZ_BOS, onaysiz_basa("bar:bar.yok.prototip"),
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
    ("R5", "KIRMIZI", "rol · onaylı satırın mührü defterden düşer", DEFTER,
     '"train:train.ders.p02.nasil[4]": ', '"train:train.ders.p02.nasilX[4]": ', {"rol", "defter"}),
    # ── Blok 241 eki 3: TR işlem sözü (KARAR 103) + orkestra eki (ajan · realizeAll) + onay 20 ──
    ("K1", "KIRMIZI", "işlem · çekmece TRADE geri", f"{I18N}/cekmece.json",
     '"trade": "İŞLEM",', '"trade": "TRADE",', {"islem", "islemGuard"}),
    ("K2", "KIRMIZI", "işlem · bölüm yarı çeviri geri", f"{I18N}/bolum.json",
     '"PİYASA · İŞLEM"', '"PİYASA · TRADE"', {"islem", "islemGuard"}),
    ("K3", "KIRMIZI", "işlem · ⓘ Pro Trading geri", f"{TR}/ch.icerik.tr.json",
     '"Pro İşlem · Blockchain"', '"Pro Trading · Blockchain"', {"islem", "islemGuard", "defter"}),
    ("K4", "KIRMIZI", "işlem · trader'ların (KARAR 94 kalıbı) geri", f"{TR}/mf.icerik.tr.json",
     "tam da oyuncuların en yoğun", "tam da trader'ların en yoğun", {"islem", "islemGuard", "defter"}),
    ("K5", "KIRMIZI", "işlem · ek takısız traderlar da yakalanır", f"{TR}/terminal.icerik.tr.json",
     "Yeni oyuncuları batıran", "Yeni traderları batıran", {"islem", "islemGuard", "defter"}),
    ("K6", "KIRMIZI", "işlem · seed KEYBOARD betiğine İngilizce Trade döner", SEED,
     "'İşlem yapmak için 3. yuvaya", "'Trade yapmak için 3. yuvaya", {"islem", "islemGuard"}),
    ("K7", "KIRMIZI", "takas · FIGHTARENA mecazı geri", SEED,
     "'Arenada dur. Darbe al, darbe ver.'", "'Arenada dur. Darbe takas et.'", {"islem", "islemGuard"}),
    ("K8", "KIRMIZI", "alım-satım · ⓘ'ye üçüncü aile girer (Türkçe ı, büyük harf)", f"{TR}/ch.icerik.tr.json",
     '"İşlemler: satıştaki her eşya,', '"ALIM-SATIM: satıştaki her eşya,', {"islem", "islemGuard", "defter"}),
    ("K9", "KIRMIZI", "takas · kaynak izi balonuna yeni barter dışı takas", KIZ,
     '"tr": "5 sn\'de işlem mesajı:', '"tr": "5 sn\'de takas mesajı:', {"islem", "islemGuard"}),
    ("K10", "KIRMIZI", "takas · ajan 251 öncesi metne döner (istisna bu dalda kapalı)", f"{I18N}/ajan.json",
     "Gerçek swap bu uygulamanın", "Gerçek takas bu uygulamanın", {"islem", "islemGuard"}),
    ("K11", "KIRMIZI", "realize · Tümünü Gerçekleştir geri (KARAR 104 c)", f"{I18N}/pro.json",
     '"Tümünü Kapat"', '"Tümünü Gerçekleştir"', {"islem"}),
    ("K12", "KIRMIZI", "onay 25 geri alınır · onaylı i18n satırı onaysız listesine döner", MANIFEST,
     I18N_ONAYSIZ_BOS, onaysiz_ek("cekmece:trade", I18N_ONAYSIZ_BOS), {"islem", "o206"}),
    ("L6", "KIRMIZI", "onay 20 geri alınır · onaylı satır onaysız listesine döner", DEFTER,
     ONAYSIZ_BOS, onaysiz_basa("bar:bar.trial.prototip"), {"defter"}),
    ("L7", "KIRMIZI", "onay 25 geri alınır · onaylı ⓘ alanı onaysız listesine döner", DEFTER,
     ONAYSIZ_BOS, onaysiz_basa("mf:mf.speed.dengeler[0]"), {"defter", "islem"}),
    # ── Blok 289: realize = kapat (KARAR 104 c) · künye TR (KARAR 57 f · 91) ──
    ("Z1", "KIRMIZI", "realize · pop başlığı Realize onayı geri", f"{TR}/overlay.icerik.tr.json",
     '"baslik": "Kapanış onayı"', '"baslik": "Realize onayı"', {"realize", "islemGuard", "defter"}),
    ("Z2", "KIRMIZI", "realize · Pro düğme adı Realize All geri", f"{TR}/ch.icerik.tr.json",
     "açık kalır: Tüm Pozisyonları Kapat düğmesi onu", "açık kalır: Realize All onu", {"realize", "islemGuard", "defter"}),
    ("Z3", "KIRMIZI", "realize · manip gerçekleştirmediyse geri", f"{TR}/manip.icerik.tr.json",
     "kimsenin sonuçlanmış kaydı yoksa boştur.", "kimse bir şey gerçekleştirmediyse boştur.", {"realize", "islemGuard", "defter", "r321"}),
    ("Z4", "KIRMIZI", "realize · büyük harf Türkçe İ (GERÇEKLEŞTİR) yakalanır", f"{TR}/overlay.icerik.tr.json",
     "Bir pozisyon kapanınca ya da", "Bir pozisyon GERÇEKLEŞTİRİLİNCE ya da", {"realize", "islemGuard", "defter"}),
    ("Z5", "KIRMIZI", "künye · REFINE_MASTER dövebilir geri", "src/features/items/kunye/kunye.katalog.ts",
     "her parçayı reforge edebilir.", "her parçayı dövebilir.", {"realize", "islemGuard"}),
    ("Z6", "KIRMIZI", "künye · kıvrık kesme geri (10x’ten)", "src/features/items/kunye/kunye.katalog.ts",
     "faz tabanı 10x'ten {n}x'e", "faz tabanı 10x\u2019ten {n}x'e", {"realize", "islemGuard"}),
    ("Z7", "KIRMIZI", "künye · büyük harf DÖVER (Ö katlanır)", "src/features/items/kunye/kunye.katalog.ts",
     "duranı reforge eder — bir de", "duranı DÖVER — bir de", {"realize", "islemGuard"}),
    ("Z8", "KIRMIZI", "onay 41 geri alınır · 321'in yazdığı, onaylanan manip.board.prototip listeye döner", DEFTER,
     ONAYSIZ_BOS, onaysiz_basa("manip:manip.board.prototip"), {"realize", "defter", "r321"}),
    ("Z22", "KIRMIZI", "onay 32 geri alınır · onaylı realize alanı listeye döner", DEFTER,
     ONAYSIZ_BOS, onaysiz_basa("overlay:overlay.realize.baslik"), {"realize", "defter"}),
    ("Z9", "KIRMIZI", "realize · i18n TR'ye Realize Et girer (T4 i18n kapsamı)", f"{I18N}/pro.json",
     '"Tümünü Kapat"', '"Tümünü Realize Et"', {"islem", "islemGuard"}),
    # ── Blok 289 eki: T5 · T6 seed + site kapsamı ──
    ("Z10", "KIRMIZI", "seed · REFINE_MASTER dövülemez geri", SEED,
     "hedef seviye reforge edilemez.", "hedef seviye dövülemez.", {"realize", "islem", "islemGuard"}),
    ("Z11", "KIRMIZI", "site · /how adım 04 teçhizat dövülür geri", SITE,
     "teçhizat reforge edilir,", "teçhizat dövülür,", {"realize", "islem", "islemGuard"}),
    ("Z12", "KIRMIZI", "site · /honest TR kıvrık kesme geri", SITE,
     "CryptoHighway'de paranın", "CryptoHighway\u2019de paranın", {"realize", "islem", "islemGuard"}),
    ("Z13", "KIRMIZI", "istisna dar · ITM_003 mecaz değeri değişince istisna düşer", SEED,
     "'Sokakta dövülmüş. Sade. Etkili.'", "'Sokakta dövülmüş. Sade.'", {"realize", "islem", "islemGuard"}),
    # ── Blok 289 eki 2: site TR T1 · T3 · T7 ──
    ("Z14", "KIRMIZI", "site · giriş trading oyunu geri", SITE,
     "'Çoğu işlem oyunu sana", "'Çoğu trading oyunu sana", {"realize", "islem", "islemGuard"}),
    ("Z15", "KIRMIZI", "site · adım 01 hiçbir item geri", SITE,
     "yani hiçbir eşya ve", "yani hiçbir item ve", {"realize", "islem", "islemGuard"}),
    ("Z16", "KIRMIZI", "site · founders büyük harf İtem ek takılı (İtemler) yakalanır", SITE,
     "['Üç Master eşya', ", "['Üç Master İtemler', ", {"realize", "islem", "islemGuard"}),
    ("Z17", "KIRMIZI", "site · barter dışı takas mecazı girer", SITE,
     "'Çoğu işlem oyunu sana", "'Çoğu takas oyunu sana", {"realize", "islem", "islemGuard"}),
    ("C8", "YEŞİL", "kontrol: site EN item serbest (T7 yalnız TR)", SITE,
     "three master items and Basic for life. Counted on the server.'",
     "three master items and Basic for life. Counted on the server, item by item.'", set()),
    # ── Blok 289 eki 3: site eşya kodu 0 (KARAR 105) ──
    ("Z18", "KIRMIZI", "kod · TR founders kartına FIRE_MASTER döner", SITE,
     "'Fire Master, Keyboard ve Refine Master", "'FIRE_MASTER, Keyboard ve Refine Master",
     {"kod", "realize", "islem", "islemGuard"}),
    ("Z19", "KIRMIZI", "kod · EN founders kartına REFINE_MASTER döner (T8 EN de tarar)", SITE,
     "Keyboard and Refine Master —", "Keyboard and REFINE_MASTER —", {"kod", "sayfa", "realize", "islem", "islemGuard"}),
    ("Z21", "KIRMIZI", "sayfa · EN founders adı düşer (kod-kanıtlı ad: Fire Master)", SITE,
     "'Fire Master, Keyboard and Refine Master", "'Keyboard and Refine Master", {"kod", "sayfa"}),
    ("Z20", "KIRMIZI", "kod · başka sayfaya yeni kod (ULTIMATE_MASTER, /how TR)", SITE,
     "yani hiçbir eşya ve", "yani hiçbir ULTIMATE_MASTER ve", {"kod", "realize", "islem", "islemGuard"}),
    # ── onay 32 eki: seed T7 item (KARAR 94) ──
    ("Z23", "KIRMIZI", "seed · ITM_009 item geri", SEED,
     "ITM_009: 'Tahtadan eşya siler.',", "ITM_009: 'Tahtadan item siler.',", {"realize", "islem", "islemGuard", "pano"}),
    ("Z24", "KIRMIZI", "seed · GAME_TR'ye büyük harf Item girer (T7 GAME_TR de tarar)", SEED,
     "'Arenada dur. Darbe al, darbe ver.'", "'Arenada dur. Item al, darbe ver.'", {"realize", "islem", "islemGuard"}),
    # ── Blok 321: KARAR 110 L3 (kapı · düşüş · sonuçlanmış · dokunuş zinciri) ──
    ("Y1", "KIRMIZI", "kapı · seed REFINE_MASTER kilit geri", SEED,
     "'Reforge seviye kapısını açar. O olmadan hedef seviye reforge edilemez. Kendi kapısından muaftır.'",
     "'Reforge seviye kilidini açar. O olmadan hedef seviye reforge edilemez. Kendisi kilitten muaftır.'",
     {"r321", "realize", "islemGuard"}),
    ("Y2", "KIRMIZI", "kapı · seed'e kontrol girer (kapı sözü dursa da)", SEED,
     "edilemez. Kendi kapısından muaftır.'", "edilemez. Kendi kontrolünden muaftır.'", {"r321", "realize", "islemGuard"}),
    ("Y3", "KIRMIZI", "kapı · yumuşamış kilidini yakalanır (kilit sözcüğü yok)", SEED,
     "'Reforge seviye kapısını açar.", "'Reforge seviye kilidini açar.", {"r321", "realize", "islemGuard"}),
    ("Y4", "KIRMIZI", "düşüş · /how 04 Drop'lar geri", SITE,
     "soyut kalmaz. Düşüşler teçhizata", "soyut kalmaz. Drop'lar teçhizata", {"r321", "realize", "islemGuard"}),
    ("Y5", "KIRMIZI", "düşüş · ⓘ dropmult DROP KİLİTLİ geri", f"{TR}/overlay.icerik.tr.json",
     '"nedir": "DÜŞÜŞ KİLİTLİ:', '"nedir": "DROP KİLİTLİ:', {"r321", "islemGuard", "defter"}),
    ("Y6", "KIRMIZI", "düşüş · landing kesmesiz ek droplar", LANDING,
     "Kombo, düşüş, sıralama.", "Kombo, droplar, sıralama.", {"r321", "islemGuard"}),
    ("Y7", "KIRMIZI", "dokunuş zinciri · landing 129 tap-chain geri", LANDING,
     "\"LFA Core, dokunuş zinciri dōjō'su:", "\"LFA Core, tap-chain dōjō'su:", {"r321", "islemGuard"}),
    ("Y8", "KIRMIZI", "dokunuş zinciri · /how 01 boşluklu büyük harf Tap Chain", SITE,
     "\"Bir dokunuş zinciri dōjō'su.", "\"Bir Tap Chain dōjō'su.", {"r321", "realize", "islemGuard"}),
    ("Y9", "KIRMIZI", "sonuçlanmış · m3 büyük harf GERÇEKLEŞMİŞ (Türkçe İ)", f"{I18N}/m3.json",
     "BUGÜN SONUÇLANMIŞ İŞLEM YOK", "BUGÜN GERÇEKLEŞMİŞ İŞLEM YOK", {"r321", "islemGuard"}),
    ("Y10", "KIRMIZI", "sonuçlanmış · ⓘ manip gerçekleşmemiş", f"{TR}/manip.icerik.tr.json",
     "Bugünün sonuçlanmış kâr", "Bugünün gerçekleşmemiş kâr", {"r321", "islemGuard", "defter"}),
    ("Y11", "KIRMIZI", "landing · TR kıvrık kesme geri (T6 landing kapsamı)", LANDING,
     "\"LFA — bir dokunuş zinciri dōjō'su.", "\"LFA — bir dokunuş zinciri dōjō\u2019su.", {"r321", "islemGuard"}),
    ("Y12", "KIRMIZI", "sonuçlanmış · manip prototip fiil kipine döner (orkestra: kayıt kipi, onay 32 anlamı)", f"{TR}/manip.icerik.tr.json",
     "kimsenin sonuçlanmış kaydı yoksa boştur.", "kimse bir şey sonuçlandırmadıysa boştur.", {"r321", "realize", "defter"}),
    ("Y13", "KIRMIZI", "onay 41 geri alınır · i18n m3:piyasa.board.bos listeye döner", MANIFEST,
     I18N_ONAYSIZ_BOS, onaysiz_ek("m3:piyasa.board.bos", I18N_ONAYSIZ_BOS), {"r321", "o206"}),
    # ── Blok 335: KARAR 104 b (teklif ≠ alış) ──
    ("V1", "KIRMIZI", "teklif · ⓘ offers nedir alış teklifleri geri", f"{TR}/ch.icerik.tr.json",
     '"İlanlar, teklifler, takas', '"İlanlar, alış teklifleri, takas', {"t335", "islemGuard", "defter"}),
    ("V2", "KIRMIZI", "teklif · ⓘ offers nasil[1] Alış teklifi geri", f"{TR}/ch.icerik.tr.json",
     '"Teklif, defterde senin fiyatında', '"Alış teklifi defterde senin fiyatında', {"t335", "islemGuard", "defter"}),
    ("V3", "KIRMIZI", "teklif · büyük harf ALIŞ TEKLİFİ (Türkçe İ/Ş) yakalanır", f"{TR}/ch.icerik.tr.json",
     '"Teklif, defterde senin fiyatında', '"ALIŞ TEKLİFİ, defterde senin fiyatında', {"t335", "islemGuard", "defter"}),
    ("V4", "KIRMIZI", "onay 48 geri alınır · onaylanan offers.nedir listeye döner", DEFTER,
     ONAYSIZ_BOS, onaysiz_basa("ch:ch.item.offers.nedir"),
     {"t335", "defter", "r321"}),
    ("V5", "KIRMIZI", "geri alım · transparency nedir USDC teklif eder geri (T14)", f"{TR}/transparency.icerik.tr.json",
     "kadarı için 1 USDC'den alış emri verir.", "kadarına 1 USDC teklif eder.", {"t335", "islemGuard", "defter"}),
    ("V6", "KIRMIZI", "geri alım · transparency nasil[1] teklifi koyduğu geri (USDC'siz → yalnız bayt çapası)", f"{TR}/transparency.icerik.tr.json",
     '"Satıcılar alış emrini, emirlerini verdikleri sırayla', '"Satıcılar teklifi koyduğu sırayla', {"t335", "defter"}),
    ("V7", "KIRMIZI", "geri alım · aynı rol wallet.keys nasil[3] teklif vermesi geri (T14)", f"{TR}/wallet.icerik.tr.json",
     "1 USDC'den alış emri vermesi.", "1 USDC teklif vermesi.", {"t335", "islemGuard", "defter"}),
    ("V8", "KIRMIZI", "geri alım · büyük harf USDC TEKLİFİ (Türkçe İ) yakalanır", f"{TR}/transparency.icerik.tr.json",
     "KEYS piyasasındaki 1 USDC emridir.", "KEYS piyasasındaki 1 USDC TEKLİFİDİR.", {"t335", "islemGuard", "defter"}),
    # ── Blok 346: KEYBOARD seed = motor (KARAR 109 · 111) ──
    ("W1", "KIRMIZI", "keyboard · EN seed +999 = 1000x cümlesine döner", "src/seed/item.seed.json",
     "Each enhancement level adds 1x leverage: Standard +0 = 1x, Paragon +0 = 11x, Ancient +0 = 1,011x, Primal Ancient = 11,011x (the ceiling).",
     "Enhancement level determines your leverage multiplier: +0 = 1x, +1 = 2x, ..., +999 = 1000x.", {"k346"}),
    ("W2", "KIRMIZI", "keyboard · TR tavan bir eksik (11.010x)", SEED,
     "Primal Ancient = 11.011x (tavan)", "Primal Ancient = 11.010x (tavan)", {"k346", "islem"}),
    ("W3", "KIRMIZI", "keyboard · EN Paragon durağı bir eksik (10x)", "src/seed/item.seed.json",
     "Paragon +0 = 11x,", "Paragon +0 = 10x,", {"k346"}),
    ("W4", "KIRMIZI", "keyboard · motor tavanı kayar (11009), cümle aynı kalır", "src/features/leverage/deployment/deployment.service.ts",
     "const MAX_KEYBOARD_LEVEL = 11010;", "const MAX_KEYBOARD_LEVEL = 11009;", {"k346"}),
    ("W5", "KIRMIZI", "keyboard · Reader onarım betiği TR'si seed'den ayrışır", "scripts/keyboard-aciklama-346-onar.sh",
     'export YENI_TR_KEYBOARD="İşlem yapmak için', 'export YENI_TR_KEYBOARD="Trade yapmak için', {"k346"}),
    ("W6", "KIRMIZI", "keyboard · EN'e eski +999 = 1000x eki geri girer", "src/seed/item.seed.json",
     "Primal Ancient = 11,011x (the ceiling).", "Primal Ancient = 11,011x (the ceiling). +999 = 1000x.", {"k346"}),
    ("W7", "KIRMIZI", "keyboard · metadata.maxLevel 999'a döner (okuyan yok, yine de yalan veri)", "src/seed/item.seed.json",
     '"maxLevel": 11010,', '"maxLevel": 999,', {"k346"}),
    ("W8", "KIRMIZI", "keyboard · blueprint yorumu (max 1000x) geri", "src/features/items/item.blueprint.ts",
     "(ceiling 11011x at level 11010, resolveKeyboardMultiplier)", "(max 1000x)", {"k346"}),
    ("W9", "KIRMIZI", "keyboard · motor docstring'i +999 → 1000x satırına döner", "src/features/leverage/deployment/deployment.service.ts",
     " * - Keyboard level 11010 (Primal Ancient, MAX_KEYBOARD_LEVEL) → 11011x, the ceiling",
     " * - Keyboard level 11010 (Primal Ancient, MAX_KEYBOARD_LEVEL) → 11011x, the ceiling\n * - Keyboard level 999 (+999) → 1000x", {"k346"}),
    ("C13", "YEŞİL", "kontrol: motor docstring'inin tavan dışı satırı serbest (davranış aynı)", "src/features/leverage/deployment/deployment.service.ts",
     " * - Keyboard level 0 (Standard +0) → 1x", " * - Keyboard level 0 (Standard +0, the floor) → 1x", set()),
    # ── Blok 352: KARAR 114 — SK LFK koşusunun tek adı LASER ──
    ("X1", "KIRMIZI", "laser · EN ⓘ başlığı Reflex run geri (katalog elle)", f"{EN}/lfa.icerik.json",
     '"baslik": "LASER run"', '"baslik": "Reflex run"', {"lfkad", "icerik"}),
    ("X2", "KIRMIZI", "laser · TR ⓘ başlığı Refleks koşusu geri", f"{TR}/lfa.icerik.tr.json",
     '"baslik": "LASER koşusu"', '"baslik": "Refleks koşusu"', {"lfkad", "defter"}),
    ("X3", "KIRMIZI", "laser · TR büyük harf REFLEKS: etiketi (Türkçe büyük harf)", f"{TR}/lfa.icerik.tr.json",
     '"LASER: en iyi kombonun yarısı', '"REFLEKS: en iyi kombonun yarısı', {"lfkad", "defter"}),
    ("X4", "KIRMIZI", "laser · SK i18n'e ikinci ad girer (Reflex run)", "src/content/sk/i18n/en/ajan.json",
     '"LFK: lit targets on my keycaps for your reflexes,', '"LFK: a Reflex run of lit targets on my keycaps for your reflexes,', {"lfkad"}),
    ("X5", "KIRMIZI", "laser · üretici düzeltmesi Reflex: etiketine döner (katalog bayatlar)", DOG,
     "'LASER: half your best combo (full at 40), three tenths accuracy, a fifth speed.',",
     "'Reflex: half your best combo (full at 40), three tenths accuracy, a fifth speed.',", {"icerik"}),
    ("X6", "KIRMIZI", "onay 57 geri alınır · onaylanan lfa.reflex.baslik listeye döner", DEFTER,
     ONAYSIZ_BOS, onaysiz_basa("lfa:lfa.reflex.baslik"), {"lfkad", "defter", "r321", "t335"}),
    ("X7", "KIRMIZI", "laser küçük · EN katalog powers reflex runs geri (elle)", f"{EN}/lfa.icerik.json",
     "Cool Head work in LASER runs,", "Cool Head work in reflex runs,", {"lfkad", "icerik"}),
    ("X8", "KIRMIZI", "laser küçük · TR board en iyi refleks koşun geri", f"{TR}/lfa.icerik.tr.json",
     '"Günün en iyi LASER koşun', '"Günün en iyi refleks koşun', {"lfkad", "defter"}),
    ("X9", "KIRMIZI", "laser küçük · ch modules LFA reflex runs geri (el yazısı EN)", f"{EN}/ch.icerik.json",
     "the manipulation mode and LFK LASER runs and focus sessions.", "the manipulation mode and LFA reflex runs and focus sessions.", {"lfkad"}),
    ("X10", "KIRMIZI", "laser küçük · TR büyük harfle Refleks puanını (rol aynı)", f"{TR}/lfa.icerik.tr.json",
     '"Klavyeler LASER puanını', '"Klavyeler Refleks puanını', {"lfkad", "defter"}),
    ("X11", "KIRMIZI", "sanal başlık · TR bar.usd.baslik «Sanal dolar» geri", f"{TR}/bar.icerik.tr.json",
     '"baslik": "Sanal $",', '"baslik": "Sanal dolar",', {"d57", "defter"}),
    ("X12", "KIRMIZI", "sanal başlık · EN katalog Virtual dollars geri (elle)", f"{EN}/bar.icerik.json",
     '"baslik": "Virtual $",', '"baslik": "Virtual dollars",', {"d57", "icerik"}),
    ("X13", "KIRMIZI", "sanal başlık · üretici düzeltmesi Virtual dollars'a döner (katalog bayatlar)", DOG,
     "baslik: { once: 'Virtual dollars', sonra: 'Virtual $' },", "baslik: { once: 'Virtual dollars', sonra: 'Virtual dollars' },", {"icerik"}),
    ("X14", "KIRMIZI", "onay 58 geri alınır · onaylanan bar.usd.baslik listeye döner", DEFTER,
     ONAYSIZ_BOS, onaysiz_basa("bar:bar.usd.baslik"), {"d57", "defter", "lfkad", "r321", "t335"}),
    ("C16", "YEŞİL", "kontrol: nesirde «virtual dollars» serbest (D2 yalnız başlık rolü; EN el yazısı ch)", f"{EN}/ch.icerik.json",
     "Virtual $ is not sold here.", "Virtual dollars are not sold here.", set()),
    ("C15", "YEŞİL", "kontrol: «refleks oyunu» betimlemesi SK i18n'de serbest (L8 dar)", "src/content/sk/i18n/en/ajan.json",
     '"LFK: lit targets on my keycaps for your reflexes,', '"LFK: a reflex game of lit targets on my keycaps for your reflexes,', set()),
    ("C14", "YEŞİL", "kontrol: küçük harf betimleme «refleks» SK i18n'de serbest (KARAR 114 c)", "src/content/sk/i18n/tr/ajan.json",
     '"LFK: reflekslerin için tuşlarımda', '"LFK: refleks oyunu için tuşlarımda', set()),
    ("C12", "YEŞİL", "kontrol: «teklif» ve «alış emri» tek başına serbest (T13 yalnız kaynaşmış söz)", SEED,
     "ITM_004: 'Yolundaki her şeyi ezer.',", "ITM_004: 'Yolundaki her teklifi ve alış emrini ezer.',", set()),
    ("C10", "YEŞİL", "kontrol: landing EN drop · tap-chain serbest (yalnız TR; 72/82 baytı r321 S6'da kilitli → FEEL satırı)", LANDING,
     "That is the whole lesson — and the First Rule above.'", "That is the whole lesson — tap-chain drops and the First Rule above.'", set()),
    ("C11", "YEŞİL", "kontrol: kilit, EN'i gate taşımayan seed betiminde serbest (T12 dar)", SEED,
     "ITM_004: 'Yolundaki her şeyi ezer.',", "ITM_004: 'Yolundaki her kilidi ezer.',", set()),
    ("C9", "YEŞİL", "kontrol: büyük harfli tek sözcük (FUN) kod sayılmaz", SITE,
     "'Fire Master, Keyboard and Refine Master — the gear the loop is built around.'",
     "'Fire Master, Keyboard and Refine Master — the gear the loop is built around. FUN.'", set()),
    ("C7", "YEŞİL", "kontrol: site EN forge sözü serbest (T5 · T6 yalnız TR blokları)", SITE,
     "'FEEL — it hurts more',", "'FEEL — it hurts more, forged',", set()),
    ("C6", "YEŞİL", "kontrol: «gerçek» sözü künye TR'de serbest (T4 · T11 dar; «gerçekleşen» 321'den beri T11)", "src/features/items/kunye/kunye.katalog.ts",
     "vurduğun sayıyı asla.", "vurduğun gerçek sayıyı asla.", set()),
    ("C1", "YEŞİL", "kontrol: tasarım işareti denemesiz kendi cümlesinde (EN el yazısı; TR değişikliği deftere düşerdi — L1)", f"{EN}/overlay.icerik.json",
     "flowing back to Quantum Reforge.\"",
     "flowing back to Quantum Reforge. Trial keyboards end on the game server's clock.\"",
     set()),
    ("C2", "YEŞİL", "kontrol: EN sinematik cümlesi deneme sözsüz", f"{EN}/overlay.icerik.json",
     "the unlock cinematic isn't in the game yet.",
     "the unlock cinematic isn't in the game yet. Trial keyboards wake on the server's clock.",
     set()),
    ("C3", "YEŞİL", "kontrol: defter onaysız listesinin yazımı (JSON aynı; boş ya da dolu)", DEFTER,
     C3_ESKI, C3_YENI,
     set()),
    ("C4", "YEŞİL", "kontrol: barter takas (eşyaya eşya) ⓘ offers satırında kalır (EN el yazısı ch)", f"{EN}/ch.icerik.json",
     "Trades: every item on sale,", "Trades: every item on sale (barter stays separate),", set()),
    ("C5", "YEŞİL", "kontrol: marka TradingView TR balonda serbest", KIZ,
     "grafikler TradingView'in açık kaynaklı", "grafikler TradingView'in ücretsiz açık kaynaklı", set()),
]

JEST_HEDEFLI = {"241", "m4", "terminal"}
JSON_CIKTI = Path(os.environ.get("TMPDIR", "/tmp")) / f"mut241-{os.getpid()}.json"


def kos_jestler() -> set[str]:
    """Bütün jest nöbetleri tek izole koşuda; kırmızı (ya da koşmayan) süitlerin adı döner."""
    if JSON_CIKTI.exists():
        JSON_CIKTI.unlink()
    subprocess.run(["bash", "scripts/test-izole.sh", *JEST.values(), "--json", f"--outputFile={JSON_CIKTI}"],
                   cwd=KOK, capture_output=True, text=True)
    if not JSON_CIKTI.exists():
        return set(JEST)  # koşu kurulamadı → ölçülemedi = kırmızı (temiz sayılmaz)
    import json
    sonuc = {Path(r["name"]).resolve(): r["status"] for r in json.loads(JSON_CIKTI.read_text())["testResults"]}
    JSON_CIKTI.unlink()
    return {ad for ad, yol in JEST.items() if sonuc.get((KOK / yol).resolve()) != "passed"}


def kos_guard(yol: str) -> bool:
    r = subprocess.run([sys.executable, yol], cwd=KOK, capture_output=True, text=True)
    return r.returncode == 0


def kirmizilar(icerik_de: bool) -> set[str]:
    out = kos_jestler()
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
