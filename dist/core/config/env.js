"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const dotenv_1 = __importDefault(require("dotenv"));
const path_1 = __importDefault(require("path"));
const logger_1 = __importDefault(require("./logger"));
const envPath = path_1.default.resolve(__dirname, '../../../.env');
dotenv_1.default.config({ path: envPath });
logger_1.default.info(`✅ Loaded environment: ${envPath}`);
logger_1.default.info(`NODE_ENV: ${process.env.NODE_ENV || 'not set'}`);
//# sourceMappingURL=env.js.map