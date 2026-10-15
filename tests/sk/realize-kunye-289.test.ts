/**
 * REALIZE = KAPAT · KÜNYE TR · Server Blok 289 (orkestra 571a6c0f 14:5x; 241 eki 3 "hükme girmeyen bulgu")
 *
 *   Z1 nöbet `tools/nobet/sk_tr_islem_sozu_guard.py` T4–T6 (Python re, UTF-8): TR oyuncu metninde
 *      realize/gerçekleştir 0 (KARAR 104 c) · künye TR'de "döv" 0 (KARAR 57 f) · kıvrık ’ 0 (KARAR 91)
 *   Z2 ⓘ TR 7 alan bayt bayt: düğme adı iOS onaylı «Tüm Pozisyonları Kapat» (`terminal.realizeAll`
 *      · `wallet.realizeAll`); pop başlığı "kapanış" (aynı katalogda "Her kapanışta aynı onay")
 *   Z3 EN ve kod adı değişmez (yalnız TR)
 *   Z4 onay 32 (`DENETIM-TR-ONAY-32-SERVER-2026-10-15.md`): 6 alan ONAY → defterden çıktı, mühür = Z2 baytı;
 *      `manip.board.prototip` DÜZELT uygulandı («kimsenin gerçekleşen kaydı yoksa»); onay 37 o baytı ONAY'ladı → 7'si de defterde yok
 *   Z5 künye TR bayt bayt (REFINE_MASTER reforge · düz ') · künye EN değişmez
 *   Z6 eki (orkestra 571a6c0f): seed `ITEM_TR.REFINE_MASTER` «Reforge … reforge edilemez» (KARAR 57 f · 105 d; DB upsert
 *      Reader) · site `/how` TR adım 04 «teçhizat reforge edilir» (57 f) · site TR'de kıvrık ’ 0 (KARAR 91) · EN değişmez
 *   Z7 eki 2: site TR giriş «Çoğu işlem oyunu» (KARAR 103 a/d) · «hiçbir eşya» · /founders «üç Master eşya» (KARAR 94;
 *      Master yazımı iOS «Master eşyalar», KARAR 105 e) · EN değişmez
 *   Z8 onay 32 eki (orkestra KARARI, KARAR 94): seed ITM_007 · ITM_009 "item" → "eşya" (DB upsert Reader) · EN değişmez
 *   Blok 321 (KARAR 110 L3) bu dosyanın üç baytını yeniledi: `manip.board.prototip` «sonuçlanmış» (110 c; alan
 *   onaysız deftere döndü, Z4) · seed REFINE_MASTER «kapı» (110 a) · site `/how` 04 «Düşüşler» (110 b) · 01
 *   «dokunuş zinciri» (110 f). Yeni baytların asıl nöbeti `tests/sk/rol-sozu-321.test.ts`.
 */
import { spawnSync } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { DAL_KAYDI } from '../../src/features/items/kunye/kunye.katalog';

const KOK = path.resolve(__dirname, '../..');
const SK = path.join(KOK, 'src/content/sk');
const json = (p: string) => JSON.parse(fs.readFileSync(path.join(SK, p), 'utf8'));
const sayfa = (dizin: string, g: string, k: string) =>
  json(`${dizin}/${g}.icerik${dizin === 'info-tr' ? '.tr' : ''}.json`).sayfalar[k] as Record<string, string | string[]>;
const seed = () => fs.readFileSync(path.join(KOK, 'src/seed/content-translation.seed.ts'), 'utf8');
const site = () => fs.readFileSync(path.join(KOK, 'src/features/app/site.route.ts'), 'utf8');
const nasil = (dizin: string, g: string, k: string, i: number) => (sayfa(dizin, g, k).nasil as string[])[i];

const YEDI = [
  'ch:ch.pro.actions.nasil[2]',
  'ch:ch.pro.actions.nasil[3]',
  'ch:ch.activity.streak.nasil[0]',
  'overlay:overlay.realize.baslik',
  'overlay:overlay.realize.nedir',
  'overlay:overlay.realize.nasil[0]',
  'manip:manip.board.prototip',
];

describe('Blok 289 · realize = kapat (KARAR 104 c) + künye TR (KARAR 57 f · 91)', () => {
  test('Z1 nöbet temiz: realize/gerçekleştir 0 · künye döv 0 · künye kıvrık kesme 0', () => {
    const r = spawnSync('python3', [path.join(KOK, 'tools/nobet/sk_tr_islem_sozu_guard.py')], { encoding: 'utf8' });
    expect(r.stdout + r.stderr).toMatch(/ihlal 0/);
    expect(r.status).toBe(0);
  });

  test('Z2 ⓘ TR 7 alan bayt bayt', () => {
    expect(nasil('info-tr', 'ch', 'ch.pro.actions', 2)).toBe(
      "Action · Tüm Pozisyonları Kapat düğmesi açık pozisyonların hepsini birden kapatır ve PnL'i yazar; kayıp pozisyonun teminatından fazlasını asla almaz.",
    );
    expect(nasil('info-tr', 'ch', 'ch.pro.actions', 3)).toBe(
      'Canlı fiyatı olmayan pozisyon açık kalır: Tüm Pozisyonları Kapat düğmesi onu yedek bir fiyatla kapatmak yerine atlar.',
    );
    expect(nasil('info-tr', 'ch', 'ch.activity.streak', 0)).toBe(
      "CryptoHighway'de gün biten bir LFA zinciri, elle kapattığın bir pozisyon ya da Günlük Operasyon ödülüyle sayılır. Tüm Pozisyonları Kapat düğmesiyle kapanış, kâr al, zarar durdur ve likidasyon sayılmaz.",
    );
    const pop = sayfa('info-tr', 'overlay', 'overlay.realize');
    expect(pop.baslik).toBe('Kapanış onayı');
    expect(pop.nedir).toBe('Bir pozisyon kapanınca ya da ödül düşünce oynayan kısa onay.');
    expect((pop.nasil as string[])[0]).toBe(
      'Her kapanışta aynı onay: pozisyon listesinden, Tüm Pozisyonları Kapat düğmesinden, cüzdandan ya da canlı güncellemeden.',
    );
    expect(sayfa('info-tr', 'manip', 'manip.board').prototip).toBe(
      // Blok 321 (KARAR 110 c): «gerçekleşen» → «sonuçlanmış»
      'Oyun sunucusu: tablo her hesabın günlük sonuçlanmış kayıtlarının toplamıdır; kimsenin sonuçlanmış kaydı yoksa boştur. Ondan henüz ödül ödenmez (kesim kulvarı boards modülüyle gelir).',
    );
  });

  test('Z3 EN ve kod adı değişmez', () => {
    expect(nasil('info', 'ch', 'ch.pro.actions', 2)).toBe(
      "Action · Realize All closes every open position at once and books the PnL; a loss never takes more than the position's margin.",
    );
    expect(nasil('info', 'ch', 'ch.pro.actions', 3)).toBe(
      'A position with no live price stays open: Realize All skips it rather than close it on a stand-in price.',
    );
    expect(sayfa('info', 'overlay', 'overlay.realize').baslik).toBe('Realize pop');
    expect(sayfa('info', 'manip', 'manip.board').prototip).toMatch(/empty when nobody realized anything/);
    expect(DAL_KAYDI.REFINE_MASTER!.sablonEN).toBe('Reforges anything standing at +{n} or below. It is exempt from its own gate.');
    expect(DAL_KAYDI.REFINE_MASTER!.uyuyanEN).toBe('It reforges only what stands at +0 — and itself, which is exempt.');
  });

  test('Z4 onay 32 + 37: 7 alan ONAY (listede yok, mühür = bayt)', () => {
    const d = json('info-tr-onay.json') as { onaysiz: { tr: string[] }; muhur: { tr: Record<string, string> } };
    const muhur = (s: string) => crypto.createHash('sha256').update(s, 'utf8').digest('hex').slice(0, 12);
    const deger = (y: string): string => {
      const [g, yol] = y.split(':') as [string, string];
      const m = /^(.+)\.(baslik|nedir|nasil|prototip|dengeler)(?:\[(\d+)\])?$/.exec(yol)!;
      const v = sayfa('info-tr', g, m[1]!)[m[2]!]!;
      return m[3] === undefined ? (v as string) : (v as string[])[Number(m[3])]!;
    };
    for (const y of YEDI) {
      expect(d.muhur.tr[y]).toBe(muhur(deger(y)));
      // Blok 321 (KARAR 110 c) manip.board.prototip'i yeniden yazdı → yazan onaylamaz, alan defterde (sonraki okuma)
      if (y === 'manip:manip.board.prototip') expect(d.onaysiz.tr).toContain(y);
      else expect(d.onaysiz.tr).not.toContain(y);
    }
  });

  test('Z5 künye TR bayt bayt: reforge sözü · düz kesme', () => {
    expect(DAL_KAYDI.REFINE_MASTER!.sablonTR).toBe('+{n} ve altındaki her parçayı reforge edebilir. Kendi kapısından muaftır.');
    expect(DAL_KAYDI.REFINE_MASTER!.uyuyanTR).toBe("Yalnız +0'da duranı reforge eder — bir de kendini, o kapıdan muaf.");
    expect(DAL_KAYDI.PRISM_REFRACTOR!.sablonTR).toBe("Omegatsu faz tabanı 10x'ten {n}x'e çıkar.");
    expect(DAL_KAYDI.ULTIMATE_MASTER!.sablonTR).toBe("Ultimate, Sanal $'ının üstüne +%{n} Gold öder · günde en çok 1.000 Gold.");
  });

  test('Z6 eki: seed REFINE_MASTER + site TR reforge sözü · site TR kıvrık ’ 0 · EN değişmez', () => {
    expect(seed()).toContain(
      "'Reforge seviye kapısını açar. O olmadan hedef seviye reforge edilemez. Kendi kapısından muaftır.'",
    );
    const s = site();
    expect(s).toContain(
      "\"Kazandığın şey soyut kalmaz. Düşüşler teçhizata dönüşür, teçhizat reforge edilir, reforge edilen teçhizat seninle dōjō'ya geri girer. Kaydın peşinden gelir: bir ad, bir sıralama, ait olduğun bir order. Sonra döngü yeniden başlar — daha sert.\"",
    );
    expect(s).toContain("\"Odak LFA'da antrene edilir,");
    expect(s).toContain("\"Bir dokunuş zinciri dōjō'su.");
    expect(s).toContain("CryptoHighway'de paranın aldığı ve alamadığı şeyler.\"");
    expect(s.includes('\u2019')).toBe(false);
    // EN değişmez
    expect(s).toContain('Drops become gear, gear gets forged, forged gear goes back into the dōjō with you.');
    const item = JSON.parse(fs.readFileSync(path.join(KOK, 'src/seed/item.seed.json'), 'utf8')) as Array<{ itemCode: string; description: string }>;
    expect(item.find((i) => i.itemCode === 'REFINE_MASTER')!.description).toBe(
      'Unlocks the refinement level gate. Without it the target level cannot be forged. Exempt from the gate itself.',
    );
  });

  test('Z7 eki 2: site TR trading 0 · item 0 → işlem oyunu · eşya; EN değişmez', () => {
    const s = site();
    expect(s).toContain("'Çoğu işlem oyunu sana zengin olma hissini satar.");
    expect(s).toContain('yani hiçbir eşya ve hiçbir abonelik onu oynatamaz.');
    expect(s).toContain("'İlk 10.000 hesap 3.000 Gold, üç Master eşya ve ömür boyu Basic ile geliyor. Sunucuda sayılıyor.'");
    expect(s).toContain("'Üç bin Gold, üç Master eşya ve ömür boyu Basic — bir kurucu hesabı bununla başlıyor.");
    expect(s).toContain("['Üç Master eşya', ");
    expect(s).toContain("'Most trading games sell you the feeling of being rich.");
    expect(s).toContain("['Three master items', ");
  });

  test('Z8 seed TR item 0: ITM_007 · ITM_009 eşya; EN değişmez', () => {
    expect(seed()).toContain("ITM_007: 'Sahadan eşya taşıyıp getirir.',");
    expect(seed()).toContain("ITM_009: 'Tahtadan eşya siler.',");
    const item = JSON.parse(fs.readFileSync(path.join(KOK, 'src/seed/item.seed.json'), 'utf8')) as Array<{ itemCode: string; description: string }>;
    expect(item.find((i) => i.itemCode === 'ITM_007')!.description).toBe('Brings items back from the field.');
    expect(item.find((i) => i.itemCode === 'ITM_009')!.description).toBe('Removes items from the board.');
  });
});
