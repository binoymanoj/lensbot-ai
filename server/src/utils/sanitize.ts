export function stripNoSqlOperators<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripNoSqlOperators(item)) as T;
  }
  if (value !== null && typeof value === 'object') {
    const cleaned: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (key.startsWith('$') || key.includes('.')) {
        continue;
      }
      cleaned[key] = stripNoSqlOperators(val);
    }
    return cleaned as T;
  }
  return value;
}

export function normalizeTextInput(text: string): string {
  return text
    .replaceAll('\0', '')
    .replace(/[\u200B-\u200F\u202A-\u202E\uFEFF]/g, '')
    .replace(/\r\n/g, '\n')
    .trim();
}
