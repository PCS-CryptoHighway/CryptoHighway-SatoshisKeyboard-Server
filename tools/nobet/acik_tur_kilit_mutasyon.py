#!/usr/bin/env python3
"""P11 KUYRUK K4 (Y3) · tek açık tur kapısı (`KalipEki.tekAcikTur` + `tekAcikTurKapisi`) — elle mutasyon: her mutant tek tek
uygulanır, hedef test koşar, dosya geri yazılır.
Kullanım: python3 tools/nobet/acik_tur_kilit_mutasyon.py <Server kökü> [mutant-adı ...]
Öldü = hedef test kırmızı (tsc derleme hatası ayrıca sayılır: 'DERLENMEDİ', öldü sayılmaz).
⚠ Server tam süit kilidi (`~/sk-data/log/server-tam-suit.lock`) doluyken KOŞMA: ortak Redis."""
import subprocess, sys, os

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
TS = 'src/features/sk-train/tur.service.ts'
KY = 'src/features/sk-train/kalip.kayit.ts'
TK = ['tests/sk/sk-train-k.test.ts']

MUTANTLAR = [
    # (ad, dosya, çapa, mutant, hedef testler)
    ('a01-kilit-ici-kapi-yok', TS, '        if (g.tekAcikTur) await tekAcikTurKapisi(tx, s.id, g.tekAcikTur); // Y3: kapı kilit İÇİNDE (birincinin turu görünür)\n', '', TK),
    ('a02-on-kapi-yok', TS, '      if (tekAcikTur) await tekAcikTurKapisi(this.o.db, sefer.id, tekAcikTur); // hızlı ret: mum okunmadan (kilit içinde yeniden)\n', '', TK),
    ('a03-ikiz-kilit-icinde-yok', TS, "        if (g.idemKey && (await tx.skTrainTur.findUnique({ where: { idemKey: g.idemKey }, select: { id: true } }))) return null; // aynı anahtar ikizi kilidi bekledi: ilk tur döner\n", '', TK),
    ('a04-kilit-ici-kapiya-gecmez', TS, '      return this.turAcIc({ sefer, kalipId: g.data.kalip, karar: e.karar, idemKey: e.idemKey ?? idemKey, oyuncuKarari: e.oyuncuKarari ?? true, sinyalId: null, tekAcikTur });', '      return this.turAcIc({ sefer, kalipId: g.data.kalip, karar: e.karar, idemKey: e.idemKey ?? idemKey, oyuncuKarari: e.oyuncuKarari ?? true, sinyalId: null });', TK),
    ('a05-p05-de-kapi', KY, "  tekAcikTur: (dersId) => (dersId === 'P01' ? 'A round is already open' : null),", "  tekAcikTur: () => 'A round is already open',", TK),
    ('a06-p01-kapisiz', KY, "  tekAcikTur: (dersId) => (dersId === 'P01' ? 'A round is already open' : null),\n", '', TK),
    ('a07-p08-kapisiz', KY, "  tekAcikTur: () => 'A position is already open',\n", '', TK),
    # a08 ilk biçimi (`if (!acik)`) DERLENMEDİ (acik.id null olabilir) → derlenen eşdeğeri: kapı açık turu değil kapanmışı sayar
    ('a08-kapi-kapanmisi-sayar', TS, "  const acik = await db.skTrainTur.findFirst({ where: { seferId, durum: { in: ACIK_DURUMLAR } }, select: { id: true } });", "  const acik = await db.skTrainTur.findFirst({ where: { seferId, durum: { in: ['KAPANDI'] } }, select: { id: true } });", TK),
]


def kos(testler):
    r = subprocess.run(['bash', 'scripts/test-izole.sh'] + testler, cwd=KOK, capture_output=True, text=True)
    return r.returncode, (r.stdout + r.stderr)[-1500:]


sonuc = []
for ad, dosya, capa, mutant, hedef in MUTANTLAR:
    if SEC and ad not in SEC:
        continue
    yol = os.path.join(KOK, dosya)
    asil = open(yol, encoding='utf-8').read()
    if asil.count(capa) != 1:
        sonuc.append((ad, f'ÇAPA {asil.count(capa)}'))
        print(ad, 'ÇAPA', asil.count(capa), flush=True)
        continue
    try:
        open(yol, 'w', encoding='utf-8').write(asil.replace(capa, mutant))
        tsc = subprocess.run(['npx', 'tsc', '--noEmit', '-p', '.'], cwd=KOK, capture_output=True, text=True)
        if tsc.returncode != 0:
            hk = 'DERLENMEDİ'
            print(ad, hk, tsc.stdout[-600:], flush=True)
        else:
            rc, cikti = kos(hedef)
            hk = 'ÖLDÜ' if rc != 0 else 'SAĞ KALDI'
            print(ad, hk, flush=True)
            if rc == 0:
                print(cikti, flush=True)
        sonuc.append((ad, hk))
    finally:
        open(yol, 'w', encoding='utf-8').write(asil)
print('---')
for ad, hk in sonuc:
    print(f'{ad}\t{hk}')
print('öldü', sum(1 for _, h in sonuc if h == 'ÖLDÜ'), '/', len(sonuc))
