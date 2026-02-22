// ─────────────────────────────────────────────
// PII Redaction Utilities
// ─────────────────────────────────────────────

const PII_PATTERNS: Array<{ name: string; pattern: RegExp; replacement: string }> = [
  { name: 'phone_uz', pattern: /(\+998|998)?[\s-]?(\d{2})[\s-]?(\d{3})[\s-]?(\d{2})[\s-]?(\d{2})/g, replacement: '[PHONE_REDACTED]' },
  { name: 'phone_generic', pattern: /\b\+?1?\s*[-.]?\s*\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g, replacement: '[PHONE_REDACTED]' },
  { name: 'email', pattern: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, replacement: '[EMAIL_REDACTED]' },
  { name: 'card_number', pattern: /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, replacement: '[CARD_REDACTED]' },
  { name: 'passport', pattern: /[A-Z]{2}\d{7}/g, replacement: '[PASSPORT_REDACTED]' },
  { name: 'pinfl', pattern: /\b\d{14}\b/g, replacement: '[PINFL_REDACTED]' },
];

/** Redact PII from a string */
export function redactPII(text: string): string {
  let result = text;
  for (const { pattern, replacement } of PII_PATTERNS) {
    result = result.replace(pattern, replacement);
  }
  return result;
}

/** Recursively redact PII from an object */
export function redactObjectPII<T>(obj: T): T {
  if (typeof obj === 'string') {
    return redactPII(obj) as unknown as T;
  }
  if (Array.isArray(obj)) {
    return obj.map(item => redactObjectPII(item)) as unknown as T;
  }
  if (obj !== null && typeof obj === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
      // Always redact known PII keys completely
      if (PII_KEY_BLACKLIST.has(key.toLowerCase())) {
        result[key] = '[REDACTED]';
      } else {
        result[key] = redactObjectPII(value);
      }
    }
    return result as T;
  }
  return obj;
}

const PII_KEY_BLACKLIST = new Set([
  'phone', 'phonenumber', 'mobile', 'email', 'emailaddress',
  'password', 'passwordhash', 'secret', 'token', 'refreshtoken',
  'cardnumber', 'cvv', 'pin', 'passport', 'pinfl', 'inn',
  'address', 'fulladdress',
]);

/** Mask a value — show only last N chars */
export function maskValue(value: string, showLast = 4): string {
  if (value.length <= showLast) return '****';
  return '*'.repeat(value.length - showLast) + value.slice(-showLast);
}
