import { readFileSync, writeFileSync, existsSync } from 'fs';
import { readdirSync } from 'fs';

const basePath = 'C:\\Users\\asus\\Desktop\\pos\\apps';

const routes = {
  'ai-orchestrator': [
    { file: 'chat.ts', path: '/api/v1/ai/chat', tag: 'Chat', methods: [
      { method: 'post', summary: 'Send chat message to AI', body: true },
      { method: 'get', path: '/api/v1/ai/chat/sessions', summary: 'Get chat sessions' },
    ]},
    { file: 'jobs.ts', path: '/api/v1/ai/jobs', tag: 'Jobs', methods: [
      { method: 'post', summary: 'Create AI job', body: true },
      { method: 'get', summary: 'List AI jobs' },
    ]},
    { file: 'usage.ts', path: '/api/v1/ai/usage', tag: 'Usage', methods: [
      { method: 'get', summary: 'Get AI usage stats' },
    ]},
    { file: 'audit.ts', path: '/api/v1/ai/audit', tag: 'Audit', methods: [
      { method: 'get', summary: 'Get audit logs' },
    ]},
  ],
  'auth-service': [
    { file: 'auth.ts', path: '/api/v1/auth', tag: 'Auth', methods: [
      { method: 'post', path: '/api/v1/auth/login', summary: 'Login user', body: true },
      { method: 'post', path: '/api/v1/auth/register', summary: 'Register user', body: true },
      { method: 'post', path: '/api/v1/auth/refresh', summary: 'Refresh token', body: true },
      { method: 'post', path: '/api/v1/auth/logout', summary: 'Logout user' },
    ]},
  ],
  'sales-service': [
    { file: 'sales.ts', path: '/api/v1/sales', tag: 'Sales', methods: [
      { method: 'get', summary: 'List orders' },
      { method: 'post', summary: 'Create order', body: true },
    ]},
  ],
  'inventory-service': [
    { file: 'inventory.ts', path: '/api/v1/inventory', tag: 'Inventory', methods: [
      { method: 'get', summary: 'List inventory items' },
      { method: 'post', summary: 'Update inventory', body: true },
    ]},
  ],
};

function makeJsdoc(method, path, tag, summary, hasBody) {
  return `
/**
 * @swagger
 * ${path}:
 *   ${method}:
 *     summary: ${summary}
 *     tags: [${tag}]
 *     security:
 *       - bearerAuth: []
 *       - tenantHeader: []
${hasBody ? ` *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object` : ''}
 *     responses:
 *       200:
 *         description: Success
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Internal server error
 */`;
}

for (const [svc, routeList] of Object.entries(routes)) {
  for (const route of routeList) {
    const filePath = `${basePath}\\${svc}\\src\\routes\\${route.file}`;
    if (!existsSync(filePath)) {
      console.log('Not found:', filePath);
      continue;
    }
    let content = readFileSync(filePath, 'utf8');
    if (content.includes('@swagger')) { console.log('Already has jsdoc:', filePath); continue; }
    
    let jsdocs = '';
    for (const m of route.methods) {
      jsdocs += makeJsdoc(m.method, m.path || route.path, route.tag, m.summary, m.body);
    }
    content = jsdocs + '\n' + content;
    writeFileSync(filePath, content, 'utf8');
    console.log('✓ JSDoc added:', svc, route.file);
  }
}
