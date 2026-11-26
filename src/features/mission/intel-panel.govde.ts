/**
 * PANEL GÖVDE KURUCUSU — tarayıcıda koşan TEK kaynak (#495 · #479 · 2026-11-23).
 *
 * ═══ NEDEN AYRI DOSYA ═══════════════════════════════════════════════════
 * Panelin POST/PATCH gövdesini kuran kod eskiden yalnız `intel-panel.html.ts`
 * içindeki şablon dizesinde yaşıyordu: hiçbir test onu KOŞTURAMIYORDU. Bu dosya
 * aynı kodu düz ES5 dizesi olarak taşır; sayfa onu `<script>` içine OLDUĞU GİBİ
 * gömer, test (`tests/mission/intel-panel-govde.test.ts`) aynı diziyi
 * `new Function` ile koşturur. İki kopya yok: sayfa ile test aynı baytları
 * çalıştırır (test bunu da çiviler).
 *
 * ═══ ÖLÇÜLEN İKİ KUSUR (canlı yerel API günlüğü, 2026-11-23) ════════════
 *  1. #479 — boş opsiyonel metin `null` gidiyordu (`reasoning: null`). Yeni
 *     sinyal şeması (`createSignalCommandSchema`) bu alanlar için `string |
 *     undefined` ister ⇒ 400 «reasoning: Expected string, received null».
 *     Kural artık: YENİ sinyalde boş alan HİÇ gönderilmez; GÜNCELLEMEDE boş
 *     alan `null` = «bu alanı temizle» (güncelleme şeması nullable).
 *  2. #495 — «Bağlan ve yayındaki sinyali getir» formdaki HER alanı yayındaki
 *     sinyalle SORMADAN eziyordu. Günlükte iki 201'in ikisinden de 2–4 sn
 *     önce `GET /admin/intel/current 200` var (15:11:55→15:11:59,
 *     19:03:57→19:03:59); 201 gövdesi bu yüzden yayındaki sinyalin
 *     (SHORT · USDT %100) kopyasıdır. Kurucu artık formun YÜKLENEN hâlden
 *     farklı olup olmadığını ve gövdenin yayındakiyle aynı olup olmadığını
 *     söyler; sayfa iki durumda da gönderilecek özeti gösterip onay ister.
 */
export const GOVDE_KURUCU_JS = String.raw`
var PANEL_YON_SOZLUGU = ['LONG', 'SHORT'];

function panelBosMu(v) { return v == null || String(v).trim() === ''; }

/**
 * Ham form değerlerinden (hepsi DOM'dan okunduğu gibi: metin, onay kutusu,
 * listeler) sunucuya gidecek gövdeyi kurar.
 * kip: 'yeni' → boş opsiyonel alan gönderilmez · 'guncelle' → boş Yön/Uyarı/Gerekçe = null (temizle);
 * boş zorunlu metin (Piyasa/Trend/Açıklama), boş TR (#505) ve boş varlık listesi gönderilmez = değişmez (#496).
 * Güncellemede bu tam gövde doğrudan GİTMEZ: panelDegisenGovde yalnız değişen alanları ayıklar (#505).
 */
function panelGovdesiKur(f, kip) {
  var g = {};
  var opsiyonel = function (ad, deger) {
    if (!panelBosMu(deger)) return deger;
    return kip === 'guncelle' ? null : undefined;
  };
  var sayi = function (v) { return panelBosMu(v) ? undefined : Number(v); };
  var koy = function (ad, v) { if (v !== undefined) g[ad] = v; };

  koy('truePositionLabel', panelBosMu(f.truePositionLabel) ? opsiyonel('truePositionLabel', '') : String(f.truePositionLabel).trim().toUpperCase());
  koy('warningLabel', opsiyonel('warningLabel', f.warningLabel));
  koy('reasoning', opsiyonel('reasoning', f.reasoning));
  // #496: güncellemede boş zorunlu metin ve boş varlık listesi GÖNDERİLMEZ = «değiştirme».
  var degismez = function (v) { return kip === 'guncelle' && panelBosMu(v) ? undefined : v; };
  koy('currentMarket', degismez(f.currentMarket));
  koy('marketTrend', degismez(f.marketTrend));
  koy('trendValue', sayi(f.trendValue));
  koy('mediumTermProbability', f.mediumTermProbability);
  koy('mtpiValue', sayi(f.mtpiValue));
  koy('longTermProbability', f.longTermProbability);
  koy('ltpiValue', sayi(f.ltpiValue));
  koy('description', degismez(f.description));
  g.executeAllowed = !!f.executeAllowed;
  g.executeRules = f.executeRules || [];
  var varliklar = f.assets || [];
  if (!(kip === 'guncelle' && varliklar.length === 0)) g.assets = varliklar;
  var tr = {};
  // #505: güncellemede boş TR = «dokunma» (TR satırı SİLİNMEZ) — null gönderilmez.
  var trA = kip === 'guncelle' ? degismez(f.trDescription) : opsiyonel('tr.description', f.trDescription);
  var trG = kip === 'guncelle' ? degismez(f.trReasoning) : opsiyonel('tr.reasoning', f.trReasoning);
  if (trA !== undefined) tr.description = trA;
  if (trG !== undefined) tr.reasoning = trG;
  g.tr = tr;
  return g;
}

/** Yayındaki sinyal satırını (GET /admin/intel/current .data) ham form değerlerine çevirir — Bağlan bunu basar. */
function panelSinyaldenForm(s) {
  var kurallar = s.executeRules;
  if (typeof kurallar === 'string') { try { kurallar = JSON.parse(kurallar); } catch (e) { kurallar = []; } }
  return {
    truePositionLabel: s.truePositionLabel || '',
    warningLabel: s.warningLabel || '',
    reasoning: s.reasoning || '',
    currentMarket: s.currentMarket || '',
    marketTrend: s.marketTrend || '',
    trendValue: s.trendValue == null ? '' : String(s.trendValue),
    mediumTermProbability: s.mediumTermProbability || 'MEDIUM',
    mtpiValue: s.mtpiValue == null ? '' : String(s.mtpiValue),
    longTermProbability: s.longTermProbability || 'MEDIUM',
    ltpiValue: s.ltpiValue == null ? '' : String(s.ltpiValue),
    description: s.description || '',
    executeAllowed: s.executeAllowed !== false,
    executeRules: kurallar || [],
    assets: (s.assets || []).map(function (a) { return { symbol: a.symbol, percentage: a.percentage }; }),
    trDescription: (s.tr && s.tr.description) || '',
    trReasoning: (s.tr && s.tr.reasoning) || '',
  };
}

/** İki gövde aynı mı (aynı kurucudan çıktıkları için anahtar sırası da aynıdır). */
function panelAyniMi(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

/**
 * #505: GÜNCELLEMEDE yalnız DEĞİŞEN alanlar gider. Boş form «boş» ile «bilinçli seçim»i
 * ayırt edemiyordu: select'in açılış değeri MEDIUM, açık Execute kutusu, boş kural listesi ve
 * boş TR her «Güncelle»de gidiyor, yayındakini eziyordu. Şimdi form, İLK YÜKLENEN hâliyle
 * (Bağlan'ın bastığı yayındaki sinyal; Bağlan yoksa sayfa açılışındaki form) kıyaslanır;
 * ikisinden de aynı kurucuyla çıkan gövdeler alan alan karşılaştırılır, aynı olan atılır.
 * Gönderilmeyen alan sunucuda değişmez. Değişen yoksa gövde {} döner (panel hiç göndermez).
 */
function panelDegisenGovde(f, taban) {
  var g = panelGovdesiKur(f, 'guncelle');
  var t = panelGovdesiKur(taban, 'guncelle');
  var d = {};
  Object.keys(g).forEach(function (ad) {
    if (ad === 'tr') return;
    if (!panelAyniMi(g[ad], t[ad])) d[ad] = g[ad];
  });
  var tr = {};
  ['description', 'reasoning'].forEach(function (ad) {
    if (g.tr[ad] !== undefined && g.tr[ad] !== t.tr[ad]) tr[ad] = g.tr[ad];
  });
  if (Object.keys(tr).length) d.tr = tr;
  return d;
}

var PANEL_ALAN_ADLARI = {
  truePositionLabel: 'Yön', warningLabel: 'Uyarı etiketi', reasoning: 'Gerekçe — İngilizce',
  currentMarket: 'Piyasa', marketTrend: 'Trend', trendValue: 'Trend değeri',
  mediumTermProbability: 'Orta vade olasılığı', mtpiValue: 'MTPI',
  longTermProbability: 'Uzun vade olasılığı', ltpiValue: 'LTPI', description: 'Açıklama — İngilizce',
  executeAllowed: 'Execute açık', executeRules: 'Execute kuralları', assets: 'Varlıklar',
};

/** #505: değişen-alan gövdesinin madde listesi — onay penceresi bunu basar («Ad: yeni değer»). */
function panelDegisenAlanlar(d) {
  var satirlar = [];
  Object.keys(d).forEach(function (ad) {
    if (ad === 'tr') return;
    var v = d[ad];
    var metin;
    if (v === null) metin = 'temizlenir';
    else if (ad === 'assets') metin = v.map(function (a) { return (a.symbol || '?') + ' %' + (a.percentage === a.percentage ? a.percentage : '?'); }).join(' + ');
    else if (ad === 'executeAllowed') metin = v ? 'evet' : 'hayır (kilit)';
    else if (ad === 'executeRules') metin = v.length + ' kural';
    else metin = String(v);
    satirlar.push((PANEL_ALAN_ADLARI[ad] || ad) + ': ' + metin);
  });
  if (d.tr) {
    if (d.tr.description !== undefined) satirlar.push('Açıklama — Türkçe: ' + d.tr.description);
    if (d.tr.reasoning !== undefined) satirlar.push('Gerekçe — Türkçe: ' + d.tr.reasoning);
  }
  return satirlar;
}

/** Gönderilecek gövdenin tek satırlık özeti — onay penceresi ve önizleme bunu basar. */
function panelGovdeOzeti(g) {
  var yon = g.truePositionLabel === null ? 'Yön temizlenir'
    : (g.truePositionLabel ? 'Yön ' + g.truePositionLabel : 'Yön YOK (execute kapanır)');
  // #496: güncellemede varlık listesi gönderilmezse sunucu varlıklara dokunmaz — «yok» değil, «değişmez».
  var varliklar = g.assets === undefined ? 'varlıklar değişmez' : (g.assets.map(function (a) {
    return (a.symbol || '?') + ' %' + (a.percentage === a.percentage ? a.percentage : '?');
  }).join(' + ') || 'varlık yok');
  var piyasa = [g.currentMarket, g.marketTrend].filter(function (x) { return !panelBosMu(x); }).join(' · ');
  return yon + ' · ' + varliklar + (piyasa ? ' · ' + piyasa : '');
}
`;
