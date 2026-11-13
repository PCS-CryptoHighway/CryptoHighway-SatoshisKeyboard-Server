#!/usr/bin/env python3
"""X165-S2 (+ S2b tür seti onarımı) · KARAR 153 K2 + Ek — equityUpdate kapıda tek toplam mutasyonu. X80 deseni: her mutant tek çapayı
değiştirir, hedef testler izole DB'de koşar; ÖLDÜ yalnız «Tests: n failed» ile (derlenmeyen mutant KOŞU HATASI).
Hedef: tests/sk/sk-x165-s2-tek-toplam.test.ts + tests/sk/sk-x165-ws.test.ts (saf; tam süit değil → kilit alınmaz).
Kullanım: python3 tools/nobet/x165s2_mutasyon.py <Server kökü> [ön ek ...]"""
import os, re, subprocess, sys, time

KOK = sys.argv[1]
SEC = sys.argv[2:]
EB = 'src/sockets/equityBirlestir.ts'
WS = 'src/sockets/wssOnline.ts'
TESTLER = ['tests/sk/sk-x165-s2-tek-toplam.test.ts', 'tests/sk/sk-x165-ws.test.ts']
MUTANTLAR = [
    # ── birleşik toplam kuralı ──
    ('b01-kismi-yolla', EB, '    if (!ch || !sk || !d.son) return;\n', "    if (!d.son) return;\n    if (!ch || !sk) { this.gonder(uid, k); return; }\n"),
    ('b02-teminat-tek', EB, 'new Decimal(ch.baseEnergy).plus(sk.baseEnergy)', 'new Decimal(sk.baseEnergy)'),
    ('b03-pnl-tek', EB, 'new Decimal(ch.pendingCraftP1x).plus(sk.pendingCraftP1x)', 'new Decimal(ch.pendingCraftP1x)'),
    ('b04-projected-teminatsiz', EB, 'bakiye.plus(teminat).plus(pnl)', 'bakiye.plus(pnl)'),
    ('b05-bakiye-ilk-kare', EB, '    d.son = k;\n', '    d.son = d.son ?? k;\n'),
    ('b06-asof-hep', EB, "anlar.every((a): a is string => typeof a === 'string')", "anlar.every((a): a is string => typeof a === 'string' || true)"),
    ('b07-asof-en-yeni', EB, 'Date.parse(a) <= Date.parse(b) ? a : b', 'Date.parse(a) >= Date.parse(b) ? a : b'),
    ('b08-rulesversion-tasi', EB, "      ...(asOf ? { asOf } : {}),\n    };", "      ...(asOf ? { asOf } : {}),\n      rulesVersion: 'SK_1',\n    };"),
    ('b09-tekrar-yolla', EB, '    if (imza === d.sonBirlesik) return;\n', ''),
    # ── tek tür / tür süzgeci ──
    ('t01-tek-tur-hep-gec', EB, 'if (turler.size === 0 || turler.has(tur)) {', 'if (true) {'),
    ('t02-tek-tur-hic', EB, 'if (turler.size === 0 || turler.has(tur)) {', 'if (turler.has(tur) && false) {'),
    ('t03-parca-dusmez', EB, '            if (!turler.has(t)) delete d.parca[t];\n', ''),
    ('t04-kirli-tekrar-yok', EB, '      } while (d.kirli);', '      } while (false);'),
    ('t05-tur-sk-ayrimi', EB, "k.rulesVersion === 'SK_1' ? 'SK_1' : 'CH_13'", "'CH_13'"),
    ('t06-sorgu-hep', EB, '    if (d.turler === null) {\n      await this.tazele(uid);', '    if (d.turler === null || this.simdi() >= 0) {\n      await this.tazele(uid);'),
    # ── X165-S2b: tür seti kendini onarır ──
    ('r01-onarim-yok', EB, "      (!d.turler.has(tur) || d.turler.size === 2) &&", "      false &&"),
    ('r02-karma-onarim-yok', EB, "(!d.turler.has(tur) || d.turler.size === 2) &&", "(!d.turler.has(tur)) &&"),
    ('r03-set-disi-onarim-yok', EB, "(!d.turler.has(tur) || d.turler.size === 2) &&", "(d.turler.size === 2) &&"),
    ('r04-sel-siniri-yok', EB, "this.simdi() - d.sonSorgu >= TUR_TAZELEME_MS", "this.simdi() - d.sonSorgu >= 0"),
    ('r05-sorgu-ani-yazilmaz', EB, "        d.sonSorgu = this.simdi();\n", ""),
    ('r06-hatada-sessiz-gecis', EB, "          this.hata(uid, e);\n", "          this.hata(uid, e);\n          d.turler = d.turler ?? new Set();\n"),
    ('r07-aralik-uzun', EB, "export const TUR_TAZELEME_MS = 5_000;", "export const TUR_TAZELEME_MS = 60_000;"),
    # ── wssOnline bağlantıları ──
    ('w01-degisim-dinlenmez', WS, '        void equityBirlestirici.pozisyonDegisti(evt.payload.userId);\n', ''),
    ('w02-kopunca-unutmaz', WS, '        clients.delete(userId);\n        equityBirlestirici.unut(userId);\n', '        clients.delete(userId);\n'),
    ('w03-gecis-aynen', WS, '        void equityBirlestirici.kare(evt.payload);', "        sendToClient(evt.payload.userId, { type: 'equityUpdate', payload: evt.payload });"),
    ('w04-tur-sorgusu-hepsi', WS, "return new Set(satirlar.map(r => (r.rulesVersion === 'SK_1' ? 'SK_1' : 'CH_13')));", "return new Set(satirlar.map(() => 'CH_13' as EquityTuru));"),
]


def kos():
    r = subprocess.run(['bash', 'scripts/test-izole.sh'] + TESTLER, cwd=KOK, capture_output=True, text=True, env=dict(os.environ))
    cikti = r.stdout + r.stderr
    if r.returncode != 0 and not re.search(r'^Tests:\s+\d+ failed', cikti, re.M):
        return None, cikti[-1500:]
    return r.returncode, cikti[-1500:]


sonuc = []
for ad, dosya, capa, mutant in MUTANTLAR:
    if SEC and not any(ad.startswith(x) for x in SEC):
        continue
    yol = os.path.join(KOK, dosya)
    asil = open(yol, encoding='utf-8').read()
    if asil.count(capa) != 1:
        sonuc.append((ad, f'ÇAPA {asil.count(capa)}'))
        print(ad, 'ÇAPA', asil.count(capa), flush=True)
        continue
    bas = time.time()
    try:
        open(yol, 'w', encoding='utf-8').write(asil.replace(capa, mutant))
        rc, cikti = kos()
        hk = 'KOŞU HATASI' if rc is None else ('ÖLDÜ' if rc != 0 else 'SAĞ KALDI')
        print(ad, hk, f'{time.time() - bas:.0f}s', flush=True)
        if rc is None:
            print(cikti, flush=True)
        sonuc.append((ad, hk))
    finally:
        open(yol, 'w', encoding='utf-8').write(asil)
print('---')
for ad, hk in sonuc:
    print(f'{ad}\t{hk}')
print('öldü', sum(1 for _, h in sonuc if h == 'ÖLDÜ'), '/', len(sonuc))
