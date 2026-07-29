import swaggerJSDoc from 'swagger-jsdoc';
import { openApiDefinition } from '@docs/openapi';

const swaggerOptions: swaggerJSDoc.Options = {
  definition: openApiDefinition,
  // Picked up once modules annotate their routes with @openapi JSDoc comments.
  apis: ['./src/modules/**/*.routes.ts'],
};

export const swaggerSpec = swaggerJSDoc(swaggerOptions);
