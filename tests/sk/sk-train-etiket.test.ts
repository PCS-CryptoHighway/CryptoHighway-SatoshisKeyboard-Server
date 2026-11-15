/**
 * TRAIN · S-train-etiket + S-train-link (2026-10-08) — iOS istemci dilimlerinin
 * (TI-2 · TI-3b · TI-4 · TI-5) Server'da bulamadığı etiketler ve bildirim varışı.
 *
 *  E — i18n `train` grubu: P02 karar kartı (risk · giriş sınırı · ölçüm n/5 ·
 *      kural girdileri), kişisel süre, yol rozeti (durum + dipnot + a11y),
 *      FUNDING defter satırı. EN + TR birlikte doğar; TR terimi KARAR 49
 *      (fonlama · PATİKA); yasak sözcük yok (KARAR 60/61, canlı dil).
 *  L — Train bildirimleri `deepLink: '/train'` taşır: P02 sinyal push'u ve tur
 *      sonucu zili. Değer iOS `DeepLinkRouter.acceptedPaths` biçimidir (yol;
 *      `PushDeepLinkHost.route` switch'i ham yolu eşler — `cryptohighway://train`
 *      URL'si aynı yere iner, push alanı yol taşır, seed şablonları gibi).
 */
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';

import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { TRAIN_VARISI } from '../../src/features/sk-train/bildirim';
import { BOLGE_RET_NEDENLERI, YAYMA_ARALIKLARI } from '../../src/features/sk-train/train.schema';
import { trainSinyalBildirici, turOlayiPushMetni } from '../../src/features/sk-train/sunucu.isleri';
import { turZilBildirimi } from '../../src/features/sk-train/tur.service';
import { resetDatabase } from '../utils/resetDatabase';
import { SOZ_374_I18N_ONAYSIZ } from './soz-374.defter';

const KOK = path.resolve(__dirname, '../..');
const oku = (dil: 'en' | 'tr') => JSON.parse(fs.readFileSync(path.join(KOK, `src/content/sk/i18n/${dil}/train.json`), 'utf8')) as Record<string, string>;
const EN = oku('en');
const TR = oku('tr');
const yer = (s: string) => [...s.matchAll(/\{\{\s*(p\d+)\s*\}\}/g)].map((m) => m[1]).join(',');

/** İstemcinin (TI-2/3b/4) sunucudan beklediği anahtarlar → yer tutucu sayısı. */
const BEKLENEN: Record<string, number> = {
  'etiket.funding': 0,
  'etiket.teminattan': 0,
  'etiket.kisiselSure': 0,
  'etiket.ortalama': 0,
  'etiket.medyan': 0,
  'etiket.olcum': 1,
  // Blok 534 · iOS ERTESI_GUN (KARAR 139): yeni seferin açılış anı.
  'durum.yeniSeferAcilis': 1,
  'p02.risk': 0,
  'p02.kesme': 0,
  'p02.kesme.kapanis': 0,
  // Blok 166 çoğul: i18next v4 `_one/_other` (manifest › i18n.cogul, sayı = p1).
  'p02.olcum_one': 3,
  'p02.olcum_other': 3,
  'p02.kural': 1,
  'p02.kural.kanalTepe': 0,
  'p02.kural.kanalDip': 0,
  'p02.kural.seviye': 0,
  'p02.kural.kapanis': 0,
  'p02.kural.atr': 1,
  // Blok 530 · iOS P03 çağrı kartı (TI-3c): karar tuşları · aralık · puanlama n/5 · şart · sonuç · seçmediklerin.
  'p03.gir': 0,
  'p03.bekle': 0,
  'p03.gec': 0,
  'p03.secim': 0,
  'p03.secimYok': 0,
  'p03.izliyor': 0,
  'p03.aralikTepe': 0,
  'p03.aralikDip': 0,
  'p03.ortHacim': 1,
  'p03.puan': 2,
  'p03.sart': 0,
  'p03.sart.evet': 0,
  'p03.sart.hayir': 0,
  'p03.tuttu': 0,
  'p03.geriDondu': 0,
  'p03.almadigin': 0,
  'p03.girseydin': 0,
  // Blok 531 · iOS P04 bölge kartı (TI-3d): durum rozeti (wait = durum.bekliyor, held = p03.tuttu,
  // puanlama = p03.puan — mevcut anahtarlar yeniden yazılmadı) · taraf · çizim reddi details.neden · ipucu · satırlar.
  'p04.durum.eval': 0,
  'p04.durum.broken': 0,
  'p04.durum.flat': 0,
  'p04.durum.expired': 0,
  'p04.taraf.S': 0,
  'p04.taraf.R': 0,
  'p04.ret.MAXZ': 0,
  'p04.ret.FIYATI_KAPSIYOR': 0,
  'p04.ret.FIYATA_YAKIN': 1,
  'p04.ret.TUR_DOLU': 0,
  'p04.ciz': 0,
  'p04.dokun': 1,
  'p04.kalanSure': 1,
  'p04.donus': 1,
  'p04.izliyor': 0,
  'p04.bolge': 1,
  'yol.rozet': 0,
  'yol.rozet.kazanildi': 0,
  'yol.rozet.bekliyor': 0,
  'yol.rozet.dipnot': 0,
  'yol.rozet.a11y': 1,
  // Blok 534-c · iOS canlı görünür-durum (madde 4): pilot `data-en/data-tr` baytları birebir
  // (P01-T024:96/101/133 · P04-T013:595/597/606/607/611 · P05-T030:116/608).
  'etiket.canliSonuc': 0,
  'p01.rr': 0,
  'p01.rrNet': 0,
  'p04.tutmaEsigi': 0,
  'p04.kirilmaKapanisi': 0,
  'p04.uzaklik': 0,
  'p04.degdi': 0,
  'p04.uzaklasma': 0,
  'p05.gecikme': 0,
  'p05.stopIsarette': 0,
  'p05.stopSimdi': 0,
  'p05.riskSimdi': 0,
  // Blok 534-e · iOS karne/defter (madde 3): pilot baytları birebir
  // (P01-T024:145–162 · P05-T030:635/680–716 · P03-T014:179–191/622/774); `etiket.basaBasOrt` P01 + P05 ortak.
  'p01.defter': 0,
  'p01.kazanilanTur': 0,
  'etiket.basaBasOrt': 0,
  'p01.basaBasAtr': 0,
  'p01.girisAtrOrt': 0,
  'p01.tpOrt': 0,
  'p01.slOrt': 0,
  'p01.rrOrt': 0,
  'p05.sayilar': 0,
  'p05.giris': 0,
  'p05.isaretOtesiOrt': 0,
  'p05.gecikmeOrt': 0,
  'p05.stopOrt': 0,
  'p05.yakin': 0,
  'p05.kovalama': 0,
  'p05.yesil': 0,
  'p05.netROrt': 0,
  'p05.stopAtrOrt': 0,
  'p03.defter': 0,
  'p03.tablo.secim': 0,
  'p03.tablo.tuttu': 0,
  'p03.tablo.geriDondu': 0,
  'p03.tablo.net': 0,
  'p03.secilmedi': 0,
  'p03.brutNet': 0,
  'p03.bekleEngel': 0,
  'p03.bekleEngelGeri': 0,
  'p03.gecenGirseydin': 0,
  // Blok 534-e · Onay 160 orkestra kararı (rol kuralı: farklı rol ayrı anahtar): P03:187 kart başlığı (EN pilot baytı,
  // TR KARAR 49 + Onay 155 «Seçmediklerin») · kısa sütun GROSS/NET (P05-T030:687/689/706/708) · P05 BIRAK çizgisi (P05-T030:493/504).
  'p03.almadiginDefter': 0,
  'etiket.brutKisa': 0,
  'etiket.netKisa': 0,
  'p05.birak': 0,
  // Blok 534-d1 · iniş denetimi D1/D2: P05 defter satırı GECİK. · bıraktın (P05-T030:663-664) + BIRAKTIKTAN SONRA
  // en çok · son (P05-T030:652; canlı `birakSonrasiAtr` satırı aynı söz).
  'p05.gecikmeKisa': 0,
  'p05.biraktin': 0,
  'p05.birakSonrasi': 0,
  'p05.enCok': 0,
  'p05.son': 0,
  // Blok 534-d2 · yeniden iniş denetimi D3′: P05 defter satırında İŞARET ÖTESİ (`pastATR`; pilot karne P05-T030:703
  // «AVG PAST FLAG / ORT. İŞARET ÖTESİ»nin tekil hâli) + mum sayısı (`delayC`; P05-T030:647 `T('candles','mum')`).
  'p05.isaretOtesi': 0,
  // Blok 534-d3 · Onay 163 DÜZELT (EN «1 candles»): `p05.mum` → i18next v4 çoğul `_one/_other` (`p02.olcum` emsali,
  // `index.json › i18n.cogul` `train:p05.mum: p1`); sayı anahtarın içinde (`{{p1}}`), TR one = other «{{p1}} mum».
  'p05.mum_one': 1,
  'p05.mum_other': 1,
  // R3 kapanış ZAYIF #1 (Onay 193 EN): ders kartı süresi `kart.sure` → i18next çoğul, sayı = p2 (tur; P04'te 1 → «1 ROUND»).
  'kart.sure_one': 2,
  'kart.sure_other': 2,
  // P06 kapanış Z1 (TR + EN Onay 196, 8/8 ONAY): parçalı kalıbın kart süresi `yayma` — aralık başına çoğul anahtar, sayı = parça (p1;
  // pilot P06 kare 1 «7 DAYS · 1 SLICE A DAY» / «7 GÜN · GÜNDE 1 PARÇA»).
  'kart.yayma.1m_one': 1,
  'kart.yayma.1m_other': 1,
  'kart.yayma.1h_one': 1,
  'kart.yayma.1h_other': 1,
  'kart.yayma.4h_one': 1,
  'kart.yayma.4h_other': 1,
  'kart.yayma.1d_one': 1,
  'kart.yayma.1d_other': 1,
  // P07 kapanış K1 (Onay 205 ✅, EN + TR): tur başına kalıbın kart süresi, p1 = yaklaşık dakika (pilot P07:67).
  'kart.birTur': 1,
  // S-P08 (Onay 207 ✅ — TR 3 DÜZELT «likide»): kart bitişi + pozisyon ara hâlleri + funding zili (p1 = işaretli tutar).
  'kart.bitis.pozisyon': 0,
  'tasfiye.tasfiyeEdiliyor': 0,
  'tasfiye.fundingBekliyor': 0,
  'tasfiye.saatOturuyor': 0,
  'tasfiye.uyari': 0,
  'tasfiye.kisildi': 0,
  'tasfiye.red': 0,
  'tasfiye.olay.funding': 1,
  // S-P07 · §4 S7 (Onay 197: EN ONAY, TR DÜZELT «emir defteri»): likidite dolum zili — tur puanı / tavan (p1 / p2).
  'likidite.olay.dolum': 2,
  // Blok 534-d3 · orkestra K2 (tur başına görünüm pilotun tur başına çizdiği alanı çizer): P01 defter SÜRE sütunu
  // (P01-T024:694 `CK.t('TIME','SÜRE')`) + P05 kapanış kartı neden etiketi (P05-T030:625 `sebep(r)`, :635 kart başı;
  // `time` sayısı ders sabiti ROUND_MS, pilot `mmss`).
  'p01.sure': 0,
  'p05.sebep.stop': 0,
  'p05.sebep.target': 0,
  'p05.sebep.time': 1,
  // Blok 534-d4 · orkestra K2-1 (DENETIM-INIS-534-d3 K2-1): kaçırılan turun nedeni de kapanış kartı başında
  // (P05-T030:625 `back` / `expired`, :635; `close('missed', …)` :391-392); `expired` sayısı ders sabiti FLAG_MS, pilot `mmss`.
  'p05.sebep.back': 0,
  'p05.sebep.expired': 1,
  // Blok 534-d5 · orkestra Z: defter tur başlığı rozeti her dersin kendi pilot baytı. P05 kapanış kartı başı rozeti
  // (P05-T030:635: enter → GREEN/YEŞİL `p05.yesil` · RED/KIRMIZI, pass → LET GO/BIRAKTIN `p05.biraktin` büyük harf,
  // missed → NO DECISION/KARAR YOK) · P01 tur bileti rozeti (P01-T024:667 `CK.t(tk.res+' HIT', tk.res+' GELDİ')`, {{p1}} = TP/SL).
  'p05.kirmizi': 0,
  'p05.kararYok': 0,
  'p01.vurdu': 1,
  // Blok 534-d6 Ek (orkestra 534-d5 b): P01 AÇIK tur bileti rozeti LOCKED/KİLİTLİ (P01-T024:666 `rozet veri`) — defter başlığı.
  'p01.kilitli': 0,
  // Blok 536 · KARAR 140: P04 bölge VOID durumu (P04-T013:266 `stTxt` void) + olay cümleleri (P04-T013:561 `toast` eval ·
  // :566 void); `bolgeOlayCumlesi` `train:` anahtarı döner — {{p1}} bölge · {{p2}} değme fiyatı · {{p3}} puan mumu K.
  'p04.durum.void': 0,
  'p04.olay.degdi': 3,
  'p04.olay.void': 1,
  // X56-S · KARAR 140 emsali: P01 · P11 tur olay cümleleri (pilot kare 2 `#son2`; P01-T024:655-656 · P11-T130:613-616) —
  // `tpSlKapanisCumlesi` `train:` anahtarı döner: {{p1}} tur sırası · {{p2}} net · {{p3}} brüt (yalnız P11 `tpVurduEksi`).
  'p01.olay.tpVurdu': 2,
  'p01.olay.slVurdu': 2,
  'p01.olay.void': 1,
  'p11.olay.tpVurdu': 2,
  'p11.olay.tpVurduEksi': 3,
  'p11.olay.slVurdu': 2,
  'p11.olay.void': 1,
  // S-P06 · P06-PLAN §4 S4: parça dolumu zil cümlesi (`zamanaYaymaOlayZilleri`) — {{p1}} parça no · {{p2}} toplam · {{p3}} dolum fiyatı.
  'zamanaYayma.olay.parca': 3,
};

/** Pilotta TR = EN olan terim satırı (çeviri değil, terim): `R:R · NET` (P01-T024:101 `data-tr="R:R · NET"`) · `NET` (P05-T030:689 `T('NET','NET')`). */
// P11 (547 önerisi, orkestra 11-06): `p11.sutun.tpNet` «TP · NET» · `p11.voidSayisi` «VOID: {{p1}}» iki dilde aynı terim (P01 `rrNet` emsali; onaylı bayt, Onay 223).
const TERIM_AYNI = new Set(['p01.rrNet', 'etiket.netKisa', 'p11.sutun.tpNet', 'p11.voidSayisi']);

/**
 * Blok 530 · Onay 155 (`DENETIM-TR-ONAY-155-2026-10-27.md`, başka göz): 15 ONAY + 2 DÜZELT (p03.puan «PUANLANIYOR»,
 * p03.almadigin «SEÇMEDİKLERİN») → 17 satır `index.json › i18n.onaysiz.tr`den çıktı; onaylı bayt sha256[:12] ile
 * mühürlü (ters kural: bayt değişirse ya da satır deftere geri girerse kırmızı).
 */
const ONAY_155: Record<string, string> = {
  'p03.gir': '766ce74a244d',
  'p03.bekle': 'd9e8eaab0727',
  'p03.gec': '466367bfa714',
  'p03.secim': '294a0ce1e2e8',
  'p03.secimYok': '5ebb649a1736',
  'p03.izliyor': 'ee51df5dec1b',
  'p03.aralikTepe': 'aa057203c0de',
  'p03.aralikDip': 'db5b38d244b1',
  'p03.ortHacim': '7eab0aac9ab4',
  'p03.puan': 'b216b6be88db',
  'p03.sart': '91a1a431c934',
  'p03.sart.evet': 'c2ef130c75f6',
  'p03.sart.hayir': 'fe64f882626a',
  'p03.tuttu': '49285ae8e282',
  'p03.geriDondu': 'e006d8fb6751',
  'p03.almadigin': '7e01793f027a',
  'p03.girseydin': '34f81e546241',
};

/**
 * Blok 533 · Onay 157 (`DENETIM-TR-ONAY-157-2026-10-28.md`, başka göz): 2/2 ONAY, 0 DÜZELT → P03/P05 push başlığı
 * (kod içi `turOlayiPushMetni`, KARAR 138) onaylı baytta mühürlü (sha256[:12], ters kural).
 */
const ONAY_157: Record<string, string> = {
  'push.baslik.p03.cagri': 'cf83fefe5d71',
  'push.baslik.p05.isaret': 'fb1c1f31a943',
};

/**
 * Blok 534 · Onay 158 (`DENETIM-TR-ONAY-158-2026-10-29.md`, başka göz): 1/1 ONAY, 0 DÜZELT → ERTESI_GUN açılış satırı
 * onaylı baytta mühürlü (sha256[:12], ters kural: bayt değişir ya da satır `onaysiz.tr`ye dönerse kırmızı).
 */
const ONAY_158: Record<string, string> = {
  'durum.yeniSeferAcilis': '8b452c47c166',
};

/**
 * Blok 534-c · Onay 159 (`DENETIM-TR-ONAY-159-2026-10-29.md`, başka göz): 12/12 ONAY, 0 DÜZELT → 12 canlı görünür-durum
 * etiketi (pilot P01/P04/P05 baytı) `index.json › i18n.onaysiz.tr`den çıktı; onaylı bayt sha256[:12] ile mühürlü (ters kural).
 */
const ONAY_159: Record<string, string> = {
  'etiket.canliSonuc': 'b230c67de8a9',
  'p01.rr': 'f8aaca8b668c',
  'p01.rrNet': 'b3d42d38d515',
  'p04.tutmaEsigi': '9b57c4c605c5',
  'p04.kirilmaKapanisi': 'e54f8bdcaf0f',
  'p04.uzaklik': '6ce294b7a628',
  'p04.degdi': '9fef91648cdd',
  'p04.uzaklasma': 'e8ab4fa40014',
  'p05.gecikme': '7acd6ff01fa9',
  'p05.stopIsarette': '951737998941',
  'p05.stopSimdi': '447656c36ee9',
  'p05.riskSimdi': '7f91ca4540d1',
};

/**
 * Blok 534-f · Onay 161 (`DENETIM-TR-ONAY-161-2026-10-29.md`, başka göz): 4/4 ONAY, 0 DÜZELT → Onay 160 rol kararının
 * 4 etiketi (P03 kart başlığı · kısa GROSS/NET sütunu · P05 BIRAK çizgisi) `index.json › i18n.onaysiz.tr`den çıktı;
 * onaylı bayt sha256[:12] ile mühürlü (ters kural).
 */
const ONAY_161: Record<string, string> = {
  'p03.almadiginDefter': 'c8e5427b254d',
  'etiket.brutKisa': '9d71bca43a7c',
  'etiket.netKisa': 'e2ffa4f10657',
  'p05.birak': '40fe2df27993',
};

/**
 * Blok 536 d2 · Onay 169 (`DENETIM-TR-ONAY-169-2026-10-30.md`, başka göz): P04 bölge VOID olay cümlesi (KARAR 140, yalnız
 * 1m mum gelmeyince; pilot P04-T013:566 mumYok dalı) `index.json › i18n.onaysiz.tr`den çıktı; onaylı TR baytı sha256[:12]
 * ile mühürlü (okuyucuyla aynı, yeniden hesaplandı). EN «no points» (orkestra d2: ⓘ ve ders sözüyle tek söz).
 */
/**
 * S-P06 · Onay 189 (`DENETIM-TR-ONAY-189-2026-11-01.md`, başka göz): 1/1 ONAY, 0 DÜZELT → zamana-yayma parça dolumu zil
 * cümlesi (P06-PLAN §4 S4; pilotta yok, rozet «SLICE n / N»/«PARÇA n / N» sözü) `index.json › i18n.onaysiz.tr`den çıktı;
 * onaylı TR ve EN baytı sha256[:12] ile mühürlü (orkestranın verdiği değerlerle aynı, yeniden hesaplandı).
 */
const ONAY_189: Record<string, string> = { 'zamanaYayma.olay.parca': 'd81dead5842f' };
const ONAY_189_EN: Record<string, string> = { 'zamanaYayma.olay.parca': '43b38b241c46' };
// Onay 196 (`DENETIM-TR-ONAY-196-2026-11-01.md`): P06 Z1 ders kartı süresi `kart.yayma.*` 8/8 TR + 8/8 EN ONAY.
// Onay 197 (`DENETIM-INIS-SP07-2026-11-01.md`): P07 dolum zili; TR DÜZELT sonrası bayt (KARAR 57: yalın «defter» = ledger).
// Onay 205 (orkestra 2026-11-02): P07 K1 ders kartı süresi, pilot P07:67 baytları.
// Onay 207 (`DENETIM-INIS-SP08-2026-11-02.md`): S-P08 kart bitişi + pozisyon ara hâlleri + funding zili; TR 3 DÜZELT sonrası bayt.
const ONAY_207: Record<string, string> = {
  'tasfiye.tasfiyeEdiliyor': '21b138c0404a',
  'tasfiye.fundingBekliyor': 'c5419d212691',
  'tasfiye.saatOturuyor': 'a57d467d9781',
  'tasfiye.uyari': 'da2a1ea9a3f7',
  'tasfiye.kisildi': 'be411ca328ef',
  'tasfiye.red': '4e6f0b407d73',
  'tasfiye.olay.funding': '37f48579ff2f',
};
const ONAY_207_EN: Record<string, string> = {
  'tasfiye.tasfiyeEdiliyor': '008361f8b86e',
  'tasfiye.fundingBekliyor': '0a5cde9d0ed1',
  'tasfiye.saatOturuyor': 'c0b9b35c6008',
  'tasfiye.uyari': '5f39c9fb9491',
  'tasfiye.kisildi': '0e6973407e8c',
  'tasfiye.red': '539673ee4967',
  'tasfiye.olay.funding': 'f00bd9958a1f',
};
const ONAY_205: Record<string, string> = { 'kart.birTur': '582c357aeea8' };
const ONAY_205_EN: Record<string, string> = { 'kart.birTur': '0c780a757ea6' };
/** I-P09b Z2 · Onay 211 (`DENETIM-TR-ONAY-211-2026-11-02.md`): P09 karne seri satırı, 1/1 ONAY, bayt değişmedi. */
// Onay 212 B #5 DÜZELT (KARAR 65 c: EN «Daily Quests», TR «Günlük Görevler») ile yeniden bağlandı (eski 4519fc137de7 / ad0ca3e4789e).
const ONAY_211: Record<string, string> = { 'p09.seriSatiri': 'ab383b34a5ad' };
const ONAY_211_EN: Record<string, string> = { 'p09.seriSatiri': '9b6bc0ca980a' };
/**
 * S-P09-4 · Onay 212 (`DENETIM-TR-ONAY-212-2026-11-02.md`): 3 yeni anahtar (2 ONAY · `p09.sure.kapandi` DÜZELT «gündür») +
 * `p09.seriYok` yeniden onay (Onay 210 #64 DÜZELT, KARAR 60: bu rolde TR «seri» 0 → «Daily Streak»; EN aynen).
 */
const ONAY_212: Record<string, string> = {
  'durum.suresiDoldu': 'fa264a87a934',
  'p09.sure.hatirlat': 'a5737b478fa8',
  'p09.sure.kapandi': 'f707c4daee57',
  'p09.seriYok': '1eb1ed0502f6',
};
const ONAY_212_EN: Record<string, string> = {
  'durum.suresiDoldu': 'b0055e6950e4',
  'p09.sure.hatirlat': '2b9ec4102081',
  'p09.sure.kapandi': '420a420b1f3b',
  'p09.seriYok': 'ac5fbae02336',
};
/** I-P08c (548) · Onay 213 (`DENETIM-TR-ONAY-213-2026-11-02.md`): P08 ⓘ ikinci katman başlıkları, 2/2 ONAY, bayt değişmedi. */
const ONAY_213: Record<string, string> = { 'p08.seninki': '7e28a17a5270', 'p08.simdiAcarsan': '4ff6604f999d' };
const ONAY_213_EN: Record<string, string> = { 'p08.seninki': 'c57fd8c642e3', 'p08.simdiAcarsan': 'f9b50ffddbac' };
/**
 * Onay 215 (`DENETIM-TR-ONAY-215-2026-11-02.md`, KARAR 58 d: TR süre birimi sa · sn · dk · gün; «s» / «g» yok) — Server önce yazılır
 * (iOS ayna). `train:ikiplan.gun` «{{p1}}g {{p2}}» → «{{p1}} gün {{p2}}» (gövde/sayı, boşluklu küçük) · `m3:piyasa.grafik.1sa` «1S» → «1SA»
 * (tuş, bitişik büyük). EN değişmez.
 */
const ONAY_215: Record<string, string> = { 'train:ikiplan.gun': 'd0bd4ffe1874', 'm3:piyasa.grafik.1sa': '49a9b331b4ca' };
const ONAY_215_EN: Record<string, string> = { 'train:ikiplan.gun': '9c76d022fad1', 'm3:piyasa.grafik.1sa': '0166c7ec13e7' };
/** I-P09c D1 (546) · Onay 217 (`DENETIM-TR-ONAY-217-2026-11-02.md`): eski build'in tanımadığı ders kartı, 1/1 ONAY, bayt değişmedi. */
const ONAY_217: Record<string, string> = { 'kart.guncelle': '5014b9a07cb4' };
const ONAY_217_EN: Record<string, string> = { 'kart.guncelle': '5a4aa5536744' };
/** Onay 285 (b) (`DENETIM-TR-ONAY-285.md`, TF 2017 S16): kart bitiş satırı tek satıra punto küçültmeden sığar (bütçe 46 kr);
 *  Onay 207'nin `kart.bitis.pozisyon` satırı bu kayıtla yerini bıraktı (eski TR ad6020874959 · EN 2b0e52493adc). */
const ONAY_285: Record<string, string> = { 'kart.bitis.pozisyon': '385ce12680c8' };
const ONAY_285_EN: Record<string, string> = { 'kart.bitis.pozisyon': '82fb48d70b8a' };
const ONAY_197: Record<string, string> = { 'likidite.olay.dolum': '0e26f2c6227d' };
const ONAY_197_EN: Record<string, string> = { 'likidite.olay.dolum': 'ac60ae17086c' };
const ONAY_196: Record<string, string> = {
  'kart.yayma.1m_one': 'd9a90f1e47ba',
  'kart.yayma.1m_other': 'd9a90f1e47ba',
  'kart.yayma.1h_one': 'de52dee18538',
  'kart.yayma.1h_other': 'de52dee18538',
  'kart.yayma.4h_one': '32c1bccf52b1',
  'kart.yayma.4h_other': '32c1bccf52b1',
  'kart.yayma.1d_one': 'd2cfe373a043',
  'kart.yayma.1d_other': 'd2cfe373a043',
};
const ONAY_196_EN: Record<string, string> = {
  'kart.yayma.1m_one': '166856cd23f2',
  'kart.yayma.1m_other': '3c2c78d6ef27',
  'kart.yayma.1h_one': '2786077f2610',
  'kart.yayma.1h_other': '7affd75c2264',
  'kart.yayma.4h_one': 'c038fae356f7',
  'kart.yayma.4h_other': '1ec1bba5a260',
  'kart.yayma.1d_one': '6fc2610a1515',
  'kart.yayma.1d_other': '71cd732b9070',
};

/**
 * R3 kapanış ZAYIF #1 · Onay 193 (orkestra, yalnız EN tekil «ROUND»; TR baytı yok, kardeş «ROUNDS» önceden onaylı):
 * ders kartı süresi çoğulunun EN tekil satırı onaylı baytta sha256[:12] ile mühürlü (ters kural).
 */
const ONAY_193_EN: Record<string, string> = { 'kart.sure_one': 'fa81e7a9e5c2' };

const ONAY_169: Record<string, string> = {
  'p04.olay.void': '6a39afa98e1a',
};

/**
 * Blok 536 d1 · Onay 168 (`DENETIM-TR-ONAY-168-2026-10-30.md`, başka göz): 2/3 ONAY, 1 DÜZELT → P04 bölge VOID rozeti
 * (pilot P04-T013:266) ve «değdi» olay cümlesi (:561) `index.json › i18n.onaysiz.tr`den çıktı; onaylı TR baytı sha256[:12]
 * ile mühürlü (okuyucuyla aynı, yeniden hesaplandı). DÜZELT olan `p04.olay.void` yeni baytla defterde kalır (Onay 169).
 */
const ONAY_168: Record<string, string> = {
  'p04.durum.void': '1aca0daa5f50',
  'p04.olay.degdi': 'd3e3f71ff093',
};

/**
 * Blok 534-d7 · Onay 167 (`DENETIM-TR-ONAY-167-2026-10-29.md`, başka göz): 1/1 ONAY, 0 DÜZELT → P01 açık tur bileti rozeti
 * (pilot P01-T024:666 LOCKED/KİLİTLİ) `index.json › i18n.onaysiz.tr`den çıktı; onaylı TR baytı sha256[:12] ile mühürlü
 * (ters kural; okuyucuyla aynı, yeniden hesaplandı).
 */
const ONAY_167: Record<string, string> = {
  'p01.kilitli': '4f6287d1fc92',
};

/**
 * Blok 534-d6 · Onay 166 (`DENETIM-TR-ONAY-166-2026-10-29.md`, başka göz): 3/3 ONAY, 0 DÜZELT → orkestra Z'nin defter tur
 * rozeti ×3 (pilot P05-T030:635 RED/KIRMIZI · NO DECISION/KARAR YOK, P01-T024:667 `{{p1}} HIT`/`{{p1}} GELDİ`)
 * `index.json › i18n.onaysiz.tr`den çıktı; onaylı TR baytı sha256[:12] ile mühürlü (ters kural; okuyucuyla aynı, yeniden hesaplandı).
 */
const ONAY_166: Record<string, string> = {
  'p05.kirmizi': 'e8689e528095',
  'p05.kararYok': '10717d46f91e',
  'p01.vurdu': '66b2b3141c20',
};

/**
 * Blok 534-d5 · Onay 165 (`DENETIM-TR-ONAY-165-2026-10-29.md`, başka göz): 2/2 ONAY, 0 DÜZELT → orkestra K2-1'in P05
 * kaçırılan tur nedeni ×2 (pilot P05-T030:625 `back` / `expired` baytı) `index.json › i18n.onaysiz.tr`den çıktı; onaylı TR
 * baytı sha256[:12] ile mühürlü (ters kural; okuyucuyla aynı, yeniden hesaplandı).
 */
const ONAY_165: Record<string, string> = {
  'p05.sebep.back': '4bab29d9e3a2',
  'p05.sebep.expired': '506a7fc0345d',
};

/**
 * Blok 534-d4 · Onay 164 (`DENETIM-TR-ONAY-164-2026-10-29.md`, başka göz): 6/6 ONAY, 0 DÜZELT → Onay 163 EN çoğul
 * DÜZELT'inin `p05.mum_one/_other` satırı + orkestra K2'nin P01 SÜRE ve P05 neden ×3 etiketi (pilot P01-T024 / P05-T030
 * baytı) `index.json › i18n.onaysiz.tr`den çıktı; onaylı TR baytı sha256[:12] ile mühürlü (ters kural; okuyucuyla aynı).
 */
const ONAY_164: Record<string, string> = {
  'p05.mum_one': 'b06e475c2f81',
  'p05.mum_other': 'b06e475c2f81',
  'p01.sure': 'a0bc5aadc22e',
  'p05.sebep.stop': '6c29ea098de6',
  'p05.sebep.target': '3cc1efcf0e72',
  'p05.sebep.time': 'fde9de3364ea',
};

/**
 * Blok 534-d2 · Onay 163 (`DENETIM-TR-ONAY-163-2026-10-29.md`, başka göz): TR 2/2 ONAY (EN `p05.mum` çoğul DÜZELT ayrı
 * commit) → yeniden iniş denetimi D3′'nün P05 İŞARET ÖTESİ + mum etiketi `index.json › i18n.onaysiz.tr`den çıktı; onaylı TR
 * baytı sha256[:12] ile mühürlü (ters kural).
 */
const ONAY_163: Record<string, string> = {
  'p05.isaretOtesi': '2d12be9c3265',
  // Blok 534-d3 · orkestra K1: `p05.mum` (TR «mum», mühür f2d758f9e379) çıktı — anahtar EN çoğul DÜZELT'iyle
  // `p05.mum_one/_other`a bölündü; onaylı TR baytı «mum» iki yeni satırın içinde («{{p1}} mum») yaşar, onlar Onay 164'ü bekler.
};

/**
 * Blok 534-d1 · Onay 162 (`DENETIM-TR-ONAY-162-2026-10-29.md`, başka göz): 5/5 ONAY, 0 DÜZELT → iniş denetimi D1/D2'nin
 * 5 P05 defter/bırakış etiketi (pilot P05-T030 baytı) `index.json › i18n.onaysiz.tr`den çıktı; onaylı bayt sha256[:12]
 * ile mühürlü (ters kural).
 */
const ONAY_162: Record<string, string> = {
  'p05.gecikmeKisa': 'c6c2745a3ff2',
  'p05.biraktin': '5ad3b32e43f0',
  'p05.birakSonrasi': 'a5acb1f82554',
  'p05.enCok': 'eda0754eedce',
  'p05.son': '98aa66754825',
};

/**
 * Blok 534-e · Onay 160 (`DENETIM-TR-ONAY-160-2026-10-29.md`, başka göz): 28/28 ONAY, 0 DÜZELT → 28 karne/defter
 * etiketi (pilot P01/P03/P05 baytı) `index.json › i18n.onaysiz.tr`den çıktı; onaylı bayt sha256[:12] ile mühürlü (ters kural).
 */
const ONAY_160: Record<string, string> = {
  'p01.defter': '6139cc07890d',
  'p01.kazanilanTur': 'c2524e33a865',
  'etiket.basaBasOrt': '00172197579f',
  'p01.basaBasAtr': '7552991247c4',
  'p01.girisAtrOrt': 'de01ab2565b4',
  'p01.tpOrt': 'f226c5d96a25',
  'p01.slOrt': '30fb9ccf1d77',
  'p01.rrOrt': 'be7b327f24de',
  'p05.sayilar': 'fad2cb26e775',
  'p05.giris': 'b760dca5d48a',
  'p05.isaretOtesiOrt': 'c29370b1fe5e',
  'p05.gecikmeOrt': '4cd336a0bab9',
  'p05.stopOrt': '048de8520987',
  'p05.yakin': '9f199618c8e3',
  'p05.kovalama': '191f99ba9fde',
  'p05.yesil': '3f5d4ff837a5',
  'p05.netROrt': '82ddfee4289f',
  'p05.stopAtrOrt': 'fc6d1935c526',
  'p03.defter': '259c4d98be6a',
  'p03.tablo.secim': 'ee37d9c40b69',
  'p03.tablo.tuttu': '500ecd68b47f',
  'p03.tablo.geriDondu': 'de50a89a40a0',
  'p03.tablo.net': '57433c318b48',
  'p03.secilmedi': '1a1b34e4bdcb',
  'p03.brutNet': '40bec050bc49',
  'p03.bekleEngel': '0baf4feffc1f',
  'p03.bekleEngelGeri': '6f9890da3d4f',
  'p03.gecenGirseydin': '0666c2077698',
};

/**
 * Blok 531 · Onay 156 (`DENETIM-TR-ONAY-156-2026-10-28.md`, başka göz): 16/16 ONAY, 0 DÜZELT → 16 P04 satırı
 * `index.json › i18n.onaysiz.tr`den çıktı; onaylı bayt sha256[:12] ile mühürlü (ters kural).
 */
const ONAY_156: Record<string, string> = {
  'p04.durum.eval': 'cce9557b28ab',
  'p04.durum.broken': '081d35b03654',
  'p04.durum.flat': '67c63ad1cecd',
  'p04.durum.expired': 'b75664cd8211',
  'p04.taraf.S': '24b78212621c',
  'p04.taraf.R': '9aaf0a535536',
  'p04.ret.MAXZ': '786422d1f756',
  'p04.ret.FIYATI_KAPSIYOR': 'b4af0efd7194',
  'p04.ret.FIYATA_YAKIN': 'd99975eaa4b0',
  'p04.ret.TUR_DOLU': '169d84dadcd3',
  'p04.ciz': 'c43e33c54571',
  'p04.dokun': 'ff7aca880f40',
  'p04.kalanSure': 'af75657f416b',
  'p04.donus': '08c4b5f7e4f0',
  'p04.izliyor': 'e9666a17d636',
  'p04.bolge': 'b32a084b7d9c',
};

describe('E · train i18n etiketleri (S-train-etiket)', () => {
  it.each(Object.entries(BEKLENEN))('%s: EN + TR dolu, yer tutucu sayısı %i, iki dilde aynı', (k, n) => {
    expect([k, typeof EN[k], typeof TR[k]]).toEqual([k, 'string', 'string']);
    expect(EN[k]!.trim().length * TR[k]!.trim().length).toBeGreaterThan(0);
    expect([k, yer(EN[k]!).split(',').filter(Boolean).length]).toEqual([k, n]);
    expect([k, yer(TR[k]!)]).toEqual([k, yer(EN[k]!)]);
  });

  it('TR çeviridir: etiketler EN kopyası değil; KARAR 49 terimleri (fonlama · patika)', () => {
    const kopya = Object.keys(BEKLENEN).filter((k) => TR[k] === EN[k] && !TERIM_AYNI.has(k));
    expect(kopya).toEqual([]);
    expect(TR['etiket.funding']).toBe('FONLAMA');
    expect(EN['etiket.funding']).toBe('FUNDING');
    expect(TR['yol.rozet']).toMatch(/^PATİKA /);
  });

  it('onay 155: 17 P03 TR satırı onaylı baytta (sha256[:12]) ve onaysız defterde değil', () => {
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    expect(Object.fromEntries(Object.keys(ONAY_155).map((k) => [k, sha(TR[k] ?? '')]))).toEqual(ONAY_155);
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'));
    const defter: string[] = manifest.i18n.onaysiz.tr;
    expect(Object.keys(ONAY_155).filter((k) => defter.includes(`train:${k}`))).toEqual([]);
  });

  it('onay 157: P03/P05 push başlığı TR onaylı baytta (sha256[:12]); EN aynı', () => {
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    const an = new Date('2026-10-08T10:15:42Z');
    const p03 = turOlayiPushMetni('cagri', 'P03', 'LONG', 'BTCUSDT', an);
    const p05 = turOlayiPushMetni('isaret', 'P05', 'LONG', 'BTCUSDT', an);
    expect({ 'push.baslik.p03.cagri': sha(p03.tr.baslik), 'push.baslik.p05.isaret': sha(p05.tr.baslik) }).toEqual(ONAY_157);
    expect([p03.en.baslik, p05.en.baslik]).toEqual(['Train · range break', 'Train · move flagged']);
  });

  it('S-P16-M · P16 itki çağrısı push başlığı kendi metni (P16-PLAN §4 S13; Onay bekler); P03/P05 başlık ve gövde baytı aynı', () => {
    const an = new Date('2026-10-08T10:15:42Z');
    expect(turOlayiPushMetni('itki', 'P16', 'SHORT', 'ETHUSDT', an)).toEqual({
      en: { baslik: 'Train · impulse call', govde: 'P16 · SHORT ETHUSDT · until 10:15:42 UTC' },
      tr: { baslik: 'Train · itki çağrısı', govde: "P16 · SHORT ETHUSDT · 10:15:42 UTC'ye kadar" },
    });
    // KARAR 138 (orkestra 11-07): başlık i18n kataloğundan (`train:push.baslik.p16`), TR Onay 231'e dek onaysız defterde
    expect([EN['push.baslik.p16'], TR['push.baslik.p16']]).toEqual(['Train · impulse call', 'Train · itki çağrısı']);
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'));
    // S-P14-2dm: defterde başka dilimin onay bekleyen sözü olabilir (P14 548 eki) → bu iddia yalnız Onay 231'in üç satırına bakar.
    expect(manifest.i18n.onaysiz.tr.filter((k: string) => k.startsWith('train:push.baslik.') || k === 'train:p15.karne.bos')).toEqual([]); // Onay 231 ONAY (üç satır mühürlü, «onay 231»)
    expect(turOlayiPushMetni('cagri', 'P03', 'LONG', 'BTCUSDT', an)).toEqual({
      en: { baslik: 'Train · range break', govde: 'P03 · LONG BTCUSDT · until 10:15:42 UTC' },
      tr: { baslik: 'Train · kırılım', govde: "P03 · LONG BTCUSDT · 10:15:42 UTC'ye kadar" },
    });
    expect(turOlayiPushMetni('isaret', 'P05', 'LONG', 'BTCUSDT', an)).toEqual({
      en: { baslik: 'Train · move flagged', govde: 'P05 · LONG BTCUSDT · until 10:15 UTC' },
      tr: { baslik: 'Train · hareket işaretlendi', govde: "P05 · LONG BTCUSDT · 10:15 UTC'ye kadar" },
    });
  });

  it('R3 ZAYIF #1: kart.sure çoğulu tur sayısında (p2); EN one tekil ROUND, TR iki biçimde de onaylı tek bayt', () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8')).i18n;
    expect(manifest.cogul['train:kart.sure']).toBe('p2');
    expect('kart.sure' in EN || 'kart.sure' in TR).toBe(false); // taban anahtar katalogda kalmaz (çoğul kökü)
    expect([EN['kart.sure_one'], EN['kart.sure_other']]).toEqual(['{{p1}} CANDLES · {{p2}} ROUND', '{{p1}} CANDLES · {{p2}} ROUNDS']);
    // TR çoğul eki yok: iki satır da önceki onaylı bayt «{{p1}} MUM · {{p2}} TUR» (yeni TR baytı yok)
    expect([TR['kart.sure_one'], TR['kart.sure_other']]).toEqual(['{{p1}} MUM · {{p2}} TUR', '{{p1}} MUM · {{p2}} TUR']);
  });

  it('P06 Z1: kart.yayma anahtarları = YAYMA_ARALIKLARI × one/other; parçalı kalıbın her aralık seçeneği anahtarlı; pilot baytı 1d', () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8')).i18n;
    const anahtarlar = (d: Record<string, string>) => Object.keys(d).filter((k) => k.startsWith('kart.yayma.')).sort();
    const beklenen = YAYMA_ARALIKLARI.flatMap((a) => [`kart.yayma.${a}_one`, `kart.yayma.${a}_other`]).sort();
    expect([anahtarlar(EN), anahtarlar(TR)]).toEqual([beklenen, beklenen]);
    for (const a of YAYMA_ARALIKLARI) expect([a, manifest.cogul[`train:kart.yayma.${a}`]]).toEqual([a, 'p1']);
    // Ders sabiti ARALIKLAR (P06 `1m,1h,4h,1d`) ⊆ anahtar kümesi: kart hangi CFG_IV ile gelirse gelsin anahtarı var.
    const p06 = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/train/dersler/p06.json'), 'utf8'));
    expect(String(p06.sabitler.ARALIKLAR.deger).split(',').filter((a: string) => !(YAYMA_ARALIKLARI as readonly string[]).includes(a))).toEqual([]);
    expect([EN['kart.yayma.1d_other'], TR['kart.yayma.1d_other']]).toEqual(['{{p1}} DAYS · 1 SLICE A DAY', '{{p1}} GÜN · GÜNDE 1 PARÇA']);
    // TR satırları yazanındı; Onay 196 (okuyan) 8/8 ONAY → defterde değil (KARAR 81).
    expect(beklenen.filter((k) => manifest.onaysiz.tr.includes(`train:${k}`))).toEqual([]);
  });

  it('P07 K1 · onay 205: kart.birTur = pilot kart satırı (P07:67 «ONE ROUND» + «~1 MIN» / «BİR TUR» + «~1 DK»), sayı p1; mühürlü, defterde değil', () => {
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    expect([sha(TR['kart.birTur'] ?? ''), sha(EN['kart.birTur'] ?? '')]).toEqual([ONAY_205['kart.birTur'], ONAY_205_EN['kart.birTur']]);
    expect([EN['kart.birTur'], TR['kart.birTur']]).toEqual(['ONE ROUND ~{{p1}} MIN', 'BİR TUR ~{{p1}} DK']);
    // pilot `icerik/pilotlar/P07-A017-likidite.html:67`: `<dt data-en="ONE ROUND" data-tr="BİR TUR">` + `<dd data-en="~1 MIN" data-tr="~1 DK">`
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'));
    expect(manifest.i18n.onaysiz.tr).not.toContain('train:kart.birTur');
  });

  it('onay 207: S-P08 kart bitişi + ara hâller + funding zili TR (3 DÜZELT «likidasyon/likide», KARAR 57) + EN onaylı baytta; defterde değil', () => {
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    expect(Object.fromEntries(Object.keys(ONAY_207).map((k) => [k, sha(TR[k] ?? '')]))).toEqual(ONAY_207);
    expect(Object.fromEntries(Object.keys(ONAY_207_EN).map((k) => [k, sha(EN[k] ?? '')]))).toEqual(ONAY_207_EN);
    expect([TR['tasfiye.tasfiyeEdiliyor'], TR['tasfiye.uyari'], TR['tasfiye.red']]).toEqual(['LİKİDE EDİLİYOR…', 'Likidasyona bir saatlik aralıktan az kaldı.', 'Bu kaldıraç seni hemen likide eder.']);
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'));
    expect(Object.keys(ONAY_207).filter((k) => manifest.i18n.onaysiz.tr.includes(`train:${k}`))).toEqual([]);
  });

  it('onay 285 (b): kart bitiş satırı kısaldı (EN 43 · TR 35 karakter) — onaylı baytta; defterde değil', () => {
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    expect(Object.fromEntries(Object.keys(ONAY_285).map((k) => [k, sha(TR[k] ?? '')]))).toEqual(ONAY_285);
    expect(Object.fromEntries(Object.keys(ONAY_285_EN).map((k) => [k, sha(EN[k] ?? '')]))).toEqual(ONAY_285_EN);
    expect([EN['kart.bitis.pozisyon'].length, TR['kart.bitis.pozisyon'].length]).toEqual([43, 35]);
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'));
    expect(Object.keys(ONAY_285).filter((k) => manifest.i18n.onaysiz.tr.includes(`train:${k}`))).toEqual([]);
  });

  it('onay 210: P09 `train:` 85 satır (hata.BOX_CHANGED · kart.okuma_* · p09.*; `p09.seriYok` Onay 212\'de) TR (DÜZELT kart.okuma_one · p09.kilitli «KİLİTLİ»; TR one = other, Blok 166 I8) + EN mühürlü; onaysız defterde değil', () => {
    // `DENETIM-TR-ONAY-210-2026-11-02.md`: i18n 86 → 84 ONAY · 2 DÜZELT (düzeltilmiş bayt mühürde). Mühür = sha256[:12] of
    // JSON [[anahtar, değer], …] anahtar sırasıyla; satır eklenir/değişirse kırmızı (yeni Onay gerekir).
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    // `p09.seriSatiri` Onay 211'in, `p09.seriYok` + `p09.sure.*` Onay 212'nin (aşağıda); bu mühür 210'un kalan 85 satırı
    // (86'dan `p09.seriYok` çıktı → mühür yeniden hesaplandı; eski 47b54396d33a / 662161e806e1). P09 kümesi bugün 89.
    const p09 = (j: Record<string, string>) => Object.keys(j).filter((k) => (k.startsWith('p09.') && !(k in ONAY_211) && !(k in ONAY_212)) || k.startsWith('kart.okuma') || k === 'hata.BOX_CHANGED').sort();
    expect(p09(TR)).toEqual(p09(EN));
    expect(p09(TR)).toHaveLength(85);
    const muhur = (j: Record<string, string>) => sha(JSON.stringify(p09(j).map((k) => [k, j[k]])));
    expect([muhur(TR), muhur(EN)]).toEqual(['78ea4140ca3a', '99e849954eb8']);
    // TR one = other (Türkçede sayıdan sonra ad tekil; nöbet I8 · A7): DÜZELT baytı iki biçimde de, «HER BİRİ» düşer.
    expect([TR['kart.okuma_one'], TR['kart.okuma_other'], TR['p09.kilitli']]).toEqual(['{{p1}} OKUMA · KİLİTTEN ~{{p2}} SA SONRA PUANLANIR', '{{p1}} OKUMA · KİLİTTEN ~{{p2}} SA SONRA PUANLANIR', 'KİLİTLİ']);
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'));
    expect(p09(TR).filter((k) => manifest.i18n.onaysiz.tr.includes(`train:${k}`))).toEqual([]);
  });

  it('onay 211 (+ 212 DÜZELT): P09 karne seri satırı (I-P09b Z2) TR + EN onaylı baytta; P09 kümesi 89 satır, hiçbiri onaysız defterde değil', () => {
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    expect(Object.fromEntries(Object.keys(ONAY_211).map((k) => [k, sha(TR[k] ?? '')]))).toEqual(ONAY_211);
    expect(Object.fromEntries(Object.keys(ONAY_211_EN).map((k) => [k, sha(EN[k] ?? '')]))).toEqual(ONAY_211_EN);
    expect([EN['p09.seriSatiri'], TR['p09.seriSatiri']]).toEqual(['Gold · counts for Daily Quests and the season.', 'Gold · Günlük Görevler ve sezona yazıldı.']);
    const hepsi = (j: Record<string, string>) => Object.keys(j).filter((k) => k.startsWith('p09.') || k.startsWith('kart.okuma') || k === 'hata.BOX_CHANGED').sort();
    expect(hepsi(TR)).toEqual(hepsi(EN));
    expect(hepsi(TR)).toHaveLength(89); // Onay 210 (85) + Onay 211 (1) + Onay 212 P09 (3: seriYok · sure.hatirlat · sure.kapandi)
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'));
    expect(hepsi(TR).filter((k) => manifest.i18n.onaysiz.tr.includes(`train:${k}`))).toEqual([]);
  });

  it('onay 212: S-P09-4 süre satırları + `durum.suresiDoldu` + `p09.seriYok` yeniden onay — TR + EN onaylı baytta; onaysız defterde değil', () => {
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    expect(Object.fromEntries(Object.keys(ONAY_212).map((k) => [k, sha(TR[k] ?? '')]))).toEqual(ONAY_212);
    expect(Object.fromEntries(Object.keys(ONAY_212_EN).map((k) => [k, sha(EN[k] ?? '')]))).toEqual(ONAY_212_EN);
    expect([TR['durum.suresiDoldu'], TR['p09.sure.kapandi'], TR['p09.seriYok']]).toEqual([
      'SÜRESİ DOLDU',
      'Tur {{p1}}/3 okumayla kapandı: {{p2}} gündür yeni okuma yok. Daily Streak vermez.',
      'Bir okumanın mum kaydı eksikti. Bu tur Daily Streak vermez.',
    ]);
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'));
    expect(Object.keys(ONAY_212).filter((k) => manifest.i18n.onaysiz.tr.includes(`train:${k}`))).toEqual([]);
  });

  it('onay 213: P08 ⓘ ikinci katman başlıkları (I-P08c) TR + EN onaylı baytta (pilot P08-T004 sheetHTML :296 · :305); onaysız defterde değil', () => {
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    expect(Object.fromEntries(Object.keys(ONAY_213).map((k) => [k, sha(TR[k] ?? '')]))).toEqual(ONAY_213);
    expect(Object.fromEntries(Object.keys(ONAY_213_EN).map((k) => [k, sha(EN[k] ?? '')]))).toEqual(ONAY_213_EN);
    expect(Object.keys(ONAY_213).map((k) => [k, EN[k], TR[k]])).toEqual([
      ['p08.seninki', 'YOURS', 'SENİNKİ'],
      ['p08.simdiAcarsan', 'IF YOU OPEN NOW', 'ŞİMDİ AÇARSAN'],
    ]);
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'));
    expect(Object.keys(ONAY_213).filter((k) => manifest.i18n.onaysiz.tr.includes(`train:${k}`))).toEqual([]);
  });

  it('onay 215: KARAR 58 d süre birimi — `ikiplan.gun` «{{p1}} gün {{p2}}» · m3 tuş «1SA» TR + EN onaylı baytta; onaysız defterde değil', () => {
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    const grup = (dil: string, g: string): Record<string, string> => JSON.parse(fs.readFileSync(path.join(KOK, `src/content/sk/i18n/${dil}/${g}.json`), 'utf8'));
    const deger = (dil: string, tam: string) => grup(dil, tam.split(':')[0]!)[tam.slice(tam.indexOf(':') + 1)] ?? '';
    expect(Object.fromEntries(Object.keys(ONAY_215).map((k) => [k, sha(deger('tr', k))]))).toEqual(ONAY_215);
    expect(Object.fromEntries(Object.keys(ONAY_215_EN).map((k) => [k, sha(deger('en', k))]))).toEqual(ONAY_215_EN);
    expect(Object.keys(ONAY_215).map((k) => [k, deger('en', k), deger('tr', k)])).toEqual([
      ['train:ikiplan.gun', '{{p1}}d {{p2}}', '{{p1}} gün {{p2}}'],
      ['m3:piyasa.grafik.1sa', '1H', '1SA'],
    ]);
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'));
    expect(Object.keys(ONAY_215).filter((k) => manifest.i18n.onaysiz.tr.includes(k))).toEqual([]);
  });

  it('onay 217: eski build\'in tanımadığı ders kartı (I-P09c D1) TR + EN onaylı baytta; canlı dil (suçlama yok); onaysız defterde değil', () => {
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    expect(Object.fromEntries(Object.keys(ONAY_217).map((k) => [k, sha(TR[k] ?? '')]))).toEqual(ONAY_217);
    expect(Object.fromEntries(Object.keys(ONAY_217_EN).map((k) => [k, sha(EN[k] ?? '')]))).toEqual(ONAY_217_EN);
    expect(Object.keys(ONAY_217).map((k) => [k, EN[k], TR[k]])).toEqual([['kart.guncelle', 'UPDATE THE APP TO PLAY THIS LESSON', 'BU DERS İÇİN UYGULAMAYI GÜNCELLE']]);
    for (const k of Object.keys(ONAY_217)) expect(`${EN[k]} ${TR[k]}`).not.toMatch(/OLD|ESKİ|OUTDATED|UNSUPPORTED|DESTEKLENMİYOR|ERROR|HATA|CAN'T|CANNOT|YAPAMAZ/i);
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'));
    expect(Object.keys(ONAY_217).filter((k) => manifest.i18n.onaysiz.tr.includes(`train:${k}`))).toEqual([]);
  });

  it('onay 220: P10 (S-P10-1) 63 satır TR + EN onaylı baytta (tek mühür; `p10.ort` DÜZELT «ORT.»); onaydan sonra değişen 2 satır Onay 220 ek ile ayrı mühürde', () => {
    // `DENETIM-TR-ONAY-220-2026-11-05.md`: 64 ONAY · 1 DÜZELT. Mühür = sha256[:12] of JSON [[anahtar, değer], …] anahtar sırasıyla
    // (ONAY_210 biçimi); satır eklenir/değişirse kırmızı. `p10.yukleniyor` · `p10.voidAciklama` onaydan SONRA KARAR 121 (`ek_391`
    // «coinin» → «coin için») ile değişti → mühür dışında, onaysız defterde (yazan onaylamaz, KARAR 81 c).
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    const BEKLER = ['p10.voidAciklama', 'p10.yukleniyor'];
    /** P10 K2: kardeş baytı P09'dan (yeni bayt değil, Onay 220 ek); 63'lük mühürde değil, aşağıda kardeşe eşit. */
    const KARDES: Record<string, string> = { 'p10.kilitleniyor': 'p09.kilitleniyor' };
    /**
     * P10 KUYRUK K10 (546): `p10.karne.bos` i18next çoğuluna geçti (`kart.sure` emsali; çıplak kök katalogda kalmaz). Mühür
     * kökü = `_other` (onaylı bayt AYNEN, yeni bayt değil); `_one` mühürde değil, aşağıda ayrıca (EN yeni bayt yalnız «guess»).
     */
    const COGUL = ['p10.karne.bos'];
    const kok = (j: Record<string, string>) =>
      Object.fromEntries(Object.entries(j).filter(([k]) => !COGUL.some((c) => k === `${c}_one`)).map(([k, v]) => [COGUL.find((c) => k === `${c}_other`) ?? k, v]));
    /**
     * P10 KUYRUK K23 (orkestra 11-06): TR alt satır başlığın tekrarıydı (`p10.tahminYok` «HENÜZ TAHMİN YOK» ↔ `p10.defter.bos`
     * «Henüz tahmin yok.»; EN iki ayrı söz). Yeni TR baytı yazan onaylamadı (KARAR 81 c) → Onay 222 (`DENETIM-TR-ONAY-222.md`,
     * başka göz): 1/1 ONAY, bayt aynen → ayrı mühür `ONAY_222`, defter boş. 63'lük mühür bu satırın Onay 220'de ONAYlanan ESKİ
     * baytıyla hesaplanır (öteki 62 satır aynen).
     */
    const ONAY_222: Record<string, string> = { 'p10.defter.bos': 'b6f8ae678eb9' };
    const SONRA_DEGISEN_TR: Record<string, string> = { 'p10.defter.bos': 'Henüz tahmin yok.' };
    const [TRk, ENk] = [{ ...kok(TR), ...SONRA_DEGISEN_TR }, kok(EN)];
    const p10 = (j: Record<string, string>) =>
      Object.keys(j).filter((k) => (k.startsWith('p10.') || k.startsWith('kart.tahmin') || k === 'hata.PENCERE_ESKI') && !BEKLER.includes(k) && !(k in KARDES)).sort();
    expect(p10(TRk)).toEqual(p10(ENk));
    expect(p10(TRk)).toHaveLength(63);
    const muhur = (j: Record<string, string>) => sha(JSON.stringify(p10(j).map((k) => [k, j[k]])));
    expect([muhur(TRk), muhur(ENk)]).toEqual(['ac81e2351692', 'd9b3dfe8549b']);
    expect([TR['p10.ort'], TR['kart.tahmin_other'], TR['p10.isabetOrani']]).toEqual(['ORT.', '{{p1}} TAHMİN · GÜNLÜK KAPANIŞ', 'İSABET ORANI']);
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'));
    expect(p10(TRk).filter((k) => manifest.i18n.onaysiz.tr.includes(`train:${k}`))).toEqual([]);
    expect(Object.fromEntries(Object.keys(ONAY_222).map((k) => [k, sha(TR[k] ?? '')]))).toEqual(ONAY_222);
    // K23: başlık ve alt satır ayrı söz (rol farkı: başlık kısa büyük harf, alt satır açıklayıcı cümle); EN değişmez.
    expect([TR['p10.tahminYok'], TR['p10.defter.bos'], EN['p10.tahminYok'], EN['p10.defter.bos']]).toEqual(['HENÜZ TAHMİN YOK', 'Henüz bir tahmin kilitlemedin.', 'NO GUESS YET', 'No guesses yet.']);
    expect(TR['p10.defter.bos']!.toLocaleUpperCase('tr').replace(/\.$/, '')).not.toBe(TR['p10.tahminYok']);
    // K10 çoğul: kök katalogda yok · sayı p1 · EN one tekil «guess» (other'dan tek fark) · TR one = other (yeni TR baytı yok).
    expect([manifest.i18n.cogul['train:p10.karne.bos'], 'p10.karne.bos' in EN || 'p10.karne.bos' in TR]).toEqual(['p1', false]);
    expect(EN['p10.karne.bos_one']).toBe('No round finished yet. Rewards come after {{p1}} measured guess.');
    expect(EN['p10.karne.bos_other']!.replace('measured guesses.', 'measured guess.')).toBe(EN['p10.karne.bos_one']);
    expect(TR['p10.karne.bos_one']).toBe(TR['p10.karne.bos_other']);
    expect(manifest.i18n.onaysiz.tr.filter((k: string) => k.startsWith('train:p10.karne.bos'))).toEqual([]);
    expect([TR['p10.yukleniyor'], TR['p10.voidAciklama']].join(' ')).not.toMatch(/\bcoin(in|i|ler)\b/);
    // Onay 220 ek (2 satır, aynı denetim dosyasının sonu): onaydan sonra değişen iki satır bayt aynen ONAY → ayrı mühür, defter boş.
    const EK: Record<string, [string, string]> = { 'p10.voidAciklama': ['c560d01ad794', 'bc2e19fdb527'], 'p10.yukleniyor': ['4604a80b8d67', '76e83e3988f2'] };
    expect(Object.fromEntries(BEKLER.map((k) => [k, [sha(TR[k] ?? ''), sha(EN[k] ?? '')]]))).toEqual(EK);
    // K23 Onay 222 ONAY · S-P11-1 Onay 223 ONAY → defterde P10 sözü yok (S-P14-1: P14 sözleri kendi Onay'larını bekler; bu test yalnız P10'u sayar)
    expect(manifest.i18n.onaysiz.tr.filter((k: string) => k.startsWith('train:p10.'))).toEqual([]);
    // P10 K2 (plan :150 ara hâl 5): tuş meşgul sözü P09'un onaylı baytıyla birebir — rol tek söz (KARAR 57).
    for (const [k, kardes] of Object.entries(KARDES)) {
      expect([k, EN[k], TR[k]]).toEqual([k, EN[kardes], TR[kardes]]);
      expect([EN[k], TR[k]]).toEqual(['LOCKING…', 'KİLİTLENİYOR…']);
    }
  });

  it('onay 248: P17 (S-P17-1) 64 satır TR + EN onaylı baytta (tek mühür; iki ret satırı P04 sözüne hizalı, S-P17-1m); defter boş', () => {
    // `DENETIM-TR-ONAY-248.md` (başka göz): 62/64 aynen, `p17.ret.FIYATI_KAPSIYOR` · `p17.ret.FIYATA_YAKIN` P04 rolüne hizalandı (EN+TR).
    // Mühür = sha256[:12] of JSON [[anahtar, değer], …] anahtar sırasıyla (bütün `p17.*`).
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    const ks = Object.keys(EN).filter((k) => k.startsWith('p17.')).sort();
    expect(ks).toHaveLength(64);
    const muhur = (j: Record<string, string>) => sha(JSON.stringify(ks.map((k) => [k, j[k]])));
    expect([muhur(TR), muhur(EN)]).toEqual(['7d91a2dd1570', '6dffd1433074']);
    expect([EN['p17.ret.FIYATI_KAPSIYOR'], TR['p17.ret.FIYATI_KAPSIYOR']]).toEqual(['The zone covers the live price. Mark it above or below.', 'Bölge canlı fiyatı içine alıyor. Fiyatın üstüne ya da altına işaretle.']);
    expect([EN['p17.ret.FIYATA_YAKIN'], TR['p17.ret.FIYATA_YAKIN']]).toEqual(['Too close to the live price. Leave at least {{p1}} ATR.', 'Canlı fiyata çok yakın. En az {{p1}} ATR boşluk bırak.']);
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'));
    expect(manifest.i18n.onaysiz.tr.filter((k: string) => k.startsWith('train:p17.'))).toEqual([]);
  });

  it('onay 247: P16 karne bekleme satırı `p16.karakter.bekliyor` (S-P16-3) TR + EN onaylı baytta (tek mühür, pilot baytı); defter boş', () => {
    // `DENETIM-TR-ONAY-247.md` (başka göz): 1/1 ONAY, bayt aynen. Mühür = sha256[:12] of JSON [[anahtar, değer], …].
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    const ks = ['p16.karakter.bekliyor'];
    const muhur = (j: Record<string, string>) => sha(JSON.stringify(ks.map((k) => [k, j[k]])));
    expect([muhur(TR), muhur(EN)]).toEqual(['e2b4a8d263f0', '45813f417473']);
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'));
    // S-P18-2: defterde yeni (başka onayın) satırları olabilir; bu mührün satırları defterde değil.
    expect(manifest.i18n.onaysiz.tr.filter((k: string) => ks.includes(k.replace(/^train:/, '')))).toEqual([]);
  });

  it('onay 255: P18 kart olay zilleri + VOID offline + okuma harfleri (X63) 5 satır TR + EN onaylı baytta (tek mühür); defter boş', () => {
    // `DENETIM-TR-ONAY-255.md` (başka göz): 5/5 ONAY, bayt düzeltmesi yok. Mühür = sha256[:12] of JSON [[anahtar, değer], …] liste sırasıyla.
    // Onay 243 mührü (54 satır) bu beşini dışarıda tutar (`p18.olay.*` · `p18.void.offline` · `p18.okumaKisa`); mühürleri ayrı.
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    const ks = ['p18.olay.nodata', 'p18.olay.offline', 'p18.olay.secilmedi', 'p18.void.offline', 'p18.okumaKisa'];
    const muhur = (j: Record<string, string>) => sha(JSON.stringify(ks.map((k) => [k, j[k]])));
    expect([muhur(TR), muhur(EN)]).toEqual(['9aef67d30514', '4e591f25ccf1']);
    // Okuyucu notu (rol): olay satırı ile VOID kart satırı aynı gövde («canlı akış koptu, çağrı zamanlanamadı»).
    expect([TR['p18.olay.offline']!.endsWith('canlı akış koptu, çağrı zamanlanamadı. VOID, puan yok.'), TR['p18.void.offline']]).toEqual([true, 'VOID: canlı akış koptu, çağrı zamanlanamadı. Puan yok.']);
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'));
    const bu = (k: string) => ks.includes(k.replace(/^train:/, ''));
    expect([manifest.i18n.onaysiz.tr.filter(bu), SOZ_374_I18N_ONAYSIZ.filter(bu)]).toEqual([[], []]);
  });

  it('onay 250: P18 ret kodu satırları + süre tavanı zilleri (S-P18-2) 4 satır TR + EN onaylı baytta (tek mühür); aynı rolün iki anahtarı bayt aynı; defter boş', () => {
    // `DENETIM-TR-ONAY-250.md` (başka göz): 4/4 ONAY, bayt düzeltmesi yok. Mühür = sha256[:12] of JSON [[anahtar, değer], …] liste sırasıyla.
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    const ks = ['hata.KART_ACIK', 'hata.PENCERE_KULLANILDI', 'p18.sure.hatirlat', 'p18.sure.kapandi'];
    const muhur = (j: Record<string, string>) => sha(JSON.stringify(ks.map((k) => [k, j[k]])));
    expect([muhur(TR), muhur(EN)]).toEqual(['6a7605d18c3b', 'b1f2f60ead9e']);
    // Okuyucu önerisi (Onay 250): 409 ret satırı ile kart ekranındaki ret satırı aynı rol → iki dilde bayt aynı (ayrı düzeltilemez).
    for (const j of [TR, EN]) {
      expect([j['hata.PENCERE_KULLANILDI'], j['hata.KART_ACIK']]).toEqual([j['p18.red.pencereKullanildi'], j['p18.red.kartAcik']]);
    }
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'));
    const bu = (k: string) => ks.includes(k.replace(/^train:/, ''));
    expect([manifest.i18n.onaysiz.tr.filter(bu), SOZ_374_I18N_ONAYSIZ.filter(bu)]).toEqual([[], []]);
  });

  it('onay 271: eşzamanlı tur isteğinin cevabı `hata.ESZAMANLI` (X58 N2) TR + EN okuyucunun baytında; iki defterde de değil', () => {
    // `DENETIM-TR-ONAY-271.md` (başka göz): DÜZELT — değişen şey sefer (anlık imzası seferin bütün turları), «bu arada» = sunucunun
    // «while deciding»i; okuyucunun baytı aynen. Cevap: 400 INVALID_DECISION · details.neden ESZAMANLI (`tur.service.ts` `turAc`).
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    const ks = ['hata.ESZAMANLI'];
    const muhur = (j: Record<string, string>) => sha(JSON.stringify(ks.map((k) => [k, j[k]])));
    expect([muhur(TR), muhur(EN)]).toEqual(['42e375398a01', '071f886b9233']);
    expect([TR['hata.ESZAMANLI'], EN['hata.ESZAMANLI']]).toEqual(['Sefer bu arada değişti. Hiçbir şey kaydedilmedi. Yeniden dene.', 'The campaign changed in the meantime. Nothing was saved. Try again.']);
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'));
    const bu = (k: string) => ks.includes(k.replace(/^train:/, ''));
    expect([manifest.i18n.onaysiz.tr.filter(bu), SOZ_374_I18N_ONAYSIZ.filter(bu)]).toEqual([[], []]);
  });

  it('onay 249: P01 · P11 tur olay cümleleri (X56-S) 7 satır TR + EN onaylı baytta (tek mühür, pilot kare 2 `#son2` baytı); defter boş', () => {
    // `DENETIM-TR-ONAY-249.md` (başka göz): 7/7 ONAY, bayt aynen. Mühür = sha256[:12] of JSON [[anahtar, değer], …] liste sırasıyla.
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    const ks = ['p01.olay.tpVurdu', 'p01.olay.slVurdu', 'p01.olay.void', 'p11.olay.tpVurdu', 'p11.olay.tpVurduEksi', 'p11.olay.slVurdu', 'p11.olay.void'];
    const muhur = (j: Record<string, string>) => sha(JSON.stringify(ks.map((k) => [k, j[k]])));
    expect([muhur(TR), muhur(EN)]).toEqual(['e40d9cb42b99', '88c66f822418']);
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'));
    // S-P18-2: defterde yeni (başka onayın) satırları olabilir; bu mührün satırları iki defterde de değil.
    const bu = (k: string) => ks.includes(k.replace(/^train:/, ''));
    expect([manifest.i18n.onaysiz.tr.filter(bu), SOZ_374_I18N_ONAYSIZ.filter(bu)]).toEqual([[], []]);
  });

  it('onay 242: P16 kart satırı + 5 ara hâl sözü (S-P16-1n) 7 satır TR + EN onaylı baytta (tek mühür, pilot baytı); defter boş', () => {
    // `DENETIM-TR-ONAY-242.md` (başka göz): 7/7 ONAY, düzeltme yok. Mühür = sha256[:12] of JSON [[anahtar, değer], …] liste sırasıyla.
    // EN `p16.kararMumu` «Decided at candle {{p1}}»: pilot EN «… of 12» I5 paritesi için toplamsız (TR baytı okunanla aynı).
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    const ks = ['kart.itki_one', 'kart.itki_other', 'p16.kapanisNotu', 'p16.okunuyor', 'p16.kararYok', 'p16.kararMumu', 'p16.cagri.satir'];
    const muhur = (j: Record<string, string>) => sha(JSON.stringify(ks.map((k) => [k, j[k]])));
    expect([muhur(TR), muhur(EN)]).toEqual(['eaa650fe9434', '842720b9fb10']);
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'));
    expect(ks.filter((k) => manifest.i18n.onaysiz.tr.includes(`train:${k}`))).toEqual([]);
    expect(manifest.i18n.onaysiz.tr.filter((k: string) => ks.includes(k.replace(/^train:/, '')))).toEqual([]); // S-P16-3: başka söz (karakter.bekliyor) defterde olabilir
  });

  it('onay 243: P18 (S-P18-1) 54 satır TR + EN onaylı baytta (tek mühür; iki TR düzeltmesi, `p18.bant` «yatay» adlı istisnası ONAY); defter boş', () => {
    // `DENETIM-TR-ONAY-243.md` (başka göz): 54 ONAY — 52 bayt aynen, `p18.red.pencereKullanildi` · `p18.red.kartAcik` TR düzeltildi (EN aynı).
    // Mühür = sha256[:12] of JSON [[anahtar, değer], …] anahtar sırasıyla.
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    // S-P18-2: `p18.sure.*` (süre tavanı zil satırları) ayrı TR Onay bekler; mühür Onay 243'ün 54 satırı.
    // X63: `p18.olay.*` · `p18.void.offline` · `p18.okumaKisa` ayrı TR Onay (255) bekler; Onay 243 kümesine girmez.
    // X200 (KARAR 155): `p18.siradaki` Onay 280 — kendi mührü (aşağıdaki test); Onay 243 mührü 54 satır kalır.
    const p18 = (j: Record<string, string>) => Object.keys(j).filter((k) => k.startsWith('p18.') && !k.startsWith('p18.sure.') && !k.startsWith('p18.olay.') && k !== 'p18.void.offline' && k !== 'p18.okumaKisa' && k !== 'p18.siradaki').sort();
    expect(p18(TR)).toEqual(p18(EN));
    expect(p18(TR)).toHaveLength(54);
    const muhur = (j: Record<string, string>) => sha(JSON.stringify(p18(j).map((k) => [k, j[k]])));
    expect([muhur(TR), muhur(EN)]).toEqual(['e4ac35ac34f9', 'b82e76072f36']);
    expect([TR['p18.red.pencereKullanildi'], TR['p18.red.kartAcik']]).toEqual(['Bu pencerenin kartı zaten var.', 'Bir kart zaten açık.']);
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'));
    expect(p18(TR).filter((k) => manifest.i18n.onaysiz.tr.includes(`train:${k}`))).toEqual([]);
  });

  it('onay 280: P18 (X200 · KARAR 155) `p18.siradaki` 1 satır TR + EN onaylı baytta (kendi mührü); defter boş; P18 toplamı 55', () => {
    // Orkestra bf459be8 2026-11-13 (DERSLER KARAR 155; `KARAR-NOTU-X200-P18-SEMBOL-2026-11-13.md`): iki bayt onaylı doğdu (Onay 278 emsali).
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    const muhur = (j: Record<string, string>) => sha(JSON.stringify([['p18.siradaki', j['p18.siradaki']]]));
    expect([TR['p18.siradaki'], EN['p18.siradaki']]).toEqual(['SIRADAKİ', 'NEXT']);
    expect([muhur(TR), muhur(EN)]).toEqual(['128247e7e55f', '9d246d2f6ba8']);
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'));
    expect(manifest.i18n.onaysiz.tr.includes('train:p18.siradaki')).toBe(false);
    const p18Hepsi = (j: Record<string, string>) => Object.keys(j).filter((k) => k.startsWith('p18.') && !k.startsWith('p18.sure.') && !k.startsWith('p18.olay.') && k !== 'p18.void.offline' && k !== 'p18.okumaKisa');
    expect([p18Hepsi(TR).length, p18Hepsi(EN).length]).toEqual([55, 55]); // Onay 243 (54) + Onay 280 (1)
  });

  it('onay 235: P16 (S-P16-1) 56 satır TR + EN onaylı baytta (tek mühür, pilot baytı); defter boş', () => {
    // `DENETIM-TR-ONAY-235.md` (başka göz): 56/56 ONAY, değişiklik yok. Mühür = sha256[:12] of JSON [[anahtar, değer], …] anahtar sırasıyla.
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    // S-P16-1n: kart/ara hâl sözleri Onay 235'ten sonra doğdu (pilot baytı, 546 bulgusu) → bu mührün dışında; kendi mührü Onay 242.
    const P16_1N = new Set(['p16.kapanisNotu', 'p16.okunuyor', 'p16.kararYok', 'p16.kararMumu', 'p16.cagri.satir', 'p16.karakter.bekliyor']); // S-P16-1n (Onay 242) + S-P16-3 (Onay 247): kendi mühürleri
    const p16 = (j: Record<string, string>) => Object.keys(j).filter((k) => k.startsWith('p16.') && !P16_1N.has(k)).sort();
    expect(p16(TR)).toEqual(p16(EN));
    expect(p16(TR)).toHaveLength(56);
    const muhur = (j: Record<string, string>) => sha(JSON.stringify(p16(j).map((k) => [k, j[k]])));
    expect([muhur(TR), muhur(EN)]).toEqual(['2a9cf8892345', 'b9546ab19246']);
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'));
    expect(p16(TR).filter((k) => manifest.i18n.onaysiz.tr.includes(`train:${k}`))).toEqual([]);
  });

  it('onay 231: P15 karne boş satırı + P15/P16 push başlıkları TR + EN onaylı baytta (tek mühür; «squeeze/sıkışma» KARAR 10 sapması kabul); defter boş', () => {
    // `DENETIM-TR-ONAY-231.md` (başka göz): 3/3 ONAY, değişiklik yok. Mühür = sha256[:12] of JSON [[anahtar, değer], …] anahtar sırasıyla.
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    const ks = ['p15.karne.bos', 'push.baslik.p15', 'push.baslik.p16'];
    const muhur = (j: Record<string, string>) => sha(JSON.stringify(ks.map((k) => [k, j[k]])));
    expect([muhur(TR), muhur(EN)]).toEqual(['3d30c3c92c1f', '28ba9959bb03']);
    expect([TR['push.baslik.p15'], TR['push.baslik.p16']]).toEqual(['Train · sıkışma kırılımı', 'Train · itki çağrısı']);
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'));
    expect(ks.filter((k) => manifest.i18n.onaysiz.tr.includes(`train:${k}`))).toEqual([]);
  });

  it('onay 227: P15 (S-P15-1) 53 satır TR + EN onaylı baytta (tek mühür; `p15.cevrimdisi` TR DÜZELT «verisi»); defter boş', () => {
    // `DENETIM-TR-ONAY-227.md` (başka göz): 53 ONAY, 1 bayt: «akışı» → «verisi» («akış» bu derste ölçülen sınıfın adı; ÇEVRİMDIŞI
    // hâli rozetle karışmasın). Mühür = sha256[:12] of JSON [[anahtar, değer], …] anahtar sırasıyla (ONAY_220 biçimi).
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    // S-P15-3a: `p15.karne.bos` Onay 227'den sonra doğdu (pilot baytı, iOS I-P15b) → mühür dışında, Onay 231'e dek onaysız defterde.
    const p15 = (j: Record<string, string>) => Object.keys(j).filter((k) => k.startsWith('p15.') && k !== 'p15.karne.bos').sort();
    expect(p15(TR)).toEqual(p15(EN));
    expect(p15(TR)).toHaveLength(53);
    const muhur = (j: Record<string, string>) => sha(JSON.stringify(p15(j).map((k) => [k, j[k]])));
    expect([muhur(TR), muhur(EN)]).toEqual(['0f16a6aaa25d', '1566f5a73c4b']);
    expect(TR['p15.cevrimdisi']).toBe('Canlı fiyat da zorla çıkış verisi de yok; çağrı açılmaz. Veri gelince nöbet sürer.');
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'));
    expect(p15(TR).filter((k) => manifest.i18n.onaysiz.tr.includes(`train:${k}`))).toEqual([]);
    // Onay 231 bekleyen tam liste (S-P15-3a): P15 karne boş satırı + P15 push başlığı (P16 başlığı S-P16-M ile gelir)
    expect(manifest.i18n.onaysiz.tr.filter((k: string) => k === 'train:p15.karne.bos' || k.startsWith('train:push.baslik.'))).toEqual([]); // Onay 231 ONAY
    expect([EN['p15.karne.bos'], TR['p15.karne.bos']]).toEqual(['No round finished yet. Rewards come after 5 counted breaks.', 'Henüz biten tur yok. Ödül 5 sayılan kırılımdan sonra gelir.']);
  });

  it('onay 223: P11 (S-P11-1) 38 satır TR + EN onaylı baytta (tek mühür); defter boş', () => {
    // `DENETIM-TR-ONAY-223.md` (başka göz): 38/38 ONAY, bayt aynen. Mühür = sha256[:12] of JSON [[anahtar, değer], …] anahtar
    // sırasıyla (ONAY_220 biçimi). EN `p11.kalan_one` + `_other` onaydan sonra KARAR (orkestra 11-06, «them» belirsizliği; iniş
    // denetimi: çift tutarlı) ile «your rounds» oldu — EN-only, TR değişmedi; mühür bugünkü EN baytıyla.
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    // X56-S: `p11.olay.*` Onay 223'ten sonra doğdu (pilot kare 2 `#son2` baytı, 547 bulgusu) → Onay 223 mührü dışında; kendi mührü «onay 249».
    const p11 = (j: Record<string, string>) => Object.keys(j).filter((k) => (k.startsWith('p11.') && !k.startsWith('p11.olay.')) || k.startsWith('kart.mumSecimi')).sort();
    expect(p11(TR)).toEqual(p11(EN));
    expect(p11(TR)).toHaveLength(38);
    const muhur = (j: Record<string, string>) => sha(JSON.stringify(p11(j).map((k) => [k, j[k]])));
    expect([muhur(TR), muhur(EN)]).toEqual(['3d125e863e55', '744f1dc2ca1b']);
    expect([TR['p11.ayniUcret'], EN['p11.kalan_one'], EN['p11.kalan_other'], TR['p11.kayitOkunuyor']]).toEqual([
      'Aynı ücret, başka stop mesafeleri',
      '{{p1}} round left. The ledger keeps your rounds across days.',
      '{{p1}} rounds left. The ledger keeps your rounds across days.',
      'Kaçan işlemler kayıttan okunuyor.',
    ]);
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'));
    expect(p11(TR).filter((k) => manifest.i18n.onaysiz.tr.includes(`train:${k}`))).toEqual([]);
  });

  it('onay 226: P12 (S-P12-1) 53 satır TR + EN onaylı baytta (tek mühür); defter boş', () => {
    // `DENETIM-TR-ONAY-226.md` (başka göz): 53/53 ONAY, değişiklik yok (pilot dışı satırlar gerekçeli: iki VoiceOver, `elleKapandi`,
    // `kalan` EN'i). Mühür = sha256[:12] of JSON [[anahtar, değer], …] anahtar sırasıyla (ONAY_223 biçimi).
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    // S-P12-2 `p12.void` (orkestra 11-07) Onay 226'dan sonra doğdu: mühür onun 53 satırını taşır; yeni satır kendi Onay'ını bekler.
    const p12 = (j: Record<string, string>) => Object.keys(j).filter((k) => k.startsWith('p12.') && k !== 'p12.void' && !k.startsWith('p12.cumle.')).sort();
    expect(p12(TR)).toEqual(p12(EN));
    expect(p12(TR)).toHaveLength(53);
    const muhur = (j: Record<string, string>) => sha(JSON.stringify(p12(j).map((k) => [k, j[k]])));
    expect([muhur(TR), muhur(EN)]).toEqual(['e69affb52a99', 'd9c586029f74']);
    expect([TR['p12.kapat'], TR['p12.tut'], TR['p12.tutma'], TR['p12.ayna'], TR['p12.kapaniyor']]).toEqual([
      'ŞİMDİ KAPAT', 'TUT', 'TUTMA', 'Kayıp aynası', 'Sonraki canlı işlemden kapanıyor…',
    ]);
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'));
    expect(p12(TR).filter((k) => manifest.i18n.onaysiz.tr.includes(`train:${k}`))).toEqual([]);
    expect([EN['p12.void'], TR['p12.void']]).toEqual(['VOID', 'VOID']) // KARAR 57 terim ailesi, iki dilde aynı bayt (mühür: onay 232)
  });

  it('onay 241: X20b P15 kart kapsam satırı etiketi `kart.akisKapsam` TR + EN onaylı baytta (tek mühür); pilot baytı; defterde değil', () => {
    // Onay 241 (`DENETIM-TR-ONAY-241.md`, başka göz): 1/1 ONAY, değişiklik yok (pilot P15-T099:88 `data-tr="ÖLÇÜM"`). ONAY_223 biçimi.
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    const ANAHTAR = ['kart.akisKapsam'];
    const muhur = (j: Record<string, string>) => sha(JSON.stringify(ANAHTAR.map((k) => [k, j[k]])));
    expect([muhur(TR), muhur(EN)]).toEqual(['f84bc4b1aecb', 'f1795cda1db8']);
    expect([EN['kart.akisKapsam'], TR['kart.akisKapsam']]).toEqual(['MEASURED', 'ÖLÇÜM']);
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'));
    expect(ANAHTAR.filter((k) => manifest.i18n.onaysiz.tr.includes(`train:${k}`))).toEqual([]);
  });

  it('onay 234: S-P12-3 kart sözleri (`kart.aynaYeri` + `.deger`, GENEL) TR + EN onaylı baytta (tek mühür); ayraç «›»; defterde değil', () => {
    // Onay 234 (`DENETIM-TR-ONAY-234.md`, başka göz): ONAY, ayraç «·» → «›» (aynı kartın «FUN › TERMINAL» satırıyla tek ayraç). ONAY_223 biçimi.
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    const ANAHTAR = ['kart.aynaYeri', 'kart.aynaYeri.deger'];
    const muhur = (j: Record<string, string>) => sha(JSON.stringify(ANAHTAR.map((k) => [k, j[k]])));
    expect([muhur(TR), muhur(EN)]).toEqual(['e907e33a6dda', '0aeb8f7d0c4d']);
    expect([EN['kart.aynaYeri.deger'], TR['kart.aynaYeri.deger']]).toEqual(['TRAIN › PROGRESS', 'TRAIN › İLERLEME']);
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'));
    expect(ANAHTAR.filter((k) => manifest.i18n.onaysiz.tr.includes(`train:${k}`))).toEqual([]);
  });

  it('onay 232: S-P12-2 üç satırı (`p12.void` + `p12.cumle.izleniyor_one/_other`) TR + EN onaylı baytta (tek mühür); defter boş', () => {
    // Onay 232 (`DENETIM-TR-ONAY-232.md`, başka göz): 3/3 ONAY, değişiklik yok (izleniyor pilot :515 bayt bayt). Mühür = sha256[:12]
    // of JSON [[anahtar, değer], …] anahtar sırasıyla (ONAY_223 / 226 biçimi).
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    const ANAHTAR = ['p12.cumle.izleniyor_one', 'p12.cumle.izleniyor_other', 'p12.void'];
    const muhur = (j: Record<string, string>) => sha(JSON.stringify(ANAHTAR.map((k) => [k, j[k]])));
    expect([muhur(TR), muhur(EN)]).toEqual(['2b969c2dc0fe', 'b4614efb7aff']);
    expect(TR['p12.cumle.izleniyor_one']).toBe(TR['p12.cumle.izleniyor_other']); // TR one = other (Blok 166)
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'));
    expect(ANAHTAR.filter((k) => manifest.i18n.onaysiz.tr.includes(`train:${k}`))).toEqual([]); // bu üç satır defterde değil (S-P12-3 kart sözleri Onay 234'te ayrı)
  });

  it('onay 197: likidite dolum zili TR (DÜZELT «emir defteri») + EN onaylı baytta (sha256[:12]) ve onaysız defterde değil', () => {
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    expect(Object.fromEntries(Object.keys(ONAY_197).map((k) => [k, sha(TR[k] ?? '')]))).toEqual(ONAY_197);
    expect(Object.fromEntries(Object.keys(ONAY_197_EN).map((k) => [k, sha(EN[k] ?? '')]))).toEqual(ONAY_197_EN);
    expect(TR['likidite.olay.dolum']).toContain('emir defterinden'); // yalın «defter» değil
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'));
    expect(manifest.i18n.onaysiz.tr).not.toContain('train:likidite.olay.dolum');
  });

  it('onay 196: kart.yayma TR + EN satırları onaylı baytta (sha256[:12])', () => {
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    expect(Object.fromEntries(Object.keys(ONAY_196).map((k) => [k, sha(TR[k] ?? '')]))).toEqual(ONAY_196);
    expect(Object.fromEntries(Object.keys(ONAY_196_EN).map((k) => [k, sha(EN[k] ?? '')]))).toEqual(ONAY_196_EN);
  });

  it('onay 193: ders kartı süresi EN tekil satırı (kart.sure_one «ROUND») onaylı baytta (sha256[:12])', () => {
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    expect(Object.fromEntries(Object.keys(ONAY_193_EN).map((k) => [k, sha(EN[k] ?? '')]))).toEqual(ONAY_193_EN);
  });

  it('onay 189: zamana-yayma parça zili TR + EN satırı onaylı baytta (sha256[:12]) ve onaysız defterde değil', () => {
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    expect(Object.fromEntries(Object.keys(ONAY_189).map((k) => [k, sha(TR[k] ?? '')]))).toEqual(ONAY_189);
    expect(Object.fromEntries(Object.keys(ONAY_189_EN).map((k) => [k, sha(EN[k] ?? '')]))).toEqual(ONAY_189_EN);
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'));
    const defter: string[] = manifest.i18n.onaysiz.tr;
    expect(Object.keys(ONAY_189).filter((k) => defter.includes(`train:${k}`))).toEqual([]);
  });

  it('onay 169: P04 bölge VOID olay cümlesi TR satırı onaylı baytta (sha256[:12]) ve onaysız defterde değil', () => {
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    expect(Object.fromEntries(Object.keys(ONAY_169).map((k) => [k, sha(TR[k] ?? '')]))).toEqual(ONAY_169);
    expect(EN['p04.olay.void']).toBe('{{p1}}: no price record for one minute. VOID, no points.');
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'));
    const defter: string[] = manifest.i18n.onaysiz.tr;
    expect(Object.keys(ONAY_169).filter((k) => defter.includes(`train:${k}`))).toEqual([]);
  });

  it('onay 168: P04 bölge VOID rozeti + değdi cümlesi TR satırı onaylı baytta (sha256[:12]) ve onaysız defterde değil', () => {
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    expect(Object.fromEntries(Object.keys(ONAY_168).map((k) => [k, sha(TR[k] ?? '')]))).toEqual(ONAY_168);
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'));
    const defter: string[] = manifest.i18n.onaysiz.tr;
    expect(Object.keys(ONAY_168).filter((k) => defter.includes(`train:${k}`))).toEqual([]);
  });

  it('onay 167: P01 açık tur bileti rozeti (p01.kilitli) TR satırı onaylı baytta (sha256[:12]) ve onaysız defterde değil', () => {
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    expect(Object.fromEntries(Object.keys(ONAY_167).map((k) => [k, sha(TR[k] ?? '')]))).toEqual(ONAY_167);
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'));
    const defter: string[] = manifest.i18n.onaysiz.tr;
    expect(Object.keys(ONAY_167).filter((k) => defter.includes(`train:${k}`))).toEqual([]);
  });

  it('onay 166: defter tur rozeti ×3 (p05.kirmizi · p05.kararYok · p01.vurdu) TR satırı onaylı baytta (sha256[:12]) ve onaysız defterde değil', () => {
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    expect(Object.fromEntries(Object.keys(ONAY_166).map((k) => [k, sha(TR[k] ?? '')]))).toEqual(ONAY_166);
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'));
    const defter: string[] = manifest.i18n.onaysiz.tr;
    expect(Object.keys(ONAY_166).filter((k) => defter.includes(`train:${k}`))).toEqual([]);
  });

  it('onay 165: P05 kaçırılan tur nedeni ×2 (back · expired) TR satırı onaylı baytta (sha256[:12]) ve onaysız defterde değil', () => {
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    expect(Object.fromEntries(Object.keys(ONAY_165).map((k) => [k, sha(TR[k] ?? '')]))).toEqual(ONAY_165);
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'));
    const defter: string[] = manifest.i18n.onaysiz.tr;
    expect(Object.keys(ONAY_165).filter((k) => defter.includes(`train:${k}`))).toEqual([]);
  });

  it('onay 164: P05 mum çoğulu + P01 SÜRE + P05 neden ×3 TR satırı onaylı baytta (sha256[:12]) ve onaysız defterde değil', () => {
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    expect(Object.fromEntries(Object.keys(ONAY_164).map((k) => [k, sha(TR[k] ?? '')]))).toEqual(ONAY_164);
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'));
    const defter: string[] = manifest.i18n.onaysiz.tr;
    expect(Object.keys(ONAY_164).filter((k) => defter.includes(`train:${k}`))).toEqual([]);
  });

  // Onay 164 NOT 4: başlık eskiden «+ mum» diyordu; `p05.mum` 534-d3'te `_one/_other`a bölündü, mührü ONAY_164'te.
  it('onay 163: P05 İŞARET ÖTESİ TR satırı onaylı baytta (sha256[:12]) ve onaysız defterde değil', () => {
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    expect(Object.fromEntries(Object.keys(ONAY_163).map((k) => [k, sha(TR[k] ?? '')]))).toEqual(ONAY_163);
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'));
    const defter: string[] = manifest.i18n.onaysiz.tr;
    expect(Object.keys(ONAY_163).filter((k) => defter.includes(`train:${k}`))).toEqual([]);
  });

  it('onay 162: 5 P05 defter/bırakış TR satırı onaylı baytta (sha256[:12]) ve onaysız defterde değil', () => {
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    expect(Object.fromEntries(Object.keys(ONAY_162).map((k) => [k, sha(TR[k] ?? '')]))).toEqual(ONAY_162);
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'));
    const defter: string[] = manifest.i18n.onaysiz.tr;
    expect(Object.keys(ONAY_162).filter((k) => defter.includes(`train:${k}`))).toEqual([]);
  });

  it('onay 161: 4 rol-ayrım TR satırı onaylı baytta (sha256[:12]) ve onaysız defterde değil', () => {
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    expect(Object.fromEntries(Object.keys(ONAY_161).map((k) => [k, sha(TR[k] ?? '')]))).toEqual(ONAY_161);
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'));
    const defter: string[] = manifest.i18n.onaysiz.tr;
    expect(Object.keys(ONAY_161).filter((k) => defter.includes(`train:${k}`))).toEqual([]);
  });

  it('onay 160: 28 karne/defter TR satırı onaylı baytta (sha256[:12]) ve onaysız defterde değil', () => {
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    expect(Object.fromEntries(Object.keys(ONAY_160).map((k) => [k, sha(TR[k] ?? '')]))).toEqual(ONAY_160);
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'));
    const defter: string[] = manifest.i18n.onaysiz.tr;
    expect(Object.keys(ONAY_160).filter((k) => defter.includes(`train:${k}`))).toEqual([]);
  });

  it('onay 159: 12 canlı görünür-durum TR satırı onaylı baytta (sha256[:12]) ve onaysız defterde değil', () => {
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    expect(Object.fromEntries(Object.keys(ONAY_159).map((k) => [k, sha(TR[k] ?? '')]))).toEqual(ONAY_159);
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'));
    const defter: string[] = manifest.i18n.onaysiz.tr;
    expect(Object.keys(ONAY_159).filter((k) => defter.includes(`train:${k}`))).toEqual([]);
  });

  it('onay 158: ERTESI_GUN açılış TR satırı onaylı baytta (sha256[:12]) ve onaysız defterde değil', () => {
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    expect(Object.fromEntries(Object.keys(ONAY_158).map((k) => [k, sha(TR[k] ?? '')]))).toEqual(ONAY_158);
    expect(EN['durum.yeniSeferAcilis']).toBe('A new campaign opens {{p1}} UTC.');
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'));
    const defter: string[] = manifest.i18n.onaysiz.tr;
    expect(Object.keys(ONAY_158).filter((k) => defter.includes(`train:${k}`))).toEqual([]);
  });

  it('onay 156: 16 P04 TR satırı onaylı baytta (sha256[:12]) ve onaysız defterde değil', () => {
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    expect(Object.fromEntries(Object.keys(ONAY_156).map((k) => [k, sha(TR[k] ?? '')]))).toEqual(ONAY_156);
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'));
    const defter: string[] = manifest.i18n.onaysiz.tr;
    expect(Object.keys(ONAY_156).filter((k) => defter.includes(`train:${k}`))).toEqual([]);
  });

  it('yasak sözcük yok: LOCKED/QUIZ/TRAIN STREAK (KARAR 60/61) · simulated/stale/bayat (canlı dil)', () => {
    // Blok 534-d6 Ek · ADLI İSTİSNA (orkestra 534-d5 b): `p01.kilitli` P01 AÇIK TUR BİLETİNİN rozeti (P01-T024:666
    // `CK.t('LOCKED','KİLİTLİ')`, `rozet veri`) — KARAR 60/61'in «Not yet:» DERS kilidi değil; yalnız bu anahtar dışarıda.
    const BILET_KILIDI = new Set(['p01.kilitli']);
    expect(EN['p01.kilitli']).toBe('LOCKED');
    expect(TR['p01.kilitli']).toBe('KİLİTLİ');
    const tum = Object.keys(BEKLENEN).filter((k) => !BILET_KILIDI.has(k)).flatMap((k) => [EN[k]!, TR[k]!]).join('\n');
    const YASAK = /\bLOCKED\b|\bQUIZ\b|TRAIN STREAK|simulat|\bstale\b|bayat|kilitli/i;
    expect(tum).not.toMatch(YASAK);
    // Blok 534-d7 (İ, Onay 167 NOT 3): JS `/i` noktalı İ'yi (U+0130) katlamaz — `/kilitli/i.test('KİLİTLİ')` false.
    // Aynı metin TR küçük harfe de çevrilip taranır (KİLİTLİ → kilitli, BAYAT → bayat); ilk tarama noktasız I'yı kapsar.
    expect(tum.toLocaleLowerCase('tr')).not.toMatch(YASAK);
  });

  it('P04 ret anahtarları = Server BOLGE_RET_NEDENLERI (her neden bir satır, fazla yok)', () => {
    const ret = Object.keys(EN).filter((k) => k.startsWith('p04.ret.')).map((k) => k.slice('p04.ret.'.length)).sort();
    expect(ret).toEqual([...BOLGE_RET_NEDENLERI].sort());
  });

  it('TR büyük harf İ: büyük harfli TR etiketinde noktasız I yalnız I/ı sözcüklerinde (WAKE İT kusuru yok)', () => {
    for (const k of Object.keys(BEKLENEN)) {
      const t = TR[k]!;
      if (t !== t.toLocaleUpperCase('tr')) continue; // yalnız büyük harfli etiketler
      expect([k, t]).toEqual([k, t.toLocaleUpperCase('tr')]);
    }
  });
});

describe('L · Train bildirimleri /train varışı taşır (S-train-link)', () => {
  const UID = 'te_link_u1';

  beforeAll(async () => {
    if (!redisClient.isOpen) await redisClient.connect();
    await resetDatabase();
    await prisma.user.create({
      data: { id: UID, username: UID, email: null, isGuest: true, identities: { anonymous: [UID] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') },
    });
  }, 120_000);

  afterAll(async () => {
    if (redisClient.isOpen) await redisClient.close();
    await prisma.$disconnect();
  });

  it('varış değeri iOS kabul kümesi biçiminde: "/train"', () => {
    expect(TRAIN_VARISI).toEqual({ deepLink: '/train' });
  });

  it('P02 sinyal penceresi: zil satırı (cihaz yok → push yok) deepLink "/train" taşır', async () => {
    await trainSinyalBildirici().sinyalPenceresiAcildi({
      userId: UID, turId: 't1', sinyalId: 'sg1', dersId: 'P02', yon: 'LONG', sembol: 'BTCUSDT', kisiselBitis: new Date('2026-10-08T10:15:00Z'),
    });
    const r = await prisma.notificationDelivery.findFirstOrThrow({ where: { userId: UID, dedupeKey: { endsWith: ':sinyal:sg1' } } });
    expect([r.deepLink, r.deviceTokenId]).toEqual(['/train', null]);
  });

  it('Blok 533 · KARAR 138: P03 çağrısı / P05 işareti zil satırı (olay:<turId>, deepLink "/train"; cihaz yok → push yok); metin olgu + gerçek son süre', async () => {
    const b = trainSinyalBildirici();
    await b.turOlayiAcildi!({ userId: UID, turId: 'tc1', dersId: 'P03', tur: 'cagri', yon: 'SHORT', sembol: 'ETHUSDT', bitis: new Date('2026-10-08T10:15:42Z') });
    await b.turOlayiAcildi!({ userId: UID, turId: 'ti1', dersId: 'P05', tur: 'isaret', yon: 'LONG', sembol: 'SOLUSDT', bitis: new Date('2026-10-08T10:30:00Z') });
    await b.turOlayiAcildi!({ userId: UID, turId: 'ti1', dersId: 'P05', tur: 'isaret', yon: 'LONG', sembol: 'SOLUSDT', bitis: new Date('2026-10-08T10:30:00Z') });
    const r = await prisma.notificationDelivery.findMany({ where: { userId: UID, dedupeKey: { contains: ':olay:' } }, orderBy: { dedupeKey: 'asc' } });
    expect(r.map((x) => [x.dedupeKey!.split(':').slice(-2).join(':'), x.deepLink, x.deviceTokenId, x.title, x.body])).toEqual([
      ['olay:tc1', '/train', null, 'Train · range break', 'P03 · SHORT ETHUSDT · until 10:15:42 UTC'],
      ['olay:ti1', '/train', null, 'Train · move flagged', 'P05 · LONG SOLUSDT · until 10:30 UTC'],
    ]);
    expect(turOlayiPushMetni('cagri', 'P03', 'LONG', 'BTCUSDT', new Date('2026-10-08T10:15:42Z')).tr).toEqual({ baslik: 'Train · kırılım', govde: "P03 · LONG BTCUSDT · 10:15:42 UTC'ye kadar" });
    expect(turOlayiPushMetni('isaret', 'P05', 'SHORT', 'BTCUSDT', new Date('2026-10-08T10:15:42Z')).tr).toEqual({ baslik: 'Train · hareket işaretlendi', govde: "P05 · SHORT BTCUSDT · 10:15 UTC'ye kadar" });
  });

  it('tur sonucu / VOID zili deepLink "/train" taşır (aksiyon değil → push yok)', () => {
    for (const durum of ['KAPANDI', 'VOID'] as const) {
      const b = turZilBildirimi({ id: 't9', userId: UID, seferId: 's9', durum, sira: 3, netP1x: null }, 'P01');
      expect([b.olay, b.aksiyon, b.deepLink]).toEqual([`tur:t9:${durum === 'VOID' ? 'void' : 'sonuc'}`, false, '/train']);
    }
  });
});
