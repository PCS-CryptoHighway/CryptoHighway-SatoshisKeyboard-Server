#!/usr/bin/env python3
"""S-P09-4 · yarım P09 turu: 7. gün tek dönüş zili, 14. gün SURESI_DOLDU (ödülsüz) — elle mutasyon:
her mutant tek tek uygulanır, hedef test koşar, dosya geri yazılır.
Kullanım: python3 tools/nobet/train_sure_mutasyon.py <Server kökü> [mutant-adı ...]
Öldü = hedef test kırmızı (tsc derleme hatası ayrıca sayılır: 'DERLENMEDİ', öldü sayılmaz)."""
import subprocess, sys, os

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
RJ = 'src/features/sk-train/kalip/rejim.ts'
KY = 'src/features/sk-train/kalip.kayit.ts'
TS = 'src/features/sk-train/tur.service.ts'
KA = 'src/features/sk-train/kalip.arayuz.ts'
T = ['tests/sk/sk-train-sure.test.ts']

MUTANTLAR = [
    # (ad, dosya, çapa, mutant, hedef testler) — saf kural
    ('s01-zil-siniri', RJ, 'hatirlat: gecen >= t.IDLE_BELL_MS,', 'hatirlat: gecen > t.IDLE_BELL_MS,', T),
    ('s02-kapanis-siniri', RJ, 'kapat: gecen >= t.IDLE_CLOSE_MS }', 'kapat: gecen > t.IDLE_CLOSE_MS }', T),
    ('s03-capa-sonuc-ani', RJ, '  const sonKilitMs = Math.max(...okumalar.map((z) => z.lockT))', '  const sonKilitMs = Math.max(...okumalar.map((z) => z.resT ?? z.lockT))', T),
    ('s04-acik-okumada-isler', RJ, '  if (!okumalar.length || okumalar.some(rejimAcikMi)) return null\n  const sonKilitMs', '  if (!okumalar.length) return null\n  const sonKilitMs', T),
    ('s05-ilk-kilitten-sayar', RJ, '  const sonKilitMs = Math.max(...okumalar.map((z) => z.lockT))', '  const sonKilitMs = Math.min(...okumalar.map((z) => z.lockT))', T),
    # kanca (kayıt)
    ('k01-kapanista-da-zil', KY, '    const zil = kapanis\n      ? null', '    const zil = false\n      ? null', T),
    ('k02-zil-gun-sayisi', KY, 'p2: sayi(GUN_SAY(t.IDLE_CLOSE_MS - t.IDLE_BELL_MS))', 'p2: sayi(GUN_SAY(t.IDLE_CLOSE_MS))', T),
    ('k03-zil-anahtari-uykusuz', KY, "olay: `rejim:hatirlat:${d.sonKilitMs}`", "olay: 'rejim:hatirlat'", T),
    ('k04-karne-satirsiz', KY, "rozet: 'SURESI_DOLDU', sureSatiri:", "rozet: 'SURESI_DOLDU', satir:", T),
    ('k05-karne-rozetsiz', KY, "{ yer: ders.tum.tur, ...tur, rozet: 'SURESI_DOLDU', sureSatiri:", "{ yer: ders.tum.tur, ...tur, sureSatiri:", T),
    # servis
    ('t01-sefer-bitti-sayilir', TS, "sonuc: { suresiDoldu: { olay: k.kapanis.olay } }, seferSonu: 'SURESI_DOLDU' });", "sonuc: { suresiDoldu: { olay: k.kapanis.olay } } });", T),
    ('t02-kilitte-yeniden-bakmaz', TS, '      const k = this.kalip(t.kalip)?.sureTavani?.(this.sureSabitleri(dersId, m), m.durumVerisi, simdi);', '      const k = this.kalip(t.kalip)?.sureTavani?.(this.sureSabitleri(dersId, m), m.durumVerisi, simdi + 30 * 86_400_000);', T),
    ('t03-bayrak-yok-sayilir', TS, '    if (kaliplar.length === 0 || !(await this.sureTavaniAcik(simdi))) return 0;', '    if (kaliplar.length === 0) return 0;', T),
    ('t04-genel-zil-de', TS, "(tur.durum === 'KAPANDI' || tur.durum === 'VOID');", "(tur.durum === 'KAPANDI' || tur.durum === 'VOID' || tur.durum === 'SURESI_DOLDU');", T),
    ('t05-kapanis-zili-yok', TS, '      await this.sureZiliYaz(sonuc.yazim.tur, sonuc.dersId, sonuc.kapanis, simdi);\n', '', T),
    ('t06-ders-sabiti-tamamlanmaz', TS, '    return { ...(this.o.icerik().dersler.get(dersId)?.sabitler ?? {}), ...m.sabitler };', '    return { ...m.sabitler };', T),
    ('t07-taramaya-binmez', TS, '    await this.sureTara(an); // S-P09-4', '    // S-P09-4', T),
    ('a01-gecis-izinsiz', KA, "  ACIK: ['KAPANDI', 'VOID', 'SURESI_DOLDU'],", "  ACIK: ['KAPANDI', 'VOID'],", T),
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
