/**
 * PERF KIRILIMI — saf fonksiyon sınaması (M5 S6-d, 2026-10-01)
 *
 * `scripts/perf-kirilim.ts` veritabanına dokunmaz; bu süit de dokunmaz.
 * Örnekler BURADA, bellekte kurulur — yerel DB'ye sahte `perf_sample`
 * yazılmaz (yazılsaydı bir gün "taban" diye okunabilirdi).
 *
 * Eşikler literal yazılır (110 · 5 · 3): testin eşiği kaynaktan okuması,
 * kaynaktaki bir kaymayı testin de kaymasıyla gizlerdi. Kaynakla bağ son
 * blokta, satır satır kurulur (`perf-taban-oku.ts:46-49`).
 */
import fs from 'fs';
import path from 'path';
import {
  argumanlariOku,
  buildAl,
  buildSayilari,
  ekranKirilimi,
  karneMd,
  kirilimSatiri,
  konsolSatiri,
  YARDIM,
  type KirilimOrnegi,
} from '../../scripts/perf-kirilim';

const ESIK = { minFps: 110, hitchOrt: 5, enAzOrnek: 3 };

const o = (ekran: string, minFps: number, hitchOrt: number | null, hitch = 20, faz = 'orta'): KirilimOrnegi => ({
  ekran,
  minFps,
  hitch,
  hitchOrt,
  faz,
});

describe('argumanlariOku', () => {
  it('argümansız: build yok, ekran yok', () => {
    expect(argumanlariOku([])).toEqual({ ok: true, yardim: false, build: null, ekran: false });
  });

  it('--build 2009 --ekran ve --build=2009 biçimleri', () => {
    expect(argumanlariOku(['--build', '2009', '--ekran'])).toEqual({ ok: true, yardim: false, build: '2009', ekran: true });
    expect(argumanlariOku(['--ekran', '--build=2009'])).toEqual({ ok: true, yardim: false, build: '2009', ekran: true });
    expect(argumanlariOku(['--build', '2009'])).toEqual({ ok: true, yardim: false, build: '2009', ekran: false });
  });

  it('--ekran tek başına reddedilir (build\'ler karışmaz)', () => {
    const r = argumanlariOku(['--ekran']);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.hata).toMatch(/--build/);
  });

  it('build numara değilse reddedilir — dosya adı olur, yol kaçışı yok', () => {
    for (const kotu of [['--build'], ['--build', '../x'], ['--build=2009/../../etc'], ['--build', ''], ['--build', '20 09']]) {
      expect(argumanlariOku(kotu).ok).toBe(false);
    }
  });

  it('bilinmeyen argüman reddedilir', () => {
    expect(argumanlariOku(['--prod']).ok).toBe(false);
  });

  it('--help her şeyin önüne geçer', () => {
    expect(argumanlariOku(['--help'])).toMatchObject({ ok: true, yardim: true });
    expect(argumanlariOku(['-h', '--ekran'])).toMatchObject({ ok: true, yardim: true });
  });
});

describe('buildAl · buildSayilari', () => {
  it('meta.build okunur; yoksa "?"', () => {
    expect(buildAl({ build: '2009' })).toBe('2009');
    expect(buildAl({ build: 2009 })).toBe('2009');
    expect(buildAl({})).toBe('?');
    expect(buildAl({ build: '' })).toBe('?');
    expect(buildAl(null)).toBe('?');
    expect(buildAl(['2009'])).toBe('?');
  });

  it('build sayıları çoktan aza', () => {
    expect(buildSayilari([{ build: '2008' }, { build: '2009' }, { build: '2009' }, {}])).toEqual([
      ['2009', 2],
      ['2008', 1],
      ['?', 1],
    ]);
  });
});

describe('kirilimSatiri — hüküm kuralı perf-taban-oku ile aynı', () => {
  it('sınır değerler: min fps 110 ve hitch ORT 5.0 geçer', () => {
    const s = kirilimSatiri('terminal', [o('terminal', 110, 5.0), o('terminal', 118, 1), o('terminal', 120, 0)], ESIK);
    expect(s.hukum).toBe('gecti');
    expect(s.minFps).toBe(110);
    expect(s.hitchOrtEnKotu).toBe(5);
  });

  it('min fps 109 kalır', () => {
    const s = kirilimSatiri('t', [o('t', 109, 1), o('t', 120, 1), o('t', 120, 1)], ESIK);
    expect(s.hukum).toBe('kaldi');
    expect(s.neden).toMatch(/min fps 109 < 110/);
  });

  it('hitch ORT 5.1 kalır; taban en kötü değerdir, ortalama değil', () => {
    const s = kirilimSatiri('t', [o('t', 120, 0), o('t', 120, 0), o('t', 120, 5.1)], ESIK);
    expect(s.hukum).toBe('kaldi');
    expect(s.hitchOrtEnKotu).toBe(5.1);
    expect(s.hitchOrtMedyan).toBe(0);
  });

  it('3\'ten az örnek ÖLÇÜLEMEDİ — sayılar iyi olsa da', () => {
    const s = kirilimSatiri('t', [o('t', 120, 0), o('t', 120, 0)], ESIK);
    expect(s.hukum).toBe('olculemedi');
    expect(s.n).toBe(2);
  });

  it('hiçbir örnekte hitchOrt yoksa ÖLÇÜLEMEDİ — MAX\'a eşik uygulanmaz', () => {
    const s = kirilimSatiri('t', [o('t', 120, null, 2), o('t', 120, null, 2), o('t', 120, null, 2)], ESIK);
    expect(s.hukum).toBe('olculemedi');
    expect(s.ortluN).toBe(0);
    expect(s.hitchOrtEnKotu).toBeNull();
  });

  it('kısmi hitchOrt: hüküm taşıyanlardan, sayı görünür', () => {
    const s = kirilimSatiri('t', [o('t', 120, 1), o('t', 120, null), o('t', 120, null)], ESIK);
    expect(s.hukum).toBe('gecti');
    expect(s.ortluN).toBe(1);
  });

  it('çift sayıda örnekte medyan ortadaki ikisinin ortalaması', () => {
    const s = kirilimSatiri('t', [o('t', 100, 1), o('t', 120, 4), o('t', 110, 2), o('t', 112, 3)], ESIK);
    expect(s.minFpsMedyan).toBe(111);
    expect(s.hitchOrtMedyan).toBe(2.5);
    expect(s.minFps).toBe(100);
  });

  it('açılış örneği DÜŞÜLMEZ, sayılır; ORT > MAX tutarsız sayılır', () => {
    const s = kirilimSatiri('t', [o('t', 90, 1, 20, 'acilis'), o('t', 120, 9, 2), o('t', 120, 1)], ESIK);
    expect(s.minFps).toBe(90);
    expect(s.acilisN).toBe(1);
    expect(s.tutarsizN).toBe(1);
    expect(s.neden).toMatch(/TUTARSIZ 1/);
    expect(s.hitchMaxEnKotu).toBe(20);
  });
});

describe('ekranKirilimi', () => {
  const ornekler = [
    o('forge', 120, 1), o('forge', 119, 2), o('forge', 118, 3),
    o('terminal', 80, 12), o('terminal', 100, 6), o('terminal', 115, 2),
    o('laser', 60, 30),
    o('', 120, 1), o('', 120, 1), o('', 120, 1),
  ];
  const satirlar = ekranKirilimi(ornekler, ESIK);

  it('ekran başına bir satır; boş ekran "?" olur', () => {
    expect(satirlar.map((s) => s.ekran).sort()).toEqual(['?', 'forge', 'laser', 'terminal']);
    expect(satirlar.reduce((t, s) => t + s.n, 0)).toBe(ornekler.length);
  });

  it('sıra en kötüden: kaldı → ölçülemedi → geçti', () => {
    expect(satirlar.map((s) => [s.ekran, s.hukum])).toEqual([
      ['terminal', 'kaldi'],
      ['laser', 'olculemedi'],
      ['forge', 'gecti'],
      ['?', 'gecti'],
    ]);
  });

  it('boş girdi boş tablo', () => {
    expect(ekranKirilimi([], ESIK)).toEqual([]);
  });
});

describe('karneMd', () => {
  const satirlar = ekranKirilimi(
    [o('a|b', 80, 12), o('a|b', 100, 6), o('a|b', 115, 2), o('laser', 60, 30)],
    ESIK,
  );
  const girdi = {
    build: '2009',
    kaynak: { host: 'db.ornek', db: 'chw', yerel: false },
    uretildi: new Date('2026-10-01T10:00:00Z'),
    esik: ESIK,
    sayim: { okunan: 6, debug: 1, sim: 1, gecerli: 4, cihaz: 1 },
    aralik: { ilk: new Date('2026-10-01T09:00:00Z'), son: new Date('2026-10-01T09:05:00Z') },
    genel: kirilimSatiri('(build geneli)', [o('x', 60, 30), o('x', 80, 12), o('x', 100, 6), o('x', 115, 2)], ESIK),
    satirlar,
  };
  const md = karneMd(girdi);

  it('başlık, kaynak, sayım ve eşik basılır', () => {
    expect(md).toContain('# KAPI-1 · build 2009 — ekran kırılımı');
    expect(md).toContain('db.ornek / chw');
    expect(md).not.toContain('YEREL');
    expect(md).toContain('Debug düşülen 1 · simülatör düşülen 1 · geçerli 4 · cihaz 1');
    expect(md).toContain('min fps ≥ 110 · hitch ORT ≤ 5 ms/s · ekran başına ≥ 3 örnek');
  });

  it('her ekran bir tablo satırı; | kaçışlanır; hüküm ve neden görünür', () => {
    expect(md).toContain('| a\\|b | 3 | 80 | 100 | 12.0 | 6.0 | 3/3 | 20.0 | 0 | 🔴 kaldı |');
    expect(md).toContain('| laser | 1 | 60 |');
    expect(md).toContain('⚪ ÖLÇÜLEMEDİ');
    expect(md).toContain('**Özet:** 2 ekran · kaldı 1 · ölçülemedi 1 · geçti 0');
  });

  it('yerel hedef karnede uyarı taşır; satırsız karne ÖLÇÜLEMEDİ der', () => {
    const yerel = karneMd({ ...girdi, kaynak: { host: 'localhost', db: 'x_test', yerel: true }, satirlar: [], aralik: null });
    expect(yerel).toContain('YEREL hedef');
    expect(yerel).toContain('_Geçerli örnek yok — ekran tablosu ÖLÇÜLEMEDİ._');
    expect(yerel).toContain('**aralık:** —');
  });

  it('konsol satırı bayrak ve nedeni taşır', () => {
    expect(konsolSatiri(satirlar[0])).toMatch(/🔴 a\|b .* n=  3 .*min fps 80 < 110/);
  });
});

describe('kaynakla bağ — eşikler ve PROD_OK kapısı AYNEN', () => {
  const kaynak = fs.readFileSync(path.join(__dirname, '../../scripts/perf-taban-oku.ts'), 'utf8').split('\n');

  it('perf-taban-oku.ts:46-49 eşikleri değişmedi', () => {
    expect(kaynak[45]).toBe('const MIN_FPS_ESIK = 110;');
    expect(kaynak[46]).toBe('const HITCH_ESIK = 5.0;');
    expect(kaynak[48]).toBe('const EN_AZ_ORNEK = 3;');
  });

  it('yerel hedefte PROD_OK=1 yoksa okuma reddedilir', () => {
    expect(kaynak.join('\n')).toContain("if (h.yerel && process.env.PROD_OK !== '1') {");
  });

  it('yardım metni bayrakları ve üretim kuralını söyler', () => {
    expect(YARDIM).toMatch(/--build <n>/);
    expect(YARDIM).toMatch(/--ekran/);
    expect(YARDIM).toMatch(/karne\/kapi1\/<n>\.md/);
    expect(YARDIM).toMatch(/PROD_OK=1/);
  });
});
