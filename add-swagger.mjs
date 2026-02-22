import { readFileSync, writeFileSync, existsSync, readdirSync } from 'fs';

const basePath = 'C:\\Users\\asus\\Desktop\\pos\\apps';

const services = [
  { name: 'api-gateway', port: 3000 },
  { name: 'auth-service', port: 3001 },
  { name: 'tenant-service', port: 3002 },
  { name: 'sales-service', port: 3003 },
  { name: 'inventory-service', port: 3004 },
  { name: 'billing-service', port: 3005 },
  { name: 'analytics-service', port: 3006 },
  { name: 'notification-service', port: 3007 },
  { name: 'offline-sync-service', port: 3008 },
  { name: 'ai-orchestrator', port: 3010 },
  { name: 'ai-context', port: 3011 },
];

for (const svc of services) {
  const srcPath = `${basePath}\\${svc.name}\\src`;
  let filePath = `${srcPath}\\server.ts`;
  if (!existsSync(filePath)) filePath = `${srcPath}\\index.ts`;
  if (!existsSync(filePath)) { console.log('Not found:', svc.name); continue; }

  let content = readFileSync(filePath, 'utf8');
  if (content.includes('swagger-ui-express')) { console.log('Already has swagger:', svc.name); continue; }

  const swaggerCode = `import swaggerUi from 'swagger-ui-express';
import swaggerJsdoc from 'swagger-jsdoc';
const swaggerSpec = swaggerJsdoc({
  definition: {
    openapi: '3.0.0',
    info: { title: '${svc.name} API', version: '1.0.0' },
    components: {
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
        tenantHeader: { type: 'apiKey', in: 'header', name: 'x-tenant-id' },
      },
    },
  },
  apis: ['./src/routes/*.ts'],
});
`;

  content = content.replace(
    /(import express from 'express';)/,
    `$1\n${swaggerCode}`
  );

  content = content.replace(
    /(app\.use\(express\.json\(\)\);)/,
    `$1\napp.use('/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));`
  );

  writeFileSync(filePath, content, 'utf8');
  console.log('✓ Swagger added:', svc.name, '→ http://localhost:' + svc.port + '/docs');
}
