#!/usr/bin/env python3
"""X165 · KARAR 153 — SK_1 canlı PnL yayını mutasyonu. X80 deseni: her mutant tek çapayı değiştirir, hedef testler
izole DB'de koşar; ÖLDÜ yalnız «Tests: n failed» ile (derlenmeyen mutant KOŞU HATASI sayılır, öldü sayılmaz).
Hedef: tests/sk/sk-x165-canli-pnl.test.ts + tests/sk/sk-x165-ws.test.ts (saf; tam süit değil → kilit alınmaz).
Kullanım: python3 tools/nobet/x165_mutasyon.py <Server kökü> [ön ek ...]"""
import os, re, subprocess, sys, time

KOK = sys.argv[1]
SEC = sys.argv[2:]
GZ = 'src/features/sk-terminal/terminal.gozcu.ts'
EQ = 'src/features/leverage/activeMission/equity.projected.ts'
WK = 'src/workers/activeMission.worker.ts'
SV = 'src/features/leverage/activeMission/activeMission.service.ts'
WS = 'src/sockets/wssOnline.ts'
TESTLER = ['tests/sk/sk-x165-canli-pnl.test.ts', 'tests/sk/sk-x165-ws.test.ts']
MUTANTLAR = [
    # ── gözcü pcs:update ──
    ('g01-kisit-yok', GZ, 'now - iz.sonPnlYayini < PNL_YAYIN_ARALIGI_MS', 'now - iz.sonPnlYayini < 0'),
    ('g02-degisim-yok', GZ, 'if (pcs === iz.sonPcs || now', 'if (false || now'),
    ('g03-asof-now', GZ, 'const asOf = new Date(metaTs as number).toISOString();', 'const asOf = new Date(now).toISOString();'),
    ('g04-offline-yayin', GZ, 'if (!TerminalGozcusu.canliMi(metaTs, now)) {', 'if (false) {'),
    ('g05-rulesversion-yok', GZ, "const payload: Sk1PnlPayload = { positionId: id, userId: iz.userId, pcs, asOf, rulesVersion: 'SK_1' };",
     'const payload = { positionId: id, userId: iz.userId, pcs, asOf } as Sk1PnlPayload;'),
    ('g06-formul-odunc-yok', GZ, 'net = sk1NetP1xPozisyon(iz.pos, price, now);', 'net = sk1NetP1xPozisyon(iz.pos, price, iz.pos.openedAt);'),
    ('g07-kisit-ilk-yazim-yok', GZ, 'iz.sonPnlYayini = now;\n', '\n'),
    # ── gözcü equity:update ──
    ('e01-equity-kisit-yok', GZ, 'now - (this.sonEquityDenemesi.get(uid) ?? 0) < EQUITY_YAYIN_ARALIGI_MS', 'now - (this.sonEquityDenemesi.get(uid) ?? 0) < 0'),
    ('e02-bagli-sorgusu-yok', GZ, 'if (!this.bagliMi(uid)) return;', ''),
    ('e03-equity-asof-yok', GZ, "        asOf,\n        rulesVersion: 'SK_1',", "        rulesVersion: 'SK_1',"),
    ('e04-teminat-birim', GZ, 'marginP1x: new Decimal(pozisyonP1x(iz.pos.margin))', 'marginP1x: new Decimal(iz.pos.margin)'),
    ('e05-baska-kullanici', GZ, 'if (iz.userId !== uid || iz.sonNet == null', 'if (iz.sonNet == null'),
    # ── ortak publishProjected ──
    ('p01-tekrar-yayin', EQ, '  if (secenek.sonYayin.get(userId) === next) return null;\n', ''),
    ('p02-teminat-yok', EQ, 'balanceP1x.plus(totalMargin).plus(unrealized)', 'balanceP1x.plus(unrealized)'),
    ('p03-asof-dusur', EQ, '    ...(secenek.asOf ? { asOf: secenek.asOf } : {}),\n', ''),
    ('p04-rezerv-bakiye', EQ, 'sum.plus(pb.p1xBalance)', 'sum.plus(pb.p1xReserved)'),
    # ── worker (455 S1 çapası + eski biçim) ──
    ('w01-boot-sk1', WK, "where: { status: 'OPEN', rulesVersion: 'CH_13' }", "where: { status: 'OPEN' }"),
    ('w02-olay-sk1', WK, "if ((position as { rulesVersion?: string }).rulesVersion === 'SK_1') {", 'if (false) {'),
    ('w03-worker-asof', WK, "      source: 'position-worker',\n      sonYayin", "      source: 'position-worker',\n      asOf: new Date().toISOString(),\n      sonYayin"),
    ('w04-worker-teminat', WK, 'marginP1x: new Decimal(pos.baseEnergy),', 'marginP1x: new Decimal(0),'),
    # ── liste pnlAsOf ──
    ('l01-pnlasof-now', SV, 'asOf: new Date(f.at).toISOString() });', 'asOf: new Date(now).toISOString() });'),
    ('l02-pnlasof-yok', SV, '({ ...p, craftedP1x: canli.net, pnlAsOf: canli.asOf } as ActiveMission)', '({ ...p, craftedP1x: canli.net } as ActiveMission)'),
    # ── wssOnline geçiş ──
    ('s01-alan-dusur', WS, "sendToClient(evt.payload.userId, { type: 'pnlUpdate', payload: evt.payload });",
     "sendToClient(evt.payload.userId, { type: 'pnlUpdate', payload: { positionId: evt.payload.positionId, userId: evt.payload.userId, pcs: evt.payload.pcs } });"),
    ('s02-bagli-hep-yok', WS, 'wsBagliSorgusunuKur(uid => clients.get(uid)?.ws.readyState === WebSocket.OPEN);', 'wsBagliSorgusunuKur(() => false);'),
    ('s03-equity-dusur', WS, "sendToClient(evt.payload.userId, { type: 'equityUpdate', payload: evt.payload });",
     "sendToClient(evt.payload.userId, { type: 'equityUpdate', payload: { ...evt.payload, asOf: undefined } });"),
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
