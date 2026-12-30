import { ApiError } from '@/lib/api-client';
import { slugOf } from '@/lib/admin/design/document';

/** Hands a value to the browser as a JSON file. */
export function download(name: string, value: unknown): void {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: `${slugOf(name) || 'design'}.json` });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const MAX_MB = 5;

export async function readJson<T>(file: File): Promise<T> {
  if (file.size > MAX_MB * 1024 * 1024) throw new ApiError(0, 'large_file', `This file is larger than ${MAX_MB} MB.`);
  try {
    return JSON.parse(await file.text()) as T;
  } catch {
    throw new ApiError(0, 'wrong_file', 'This file is not a design that was exported here.');
  }
}
