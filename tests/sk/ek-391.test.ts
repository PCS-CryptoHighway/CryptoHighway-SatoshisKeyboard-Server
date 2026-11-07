/**
 * EK 391 NÖBETİ — İngilizce söze TR ek (DERSLER KARAR 121 dalga 1 · 59 c · 60 b · 57 f · 91; Blok 391)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Nöbetin kendisi `tools/nobet/ek_391_guard.py` (iOS · RN · web'de aynı dosya; depo kendini tanır). Bu test onu koşar
 * ve Server'a özgü üç çapayı jest'te de çiviler:
 *  Y1 token/coin + TR ek 0 (kesmeli ya da yapışık) · Y2 kıvrık ’ 0 · Y3 cins isim + kesme + ek yalnız donuk tabanda
 *  (`tools/nobet/ek391_taban.txt`, 79 satır), özel ad listesi adıyla · Y4 64 çapa · Y5 onaysız defter 64 satır (onay 87).
 *  K1 ⓘ manip «Bir tokenın fiyatı» → «Token fiyatı …» · K2 kaynak izi «Satoshi’s» → «Satoshi's» (91) ·
 *  K3 Train P07 dersi ⓘ ile aynı söz («coin karşılığına çevrilir»).
 * Saf test: veritabanı, Redis ve ağ yok.
 */
import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const KOK = path.resolve(__dirname, '../..');
const SK = path.join(KOK, 'src/content/sk');
const json = (p: string) => JSON.parse(fs.readFileSync(path.join(SK, p), 'utf8'));

describe('Blok 391 · KARAR 121 dalga 1 (İngilizce söze TR ek)', () => {
  test('nöbet ek_391_guard yeşil', () => {
    const r = spawnSync('python3', ['-I', path.join(KOK, 'tools/nobet/ek_391_guard.py')], { encoding: 'utf8' });
    expect(r.stdout + r.stderr).toMatch(/✅ ek_391/);
    expect(r.status).toBe(0);
  });

  test('K1 ⓘ manip token satırı eksiz', () => {
    const s = json('info-tr/manip.icerik.tr.json').sayfalar['manip.copies'];
    expect((s.nasil as string[])[2]).toBe(
      "Token fiyatı bonding curve'ünden ve gerçek oyuncuların limit emirlerinden gelir, başka hiçbir şeyden değil.",
    );
  });

  test('K2 kaynak izi TR değerlerinde kıvrık ’ 0 (EN alanları bu dalganın dışında)', () => {
    const tr: string[] = [];
    const gez = (o: unknown, k = ''): void => {
      if (typeof o === 'string') {
        if (/(^|\.)tr$/.test(k)) tr.push(o);
      } else if (Array.isArray(o)) o.forEach((v, i) => gez(v, `${k}[${i}]`));
      else if (o && typeof o === 'object') Object.entries(o).forEach(([kk, v]) => gez(v, k ? `${k}.${kk}` : kk));
    };
    gez(json('kaynak-izi/kayit.json'));
    expect(tr.length).toBeGreaterThan(300);
    expect(tr.filter((s) => s.includes('’'))).toEqual([]);
    expect(tr).toContain("Oyunun kendi kuralı · Satoshi's Keyboard Train sunucusu");
  });

  // Blok 426 · KARAR 123 S2 (dalga 2, A reforge + B strike / royale): aile tabandan çıktı; strike → vuruş,
  // reforge işlemi (eksiz tamlama), royale → Royale maçı (özel ad + TR baş). Onay 94-S: 21 ONAY + 2 DÜZELT, satırlar onaylı defterde.
  test('K4 S2 ailesi (reforge · strike · royale) tabanda 0 satır; ⓘ strike sayfası vuruş der', () => {
    const taban = fs.readFileSync(path.join(KOK, 'tools/nobet/ek391_taban.txt'), 'utf8').split('\n');
    expect(taban.filter((l) => /\t(reforge|strike|royale)$/.test(l))).toEqual([]);
    const s = json('info-tr/strike.icerik.tr.json').sayfalar['strike.offer'];
    expect((s.nasil as string[])[3]).toBe(
      'İlk vuruşun kazanırsan +50 gold, kazanmazsan +25 gold öder, düz dahil; sonraki vuruşlar ödemez. Hiçbir şey yanmaz, gerçek para hareket etmez.',
    );
    const arena = json('info-tr/arena.icerik.tr.json').sayfalar['arena.board'];
    expect(arena.nedir).toBe('Düello ve Royale maçlarından bugünün arena puanı.');
  });

  // Blok 438-S · KARAR 123 S2 devamı (onay 94-S §D-2): ek almamış küçük harf «strike» → vuruş (123 a), «royale» →
  // Royale / Royale maçı (121 c). Nöbet Y7 bütün TR değerlerini ve `*.tr.ts`i tarar; burada iki uç çivilenir.
  test('K5 eksiz strike / royale: ⓘ trial vuruş der, Royale başlığı büyük harf', () => {
    const t = json('info-tr/strike.icerik.tr.json').sayfalar['strike.trial'];
    expect((t.nasil as string[])[2]).toBe('Yalnız bu vuruş için ödünç: senin değil; satılamaz, reforge edilemez.');
    const r = json('info-tr/arena.icerik.tr.json').sayfalar['arena.royale'];
    expect(r.baslik).toBe('Battle Royale');
    expect(json('i18n/tr/boards.json')['katil.arena']).toBe('Burada görünmek için bir düello ya da Royale maçı bitir.');
  });

  // X32-y9 (Onay 237 bulgusu): Y9 cins isme yapışık TR eki görür («stopsuz», «stopun»); TR sözü (bonus), başka söz olan
  // eşleşme (ticker) ve kesmeli biçim (Y3'ün işi) dışarıda. Deneme bayrağı nöbetin kendi kalıbını koşar.
  test('K6 Y9 yapışık ek: doğru ve yanlış örnekler + Onay 238 mührü', () => {
    const dene = (s: string) =>
      JSON.parse(spawnSync('python3', ['-I', path.join(KOK, 'tools/nobet/ek_391_guard.py'), '--y9-dene', s], { encoding: 'utf8' }).stdout);
    expect(dene('GİRİŞTEN SONRA seçildiyse tur stopsuz açılır.')).toEqual(['stopsuz']);
    expect(dene('Tek seçimin: bir stopun bakiyenden ne kadar götüreceği.')).toEqual(['stopun']);
    expect(dene('Stoplar ve longlar')).toEqual(['Stoplar', 'longlar']);
    expect(dene('tur stop olmadan açılır')).toEqual([]);
    expect(dene('Setin bonusu')).toEqual([]);
    expect(dene('Ticker: 2–8 harf')).toEqual([]);
    expect(dene("Stop'u daraltırsan")).toEqual([]);
    expect(json('info-tr/train.icerik.tr.json').sayfalar['train.ders.p02'].nedir).toBe(
      'Kural sabit ve yazılı. Yönü ve zamanı sen seçmezsin. Tek seçimin: stop tetiklenirse bakiyenden ne kadar gideceği.',
    );
    // Onay 238 mührü (`DENETIM-TR-ONAY-238.md`, başka göz: 1/1 ONAY): bayt yukarıda, sha256[:12] = `info-tr-onay.json` mührü; defterlerde değil.
    expect(json('info-tr-onay.json').muhur.tr['train:train.ders.p02.nedir']).toBe('de66133b229b');
    expect(json('info-tr-onay.json').onaysiz.tr).not.toContain('train:train.ders.p02.nedir');
    const satir = 'src/content/sk/info-tr/train.icerik.tr.json\tsayfalar.train.ders.p02.nedir';
    expect(fs.readFileSync(path.join(KOK, 'tools/nobet/ek391_onayli.txt'), 'utf8').split('\n')).toContain(satir);
    expect(fs.readFileSync(path.join(KOK, 'tools/nobet/ek391_onaysiz_tr.txt'), 'utf8').split('\n')).not.toContain(satir);
  });

  // X54 · Onay 244 (`DENETIM-TR-ONAY-244.md`): kaynak izi balonlarındaki 7 kesmeli cins isim satırı (long'da · tick'ten ·
  // tick'ler · spot'ta · spot'un · slot'a · perpetual'da) dalga 2 tabanında donmuştu, nöbet onları görmüyordu. Satırlar
  // TR'ye çekildi; tabanda `kayit.json` satırı kalmaz (yeni satır Y3 ile kırmızı). Arena balonu çapa zincirine onay244 halkası, sonra k57e («yatırılan») ve onay246 (KARAR 59 m: ELO) halkaları.
  test('K7 kaynak izi balonları dalga 2 tabanında değil; Arena balonu Onay 246 baytında', () => {
    const taban = fs.readFileSync(path.join(KOK, 'tools/nobet/ek391_taban.txt'), 'utf8').split('\n');
    expect(taban.filter((l) => l.startsWith('src/content/sk/kaynak-izi/'))).toEqual([]);
    const k = json('kaynak-izi/kayit.json').kayitlar as Array<{ kod: string; balon: { kisa: { tr: string } } }>;
    const tr = (kod: string) => k.find((x) => x.kod === kod)!.balon.kisa.tr;
    expect(tr('EKY78QTP')).toBe('Emir yönü: long limit piyasanın altına konur; long pozisyonda TP fiyatın üstünde, SL altında; stop, seviyeyi geçen ilk fiyattan dolar.');
    expect(tr('BKMFT8FD')).toBe('Arena: aynı yatırılan sanal $1.000, 60/180/300 sn düello, ELO 1.200 ve K = 32, her 10 dk\'da 20 oyunculu Royale maçı.');
    const capa = JSON.parse(fs.readFileSync(path.join(KOK, 'tools/nobet/ek391_capa.json'), 'utf8')) as Array<{ anahtar: string; yeni: string; kaynak: string }>;
    const son = capa.filter((c) => c.anahtar === 'kayitlar[15].balon.kisa.tr').pop()!;
    expect([son.kaynak, son.yeni]).toEqual(['onay246', tr('BKMFT8FD')]);
  });

  test('K3 Train P07 dersi ⓘ ile aynı söz', () => {
    expect(fs.readFileSync(path.join(SK, 'train/dersler/p07.json'), 'utf8')).toContain(
      'Tutarın orta fiyattan coin karşılığına çevrilir.',
    );
  });
});
