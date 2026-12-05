import { randomUUID } from 'node:crypto';

export class LegacyStoreError extends Error {
  constructor(path) {
    super('Legacy store');
    this.path = path;
  }
}

const quote = (value) => `'${value.replace(/'/g, "'\\''").replace(/[\x01-\x1f\x7f]/g, (char) => `'$'\\${char.charCodeAt(0).toString(8).padStart(3, '0')}''`)}'`;

export function reportStartupError(error) {
  if (error instanceof LegacyStoreError) {
    const backup = `${error.path}.legacy-${randomUUID()}`;
    console.error(`旧形式の Store: ${JSON.stringify(error.path)}\nmv -n -- ${quote(error.path)} ${quote(backup)}\n移動後に起動し直してください。`);
    return;
  }
  const reason = typeof error?.code === 'string' && /^[A-Z0-9_]+$/.test(error.code) ? error.code : 'invalid data or unavailable runtime';
  console.error('GbrainX local failed to start:', reason);
}
