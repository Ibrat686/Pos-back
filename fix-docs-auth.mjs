import { readFileSync, writeFileSync, existsSync } from 'fs';

const basePath = 'C:\\Users\\asus\\Desktop\\pos\\apps';
const services = [
  'api-gateway', 'auth-service', 'tenant-service', 'sales-service',
  'inventory-service', 'billing-service', 'analytics-service',
  'notification-service', 'offline-sync-service', 'ai-orchestrator', 'ai-context'
];

for (const svc of services) {
  let filePath = `${basePath}\\${svc}\\src\\server.ts`;
  if (!existsSync(filePath)) filePath = `${basePath}\\${svc}\\src\\index.ts`;
  if (!existsSync(filePath)) continue;

  let content = readFileSync(filePath, 'utf8');

  // Добавить исключение /docs перед любым authenticate middleware
  content = content.replace(
    /app\.use\(authenticate\)/g,
    `app.use((req, res, next) => { if (req.path.startsWith('/docs') || req.path.startsWith('/health')) return next(); authenticate(req, res, next); })`
  );

  // Для сервисов с x-internal-secret
  content = content.replace(
    /if \(secret !== INTERNAL_SECRET\)/g,
    `if (req.path.startsWith('/docs') || req.path.startsWith('/health')) { next(); return; }\n  if (secret !== INTERNAL_SECRET)`
  );

  writeFileSync(filePath, content, 'utf8');
  console.log('✓ Fixed docs auth:', svc);
}
