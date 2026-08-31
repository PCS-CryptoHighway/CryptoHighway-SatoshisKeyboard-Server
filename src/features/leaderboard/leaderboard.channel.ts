/**
 * SIRALAMA CANLI YAYIN KANALI — tek ad, tek gerçek.
 *
 * 🔴 NEDEN AYRI DOSYA: yayıncı (`leaderboard.handler.ts`) ile abone
 * (`sockets/wssOnline.ts`) farklı katmanlarda yaşıyor. Kanal adını iki yere
 * ayrı ayrı yazmak, bir gün birini değiştirip diğerini unutmak demektir —
 * ve o gün yayın **sessizce hiçbir yere gitmez**: hata yok, log yok, yalnız
 * ölü bir tahta ([[feedback_vakum_basari]]).
 *
 * ⚠ Bu dosyanın hiçbir yan etkisi yoktur (sıfır import): her iki katman da
 * güvenle alabilir.
 */
export const LEADERBOARD_UPDATE_CHANNEL = 'leaderboard:update';

/**
 * İstemcinin abone olması gereken WS topic'i.
 * ⚠ `liveEvents` emsalindeki gibi: sunucu yalnız bu topic'e abone olanlara
 * gönderir — sıralama ekranını açmamış oyuncuya kare gitmez.
 */
export const LEADERBOARD_WS_TOPIC = 'leaderboard';
