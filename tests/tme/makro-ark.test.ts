/**
 * 🥇 MAKRO ARK — oturuşun ŞEKLİ (V5 §6b). Kapı: 2026-08-31.
 *
 * ═══ NE ═══════════════════════════════════════════════════════════════════
 * Tören anı bir **duruş** şeridi bastı ama V5 §769 *"modalı **+ ark şeridi**"*
 * diyordu. Ark, oturuşun içindeki tempo eğrisidir:
 *   1 STABLE · 2 ACCELERATING · 3 İLK DURUŞ · 4 BURST · 5 MONO LOOP
 *
 * ═══ İHLAL EDİLEMEZ ÜÇ KURAL ═════════════════════════════════════════════
 * **① EŞİKLER ORANSAL, MUTLAK DEĞİL.** Bir "hızlanma" herkeste aynı saniye
 *    değildir; oyuncunun KENDİ `sittingGapEwma`sının altına düşmektir. Mutlak
 *    saniye eşiği, hızlı oyuncuyu ödüllendirip yavaş oyuncuyu kalıcı olarak
 *    faz 1'de bırakırdı — *"ölçü KUR DEĞİL"* doktrininin ihlali.
 * **② BİT 2 (İLK DURUŞ) SQL'DEN TÜREMEZ.** §6b.3 bağlayıcı: *"bir boşluk asla
 *    bir duruş değildir."* Onu yazan tek yer `creditStandProof`tur. Tick'in
 *    SQL'i onu üretebilseydi, 5 dakika uzaklaşıp dönmek "duruş" sayılırdı.
 * **③ ARK DEFTERE GİRMEZ.** movement · crest · mindScore · borç · lig · mühür
 *    — hiçbirine dokunmaz (§6b: *"yalnız his"*). Bir HİS ekseni bir PUAN
 *    eksenine sızarsa, oyuncu tempoyu oynamaya başlar.
 *
 * ⚠ KAPSAM SINIRI: bu nöbet KODUN ŞEKLİNİ ve `phaseOf`un DAVRANIŞINI ölçer.
 * SQL'in çalışma-anı sonucunu ölçmez — o, canlı bir oturuş dizisi ister.
 */
import fs from 'fs';
import path from 'path';
import { phaseOf } from '../../src/features/tme/tme.service';

const KOK = path.resolve(__dirname, '..', '..');
const oku = (rel: string) => fs.readFileSync(path.join(KOK, rel), 'utf-8');

/** Yorumları söker — yorumun kodu taklit etmesi bu depoda kayıtlı bir kusur. */
function kodu_ayikla(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '))
    .split('\n')
    .map(l => {
      const i = l.indexOf('//');
      if (i < 0) return l;
      const once = l.slice(0, i);
      return (once.match(/'/g) ?? []).length % 2 === 1 ? l : once;
    })
    .join('\n');
}

const SVC_HAM = oku('src/features/tme/tme.service.ts');
const SVC = kodu_ayikla(SVC_HAM);
const SEMA = oku('prisma/schema.prisma');

describe('MAKRO ARK · phaseOf — faz index’i', () => {
  it('🔴 VAKUM: fonksiyon GERÇEKTEN çağrılabilir ve sayı döndürür', () => {
    expect(typeof phaseOf).toBe('function');
    expect(Number.isInteger(phaseOf(1))).toBe(true);
  });

  /**
   * 🔴 V5-13 — v4'ün `64 − clz(mask)` formu SESSİZ bir çöp değerdi:
   * `Math.clz32` 32 bitliktir, `mask=1` için **33** verirdi. Hiçbir tip
   * hatası, hiçbir kırmızı test — yalnız 5 çentikli yaya 33 yazılırdı.
   */
  it('🔴 BEŞ MASKENİN BEŞİ DE DOĞRU FAZI VERİR (v4 formu 33 verirdi)', () => {
    expect(phaseOf(1)).toBe(1); // STABLE
    expect(phaseOf(2)).toBe(2); // ACCELERATING
    expect(phaseOf(4)).toBe(3); // İLK DURUŞ
    expect(phaseOf(8)).toBe(4); // BURST
    expect(phaseOf(16)).toBe(5); // MONO LOOP
  });

  it('🔴 EN YÜKSEK SET BİT KAZANIR — birleşik maskeler', () => {
    expect(phaseOf(1 | 2)).toBe(2);
    expect(phaseOf(1 | 2 | 4)).toBe(3);
    expect(phaseOf(1 | 2 | 8)).toBe(4); // duruşsuz ark: 1→2→4→5 yürür
    expect(phaseOf(1 | 2 | 4 | 8 | 16)).toBe(5);
  });

  it('🔒 TABAN 1’İN ALTINA DÜŞMEZ — hiçbir yerde 0 glifi (ZeroLaw)', () => {
    // Gerçek yolda mask her zaman `| 1` ile yazılır; yine de sınır çivilenir.
    for (let m = 1; m <= 31; m++) expect(phaseOf(m)).toBeGreaterThanOrEqual(1);
    expect(phaseOf(31)).toBeLessThanOrEqual(5);
  });
});

describe('MAKRO ARK · yapı — üç kural kodda çivili', () => {
  it('🔴 VAKUM: servis ve şema okundu', () => {
    expect(SVC.length).toBeGreaterThan(50_000);
    expect(SEMA.length).toBeGreaterThan(10_000);
  });

  it('🔴 ŞEMA DÖRT ALANI TAŞIR (yoksa migration hiç doğmaz)', () => {
    expect(SEMA).toMatch(/sittingGapEwma\s+Int\s+@default\(0\)/);
    expect(SEMA).toMatch(/sittingLoopRun\s+Int\s+@default\(0\)/);
    expect(SEMA).toMatch(/phaseMask\s+Int\s+@default\(1\)/); // taban STABLE
    expect(SEMA).toMatch(/standPhase\s+Int\s+@default\(1\)/);
  });

  /**
   * ① EŞİKLER ORANSAL. Katsayılar tamsayı aritmetiğiyle yazılı: `× 0,6` yerine
   * `gap*5 <= ewma*3`, `× 0,35` yerine `gap*20 <= ewma*7`. Float yuvarlama bir
   * eşiği sessizce kaydırmasın ([[feedback_olcek_sessiz_yuvarlar]]).
   */
  it('🔒 ORANSAL EŞİK — karşılaştırmanın İKİ yanında da `sittingGapEwma` var', () => {
    const acc = SVC.match(/const ACC = Prisma\.sql`([\s\S]*?)`;/);
    expect(acc).not.toBeNull();
    expect(acc![1]).toContain('"sittingGapEwma"');
    expect(acc![1]).toMatch(/\* 5 <= "sittingGapEwma" \* 3/);

    const burst = SVC.match(/const BURST = Prisma\.sql`([\s\S]*?)`;/);
    expect(burst).not.toBeNull();
    expect(burst![1]).toContain('"sittingGapEwma"');
    expect(burst![1]).toMatch(/\* 20 <= "sittingGapEwma" \* 7/);
  });

  /**
   * ② BİT 2 SQL'DEN TÜREMEZ. Bu, kapının en değerli iddiası: tick'in yazdığı
   * `phaseMask` ifadesinde **4 sabiti hiç geçmemeli**. Geçtiği an bir boşluk
   * duruş sayılır ve *"çabasız bir bekleyiş yok"* çöker.
   */
  it('🔴 BİR BOŞLUK DURUŞ DEĞİLDİR — tick `| 4` YAZAMAZ (§6b.3)', () => {
    const yazim = SVC.match(/"phaseMask"\s+= \(CASE WHEN[\s\S]*?\| 1,/);
    expect(yazim).not.toBeNull(); // vakum: ifade gerçekten bulundu
    expect(yazim![0]).toContain('THEN 2'); // ACC
    expect(yazim![0]).toContain('THEN 8'); // BURST
    expect(yazim![0]).toContain('THEN 16'); // MONO
    expect(yazim![0]).not.toContain('THEN 4'); // 🔴 İLK DURUŞ SQL'den TÜREMEZ
  });

  it('🔴 VE BİT 2’Yİ YAZAN TEK YER `creditStandProof` (kanıtın kendisi)', () => {
    const kredi = SVC.slice(SVC.indexOf('export async function creditStandProof'));
    expect(kredi.length).toBeGreaterThan(500); // vakum: fonksiyon bulundu
    expect(kredi).toMatch(/"phaseMask"\s+= "phaseMask" \| 4/);
    // Duruş yaşandıysa günün tepesi en az 3'tür ve bir daha kaybolmaz.
    expect(kredi).toMatch(/"standPhase"\s+= GREATEST\("standPhase", 3\)/);
  });

  /**
   * ③ ARK DEFTERE GİRMEZ. `computeMind` puanın tek kaynağıdır; ark alanlarının
   * hiçbiri oraya sızmamalı.
   */
  it('🔴 HİS PUANA SIZMAZ — `computeMind` ark alanlarını GÖRMEZ', () => {
    const bas = SVC.indexOf('function computeMind');
    expect(bas).toBeGreaterThan(-1); // vakum
    const govde = SVC.slice(bas, SVC.indexOf('\n}', bas));
    for (const alan of ['phaseMask', 'standPhase', 'sittingGapEwma', 'sittingLoopRun']) {
      expect(govde).not.toContain(alan);
    }
  });

  it('🔒 `standPhase` YALNIZ GREATEST ile yazılır — bir gün içinde DÜŞMEZ', () => {
    const yazimlar = [...SVC.matchAll(/"standPhase"\s+=\s+([^,\n]+)/g)].map(m => m[1]);
    expect(yazimlar.length).toBeGreaterThanOrEqual(2); // tick + creditStandProof
    for (const y of yazimlar) expect(y).toContain('GREATEST');
  });

  it('🔴 YAY `standLifetime == 0` iken 4 ÇENTİK — kazanılmamış basamak YOK', () => {
    expect(SVC).toMatch(/notchCount:\s*s\.standLifetime >= 1 \? 5 : 4/);
    // Karanlık dal da bir şekil taşır; boş yay çizilmez.
    expect(SVC).toMatch(/arc: \{ phase: 1, notchCount: 4 \}/);
  });

  it('🔒 MIGRATION ADDITIVE — hiçbir DROP taşımaz', () => {
    const dizin = path.join(KOK, 'prisma/migrations');
    const ark = fs
      .readdirSync(dizin)
      .filter(d => d.endsWith('_tme_makro_ark'));
    expect(ark.length).toBe(1); // vakum: migration gerçekten üretildi
    const sql = fs.readFileSync(path.join(dizin, ark[0], 'migration.sql'), 'utf-8');
    expect(sql).not.toMatch(/DROP\s+(INDEX|TABLE|COLUMN)/i);
    expect((sql.match(/ADD COLUMN/g) ?? []).length).toBe(4);
    // Dördü de DEFAULT taşır: mevcut satırlar NOT NULL'a takılmaz.
    expect((sql.match(/DEFAULT/g) ?? []).length).toBe(4);
  });
});
