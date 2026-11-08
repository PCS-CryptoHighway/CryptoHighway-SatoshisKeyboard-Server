/**
 * SÖZ DİLİMİ · Blok 374 (2026-10-22; orkestra) — KARAR 118 L1 (Server ⓘ) + onay 73 §D-1, kod mantığı aynı.
 * ══════════════════════════════════════════════════════════════════════════
 *
 * (E) equipment/gear/loadout rolü TR **teçhizat** — DERSLER KARAR 118 (a); bayt `KARAR-NOTU-118-SOZ-KUYRUGU-2026-10-22.md`
 *     §3 S1 tablosu. Server kaynağı çekmece/çip adı «LFA TEÇHİZATI»; ⓘ ve ajan sözlüğü «ekipman» diyordu (6 ⓘ + 1 ajan).
 *     Notun §6 L1 satırı "ⓘ 5" sayar; §3 tablosu ve ölçüm 6 ⓘ alanı listeler — altısı da notun baytıyla.
 *  E1 BAYT — 6 ⓘ + `ajan:sozluk.leverage` yeni bayt; EN değişmedi (aynı alanların EN baytı).
 *  E2 TARAMA — TR ⓘ (`info-tr/*.json` her değer) + i18n `tr/*.json`: «ekipman» 0 · «kripto teçhizat/ekipman» 0.
 *  E3 HAM TARAMA — `src/**` .ts yorumsuz satırlar + `src/content/**` .json: «ekipman» yalnız adlı istisnalarda
 *     (`ISTISNA`, gerekçeli; ölü istisna kırmızı).
 *
 * (D) LFA düşüş olasılığı TR **düşüş oranı** — KARAR 118 (d); bayt not §3 S4: ⓘ `lfa.page.nasil[2]`.
 *  D1 BAYT · D2 TARAMA «düşüş şansı» TR ⓘ + i18n'de 0.
 *
 * (H) "doctrine line" rolü TR **hat** — onay 73 §D-1 (`DENETIM-TR-ONAY-73-SERVER-2026-10-22.md`) + KARAR 57 (bir rol bir
 *     söz) + 58 (b) (ⓘ ekrandaki sözle anar: iOS düğmesi «HATTI KEŞFET», arayüz «hat» 15 isabet). ⓘ 13 alan «satır»dan
 *     «hat»a; cümlenin geri kalanı aynen. Onay 73'ün 14'üncüsü `overlay.mantra.nedir` bu rol DEĞİL: EN "a toast with the
 *     line and what earned it" mantranın kendi metin satırıdır (iOS `MantraVault.swift` toast `"\(mantra.text) — earned
 *     by …"`); «satırı» kalır, `MANTRA` adıyla.
 *  H1 BAYT — 13 alan. H2 ROL TARAMASI — EN'i "doctrine line" diyen her TR ⓘ alanı ve beş doktrin sayfasında EN "line"
 *     diyen her alan: TR'de «satır» 0, «hat» kökü var. H3 «doktrin satır» TR ⓘ + i18n'de 0. H4 mantra ayrı rol (bayt).
 *
 * (L) DEFTER — yazan onaylamaz (KARAR 81 c): değişen 20 ⓘ alanı `info-tr-onay.json` `onaysiz.tr`'de, mühür = yeni
 *     bayt; i18n `ajan:sozluk.leverage` manifest `i18n.onaysiz.tr`'de. Onay 76 okur.
 *
 * Saf test: veritabanı ve Redis yok.
 */
import crypto from 'crypto';
import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';

import { SOZ_374_I18N_ONAYSIZ, SOZ_374_INFO_ONAYSIZ } from './soz-374.defter';

const KOK = join(__dirname, '../..');
const SRC = join(KOK, 'src');
const SK = join(SRC, 'content/sk');

type Sayfa = Record<string, unknown>;
const katalog = (yol: string): Record<string, Sayfa> => {
  const k = JSON.parse(readFileSync(join(SK, yol), 'utf-8'));
  return k.sayfalar ?? k;
};
const ozet = (s: string) => crypto.createHash('sha256').update(s, 'utf8').digest('hex').slice(0, 12);

/** `katalog:anahtar.alan[indeks]` → değer (ⓘ defterinin biçimi). */
function alan(dil: 'en' | 'tr', yol: string): string {
  const m = /^([a-z0-9]+):(.+)\.(baslik|nedir|nasil|prototip|dengeler)(?:\[(\d+)\])?$/.exec(yol);
  if (!m) throw new Error(`biçim dışı: ${yol}`);
  const [, g, anahtar, ad, i] = m;
  const dosya = dil === 'en' ? `info/${g}.icerik.json` : `info-tr/${g}.icerik.tr.json`;
  const v = katalog(dosya)[anahtar]?.[ad];
  const s = i === undefined ? v : (v as unknown[])?.[Number(i)];
  if (typeof s !== 'string') throw new Error(`yok: ${dil} ${yol}`);
  return s;
}

/** ⓘ (yol → [EN değişmez, TR yeni]). */
const TECHIZAT: Record<string, [string, string]> = {
  'ch:ch.terminal.caravan.nasil[0]': [
    '24 pieces of equipment from 6 to 90 Gold, and 15 doctrine items from 25,000 to 120,000 Gold.',
    '6 ile 90 Gold arası 24 teçhizat eşyası ve 25.000 ile 120.000 Gold arası 15 doktrin eşyası.',
  ],
  'ch:ch.pro.equipment.baslik': ['Crypto Equipment · Keyboard', 'Crypto Teçhizatı · Klavye'],
  'ch:ch.activity.loadout.nasil[0]': ['Each game has three equipment slots.', 'Her oyunun üç teçhizat yuvası var.'],
  'inventory:inventory.slots.baslik': ['Equipment slots', 'Teçhizat yuvaları'],
  'landing:landing.keyboard.nasil[2]': [
    'Leverage is equipment, not a slider. Today: Standard 1x, and the trial Paragon +30 at 5.0x for your First Strike.',
    "Kaldıraç bir kaydırıcı değil, teçhizattır. Bugün: Standard 1x ve First Strike için 5,0x'lik deneme Paragon +30.",
  ],
  'terminal:terminal.leverage.baslik': ['Leverage is equipment', 'Kaldıraç teçhizattır'],
};
const AJAN = {
  en: 'Leverage is equipment, not a slider: every + on a keyboard adds 0.1x, from 1x on Standard to 250x on Primal Ancient Legendary.',
  tr: "Kaldıraç kaydırıcı değil teçhizattır: klavyedeki her + 0,1x ekler; Standard'da 1x, Primal Ancient Legendary'de 250x.",
};
const DUSUS: Record<string, [string, string]> = {
  'lfa:lfa.page.nasil[2]': [
    'The better the combo, the higher the drop chance: gold and LFK items fall.',
    'Kombo iyileştikçe düşüş oranı artar: gold ve LFK eşyaları düşer.',
  ],
};
/**
 * KARAR 118 (d) rolünün kalanı (orkestra 10-22, onay 76 §D-1): LFA/MF düşüş olasılığı «şans / ihtimal» → «oran».
 * Bayt onay 76 §D-1 önerisi (cümlenin kalanı aynen). (yol → [EN değişmez, TR eski, TR yeni]).
 */
const DUSUS_ROL: Record<string, [string, string, string]> = {
  'ch:ch.activity.lfa.nasil[2]': [
    'Base chances: Basic (Gold or a scroll) 1%, Normal 0.0999%, Paragon 0.0099%, Ancient 0.0009%, Primal 0.00009%; most chains drop nothing.',
    'Taban ihtimaller: Basic (Gold ya da bir scroll) %1, Normal %0,0999, Paragon %0,0099, Ancient %0,0009, Primal %0,00009; çoğu zincir hiçbir şey düşürmez.',
    'Taban düşüş oranları: Basic (Gold ya da bir scroll) %1, Normal %0,0999, Paragon %0,0099, Ancient %0,0009, Primal %0,00009; çoğu zincir hiçbir şey düşürmez.',
  ],
  'ch:ch.activity.lfa.nasil[3]': [
    'Every combo point raises each chance by 0.01% of itself: a 10,000 combo doubles them.',
    "Her kombo puanı her ihtimali kendisinin %0,01'i kadar artırır: 10.000 kombo onları ikiye katlar.",
    "Her kombo puanı her oranı kendisinin %0,01'i kadar artırır: 10.000 kombo onları ikiye katlar.",
  ],
  'lfa:lfa.drops.nasil[1]': [
    'Chance: 10% + 1% per combo, up to 60%; drop powers raise it by their percent, up to 75%. A focus combo counts five times: a focus combo of 2 rolls at 20%.',
    "Şans: %10 + kombo başına %1, %60'a kadar; düşüş güçleri kendi yüzdesince artırır, %75'e kadar. Odak kombosu beş kat sayılır: 2 odak kombosu %20'de atar.",
    // onay 77 §B DÜZELT: son yan cümle «2 odak kombosu %20'de atar» → «2 odak kombosunda oran %20'dir»
    "Düşüş oranı: %10 + kombo başına %1, %60'a kadar; düşüş güçleri kendi yüzdesince artırır, %75'e kadar. Odak kombosu beş kat sayılır: 2 odak kombosunda oran %20'dir.",
  ],
  'lfa:lfa.drops.nasil[2]': [
    'Just under half the drops are gold pouches of 3 to 15; better combos shift item odds toward rare, epic and relic.',
    'Düşüşlerin yarıya yakını 3–15 arası gold kesesidir; iyi kombo eşya ihtimallerini nadire, destansıya ve kalıntıya kaydırır.',
    'Düşüşlerin yarıya yakını 3–15 arası gold kesesidir; iyi kombo eşya düşüş oranlarını nadire, destansıya ve kalıntıya kaydırır.',
  ],
  'lfa:lfa.powers.nasil[2]': [
    'Lucky Strike (Keycap Sigil): the next drop roll has double the chance. Works in focus sessions too.',
    'Lucky Strike (Keycap Sigil): sonraki düşüş atışının şansı iki katıdır. Odak seanslarında da çalışır.',
    'Lucky Strike (Keycap Sigil): sonraki düşüş atışında düşüş oranı iki katıdır. Odak seanslarında da çalışır.',
  ],
  'mf:mf.pal.nasil[1]': [
    'It pays 4,860 points before the chain multiplier and has a 60% cosmetic drop chance.',
    'Zincir çarpanından önce 4.860 puan öder ve %60 kozmetik düşürme şansı taşır.',
    'Zincir çarpanından önce 4.860 puan öder ve %60 kozmetik düşüş oranı taşır.',
  ],
};
/** D4 rol taraması: bu sayfalarda EN "chance/odds" diyen her TR alanı «oran» der; «şans/ihtimal» 0. */
const DUSUS_SAYFA = /^(ch:ch\.activity\.lfa|lfa:|mf:)/;
/** Rol dışı ya da açık (adıyla, gerekçeli). Eklemek karardır; ölü satır kırmızı. */
const DUSUS_ISTISNA: Record<string, string> = {
  'lfa:lfa.plus.nasil[0]': 'LFK + seviye BAŞARI şansı (reforge başarı rolü, not 118 §3 S4 «şans» = başarı) — düşüş değil',
};
/** Bildirim tohumu `early_user_reward` (KARAR 118 a; onay 76 §D-2 baytı). EN "Founder gear" değişmez. */
const FOUNDER = {
  dosya: 'seed/notification-templates.data.ts',
  en: 'You are Founder #{{playerNumber}} of {{cap}}. {{amountGold}} Gold + Founder gear delivered — earned by arriving early.',
  tr: '{{cap}} kişilik Founder listesinde #{{playerNumber}} numarasın. {{amountGold}} Gold + Founder teçhizatı teslim edildi — erken geldiğin için kazandın.',
};
/**
 * KARAR 59 (e) (orkestra KARARI 10-22; onay 77 §D-1/§D-2): odds = **oran / ORANLAR**, EN chance = **şans**; bu iki rolde
 * «ihtimal» (ve «olasılık») 0. Bayt: `mf.next` ve `packs.odds.baslik` onay 77 §D baytı; ötekiler "orkestra baytı" — yalnız
 * söz değişir, cümle aynı. `forge.chance.nedir` EN "How likely this strike is to succeed" = başarı şansı rolü → «başarı şansı»
 * (59 e chance = şans; aynı sayfanın başlığı «Başarı şansı», 58 b). (yol → [EN değişmez, TR eski, TR yeni]).
 */
const ORAN_59E: Record<string, [string, string, string]> = {
  'forge:forge.chance.nedir': [
    'How likely this strike is to succeed, shown before you strike.',
    'Bu vuruşun başarma olasılığı; vurmadan önce gösterilir.',
    'Bu vuruşun başarı şansı; vurmadan önce gösterilir.',
  ],
  'forge:forge.chance.prototip': [
    'Keyboard and Master odds without a Boost Scroll: Standard 90%, Paragon 75%, Ancient 60%, Legendary 50%, Ancient Legendary 40%, Primal 30%, transformations 50%. Other items keep their own Quantum Reforge odds, unchanged.',
    "Boost Scroll'suz klavye ve Master ihtimalleri: Standard %90, Paragon %75, Ancient %60, Legendary %50, Ancient Legendary %40, Primal %30, dönüşümler %50. Öteki eşyalar kendi Quantum Reforge ihtimallerini aynen korur.",
    "Boost Scroll'suz klavye ve Master oranları: Standard %90, Paragon %75, Ancient %60, Legendary %50, Ancient Legendary %40, Primal %30, dönüşümler %50. Öteki eşyalar kendi Quantum Reforge oranlarını aynen korur.",
  ],
  'forge:forge.hot.nasil[1]': [
    'Visual only: effects never change the odds.',
    'Yalnız görsel: efektler ihtimalleri asla değiştirmez.',
    'Yalnız görsel: efektler oranları asla değiştirmez.',
  ],
  'forge:forge.recipe.nasil[0]': [
    'Without a Boost Scroll the chance of success drops. The odds are shown before every strike.',
    'Boost Scroll yoksa başarı şansı düşer. İhtimaller her vuruştan önce gösterilir.',
    'Boost Scroll yoksa başarı şansı düşer. Oranlar her vuruştan önce gösterilir.',
  ],
  'forge:forge.recipe.prototip': [
    'Odds without a Boost Scroll: Standard 90%, Paragon 75%, Ancient 60%, Legendary 50%, Ancient Legendary 40%, Primal 30%, transformations 50%. The first step costs 10 gold and $100, then 0.25% more each step. The game server takes the cost, rolls the dice and writes the result in one step.',
    "Boost Scroll'suz ihtimaller: Standard %90, Paragon %75, Ancient %60, Legendary %50, Ancient Legendary %40, Primal %30, dönüşümler %50. İlk adım 10 gold ve $100, sonra her adımda %0,25 daha. Oyun sunucusu bedeli alır, zarı atar ve sonucu tek adımda yazar.",
    "Boost Scroll'suz oranlar: Standard %90, Paragon %75, Ancient %60, Legendary %50, Ancient Legendary %40, Primal %30, dönüşümler %50. İlk adım 10 gold ve $100, sonra her adımda %0,25 daha. Oyun sunucusu bedeli alır, zarı atar ve sonucu tek adımda yazar.",
  ],
  'mf:mf.next.nasil[0]': [
    'New keycaps fall as Standard 46%, Paragon 30%, Ancient 17% or Legendary 7% (in-game odds).',
    'Yeni tuşlar Standard %46, Paragon %30, Ancient %17 ya da Legendary %7 düşer (oyun içi ihtimaller).',
    'Yeni tuşlar Standard %46, Paragon %30, Ancient %17 ya da Legendary %7 düşer (oyun içi oranlar).',
  ],
  'packs:packs.currency.nasil[1]': [
    "These aren't the Store's packs: Store bundles are bought with real money through the App Store and have fixed contents, with no odds.",
    'Bunlar mağazanın paketleri değil: mağaza paketleri App Store\'dan gerçek parayla alınır, içerikleri sabittir, ihtimal yoktur.',
    'Bunlar mağazanın paketleri değil: mağaza paketleri App Store\'dan gerçek parayla alınır, içerikleri sabittir, oran yoktur.',
  ],
  'packs:packs.currency.prototip': [
    'Prices and odds come from the game server; if your balance is short, the opening is refused and nothing is taken.',
    'Fiyatlar ve ihtimaller oyun sunucusundan gelir; bakiye yetmezse açılış reddedilir ve hiçbir şey alınmaz.',
    'Fiyatlar ve oranlar oyun sunucusundan gelir; bakiye yetmezse açılış reddedilir ve hiçbir şey alınmaz.',
  ],
  'packs:packs.odds.baslik': ['Public odds', 'Açık ihtimaller', 'Açık oranlar'],
  'packs:packs.odds.nedir': [
    'Every pack lists exactly what it can hold and how likely each result is.',
    'Her paket, tam olarak neyi taşıyabileceğini ve her sonucun ihtimalini yazar.',
    'Her paket, tam olarak neyi taşıyabileceğini ve her sonucun oranını yazar.',
  ],
  'packs:packs.odds.nasil[0]': [
    'Odds are shown before you buy and add up to 100%.',
    'İhtimaller satın almadan önce gösterilir ve toplamı %100 eder.',
    'Oranlar satın almadan önce gösterilir ve toplamı %100 eder.',
  ],
  'packs:packs.odds.prototip': [
    'The same verifiable dice as the keyboard reforge, on the game server. A cosmetic pack takes a second roll to pick one cosmetic within its rarity. The odds you see are the ones the game server rolls against.',
    "Klavye reforge'uyla aynı doğrulanabilir zar, oyun sunucusunda. Kozmetik paketi, nadirliği içinden bir kozmetik seçmek için ikinci bir atış yapar. Gördüğün ihtimaller oyun sunucusunun attığı ihtimallerin ta kendisidir.",
    // onay 79 §B-1 DÜZELT: son cümle «Gördüğün oranlar … ta kendisidir.» → «Oyun sunucusu zarı tam olarak gördüğün oranlara göre atar.»
    "Klavye reforge'uyla aynı doğrulanabilir zar, oyun sunucusunda. Kozmetik paketi, nadirliği içinden bir kozmetik seçmek için ikinci bir atış yapar. Oyun sunucusu zarı tam olarak gördüğün oranlara göre atar.",
  ],
};
/** i18n (grup:anahtar → [EN, TR eski, TR yeni]) — orkestra baytı (yalnız söz). */
const ORAN_59E_I18N: Record<string, [string, string, string]> = {
  'ajan:sozluk.packs': [
    'Packs show their odds before you open them, and you can sell back at 85% the moment one opens.',
    "Paketler açmadan önce olasılıklarını gösterir; açıldığı an %85'e geri satabilirsin.",
    "Paketler açmadan önce oranlarını gösterir; açıldığı an %85'e geri satabilirsin.",
  ],
  'ors:defter.bos': [
    'Every strike lands here with its odds, roll and cost.',
    'Her vuruş şansı, atışı ve bedeliyle buraya düşer.',
    // onay 79 §B-2 DÜZELT: «buraya» öne alındı (tamlama okuması «her vuruş oranı» kalkar)
    'Her vuruş buraya oranı, atışı ve bedeliyle düşer.',
  ],
};
/** (yol → [TR eski, TR yeni]) — eski bayt kaydı, «satır» → «hat» dışında aynı olduğunu H1 sınar. */
const HAT: Record<string, [string, string]> = {
  'ch:ch.activity.loadout.nasil[1]': [
    'Beşer parçalık üç doktrin satırı: Bushidō, Tempest ve Tetsu.',
    'Beşer parçalık üç doktrin hattı: Bushidō, Tempest ve Tetsu.',
  ],
  'ch:ch.activity.loadout.nasil[2]': [
    'Bir satırın beş parçasına da sahip ol, unvanını kazan: Still Hand (Bushidō), Stormborn (Tempest) ya da Unbroken (Tetsu). Kuşanman gerekmez.',
    'Bir hattın beş parçasına da sahip ol, unvanını kazan: Still Hand (Bushidō), Stormborn (Tempest) ya da Unbroken (Tetsu). Kuşanman gerekmez.',
  ],
  'ch:ch.activity.setbonus.nasil[4]': [
    'Bir doktrin satırının 2/5, 3/5 ve 5/5 işaretleri yalnız ilerlemeyi gösterir; güç vermez.',
    'Bir doktrin hattının 2/5, 3/5 ve 5/5 işaretleri yalnız ilerlemeyi gösterir; güç vermez.',
  ],
  'overlay:overlay.identityreveal.nedir': [
    'YENİ BİR YOL AÇILDI: derin bir LFA zincirinden sonra oyun sana henüz sahip olmadığın bir doktrin satırını tanıtır.',
    'YENİ BİR YOL AÇILDI: derin bir LFA zincirinden sonra oyun sana henüz sahip olmadığın bir doktrin hattını tanıtır.',
  ],
  'overlay:overlay.identityreveal.nasil[1]': [
    'Her satır için bir kez, o satırın imza sesiyle.',
    'Her hat için bir kez, o hattın imza sesiyle.',
  ],
  'overlay:overlay.identityreveal.nasil[2]': [
    "HATTI KEŞFET Item Terminal'i satırın amiral parçasında açar; ŞİMDİ DEĞİL kapatır. Süre yok.",
    "HATTI KEŞFET Item Terminal'i hattın amiral parçasında açar; ŞİMDİ DEĞİL kapatır. Süre yok.",
  ],
  'overlay:overlay.identityreveal.prototip': [
    'Cihazda oynar; satırlar Bushidō, Tempest ve Tetsu.',
    'Cihazda oynar; hatlar Bushidō, Tempest ve Tetsu.',
  ],
  'overlay:overlay.doctrine.nedir': [
    'THE PATH IS WORN: kuşandıkların doktrin satırını değiştirince oynar.',
    'THE PATH IS WORN: kuşandıkların doktrin hattını değiştirince oynar.',
  ],
  'overlay:overlay.doctrine.nasil[0]': [
    'ARTIK … YOLUNDASIN satırı adlandırır; unvan beş parçanın hepsine sahip olunca görünür.',
    'ARTIK … YOLUNDASIN hattı adlandırır; unvan beş parçanın hepsine sahip olunca görünür.',
  ],
  'overlay:overlay.doctrine.nasil[1]': [
    'Her satırın kendi imza sesi var: Bushidō taiko, Tempest davul, Tetsu örs.',
    'Her hattın kendi imza sesi var: Bushidō taiko, Tempest davul, Tetsu örs.',
  ],
  'overlay:overlay.doctrine.prototip': [
    'Kuşanınca oynar; satır kuşandıklarından okunur.',
    'Kuşanınca oynar; hat kuşandıklarından okunur.',
  ],
  'overlay:overlay.setcompletion.nedir': [
    'SET COMPLETE: bir doktrin satırının beş parçasına da sahipsin.',
    'SET COMPLETE: bir doktrin hattının beş parçasına da sahipsin.',
  ],
  'overlay:overlay.setcompletion.nasil[0]': [
    'Satırın imza sesi, ardından kazanç sesi.',
    'Hattın imza sesi, ardından kazanç sesi.',
  ],
};
/** Onay 73 §D-1'in 14'üncüsü: başka rol (mantranın metin satırı). Bayt aynen kalır. */
const MANTRA = {
  yol: 'overlay:overlay.mantra.nedir',
  en: 'A mantra earned: a toast with the line and what earned it.',
  tr: 'Kazanılmış bir mantra: satırı ve onu kazandıranı söyleyen bildirim.',
};
/** Beş doktrin sayfası: EN "line" burada hep doktrin hattıdır. */
const DOKTRIN_SAYFALARI = [
  'ch:ch.activity.loadout',
  'ch:ch.activity.setbonus',
  'overlay:overlay.identityreveal',
  'overlay:overlay.doctrine',
  'overlay:overlay.setcompletion',
];

/** TR küçük harf (İ → i, I → ı) — `git grep -i` TR harfi katlamaz (ORTAK 10-15). */
const trKucuk = (s: string) => s.replace(/İ/g, 'i').replace(/I/g, 'ı').toLowerCase();

type Deger = { yuzey: string; tr: string };
function tumDizeler(o: unknown, yol: string, cik: Deger[]): void {
  if (typeof o === 'string') cik.push({ yuzey: yol, tr: o });
  else if (Array.isArray(o)) o.forEach((x, i) => tumDizeler(x, `${yol}[${i}]`, cik));
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) tumDizeler(v, `${yol}.${k}`, cik);
}
function jsonTr(dizin: string, etiket: string): Deger[] {
  const cik: Deger[] = [];
  for (const f of readdirSync(dizin).filter((x) => x.endsWith('.json'))) {
    tumDizeler(JSON.parse(readFileSync(join(dizin, f), 'utf-8')), `${etiket}:${f}`, cik);
  }
  return cik;
}
const trDegerler = (): Deger[] => [...jsonTr(join(SK, 'i18n/tr'), 'i18n'), ...jsonTr(join(SK, 'info-tr'), 'info')];

/** ⓘ alan çiftleri (EN, TR) — `info-tr-onay.mjs` ile aynı alanlar. */
function ciftler(): { yol: string; sayfa: string; en: string; tr: string }[] {
  const cik: { yol: string; sayfa: string; en: string; tr: string }[] = [];
  for (const f of readdirSync(join(SK, 'info-tr')).filter((x) => x.endsWith('.icerik.tr.json'))) {
    const g = f.replace('.icerik.tr.json', '');
    const tr = katalog(`info-tr/${f}`);
    const en = katalog(`info/${g}.icerik.json`);
    for (const [k, s] of Object.entries(tr)) {
      for (const a of ['baslik', 'nedir', 'nasil', 'prototip', 'dengeler']) {
        const t = s[a];
        const e = en[k]?.[a];
        if (typeof t === 'string' && typeof e === 'string') cik.push({ yol: `${g}:${k}.${a}`, sayfa: `${g}:${k}`, en: e, tr: t });
        else if (Array.isArray(t) && Array.isArray(e))
          t.forEach((x, i) => cik.push({ yol: `${g}:${k}.${a}[${i}]`, sayfa: `${g}:${k}`, en: String(e[i]), tr: String(x) }));
      }
    }
  }
  return cik;
}

const EKIPMAN = /ekipman/;
/**
 * src'de «ekipman» geçen yorumsuz satır: (dosya · satırdaki ayırt edici parça) → gerekçe. Satır parçayı taşımalı; aynı
 * dosyada ikinci bir «ekipman» satırı kırmızı. Eklemek karardır; ölü satır kırmızı.
 */
const ISTISNA: Record<string, string> = {
  // Söz 377 (KARAR 118 a, b + ek m; `sk` f6a89104) feragat + kullanım koşulları «teçhizat» dedi → iki hukuki istisna silindi.
  'content/ciplak-zincir/ciplak-zincir.yuzey.ts · ScrollView (skor · ekipman · rozet kartları)':
    'yüzey yerleşim tarifi (iOS görünüm adı), oyuncu metni değil',
};

function dosyalar(dizin: string, uzanti: string, cik: string[] = []): string[] {
  for (const ad of readdirSync(dizin)) {
    const yol = join(dizin, ad);
    if (statSync(yol).isDirectory()) dosyalar(yol, uzanti, cik);
    else if (ad.endsWith(uzanti) && !ad.endsWith('.d.ts') && !ad.endsWith('.test.ts')) cik.push(yol);
  }
  return cik;
}

describe('Blok 374 (E) · equipment rolü TR teçhizat — KARAR 118 (a)', () => {
  it('E1 6 ⓘ + ajan sözlüğü not 118 §3 S1 baytıyla; EN değişmedi', () => {
    for (const [yol, [en, tr]] of Object.entries(TECHIZAT)) {
      expect([yol, alan('en', yol)]).toEqual([yol, en]);
      expect([yol, alan('tr', yol)]).toEqual([yol, tr]);
    }
    expect(JSON.parse(readFileSync(join(SK, 'i18n/en/ajan.json'), 'utf-8'))['sozluk.leverage']).toBe(AJAN.en);
    expect(JSON.parse(readFileSync(join(SK, 'i18n/tr/ajan.json'), 'utf-8'))['sozluk.leverage']).toBe(AJAN.tr);
  });

  it('E2 TR ⓘ + i18n: «ekipman» 0 · «kripto ekipman/teçhizat» 0 (vakum: ≥ 2950 değer; 10-22 ölçüm 2994)', () => {
    const d = trDegerler();
    expect(d.length).toBeGreaterThanOrEqual(2950);
    expect(d.filter((x) => EKIPMAN.test(trKucuk(x.tr))).map((x) => x.yuzey)).toEqual([]);
    expect(d.filter((x) => /kripto (ekipman|teçhizat)/.test(trKucuk(x.tr))).map((x) => x.yuzey)).toEqual([]);
  });

  it('E3 src ham tarama: «ekipman» yalnız adlı istisnalarda (yorum satırı sayılmaz; ölü istisna kırmızı)', () => {
    const bulunan: string[] = [];
    for (const f of [...dosyalar(SRC, '.ts'), ...dosyalar(join(SRC, 'content'), '.json')]) {
      for (const satir of readFileSync(f, 'utf-8').split('\n')) {
        const s = satir.trim();
        if (/^(\/\/|\/\*|\*)/.test(s)) continue;
        if (!EKIPMAN.test(trKucuk(s))) continue;
        const dosya = relative(SRC, f);
        const ad = Object.keys(ISTISNA).find((k) => k.startsWith(`${dosya} · `) && s.includes(k.slice(dosya.length + 3)));
        bulunan.push(ad ?? `${dosya} · ${s.slice(0, 120)}`);
      }
    }
    expect(bulunan.filter((x) => !(x in ISTISNA))).toEqual([]);
    expect(bulunan.length).toBe(new Set(bulunan).size);
    expect(Object.keys(ISTISNA).filter((x) => !bulunan.includes(x))).toEqual([]);
  });
});

describe('Blok 374 (D) · LFA düşüş olasılığı TR düşüş oranı — KARAR 118 (d)', () => {
  it('D1 ⓘ lfa.page.nasil[2] not 118 §3 S4 baytıyla; EN değişmedi', () => {
    for (const [yol, [en, tr]] of Object.entries(DUSUS)) {
      expect(alan('en', yol)).toBe(en);
      expect(alan('tr', yol)).toBe(tr);
    }
  });

  it('D2 TR ⓘ + i18n: «düşüş şansı» 0', () => {
    expect(trDegerler().filter((x) => /düşüş şans/.test(trKucuk(x.tr))).map((x) => x.yuzey)).toEqual([]);
  });
});

describe('Blok 374 (D+) · KARAR 118 (d) rolünün kalanı + Founder tohumu (orkestra 10-22; onay 76 §D-1/D-2)', () => {
  it('D3 altı ⓘ alanı onay 76 §D-1 baytıyla; eski bayttan farkı yalnız rol sözü; EN değişmedi', () => {
    for (const [yol, [en, eski, yeni]] of Object.entries(DUSUS_ROL)) {
      expect([yol, alan('en', yol)]).toEqual([yol, en]);
      expect([yol, alan('tr', yol)]).toEqual([yol, yeni]);
      expect([yol, alan('tr', yol)]).not.toEqual([yol, eski]);
    }
  });

  it('D4 rol taraması: LFA/MF + ch.activity.lfa sayfasında EN "chance/odds" diyen her TR alanı «oran» der, «şans/ihtimal» 0', () => {
    const rol = ciftler().filter((c) => DUSUS_SAYFA.test(c.yol) && /\b(chances?|odds)\b/i.test(c.en));
    const kural = rol.filter((c) => !(c.yol in DUSUS_ISTISNA));
    expect(kural.length).toBeGreaterThanOrEqual(7);
    expect(kural.filter((c) => /şans|ihtimal/.test(trKucuk(c.tr))).map((c) => c.yol)).toEqual([]);
    expect(kural.filter((c) => !/oran/.test(trKucuk(c.tr))).map((c) => c.yol)).toEqual([]);
    for (const yol of [...Object.keys(DUSUS), ...Object.keys(DUSUS_ROL)]) expect(kural.map((c) => c.yol)).toContain(yol);
    expect(Object.keys(DUSUS_ISTISNA).filter((y) => !rol.some((c) => c.yol === y))).toEqual([]);
  });

  it('D5 TR ⓘ + i18n: «düşme/düşürme/düşüş şansı», «düşüş ihtimal…» 0', () => {
    expect(trDegerler().filter((x) => /düş(?:me|ürme|üş) şans|düşüş ihtimal/.test(trKucuk(x.tr))).map((x) => x.yuzey)).toEqual(
      [],
    );
  });

  it('F1 bildirim tohumu early_user_reward: TR «Founder teçhizatı» (onay 76 §D-2), EN "Founder gear" aynı', () => {
    const k = readFileSync(join(SRC, FOUNDER.dosya), 'utf-8');
    expect(k).toContain(`body: '${FOUNDER.tr}'`);
    expect(k).toContain(`body: '${FOUNDER.en}'`);
    expect(trKucuk(k)).not.toMatch(EKIPMAN);
  });
});

/** Blok 426 (KARAR 123 S2) bu satırı yeniden yazdı («reforge'uyla» → «reforge işlemiyle»); oran sözü (59 e) korunur.
 *  Onay 94-S bu baytı ONAYladı (satır defterden çıktı); 374'ün okuması tarihçe olarak tabloda kalır. */
const SONRA_426: Record<string, string> = {
  'packs:packs.odds.prototip':
    'Klavye reforge işlemiyle aynı doğrulanabilir zar, oyun sunucusunda. Kozmetik paketi, nadirliği içinden bir kozmetik seçmek için ikinci bir atış yapar. Oyun sunucusu zarı tam olarak gördüğün oranlara göre atar.',
};
/** X69 (Onay 256, KARAR 121 c harf): «Klavye Reforge işlemiyle» — ad büyük. SONRA_426 tarihçe olarak kalır. */
const SONRA_X69: Record<string, string> = {
  'packs:packs.odds.prototip':
    'Klavye Reforge işlemiyle aynı doğrulanabilir zar, oyun sunucusunda. Kozmetik paketi, nadirliği içinden bir kozmetik seçmek için ikinci bir atış yapar. Oyun sunucusu zarı tam olarak gördüğün oranlara göre atar.',
};
describe('Blok 374 (O) · KARAR 59 (e) odds = oran, chance = şans, «ihtimal» 0 (orkestra 10-22; onay 77 §D-1/§D-2)', () => {
  const i18n = (dil: 'en' | 'tr', yol: string) => {
    const [g, k] = yol.split(':');
    return JSON.parse(readFileSync(join(SK, `i18n/${dil}/${g}.json`), 'utf-8'))[k];
  };

  it('O1 12 ⓘ + 2 i18n yeni bayt; EN değişmedi', () => {
    for (const [yol, [en, eski, yeni]] of Object.entries(ORAN_59E)) {
      expect([yol, alan('en', yol)]).toEqual([yol, en]);
      expect([yol, alan('tr', yol)]).toEqual([yol, SONRA_X69[yol] ?? SONRA_426[yol] ?? yeni]);
      expect(yeni).not.toBe(eski);
    }
    for (const [yol, [en, eski, yeni]] of Object.entries(ORAN_59E_I18N)) {
      expect([yol, i18n('en', yol)]).toEqual([yol, en]);
      expect([yol, i18n('tr', yol)]).toEqual([yol, yeni]);
      expect(yeni).not.toBe(eski);
    }
  });

  it('O2 rol: EN "odds" diyen her ⓘ ve i18n alanı TR «oran» der; «ihtimal/olasılık» yok', () => {
    const ic = ciftler().filter((c) => /\bodds\b/i.test(c.en));
    expect(ic.length).toBeGreaterThanOrEqual(12);
    expect(ic.filter((c) => !/oran/.test(trKucuk(c.tr))).map((c) => c.yol)).toEqual([]);
    const i18nCift: { yol: string; en: string; tr: string }[] = [];
    for (const f of readdirSync(join(SK, 'i18n/tr')).filter((x) => x.endsWith('.json'))) {
      const tr = JSON.parse(readFileSync(join(SK, 'i18n/tr', f), 'utf-8'));
      const en = JSON.parse(readFileSync(join(SK, 'i18n/en', f), 'utf-8'));
      for (const [k, v] of Object.entries(tr))
        if (typeof v === 'string' && typeof en[k] === 'string') i18nCift.push({ yol: `${f}:${k}`, en: en[k], tr: v });
    }
    const io = i18nCift.filter((c) => /\bodds\b/i.test(c.en));
    expect(io.length).toBeGreaterThanOrEqual(5);
    expect(io.filter((c) => !/oran/.test(trKucuk(c.tr))).map((c) => c.yol)).toEqual([]);
  });

  it('O3 TR ⓘ + i18n: «ihtimal» 0 · «olasılık» 0 (KARAR 59 e)', () => {
    expect(trDegerler().filter((x) => /ihtimal|olasılık/.test(trKucuk(x.tr))).map((x) => x.yuzey)).toEqual([]);
  });

  it('O4 ⓘ başlığı ekrandaki sözle (KARAR 58 b): «Açık oranlar» = i18n paket:alt başı', () => {
    expect(alan('tr', 'packs:packs.odds.baslik')).toBe('Açık oranlar');
    expect(i18n('tr', 'paket:alt').startsWith('Açık oranlar')).toBe(true);
  });
});

describe('Blok 374 (O+) · KARAR 59 (e) ⓘ/i18n dışı: tohum CRITICAL_OVERDRIVE + src «ihtimal» taraması (onay 79 §D-1)', () => {
  /** (dosya · satırdaki ayırt edici parça) → gerekçe. Eklemek karardır; ölü satır kırmızı. */
  const IHTIMAL_ISTISNA: Record<string, string> = {
    'content/av-defteri/av-defteri.icerik.ts · Hiçbir şeyin düşme ihtimali artmaz.':
      'şartname, servis edilmiyor (onay 79 §D-1; ürüne bağlandığı gün «düşüş oranı»)',
    "content/kayit-salonu/kayit-salonu.icerik.ts · 'şans', 'sans', 'rastgele', 'zar', 'ihtimal'": 'yasak söz listesi (nöbet sözlüğü), oyuncu metni değil',
    "content/set-merdiveni/set-merdiveni.icerik.ts · 'şans', 'sans', 'rastgele', 'zar', 'ihtimal'": 'yasak söz listesi (nöbet sözlüğü), oyuncu metni değil',
    "content/kul-rafi/kul-rafi.icerik.ts · 'şans', 'sans', 'rastgele', 'zar', 'ihtimal'": 'yasak söz listesi (nöbet sözlüğü), oyuncu metni değil',
    "content/sk/kaynak-izi/kayit.json · Forge başarı ihtimalleri (Boost Scroll'suz)": 'iç ölçüm defteri kaydı, oyuncu yüzeyi değil (onay 79 §D-1)',
  };

  it('O5 tohum CRITICAL_OVERDRIVE «ihtimal» taşımaz: `sk`de KARAR 111 lore satırı (Blok 329) — 374\'ün «%5 şansla»sını geçti', () => {
    // İniş (merge 374 → sk a7617418): 374 «%5 ihtimalle» → «%5 şansla» yazmıştı; `sk`de satır Blok 329 (KARAR 111) ile iddiasız
    // lore'a dönmüş, «ihtimal» orada da 0. Çakışmada `sk` tarafı alındı; nöbet o baytı ve EN kaynağını çiviler.
    const k = readFileSync(join(SRC, 'seed/content-translation.seed.ts'), 'utf-8');
    expect(k).toContain("CRITICAL_OVERDRIVE: 'Kırmızı çizginin ötesinde daha sakin bir akıl yaşar.',");
    expect(trKucuk(k)).not.toMatch(/%5 ihtimalle/);
    const en = JSON.parse(readFileSync(join(SRC, 'seed/item.seed.json'), 'utf-8')) as { itemCode?: string; description?: string }[];
    expect(en.find((x) => x.itemCode === 'CRITICAL_OVERDRIVE')?.description).toBe('Past the red line lives a quieter mind.');
  });

  it('O6 src ham tarama: «ihtimal» yalnız adlı istisnalarda (yorum satırı sayılmaz; ölü istisna kırmızı)', () => {
    const bulunan: string[] = [];
    for (const f of [...dosyalar(SRC, '.ts'), ...dosyalar(join(SRC, 'content'), '.json')]) {
      for (const satir of readFileSync(f, 'utf-8').split('\n')) {
        const s = satir.trim();
        if (/^(\/\/|\/\*|\*)/.test(s) || !/ihtimal/.test(trKucuk(s))) continue;
        const dosya = relative(SRC, f);
        const ad = Object.keys(IHTIMAL_ISTISNA).find((k) => k.startsWith(`${dosya} · `) && s.includes(k.slice(dosya.length + 3)));
        bulunan.push(ad ?? `${dosya} · ${s.slice(0, 120)}`);
      }
    }
    expect(bulunan.filter((x) => !(x in IHTIMAL_ISTISNA))).toEqual([]);
    expect(Object.keys(IHTIMAL_ISTISNA).filter((x) => !bulunan.includes(x))).toEqual([]);
  });
});

describe('Blok 374 (H) · doctrine line rolü TR hat — onay 73 §D-1 + KARAR 57 + 58 b', () => {
  it('H1 13 alan yeni bayt; eski bayttan farkı yalnız «satır» → «hat»', () => {
    const geri = (s: string) =>
      s
        .replace(/hattının/g, 'satırının')
        .replace(/hattını/g, 'satırını')
        .replace(/hattın/g, 'satırın')
        .replace(/Hattın/g, 'Satırın')
        .replace(/ hattı /g, ' satırı ')
        .replace(/hattı:/g, 'satırı:')
        .replace(/hatlar /g, 'satırlar ')
        .replace(/ hat /g, ' satır ');
    for (const [yol, [eski, yeni]] of Object.entries(HAT)) {
      expect([yol, alan('tr', yol)]).toEqual([yol, yeni]);
      expect([yol, geri(yeni.replace('HATTI KEŞFET', '@@'))]).toEqual([yol, eski.replace('HATTI KEŞFET', '@@')]);
    }
    expect(Object.keys(HAT)).toHaveLength(13);
  });

  it('H2 EN "doctrine line" diyen her ⓘ alanı + beş doktrin sayfasında EN "line" diyen her alan: TR «satır» 0, «hat» var', () => {
    const rol = ciftler().filter(
      (c) => /doctrine lines?\b/i.test(c.en) || (DOKTRIN_SAYFALARI.includes(c.sayfa) && /\blines?\b/i.test(c.en)),
    );
    expect(rol.length).toBeGreaterThanOrEqual(13);
    expect(rol.filter((c) => /satır/.test(trKucuk(c.tr))).map((c) => c.yol)).toEqual([]);
    expect(rol.filter((c) => !/(^|[^a-zçğıöşü])hat/.test(trKucuk(c.tr))).map((c) => c.yol)).toEqual([]);
    for (const yol of Object.keys(HAT)) expect(rol.map((c) => c.yol)).toContain(yol);
  });

  it('H3 TR ⓘ + i18n: «doktrin satır…» 0; aynı cümlede düğme «HATTI KEŞFET» ile «satır» yan yana 0', () => {
    const d = trDegerler();
    expect(d.filter((x) => /doktrin satır/.test(trKucuk(x.tr))).map((x) => x.yuzey)).toEqual([]);
    expect(d.filter((x) => x.tr.includes('HATTI KEŞFET') && /satır/.test(trKucuk(x.tr))).map((x) => x.yuzey)).toEqual([]);
  });

  it('H4 overlay.mantra.nedir ayrı rol (mantranın metin satırı): bayt aynen, H2 kümesinde değil', () => {
    expect(alan('en', MANTRA.yol)).toBe(MANTRA.en);
    expect(alan('tr', MANTRA.yol)).toBe(MANTRA.tr);
  });
});

/** Bu blokun yazdığı ⓘ alanları (sıralı). */
const SOZ_374_YAZILAN = [...Object.keys(TECHIZAT), ...Object.keys(DUSUS), ...Object.keys(HAT)].sort();

describe('Blok 374 (L) · defter — yazan onaylamaz (KARAR 81 c); onay 76 §A 21 ONAY', () => {
  // Onay 76 (`DENETIM-TR-ONAY-76-SERVER-2026-10-22.md` §A, başka göz): 21 ONAY · 0 DÜZELT → satırlar defterde yok, mühür =
  // onaylı değer. Ters kural: onaylı satır deftere geri yazılırsa kırmızı (mutasyon M16/M17).
  it('L1 ⓘ defteri: 20 alan defterde değil; her mühür = onaylı bayt', () => {
    const d = JSON.parse(readFileSync(join(SK, 'info-tr-onay.json'), 'utf-8'));
    expect(SOZ_374_YAZILAN).toHaveLength(20);
    for (const yol of SOZ_374_YAZILAN) expect(d.onaysiz.tr).not.toContain(yol);
    expect(d.onaysiz.tr).toEqual(SOZ_374_INFO_ONAYSIZ);
    for (const yol of SOZ_374_YAZILAN) expect([yol, d.muhur.tr[yol]]).toEqual([yol, ozet(alan('tr', yol))]);
    expect(d.onaysiz.tr).not.toContain(MANTRA.yol);
  });

  it('L2 i18n defteri: ajan:sozluk.leverage defterde değil', () => {
    const m = JSON.parse(readFileSync(join(SK, 'index.json'), 'utf-8'));
    expect(m.i18n.onaysiz.tr).not.toContain('ajan:sozluk.leverage');
  });

  it('L3 KARAR 118 (d) kalanı: onay 77 5 ONAY + DÜZELT (onay 79: bayt = onay 77 §B) → hiçbiri defterde değil, mühür = onaylı bayt', () => {
    const d = JSON.parse(readFileSync(join(SK, 'info-tr-onay.json'), 'utf-8'));
    for (const yol of Object.keys(DUSUS_ROL)) {
      expect(d.onaysiz.tr).not.toContain(yol);
      expect([yol, d.muhur.tr[yol]]).toEqual([yol, ozet(DUSUS_ROL[yol][2])]);
    }
    expect(d.muhur.tr['lfa:lfa.drops.nasil[1]']).toBe('74a2d91c65de');
  });

  it('L4 KARAR 59 (e): onay 79 §A 13 ONAY + §B 2 DÜZELT (bayt Python == belge; orkestra kuralı 10-22) → iki defter de boş', () => {
    // Onay 79 (`DENETIM-TR-ONAY-79-SERVER-2026-10-22.md`, başka göz; KARAR 81 c). Orkestra kuralı: okuyan DÜZELT baytı verdiyse ve
    // yazan onu birebir yazdıysa satır defterden çıkar. Ters kural: onaylı satır deftere geri yazılırsa kırmızı.
    const d = JSON.parse(readFileSync(join(SK, 'info-tr-onay.json'), 'utf-8'));
    for (const [yol, [, , yeni]] of Object.entries(ORAN_59E)) {
      expect(d.onaysiz.tr).not.toContain(yol);
      expect([yol, d.muhur.tr[yol]]).toEqual([yol, ozet(SONRA_X69[yol] ?? SONRA_426[yol] ?? yeni)]);
    }
    // 374 mührü 66456ae178c5 idi; Blok 426 baytı e4351362edb8 (onay 94-S ONAY); X69 baytı 7996b25851e3 (onay 256 ONAY, defterden çıktı).
    expect(d.muhur.tr['packs:packs.odds.prototip']).toBe('7996b25851e3');
    expect(d.onaysiz.tr).toEqual(SOZ_374_INFO_ONAYSIZ);
    const m = JSON.parse(readFileSync(join(SK, 'index.json'), 'utf-8'));
    for (const yol of Object.keys(ORAN_59E_I18N)) expect(m.i18n.onaysiz.tr).not.toContain(yol);
    expect(m.i18n.onaysiz.tr).toEqual(SOZ_374_I18N_ONAYSIZ);
  });
});
