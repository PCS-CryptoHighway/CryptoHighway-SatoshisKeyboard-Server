/**
 * #411 · iOS kökü tek yerde (`src/core/ios-koku.ts`) ve eski ev dizini kopyası koddan çıktı.
 */
import { spawnSync } from 'child_process';
import path from 'path';
import { iosKokuYolu, iosKokunuBul } from '../../src/core/ios-koku';

const KOK = path.resolve(__dirname, '../..');

describe('#411 iOS kökü', () => {
  it('sıra: CHW_IOS_KOK → CRYPTOHIGHWAY_IOS_KOK → CHW_IOS_DIR → kardeş IOS/ (pre-push ile aynı)', () => {
    const hepsi = { CHW_IOS_KOK: '/a', CRYPTOHIGHWAY_IOS_KOK: '/b', CHW_IOS_DIR: '/c' };
    expect(iosKokuYolu(hepsi, '/x/Server')).toBe('/a');
    expect(iosKokuYolu({ CRYPTOHIGHWAY_IOS_KOK: '/b', CHW_IOS_DIR: '/c' }, '/x/Server')).toBe('/b');
    expect(iosKokuYolu({ CHW_IOS_DIR: '/c' }, '/x/Server')).toBe('/c');
    expect(iosKokuYolu({}, '/x/Server-411')).toBe('/x/IOS');
    expect(iosKokunuBul(hepsi, '/x/Server', () => false)).toBe('/a');
    expect(iosKokunuBul({}, '/x/Server-411', (y) => y === '/x/IOS')).toBe('/x/IOS');
  });

  it('kök yoksa iosKokunuBul açık hata verir; iosKokuYolu atmaz', () => {
    expect(() => iosKokunuBul({}, '/x/Server', () => false)).toThrow(/IOS_KOKU_YOK/);
    expect(() => iosKokuYolu({}, '/x/Server')).not.toThrow();
  });

  it('eski ev dizini iOS kopyasının yolu src · tests · tools/nobet kodunda 0 kez', () => {
    const eski = ['Documents', 'CryptoHighwayIOS'].join('/'); // bu dosya kendini saymasın
    const r = spawnSync('git', ['-C', KOK, 'grep', '-l', '-a', eski, '--', 'src', 'tests', 'tools/nobet', ':!*.txt', ':!*.md', ':!tests/core/ios-koku.test.ts'], {
      encoding: 'utf8',
      timeout: 30_000,
      killSignal: 'SIGKILL',
    });
    expect(r.status === 0 || r.status === 1).toBe(true); // 1 = eşleşme yok
    expect(r.stdout.split('\n').filter(Boolean)).toEqual([]);
  });
});
