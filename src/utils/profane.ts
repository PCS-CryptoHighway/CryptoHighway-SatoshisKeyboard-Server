import leoProfanity from 'leo-profanity';

// Hem Türkçe hem İngilizce küfür listesini yükle
leoProfanity.loadDictionary('en');

// Gerekirse ekstra özel kelimeler de ekleyebilirsin
// leoProfanity.add(['ozelkelime1', 'ozelkelime2']);

export function isProfane(username: string) {
  return leoProfanity.check(username);
}
