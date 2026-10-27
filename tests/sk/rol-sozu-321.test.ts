/**
 * ROL SÖZÜ 2 · Server Blok 321 (KARAR 110 L3; Denetim 316 `DENETIM-ROL-SOZU-2-2026-10-16.md` §A · §B · §C · §F)
 *
 *   S1 nöbet `tools/nobet/sk_tr_islem_sozu_guard.py` T9–T12 (Python re, UTF-8; landing kapsamı dahil):
 *      TR'de "drop" 0 · "tap-chain" 0 · "gerçekleşen/gerçekleşmiş" 0 · gate'li seed betiminde «kapı»
 *   S2 §A (b) seed `ITEM_TR.REFINE_MASTER` «kapı» (yalnız dosya; DB `Item.description` upsert'i Reader) —
 *      künye aynı eşyada aynı söz
 *   S3 §B (b) düşüş: site `/how` 04 «Düşüşler» · landing 122 «düşüş» · ⓘ `overlay.dropmult.nedir` «DÜŞÜŞ KİLİTLİ»
 *   S4 §C (a) sonuçlanmış: i18n `m3:piyasa.board.bos` · ⓘ `manip.board` nedir · nasil[1] · prototip
 *   S5 §F (b) dokunuş zinciri: site `/how` 01 · landing 122 · 129 (landing TR çizimi de)
 *   S6 EN ve kod adı değişmez
 *   S7 yeni TR satırlar onaysız defterlerdeydi (KARAR 81: yazan onaylamaz); onay 41
 *      (`DENETIM-TR-ONAY-41-SERVER-WEB-2026-10-15.md` §A · §B, 10/10 ONAY) → i18n defteri boş, ⓘ defterinde
 *      Blok 335'in 5 alanı da onay 48 (`DENETIM-TR-ONAY-48-SERVER-RN-2026-10-15.md`) ile ONAY → iki defter boş;
 *      Blok 352'nin 10 alanı onay 57 (`DENETIM-TR-ONAY-57-2026-10-16.md` §A.1) 10/10 ONAY → iki defter yine boş
 */
import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { DAL_KAYDI } from '../../src/features/items/kunye/kunye.katalog';
import { renderLanding } from '../../src/features/app/landing.route';
import { SOZ_374_I18N_ONAYSIZ, SOZ_374_INFO_ONAYSIZ } from './soz-374.defter';

const KOK = path.resolve(__dirname, '../..');
const SK = path.join(KOK, 'src/content/sk');
const json = (p: string) => JSON.parse(fs.readFileSync(path.join(SK, p), 'utf8'));
const sayfa = (dizin: string, g: string, k: string) =>
  json(`${dizin}/${g}.icerik${dizin === 'info-tr' ? '.tr' : ''}.json`).sayfalar[k] as Record<string, string | string[]>;
const oku = (p: string) => fs.readFileSync(path.join(KOK, p), 'utf8');
const seed = () => oku('src/seed/content-translation.seed.ts');
const site = () => oku('src/features/app/site.route.ts');
const landing = () => oku('src/features/app/landing.route.ts');

const YENI_INFO = [
  'overlay:overlay.dropmult.nedir',
  'manip:manip.board.nedir',
  'manip:manip.board.nasil[1]',
  'manip:manip.board.prototip',
];

describe('Blok 321 · rol sözü 2 (KARAR 110): kapı · düşüş · sonuçlanmış · dokunuş zinciri', () => {
  test('S1 nöbet temiz: drop 0 · tap-chain 0 · gerçekleşen 0 · gate = kapı', () => {
    const r = spawnSync('python3', [path.join(KOK, 'tools/nobet/sk_tr_islem_sozu_guard.py')], { encoding: 'utf8' });
    expect(r.stdout + r.stderr).toMatch(/ihlal 0/);
    expect(r.stdout).toMatch(/gate 1/);
    expect(r.status).toBe(0);
  });

  test('S2 §A seed REFINE_MASTER «kapı» (künye ile aynı söz)', () => {
    expect(seed()).toContain(
      "'Reforge seviye kapısını açar. O olmadan hedef seviye reforge edilemez. Kendi kapısından muaftır.'",
    );
    expect(DAL_KAYDI.REFINE_MASTER!.sablonTR).toContain('Kendi kapısından muaftır.');
  });

  test('S3 §B düşüş: /how 04 · landing 122 · ⓘ dropmult', () => {
    expect(site()).toContain(
      "\"Kazandığın şey soyut kalmaz. Düşüşler teçhizata dönüşür, teçhizat reforge edilir, reforge edilen teçhizat seninle dōjō'ya geri girer. Kaydın peşinden gelir: bir ad, bir sıralama, ait olduğun bir order. Sonra döngü yeniden başlar — daha sert.\"",
    );
    expect(landing()).toContain(
      "['ANTRENMAN', \"LFA — bir dokunuş zinciri dōjō'su. Kombo, düşüş, sıralama. Odak kazanılır, asla satın alınmaz.\"],",
    );
    expect(sayfa('info-tr', 'overlay', 'overlay.dropmult').nedir).toBe(
      'DÜŞÜŞ KİLİTLİ: bir Ultimate yaktığı komboyu bu zincirin düşüş çarpanı olarak kilitler.',
    );
  });

  test('S4 §C sonuçlanmış: m3 board boş satırı + ⓘ manip.board 3 alan', () => {
    expect(json('i18n/tr/m3.json')['piyasa.board.bos']).toBe('BOŞ · BUGÜN SONUÇLANMIŞ İŞLEM YOK');
    const b = sayfa('info-tr', 'manip', 'manip.board');
    expect(b.nedir).toBe('Bugünün sonuçlanmış kâr ya da zararı sanal dolarla, yalnız gerçek işlemlerden.');
    expect((b.nasil as string[])[1]).toBe('UTC gece yarısı sıfırlanır; günün satırları sonuçlanmış sanal dolara göre sıralanır.');
    expect(b.prototip).toBe(
      'Oyun sunucusu: tablo her hesabın günlük sonuçlanmış kayıtlarının toplamıdır; kimsenin sonuçlanmış kaydı yoksa boştur. Ondan henüz ödül ödenmez (kesim kulvarı boards modülüyle gelir).',
    );
  });

  test('S5 §F dokunuş zinciri: /how 01 · landing 122 · 129 · TR çizim', () => {
    expect(site()).toContain(
      "\"Bir dokunuş zinciri dōjō'su. Ritmi tuttuğun sürece kombon tırmanır, dikkatin dağıldığı an çöker. Burada hiçbir şey satın alınmaz: sıralama sunucudaki çiğ dokunuş sayındır, yani hiçbir eşya ve hiçbir abonelik onu oynatamaz. İnşa ettiğin şey bir alışkanlık: gözünü kaçırmamak.\"",
    );
    expect(landing()).toContain(
      "['/site-assets/tr/lfa.jpg', \"LFA Core, dokunuş zinciri dōjō'su: kombo sayacı, PUAN satırı ve ULTI / TAP / ONE tuşları\"],",
    );
    const tr = renderLanding('tr');
    expect(tr).toMatch(/dokunuş zinciri dōjō/);
    expect(tr).not.toMatch(/tap-chain/i);
    expect(tr).not.toMatch(/\bdrop/i);
    expect(tr.includes('’')).toBe(false);
  });

  test('S6 EN ve kod adı değişmez', () => {
    const s = site();
    expect(s).toContain("'A tap-chain dōjō. Your combo climbs while you hold rhythm");
    expect(s).toContain('Drops become gear, gear gets reforged, reforged gear goes back into the dōjō with you.');
    const l = landing();
    expect(l).toContain("['TRAIN', 'LFA — a tap-chain dōjō. Combos, drops, rank. Focus is earned, never bought.'],");
    expect(l).toContain(
      "['/site-assets/en/lfa.jpg', 'LFA Core, the tap-chain dōjō: the Begin-the-work ring, the score line and the ULTI / TAP / ONE keys'],",
    );
    expect(renderLanding('en')).toMatch(/tap-chain dōjō/);
    expect(sayfa('info', 'overlay', 'overlay.dropmult').nedir).toBe(
      "DROP LOCKED: an Ultimate locks the combo it burns in as this chain's drop multiplier.",
    );
    expect(json('i18n/en/m3.json')['piyasa.board.bos']).toBe('EMPTY · NO REALIZED TRADES TODAY');
    const b = sayfa('info', 'manip', 'manip.board');
    expect(b.nedir).toBe("Today's realized profit or loss in virtual dollars, from real trades only.");
    expect(b.prototip).toMatch(/empty when nobody realized anything/);
    const item = JSON.parse(oku('src/seed/item.seed.json')) as Array<{ itemCode: string; description: string }>;
    expect(item.find((i) => i.itemCode === 'REFINE_MASTER')!.description).toBe(
      'Unlocks the refinement level gate. Without it the target level cannot be reforged. Exempt from the gate itself.',
    );
  });

  test('S7 onay 41: yeni TR satırlar ONAY → defterlerde yok; onay 48 sonrası iki defter boş (KARAR 81)', () => {
    const d = json('info-tr-onay.json') as { onaysiz: { tr: string[] } };
    for (const y of YENI_INFO) expect(d.onaysiz.tr).not.toContain(y);
    // Blok 352 (KARAR 114) LASER adı 4 + eki 6 TR alanı yazdı; onay 57 (`DENETIM-TR-ONAY-57-2026-10-16.md` §A.1,
    // başka göz, KARAR 81 c) 10/10 ONAY → defter boş (mühürler `info-tr-onay-defteri` N10); onay 57 D-4 (KARAR 52 g + 58)
    // `bar.usd.baslik` «Sanal $» yazdı; onay 58 (başka göz) 1/1 ONAY → defter yine boş (boş liste çivili; bayt `sanal-baslik-57` D1 · D4)
    // Blok 361 (KARAR 115 S1) ⓘ `wallet.activity` nedir + nasil[0] TR yazdı; onay 61 2 DÜZELT, onay 62 (`DENETIM-TR-ONAY-62-SERVER-2026-10-16.md`,
    // başka göz) 2/2 ONAY → defter yine boş (onaylı bayt `cuzdan-gecmisi-361` G3)
    expect(d.onaysiz.tr).not.toContain('wallet:wallet.activity.nedir');
    // Blok 366 (KARAR 59 g) ⓘ `overlay.throne` nedir + nasil[0] TR «Keeper» → «koruyucu» yazdı; onay 66 (başka göz) `nedir` ONAY,
    // `nasil[0]` §B-1 DÜZELT (virgül); onay 68 (`DENETIM-TR-ONAY-68-SERVER-2026-10-16.md`, başka göz) §B-1 baytı ONAY → defter yine boş
    // (onaylı bayt `rol-366` P1 + mühür P4; ters kural: satır deftere geri yazılırsa kırmızı)
    expect(d.onaysiz.tr).not.toContain('overlay:overlay.throne.nasil[0]');
    // Blok 372 (KARAR 58 b + 57) ⓘ `wallet.activity` nasil[0] «reforge bedelleri» → «Quantum Reforge vuruşları» yazdı;
    // yazan onaylamaz (KARAR 81 c); onay 72 (`DENETIM-TR-ONAY-72-SERVER-2026-10-16.md` §A #1, başka göz) ONAY → defter yine boş
    // (onaylı bayt + mühür `soz-372` W1 · W3; ters kural: satır deftere geri yazılırsa kırmızı)
    expect(d.onaysiz.tr).not.toContain('wallet:wallet.activity.nasil[0]');
    // Blok 372 (KARAR 116 f) ⓘ `ch.activity.lfa.nasil[4]` «Doktrin relikleri» → «Doktrin hattından relic» yazdı;
    // yazan onaylamaz (KARAR 81 c); onay 73 (`DENETIM-TR-ONAY-73-SERVER-2026-10-22.md` §A #1, başka göz) ONAY → defter yine boş
    // (onaylı bayt `soz-372` R5; ters kural: satır deftere geri yazılırsa kırmızı)
    expect(d.onaysiz.tr).not.toContain('ch:ch.activity.lfa.nasil[4]');
    // Blok 374 (KARAR 118 a · d + onay 73 §D-1) 20 ⓘ alanı yazdı; onay 76 (başka göz) 21/21 ONAY → defterde değil
    // (ters kural `soz-374` L1 + mutasyon M16). Blok 374 devamı (KARAR 118 d kalanı) 6 ⓘ alanı yazdı; onay 77 5 ONAY +
    // 1 DÜZELT; KARAR 59 e 12 ⓘ + 2 i18n yazdı; onay 79 13 ONAY + 2 DÜZELT (bayt == belge) → ortak liste `soz-374.defter.ts` boş
    expect(d.onaysiz.tr).toEqual(SOZ_374_INFO_ONAYSIZ);
    expect(json('index.json').i18n.onaysiz.tr).not.toContain('m3:piyasa.board.bos');
    // Blok 366 (KARAR 59 g) i18n `ajan:sozluk.keeper` TR «sahibinin» → «koruyucunun» yazdı; onay 66 (başka göz) ONAY → defter yine boş
    // (`rol-366` P2 · P4)
    // Blok 374 (KARAR 118 a) i18n `ajan:sozluk.leverage` «ekipmandır» → «teçhizattır» yazdı; onay 76 ONAY → defter yine boş (`soz-374` L2); KARAR 59 e 2 anahtar yazdı, onay 79 → boş (`soz-374` L4)
    expect(json('index.json').i18n.onaysiz.tr).toEqual(SOZ_374_I18N_ONAYSIZ);
  });
});
