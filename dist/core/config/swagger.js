"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.setupSwagger = setupSwagger;
// src/swagger.ts
const swagger_jsdoc_1 = __importDefault(require("swagger-jsdoc"));
const swagger_ui_express_1 = __importDefault(require("swagger-ui-express"));
/**
 * OpenAPI (Swagger) konfigürasyonu ve Express entegrasyonu.
 * `./src/features/**'/*.ts` altındaki route/controller açıklamalarını toplar.
 */
const options = {
    definition: {
        openapi: '3.0.0',
        info: {
            title: 'P1xelcrafts Engine API',
            version: '3.0.0',
        },
        components: {
            securitySchemes: {
                bearerAuth: {
                    type: 'http',
                    scheme: 'bearer',
                    bearerFormat: 'JWT',
                },
            },
            schemas: {
                ErrorResponse: {
                    type: 'object',
                    properties: {
                        status: { type: 'string', example: 'error' },
                        message: { type: 'string' },
                        code: { type: 'string' },
                    },
                },
                DataResponse: {
                    type: 'object',
                    properties: {
                        data: { type: 'object' },
                    },
                },
                ListResponse: {
                    type: 'object',
                    properties: {
                        data: { type: 'array', items: { type: 'object' } },
                        cursor: { type: 'string', nullable: true },
                        limit: { type: 'integer' },
                        count: { type: 'integer', description: 'Total item count (ignores limit/cursor)' },
                    },
                },
            },
            parameters: {
                PageParam: {
                    in: 'query',
                    name: 'page',
                    schema: { type: 'integer', minimum: 1 },
                    description: 'Page number',
                },
                SizeParam: {
                    in: 'query',
                    name: 'size',
                    schema: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
                    description: 'Page size',
                },
                CursorParam: {
                    in: 'query',
                    name: 'cursor',
                    schema: { type: 'string' },
                    description: 'Cursor for pagination',
                },
                LimitParam: {
                    in: 'query',
                    name: 'limit',
                    schema: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
                    description: 'Items per page',
                },
                SearchParam: {
                    in: 'query',
                    name: 'search',
                    schema: { type: 'string' },
                    description: 'Search query',
                },
                SortParam: {
                    in: 'query',
                    name: 'sort',
                    schema: { type: 'string' },
                    description: 'Sort field:direction (e.g. createdAt:desc)',
                },
                IncludesParam: {
                    in: 'query',
                    name: 'includes',
                    schema: { type: 'string' },
                    description: 'Comma-separated relations to include',
                },
                QueryParam: {
                    in: 'query',
                    name: 'query',
                    schema: { type: 'string' },
                    description: 'Filter query (e.g. field==value, price>10)',
                },
            },
        },
        security: [{ bearerAuth: [] }],
    },
    apis: ['./src/features/**/*.ts'],
};
const swaggerSpec = (0, swagger_jsdoc_1.default)(options);
const SWAGGER_USER = process.env.SWAGGER_USER || 'admin';
const SWAGGER_PASSWORD = process.env.SWAGGER_PASSWORD || 'changeme';
function swaggerBasicAuth(req, res, next) {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Basic ')) {
        res.setHeader('WWW-Authenticate', 'Basic realm="API Docs"');
        return res.status(401).send('Authentication required');
    }
    const base64Credentials = header.slice('Basic '.length).trim();
    let credentials;
    try {
        credentials = Buffer.from(base64Credentials, 'base64').toString('utf8');
    }
    catch {
        res.setHeader('WWW-Authenticate', 'Basic realm="API Docs"');
        return res.status(401).send('Invalid authorization header');
    }
    const [username, password] = credentials.split(':');
    if (username !== SWAGGER_USER || password !== SWAGGER_PASSWORD) {
        res.setHeader('WWW-Authenticate', 'Basic realm="API Docs"');
        return res.status(401).send('Invalid credentials');
    }
    return next();
}
function setupSwagger(app) {
    app.use('/api-docs', swaggerBasicAuth, swagger_ui_express_1.default.serve, swagger_ui_express_1.default.setup(swaggerSpec));
}
//# sourceMappingURL=swagger.js.map