import { readFileSync, writeFileSync } from 'fs';
import { execSync } from 'child_process';

const files = execSync('find /c/Users/asus/Desktop/pos/apps -name "*.ts" | grep -v node_modules | grep -v dist')
  .toString().trim().split('\n');

for (const file of files) {
  let content = readFileSync(file, 'utf8');
  if (!content.includes("from '@pos/observability'")) continue;
  
  // Получить имя сервиса из пути
  const parts = file.split('/');
  const appIndex = parts.indexOf('apps');
  const serviceName = parts[appIndex + 1] ?? 'service';

  // Заменить импорт
  content = content.replace(
    /import\s*\{\s*logger\s*\}\s*from\s*'@pos\/observability';/g,
    `import { createLogger } from '@pos/observability';\nconst logger = createLogger({ service: '${serviceName}' });`
  );

  // Если logger импортируется вместе с другим
  content = content.replace(
    /import\s*\{\s*([^}]*),\s*logger\s*([^}]*)\}\s*from\s*'@pos\/observability';/g,
    `import { $1$2 } from '@pos/observability';\nconst logger = createLogger({ service: '${serviceName}' });`
  );
  content = content.replace(
    /import\s*\{\s*logger\s*,\s*([^}]*)\}\s*from\s*'@pos\/observability';/g,
    `import { createLogger, $1 } from '@pos/observability';\nconst logger = createLogger({ service: '${serviceName}' });`
  );

  writeFileSync(file, content, 'utf8');
  console.log('Fixed:', file);
}
console.log('Done!');
