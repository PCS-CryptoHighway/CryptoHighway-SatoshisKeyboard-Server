/**
 * Blok 517 A3 · tur ataması — KARAR-NOTU-517 §2 · §4 (T1–T4 + nöbet).
 * Saf modül `tur.atama.ts`; P03 motor bağı `sk-train-kalip-p03.test.ts` (T5–T7 bellek)
 * ve `sk-train-tur.test.ts` (T6/T7 DB). Mutasyon: tools/nobet/oyun_dilimi_517_mutasyon.py.
 */
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import {
  gecerliTurYeri,
  siradakiTurYeri,
  siraninTuru,
  siraninTurYeri,
  turTamamMi,
  turUyeleri,
  turYeriAta,
  turYeriniYaz,
  yerleriCoz,
  type TurYeri,
} from '../../src/features/sk-train/tur.atama';

const Y = (turNo: number, yer: number): TurYeri => ({ turNo, yer });

describe('T1 · sıradaki yer en büyük verilenden türer', () => {
  it('boş → {1,1}; yer < boyu → yer+1; dolu tur → sonraki turun 1. yeri', () => {
    expect(siradakiTurYeri([], 5)).toEqual(Y(1, 1));
    expect(siradakiTurYeri([Y(1, 1), Y(1, 2)], 5)).toEqual(Y(1, 3));
    expect(siradakiTurYeri([Y(1, 5), Y(1, 4)], 5)).toEqual(Y(2, 1));
    expect(siradakiTurYeri([Y(2, 1), Y(1, 5)], 5)).toEqual(Y(2, 2));
  });
  it('VOID olan kayıt yerinde kalır: sonraki kaymaz, boşalan yer yeniden verilmez', () => {
    // 1,2,3 verildi; 2 sonradan VOID — geçerli kayıt 2 tane, ama sıradaki 4
    const kayitlar = [
      { turYeri: Y(1, 1), durum: 'KAPANDI' },
      { turYeri: Y(1, 2), durum: 'VOID' },
      { turYeri: Y(1, 3), durum: 'KAPANDI' },
    ];
    expect(siradakiTurYeri(kayitlar.map((k) => k.turYeri), 5)).toEqual(Y(1, 4));
  });
  it('geçersiz boyu fırlatır; bozuk JSON yer sayılmaz', () => {
    expect(() => siradakiTurYeri([], 0)).toThrow(RangeError);
    expect(gecerliTurYeri({ turNo: 1, yer: 0 })).toBeNull();
    expect(gecerliTurYeri({ turNo: '1', yer: 1 })).toBeNull();
    expect(gecerliTurYeri(null)).toBeNull();
    expect(gecerliTurYeri({ turNo: 2, yer: 3 })).toEqual(Y(2, 3));
  });
});

describe('T2 · yaz-bir-kez', () => {
  it('aynı yer ikinci kez yazılabilir; farklı yer fırlatır', () => {
    const kayit: { secim: string; turYeri?: TurYeri } = { secim: 'GIR' };
    const k = turYeriniYaz(kayit, Y(1, 2));
    expect(k.turYeri).toEqual(Y(1, 2));
    expect(turYeriniYaz(k, Y(1, 2)).turYeri).toEqual(Y(1, 2));
    expect(() => turYeriniYaz(k, Y(1, 3))).toThrow(RangeError);
  });
  it('motor kancası: önceki durum yer taşıyorsa yeni yer verilmez; sayılmayan yer almaz', () => {
    const kanca = { boyu: 5, sayildiMi: (d: { secim: string | null }) => d.secim !== null && d.secim !== 'YOK' };
    const kardes = [{ secim: 'GIR', turYeri: Y(1, 1) }, { secim: 'YOK' }, { secim: 'BEKLE', turYeri: Y(1, 2) }];
    expect(turYeriAta(kanca, { secim: null }, { secim: 'GEC' }, kardes)).toEqual({ secim: 'GEC', turYeri: Y(1, 3) });
    expect(turYeriAta(kanca, { secim: null }, { secim: 'YOK' }, kardes)).toEqual({ secim: 'YOK' });
    const yerli = { secim: 'GIR', turYeri: Y(1, 1) };
    expect(turYeriAta(kanca, yerli, { ...yerli }, kardes)).toEqual(yerli);
  });
  it('yeri yazılmamış SAYILAN eski kayıt sırası gelince sanal yer alır (göç yok)', () => {
    const kayit = [{ s: true, y: null }, { s: false, y: null }, { s: true, y: null }, { s: true, y: Y(1, 3) }];
    expect(yerleriCoz(kayit, (k) => k.y, (k) => k.s, 5)).toEqual([Y(1, 1), null, Y(1, 2), Y(1, 3)]);
  });
});

describe('T3 · tur tamam', () => {
  it('BOYU yer verilmiş ve hepsi terminal; VOID yer terminal sayılır', () => {
    const k = [Y(1, 1), Y(1, 2), Y(1, 3), Y(1, 4)].map((turYeri) => ({ turYeri, terminal: true }));
    expect(turTamamMi(k, 1, 5)).toBe(false);
    const voidYer = { turYeri: Y(1, 5), terminal: true }; // VOID · veri yok
    expect(turTamamMi([...k, voidYer], 1, 5)).toBe(true);
    expect(turTamamMi([...k, { ...voidYer, terminal: false }], 1, 5)).toBe(false);
    expect(turUyeleri([...k, voidYer, { turYeri: Y(2, 1), terminal: false }], 2)).toHaveLength(1);
  });
});

describe('T4 · P04 eşdeğer', () => {
  it('siraninTuru(n, 3) = eski ceil(n/3), n = 1…30', () => {
    for (let n = 1; n <= 30; n++) expect([n, siraninTuru(n, 3)]).toEqual([n, Math.ceil(n / 3)]);
    expect([1, 3, 4, 6, 7].map((n) => siraninTuru(n, 3))).toEqual([1, 1, 2, 2, 3]);
  });
  it('Blok 532 · siraninTurYeri(n, 3) = n−1 kayıttan sonra siradakiTurYeri; geçersiz sıra/boy RangeError', () => {
    const verilen: Array<{ turNo: number; yer: number }> = [];
    for (let n = 1; n <= 30; n++) {
      const y = siraninTurYeri(n, 3);
      expect([n, y]).toEqual([n, siradakiTurYeri(verilen, 3)]);
      verilen.push(y);
    }
    expect([1, 2, 3, 4, 7].map((n) => siraninTurYeri(n, 3))).toEqual([{ turNo: 1, yer: 1 }, { turNo: 1, yer: 2 }, { turNo: 1, yer: 3 }, { turNo: 2, yer: 1 }, { turNo: 3, yer: 1 }]);
    expect(() => siraninTurYeri(0, 3)).toThrow(RangeError);
    expect(() => siraninTurYeri(1.5, 3)).toThrow(RangeError);
    expect(() => siraninTurYeri(1, 0)).toThrow(RangeError);
  });
});

describe('nöbet · kalıplar tur/yer hesabını yalnız tur.atama.ts üzerinden yapar', () => {
  it('kalip/*.ts içinde TUR_BOYU / ROUND / .tur ile bölme ya da geçerli-sayım karşılaştırması yok', () => {
    const dizin = join(__dirname, '../../src/features/sk-train/kalip');
    const ihlal: string[] = [];
    for (const f of readdirSync(dizin).filter((x) => x.endsWith('.ts'))) {
      readFileSync(join(dizin, f), 'utf8')
        .split('\n')
        .forEach((satir, i) => {
          const kod = satir.replace(/\/\/.*$/, '');
          if (/\/\s*[\w.]*(TUR_BOYU|ROUND|\.tur)\b/.test(kod)) ihlal.push(`${f}:${i + 1} bölme`);
          if (/filter\([^)]*VOID[^)]*\)\.length\s*</.test(kod)) ihlal.push(`${f}:${i + 1} geçerli-sayım`);
        });
    }
    expect(ihlal).toEqual([]);
  });
});
