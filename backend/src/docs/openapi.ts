import { env } from '@config/env';

/**
 * Base OpenAPI 3.0 definition consumed by `config/swagger.ts`. Per-module
 * paths/schemas will be added via JSDoc `@openapi` annotations on each
 * module's routes once endpoints exist — none exist yet.
 */
export const openApiDefinition = {
  openapi: '3.0.3',
  info: {
    title: 'Enterprise Vendor Management System API',
    version: '0.1.0',
    description:
      'Internal API for department requirements, vendor quotations, director approvals, purchase orders, GRN, invoices, accounts, and payments.',
  },
  servers: [{ url: `${env.APP_URL}${env.API_PREFIX}`, description: env.NODE_ENV }],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
  },
  security: [{ bearerAuth: [] }],
  tags: [
    { name: 'Auth' },
    { name: 'Departments' },
    { name: 'Users' },
    { name: 'Requirements' },
    { name: 'Quotations' },
    { name: 'Director' },
    { name: 'Vendors' },
    { name: 'Purchase Orders' },
    { name: 'GRN' },
    { name: 'Invoices' },
    { name: 'Accounts' },
    { name: 'Payments' },
    { name: 'Dashboard' },
    { name: 'Reports' },
    { name: 'Notifications' },
    { name: 'Settings' },
  ],
};
