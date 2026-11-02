#!/usr/bin/env python3
"""S-P09-4 · yarım P09 turu: 7. gün tek dönüş zili, 14. gün SURESI_DOLDU (ödülsüz) — elle mutasyon:
her mutant tek tek uygulanır, hedef test koşar, dosya geri yazılır.
Kullanım: python3 tools/nobet/train_sure_mutasyon.py <Server kökü> [mutant-adı ...]
Öldü = hedef test kırmızı (tsc derleme hatası ayrıca sayılır: 'DERLENMEDİ', öldü sayılmaz)."""
import subprocess, sys, os

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
RJ = 'src/features/sk-train/kalip/rejim.ts'
BG = 'src/features/sk-train/kalip/bolge.ts'
SU = 'src/features/sk-train/kalip/sure.tavani.ts'
KY = 'src/features/sk-train/kalip.kayit.ts'
TS = 'src/features/sk-train/tur.service.ts'
KA = 'src/features/sk-train/kalip.arayuz.ts'
T = ['tests/sk/sk-train-sure.test.ts']
P4 = ['tests/sk/sk-train-sure-p04.test.ts']
TP = T + P4

MUTANTLAR = [
    # (ad, dosya, çapa, mutant, hedef testler) — ortak çekirdek (4c: P09 + P04)
    ('s01-zil-siniri', SU, 'hatirlat: gecen >= t.IDLE_BELL_MS,', 'hatirlat: gecen > t.IDLE_BELL_MS,', TP),
    ('s02-kapanis-siniri', SU, 'kapat: gecen >= t.IDLE_CLOSE_MS }', 'kapat: gecen > t.IDLE_CLOSE_MS }', TP),
    ('s03-capa-sonuc-ani', RJ, 'okumalar.map((z) => ({ lockT: z.lockT, aktif: rejimAcikMi(z) }))', 'okumalar.map((z) => ({ lockT: z.resT ?? z.lockT, aktif: rejimAcikMi(z) }))', T),
    ('s04-acik-okumada-isler', RJ, 'okumalar.map((z) => ({ lockT: z.lockT, aktif: rejimAcikMi(z) }))', 'okumalar.map((z) => ({ lockT: z.lockT, aktif: false }))', T),
    ('s05-ilk-kilitten-sayar', SU, '  const sonKilitMs = Math.max(...ogeler.map((o) => o.lockT))', '  const sonKilitMs = Math.min(...ogeler.map((o) => o.lockT))', TP),
    ('s06-aktifte-isler', SU, '  if (!ogeler.length || ogeler.some((o) => o.aktif)) return null', '  if (!ogeler.length) return null', TP),
    # olay kurucusu (iki kalıba ortak) + P09 karnesi
    ('k01-kapanista-da-zil', KY, '  const zil = kapanis\n    ? null', '  const zil = false\n    ? null', TP),
    ('k02-zil-gun-sayisi', KY, 'p2: sayi(GUN_SAY(t.IDLE_CLOSE_MS - t.IDLE_BELL_MS))', 'p2: sayi(GUN_SAY(t.IDLE_CLOSE_MS))', TP),
    ('k03-zil-anahtari-uykusuz', KY, "olay: `${onek}:hatirlat:${d.sonKilitMs}`", "olay: `${onek}:hatirlat`", TP),
    ('k04-karne-satirsiz', KY, "rozet: 'SURESI_DOLDU', sureSatiri:", "rozet: 'SURESI_DOLDU', satir:", T),
    ('k05-karne-rozetsiz', KY, "{ yer: ders.tum.tur, ...tur, rozet: 'SURESI_DOLDU', sureSatiri:", "{ yer: ders.tum.tur, ...tur, sureSatiri:", T),
    # servis
    ('t01-sefer-bitti-sayilir', TS, "durumVerisi: m.durumVerisi, sonuc, seferSonu: 'SURESI_DOLDU' });", "durumVerisi: m.durumVerisi, sonuc });", TP),
    ('t02-kilitte-yeniden-bakmaz', TS, '      const k = kalip?.sureTavani?.(s, m.durumVerisi, simdi);', '      const k = kalip?.sureTavani?.(s, m.durumVerisi, simdi + 30 * 86_400_000);', T),
    ('t03-bayrak-yok-sayilir', TS, '    if (kaliplar.length === 0 || !(await this.sureTavaniAcik(simdi))) return 0;', '    if (kaliplar.length === 0) return 0;', TP),
    ('t04-genel-zil-de', TS, "(tur.durum === 'KAPANDI' || tur.durum === 'VOID');", "(tur.durum === 'KAPANDI' || tur.durum === 'VOID' || tur.durum === 'SURESI_DOLDU');", TP),
    ('t05-kapanis-zili-yok', TS, '      await this.sureZiliYaz(sonuc.yazim.tur, sonuc.dersId, sonuc.kapanis, simdi);\n', '', TP),
    ('t06-ders-sabiti-tamamlanmaz', TS, '    return { ...(this.o.icerik().dersler.get(dersId)?.sabitler ?? {}), ...m.sabitler };', '    return { ...m.sabitler };', TP),
    ('t07-taramaya-binmez', TS, '    await this.sureTara(an); // S-P09-4', '    // S-P09-4', TP),
    ('a01-gecis-izinsiz', KA, "  ACIK: ['KAPANDI', 'VOID', 'SURESI_DOLDU'],", "  ACIK: ['KAPANDI', 'VOID'],", TP),
    # 4c · P04
    ('p01-bolge-degende-isler', BG, "bolgeler.map((z) => ({ lockT: z.lockT, aktif: aktifMi(z) }))", "bolgeler.map((z) => ({ lockT: z.lockT, aktif: z.st === 'wait' }))", P4),
    ('p02-sonuc-bolgesiz', KY, '  sureSonucu: (_s, dv) => ({ ...bolgeTurKarnesi(bolgeleri(dv)), bolgeKayitlari: bolgeleri(dv) }),', '  sureSonucu: (_s, dv) => ({ ...bolgeTurKarnesi(bolgeleri(dv)) }),', P4),
    ('p03-sonuc-kalibasorulmaz', TS, '      const sonuc = { ...(kalip?.sureSonucu?.(s, m.durumVerisi) ?? {}), suresiDoldu: { olay: k.kapanis.olay } };', '      const sonuc = { suresiDoldu: { olay: k.kapanis.olay } };', P4),
    ('p04-karne-satirsiz', KY, "tur: sure ? { ...tur, sureSatiri: { anahtar: 'train:p04.sure.kapandi'", "tur: sure ? { ...tur, satir: { anahtar: 'train:p04.sure.kapandi'", P4),
    ('p05-kosul-suresi-dolani-sayar', TS, "        if (seferSonu.durum === 'SURESI_DOLDU' && seferSonu.kosulTuttu === true) seferSonu.kosulTuttu = false;\n", '', P4),
    ('p06-veri-adi', KY, "return sureTavaniOlaylari('bolge', 'p04', 'adet', t,", "return sureTavaniOlaylari('bolge', 'p04', 'okunan', t,", P4),
    ('p07-cumle-dersi', KY, "return sureTavaniOlaylari('bolge', 'p04', 'adet', t,", "return sureTavaniOlaylari('bolge', 'p09', 'adet', t,", P4),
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
