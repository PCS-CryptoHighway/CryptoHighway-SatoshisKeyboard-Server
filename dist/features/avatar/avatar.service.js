"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAvatars = exports.getDefaultAvatar = void 0;
const firebase_1 = __importDefault(require("../../core/config/firebase"));
const logger_1 = __importDefault(require("../../core/config/logger"));
exports.getDefaultAvatar = 'https://firebasestorage.googleapis.com/v0/b/cyriptohighway.firebasestorage.app/o/avatars%2Fhuman%2Fhuman_2.png?alt=media';
const getAvatars = async (kind) => {
    try {
        logger_1.default.debug('avatar.service.getAvatars.start', { kind });
        const bucket = firebase_1.default.storage().bucket();
        const prefix = `avatars/${kind}/`;
        const [files] = await bucket.getFiles({
            prefix: prefix,
        });
        logger_1.default.debug('avatar.service.getAvatars.files', { files });
        const avatarList = files
            .filter((file) => !file.name.endsWith('/'))
            .map((file) => {
            const publicUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(file.name)}?alt=media`;
            const fileName = file.name.split('/').pop() || file.name;
            return {
                id: fileName,
                url: publicUrl,
                kind: kind,
            };
        });
        if (kind === 'ai') {
            avatarList.push({
                id: 'mona_lisa_custom',
                url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/ec/Mona_Lisa%2C_by_Leonardo_da_Vinci%2C_from_C2RMF_retouched.jpg/960px-Mona_Lisa%2C_by_Leonardo_da_Vinci%2C_from_C2RMF_retouched.jpg',
                kind: 'ai',
            });
        }
        logger_1.default.info('avatar.service.getAvatars.end', { count: avatarList.length });
        return avatarList;
    }
    catch (error) {
        logger_1.default.error({ message: `Error fetching avatars for ${kind}`, error });
        return [];
    }
};
exports.getAvatars = getAvatars;
//# sourceMappingURL=avatar.service.js.map