import { ApiError } from '@/lib/api-client';
import { toQuery, type Query } from '@/lib/query';
import { adminApi, saveBlob } from './api';

export type CsvColumn<Row> = [header: string, value: (row: Row) => string | number | boolean | null | undefined];

const PAGE = 100;
const MAX_PAGES = 100;

/** Quotes a cell and stops spreadsheets from running text that looks like a formula. */
function cell(value: string | number | boolean | null | undefined): string {
  if (typeof value === 'boolean') return value ? 'yes' : 'no';
  const text = String(value ?? '');
  // A mobile number such as +447911123456 is no formula.
  const safe = typeof value === 'string' && /^[=+\-@\t\r]/.test(text) && !/^[+-]?\d+(\.\d+)?$/.test(text) ? `'${text}` : text;
  return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export function saveCsv<Row>(filename: string, columns: CsvColumn<Row>[], rows: Row[]): void {
  const lines = [columns.map(([header]) => cell(header)), ...rows.map((row) => columns.map(([, value]) => cell(value(row))))];
  // The byte order mark makes Excel read ₹ and Hindi correctly.
  saveBlob(new Blob(['\uFEFF', lines.map((line) => line.join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }), filename);
}

/** Every page of a list, for lists without a CSV address of their own. */
export async function fetchAll<Row>(path: string, query: Query): Promise<Row[]> {
  const rows: Row[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const { data, meta } = await adminApi.list<Row>(path + toQuery({ ...query, page, per_page: PAGE }));
    if (meta.total > PAGE * MAX_PAGES) throw new ApiError(422, 'too_many_rows', 'This list has more than 10,000 rows. Choose a shorter period or a filter first.');
    rows.push(...data);
    if (page >= meta.total_pages) break;
  }
  return rows;
}
