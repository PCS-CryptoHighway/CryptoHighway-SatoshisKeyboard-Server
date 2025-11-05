"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.isProfane = isProfane;
const leo_profanity_1 = __importDefault(require("leo-profanity"));
// Hem Türkçe hem İngilizce küfür listesini yükle
leo_profanity_1.default.loadDictionary('en');
// Gerekirse ekstra özel kelimeler de ekleyebilirsin
// leoProfanity.add(['ozelkelime1', 'ozelkelime2']);
function isProfane(username) {
    return leo_profanity_1.default.check(username);
}
//# sourceMappingURL=profane.js.map