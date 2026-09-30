/**
 * BONJOUR YAYINI KAPISI — yerel sunucu servis türüyle bulunur, üretimde asla
 * yayın yapmaz, makine adı hiçbir yere yazılmaz (2026-09-28, dal `sk-bonjour`).
 *
 *  B1 — KAPALI DOĞAR: bayrak yoksa / 'true' değilse yayın yok, süreç açılmaz.
 *  B2 — ÜRETİMDE ASLA: `NODE_ENV=production` bayrağı ezer; pm2 üretim ayarı
 *       ve dağıtım betikleri bayrağı hiç anmaz.
 *  B3 — Yalnız macOS; loopback HOST'ta yayın yok (telefon ulaşamaz) ve bayrak
 *       açıkken sebep UYARI olarak loglanır.
 *  B4 — Yayın argümanları: nötr ad + tür + 'local' alanı + port; `.local`
 *       makine adı ya da `os.hostname()` hiçbir argümanda yok.
 *  B5 — Yetim yayın yok: nöbetçi betik ebeveyn PID'ini yoklar; `durdur` ve
 *       süreç çıkışı yayını söker.
 *  B6 — `server.ts` yayını `listen` geri çağrısında, gerçek PORT/HOST ile kurar.
 *  B7 — GERÇEK KOŞU (yalnız macOS): nöbetçi kabuk `dns-sd`yi açar, ebeveyn
 *       ölünce yayını söker (sahte `dns-sd` ile; mDNS'e dokunmaz).
 * DB ve Redis istemez.
 */
import { spawn, spawnSync } from 'child_process';
import { chmodSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'fs';
import { hostname, tmpdir } from 'os';
import { join } from 'path';

import {
  bonjourKarari,
  bonjourYayiniBaslat,
  CocukSurec,
  DNS_SD,
  NOBETCI_BETIK,
  SK_BONJOUR_SERVIS_ADI,
  SK_BONJOUR_SERVIS_TURU,
  surecOrtami,
} from '../../src/core/process/bonjour-yayini';

const KOK = join(__dirname, '../..');
const BAYRAK = 'SK_BONJOUR_ENABLED';
const ACIK = { bayrak: 'true', nodeEnv: 'development' };

function sahteAc() {
  const cagrilar: { komut: string; argumanlar: string[] }[] = [];
  const sinyaller: string[] = [];
  const cocuk: CocukSurec = {
    pid: 4242,
    killed: false,
    kill(sinyal) {
      sinyaller.push(String(sinyal));
      this.killed = true;
      return true;
    },
    on: () => undefined,
  };
  return {
    cagrilar,
    sinyaller,
    ac: (komut: string, argumanlar: string[]) => {
      cagrilar.push({ komut, argumanlar });
      return cocuk;
    },
  };
}

function sessizLog() {
  const uyarilar: string[] = [];
  const bilgiler: string[] = [];
  return {
    uyarilar,
    bilgiler,
    log: { warn: (m: string) => uyarilar.push(m), info: (m: string) => bilgiler.push(m) },
  };
}

describe('Bonjour yayını kapısı', () => {
  it('B1 · kapalı doğar: bayrak yoksa ya da "true" değilse yayın yok, süreç açılmaz', () => {
    for (const bayrak of [undefined, 'false', '1', 'TRUE', '']) {
      const env = { bayrak, nodeEnv: 'development' };
      expect(bonjourKarari({ env, host: '0.0.0.0', platform: 'darwin' }).yayinla).toBe(false);
      const s = sahteAc();
      const l = sessizLog();
      expect(
        bonjourYayiniBaslat({
          port: 3000,
          host: '0.0.0.0',
          env,
          platform: 'darwin',
          ac: s.ac,
          log: l.log,
          cikistaDurdur: () => undefined,
        }),
      ).toBeNull();
      expect(s.cagrilar).toHaveLength(0);
    }
  });

  it('B2 · üretimde asla: NODE_ENV=production bayrağı ezer; üretim ayarları bayrağı anmaz', () => {
    const k = bonjourKarari({
      env: { ...ACIK, nodeEnv: 'production' },
      host: '0.0.0.0',
      platform: 'darwin',
    });
    expect(k.yayinla).toBe(false);
    const s = sahteAc();
    expect(
      bonjourYayiniBaslat({
        port: 3000,
        host: '0.0.0.0',
        env: { ...ACIK, nodeEnv: 'production' },
        platform: 'darwin',
        ac: s.ac,
        log: sessizLog().log,
        cikistaDurdur: () => undefined,
      }),
    ).toBeNull();
    expect(s.cagrilar).toHaveLength(0);
    for (const f of ['ecosystem.config.js', 'scripts/deploy.sh', 'scripts/deploy-prod.sh']) {
      const yol = join(KOK, f);
      expect(existsSync(yol)).toBe(true);
      expect(readFileSync(yol, 'utf8')).not.toContain(BAYRAK);
    }
  });

  it('B3 · yalnız macOS; loopback HOST yayın yapmaz ve sebep uyarı olarak loglanır', () => {
    expect(bonjourKarari({ env: ACIK, host: '0.0.0.0', platform: 'linux' }).yayinla).toBe(false);
    for (const host of ['127.0.0.1', '127.9.9.9', 'localhost', 'LOCALHOST', '::1', '[::1]']) {
      expect(bonjourKarari({ env: ACIK, host, platform: 'darwin' }).yayinla).toBe(false);
    }
    const l = sessizLog();
    const s = sahteAc();
    expect(
      bonjourYayiniBaslat({
        port: 3000,
        host: '127.0.0.1',
        env: ACIK,
        platform: 'darwin',
        ac: s.ac,
        log: l.log,
        cikistaDurdur: () => undefined,
      }),
    ).toBeNull();
    expect(s.cagrilar).toHaveLength(0);
    expect(l.uyarilar.join('\n')).toMatch(/loopback/);
    for (const host of ['0.0.0.0', '192.168.1.101', '10.0.0.5']) {
      expect(bonjourKarari({ env: ACIK, host, platform: 'darwin' }).yayinla).toBe(true);
    }
  });

  it('B4 · argümanlar: nötr ad + tür + local + port; makine adı yok', () => {
    expect(SK_BONJOUR_SERVIS_TURU).toMatch(/^_[a-z0-9-]{1,15}\._tcp$/);
    expect(SK_BONJOUR_SERVIS_ADI).toBe('SK Dev Server');
    const s = sahteAc();
    const l = sessizLog();
    const y = bonjourYayiniBaslat({
      port: 3300,
      host: '0.0.0.0',
      env: ACIK,
      platform: 'darwin',
      ebeveynPid: 777,
      ac: s.ac,
      log: l.log,
      cikistaDurdur: () => undefined,
    });
    expect(y).not.toBeNull();
    expect(s.cagrilar).toHaveLength(1);
    const { komut, argumanlar } = s.cagrilar[0];
    expect(komut).toBe('/bin/sh');
    expect(argumanlar.slice(2)).toEqual([
      'sk-bonjour',
      '777',
      SK_BONJOUR_SERVIS_ADI,
      SK_BONJOUR_SERVIS_TURU,
      '3300',
    ]);
    expect(NOBETCI_BETIK).toContain(`${DNS_SD} -R "$2" "$3" local "$4"`);
    const hepsi = argumanlar.join(' ');
    expect(hepsi).not.toMatch(/[a-z0-9-]+\.local\b/i);
    const makine = hostname().replace(/\.local$/i, '');
    if (makine.length >= 3) expect(hepsi.toLowerCase()).not.toContain(makine.toLowerCase());
    expect(l.bilgiler.join('\n')).toContain(SK_BONJOUR_SERVIS_TURU);
    for (const port of [0, -1, 70000, 3.5]) {
      const s2 = sahteAc();
      expect(
        bonjourYayiniBaslat({
          port,
          host: '0.0.0.0',
          env: ACIK,
          platform: 'darwin',
          ac: s2.ac,
          log: sessizLog().log,
          cikistaDurdur: () => undefined,
        }),
      ).toBeNull();
      expect(s2.cagrilar).toHaveLength(0);
    }
  });

  it('B5 · yetim yayın yok: nöbetçi ebeveyni yoklar; durdur ve süreç çıkışı yayını söker', () => {
    expect(NOBETCI_BETIK).toMatch(/while kill -0 "\$1"/);
    expect(NOBETCI_BETIK).toMatch(/trap 'kill \$d/);
    const s = sahteAc();
    let cikis: (() => void) | undefined;
    const y = bonjourYayiniBaslat({
      port: 3000,
      host: '0.0.0.0',
      env: ACIK,
      platform: 'darwin',
      ac: s.ac,
      log: sessizLog().log,
      cikistaDurdur: d => {
        cikis = d;
      },
    });
    expect(cikis).toBeDefined();
    cikis!();
    expect(s.sinyaller).toEqual(['SIGTERM']);
    y!.durdur();
    expect(s.sinyaller).toEqual(['SIGTERM']);
  });

  it('B1b · süreç ortamı yalnız process.env.SK_BONJOUR_ENABLED ve NODE_ENV okur', () => {
    const eski = { b: process.env[BAYRAK], n: process.env.NODE_ENV };
    try {
      delete process.env[BAYRAK];
      expect(surecOrtami().bayrak).toBeUndefined();
      process.env[BAYRAK] = 'true';
      expect(surecOrtami()).toEqual({ bayrak: 'true', nodeEnv: process.env.NODE_ENV });
    } finally {
      if (eski.b === undefined) delete process.env[BAYRAK];
      else process.env[BAYRAK] = eski.b;
    }
  });

  it('B6 · server.ts yayını listen geri çağrısında gerçek PORT ve HOST ile kurar', () => {
    const kaynak = readFileSync(join(KOK, 'src/server.ts'), 'utf8');
    expect(kaynak).toMatch(/from '\.\/core\/process\/bonjour-yayini'/);
    const dinle = kaynak.slice(kaynak.indexOf('server.listen(PORT, HOST'));
    expect(dinle.length).toBeGreaterThan(0);
    const cagri = dinle.indexOf('bonjourYayiniBaslat(');
    expect(cagri).toBeGreaterThan(0);
    expect(dinle.slice(cagri, cagri + 200)).toMatch(/port:\s*PORT[\s\S]*host:\s*HOST/);
    for (const f of ['src/workers/run-worker.ts']) {
      expect(readFileSync(join(KOK, f), 'utf8')).not.toContain('bonjourYayiniBaslat');
    }
  });

  (process.platform === 'darwin' ? it : it.skip)(
    'B7 · gerçek koşu: nöbetçi dns-sd açar, ebeveyn ölünce söker',
    async () => {
      const d = mkdtempSync(join(tmpdir(), 'sk-bonjour-'));
      const iz = join(d, 'iz.txt');
      const sahte = join(d, 'dns-sd');
      writeFileSync(
        sahte,
        `#!/bin/sh\necho "BASLADI $*" >> "${iz}"\ntrap 'echo DURDU >> "${iz}"; exit 0' TERM\nwhile :; do sleep 0.2; done\n`,
      );
      chmodSync(sahte, 0o755);
      const betik = NOBETCI_BETIK.split(DNS_SD)
        .join(sahte)
        .replace(/sleep \d+/, 'sleep 0.2');
      const ebeveyn = spawn('/bin/sleep', ['30']);
      const nobetci = spawn(
        '/bin/sh',
        [
          '-c',
          betik,
          'sk-bonjour',
          String(ebeveyn.pid),
          SK_BONJOUR_SERVIS_ADI,
          SK_BONJOUR_SERVIS_TURU,
          '3300',
        ],
        { stdio: 'ignore' },
      );
      const bekle = (ms: number) => new Promise(r => setTimeout(r, ms));
      try {
        await bekle(600);
        expect(readFileSync(iz, 'utf8')).toContain(
          `BASLADI -R ${SK_BONJOUR_SERVIS_ADI} ${SK_BONJOUR_SERVIS_TURU} local 3300 sk=1`,
        );
        ebeveyn.kill('SIGKILL');
        const bitti = new Promise(r => nobetci.on('exit', r));
        await Promise.race([bitti, bekle(3000)]);
        expect(nobetci.exitCode).not.toBeNull();
        await bekle(300);
        expect(readFileSync(iz, 'utf8')).toContain('DURDU');
        const kalan = spawnSync('/usr/bin/pgrep', ['-f', sahte]).stdout.toString().trim();
        expect(kalan).toBe('');
      } finally {
        // Kod bozulsa da (mutasyon M5) test yetim süreç BIRAKMAZ.
        nobetci.kill('SIGKILL');
        ebeveyn.kill('SIGKILL');
        spawnSync('/usr/bin/pkill', ['-f', sahte]);
      }
    },
  );
});
