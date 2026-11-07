#!/usr/bin/env python3
"""X54 (Onay 244) elle mutasyon: kaynak izi TR alanları nöbete girdi mi, mühür tutuyor mu.
Her mutant `kayit.json`a (ya da defterlere) tek tek uygulanır, hedef nöbet/test koşar, dosya geri yazılır.
DB gerekmez (mühür testi saf). Kullanım: python3 tools/nobet/x54_mutasyon.py <Server kökü> [jest-config]
  jest-config verilmezse `npx jest <test>` koşar (globalSetup DB ister); DB'siz koşu için rootDir'li saf ayar ver."""
import json, os, subprocess, sys

KOK = sys.argv[1]
JCFG = sys.argv[2] if len(sys.argv) > 2 else None
KAYIT = 'src/content/sk/kaynak-izi/kayit.json'
DEFTER = 'tools/nobet/kaynak-izi-tr-onay.json'
TABAN = 'tools/nobet/ek391_taban.txt'


def kayit_mut(fn):
    def uygula(t):
        d = json.loads(t)
        fn({k['kod']: k for k in d['kayitlar']}, d)
        return json.dumps(d, indent=1, ensure_ascii=False) + '\n'
    return uygula


def balon(kod, tr):
    return kayit_mut(lambda K, d: K[kod]['balon']['kisa'].__setitem__('tr', tr))


def sonuc(kod, tr):
    return kayit_mut(lambda K, d: K[kod]['kaynak']['canli_olcum']['sonuc_dil'].__setitem__('tr', tr))


def yeni_kayit(K, d):
    k = json.loads(json.dumps(K['AT5HM347']))
    k['kod'] = 'ZZZZZZZZ'
    k['anahtar'] = 'x54-mutant'
    d['kayitlar'].append(k)


def onaysiza(t):
    d = json.loads(t)
    k = 'AT5HM347.balon.kisa'
    d['onaysiz'][k] = d['muhur'].pop(k)['sha']
    return json.dumps(d, indent=1, ensure_ascii=False) + '\n'


EK = ['python3', 'tools/nobet/ek_391_guard.py']
IS = ['python3', 'tools/nobet/sk_tr_islem_sozu_guard.py']
MUHUR = ['tests/sk/kaynak-izi-tr-onay.test.ts']

MUTANTLAR = [
    # (ad, dosya, dönüşüm, koşu)
    ('m01-long-da-geri', KAYIT, balon('EKY78QTP', "Emir yönü: long limit piyasanın altına konur; long'da TP fiyatın üstünde, SL altında; stop, seviyeyi geçen ilk fiyattan dolar."), EK),
    ('m02-spot-ta-geri', KAYIT, balon('FKFSJ7D8', "BTC, ETH, SOL, JUP, ATOM, ALGO, XTZ, QUICK, GTC, DGB ve BNT, Binance spot'ta USDT karşısında işlem görür."), EK),
    ('m03-sonuc-dil-y9', KAYIT, sonuc('FKVERH4C', "üçü de spot'ta işlemde"), EK),
    ('m04-trading-geri', KAYIT, sonuc('FKFSJ7D8', '12/12 TRADING'), IS),
    ('m05-taban-geri', TABAN, lambda t: t + 'src/content/sk/kaynak-izi/kayit.json\tkayitlar[50].balon.kisa.tr\tlong\n', ['npx', 'jest', 'tests/sk/ek-391.test.ts']),
    ('m06-balon-bayt-degisti', KAYIT, balon('AT5HM347', 'ATR(14): son 14 mumun ortalama gerçek aralığı; yaygın oynaklık ölçüsü.'), MUHUR),
    ('m07-muhursuz-yeni-kayit', KAYIT, kayit_mut(yeni_kayit), MUHUR),
    ('m08-balon-onaysiza', DEFTER, onaysiza, MUHUR),
]


def kos(komut):
    if komut and komut[0].startswith('tests/'):
        komut = ['npx', 'jest'] + (['-c', JCFG] if JCFG else []) + ['--forceExit'] + komut
    elif komut[:2] == ['npx', 'jest'] and JCFG:
        komut = ['npx', 'jest', '-c', JCFG, '--forceExit'] + komut[2:]
    r = subprocess.run(komut, cwd=KOK, capture_output=True, text=True)
    return r.returncode, (r.stdout + r.stderr)[-800:]


sonuclar = []
for ad, dosya, donusum, komut in MUTANTLAR:
    yol = os.path.join(KOK, dosya)
    asil = open(yol, encoding='utf-8').read()
    try:
        yeni = donusum(asil)
        if yeni == asil:
            sonuclar.append((ad, 'ÇAPA (değişiklik yok)'))
            continue
        open(yol, 'w', encoding='utf-8').write(yeni)
        rc, _ = kos(komut)
        hk = 'ÖLDÜ' if rc != 0 else 'SAĞ KALDI'
    finally:
        open(yol, 'w', encoding='utf-8').write(asil)
    print(ad, hk, flush=True)
    sonuclar.append((ad, hk))
print('---')
for ad, hk in sonuclar:
    print(f'{ad}\t{hk}')
print('öldü', sum(1 for _, h in sonuclar if h == 'ÖLDÜ'), '/', len(sonuclar))
