// src/swagger.ts
import swaggerJsdoc from 'swagger-jsdoc';
import swaggerUi from 'swagger-ui-express';
import { Express } from 'express';

/**
 * OpenAPI (Swagger) konfigürasyonu ve Express entegrasyonu.
 * `./src/features/**'/*.ts` altındaki route/controller açıklamalarını toplar.
 */
const options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Crypto Highway API',
      version: '1.0.0',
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

const swaggerSpec = swaggerJsdoc(options);

export function setupSwagger(app: Express) {
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
}
