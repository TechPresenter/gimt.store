import type { BlockSchema, EmailSchema, MailBlock, MailDesign, MailUse, MailVariable, VariableGroup } from '@/types/email';

export const newId = () => crypto.randomUUID().replaceAll('-', '').slice(0, 10);

/** Where a block stands: at the top level (parent null) or in a column of a columns block. */
export interface Place {
  parent: string | null;
  column: number;
  index: number;
}

const PARTS: Record<string, number> = { '1-1-1': 3 };
export const columnCount = (block: MailBlock) => PARTS[String(block.settings.layout)] ?? 2;

export const allBlocks = (design: MailDesign): MailBlock[] => design.blocks.flatMap((block) => [block, ...(block.columns ?? []).flat()]);

export function locate(design: MailDesign, id: string | null): { block: MailBlock; place: Place } | null {
  if (!id) return null;
  for (const [index, block] of design.blocks.entries()) {
    if (block.id === id) return { block, place: { parent: null, column: 0, index } };
    for (const [column, inner] of (block.columns ?? []).entries()) {
      const at = inner.findIndex((child) => child.id === id);
      const child = inner[at];
      if (child) return { block: child, place: { parent: block.id, column, index: at } };
    }
  }
  return null;
}

/** The blocks next to this place, itself included. */
export const siblingsAt = (design: MailDesign, { parent, column }: Place): MailBlock[] => (parent === null ? design.blocks : (design.blocks.find((block) => block.id === parent)?.columns?.[column] ?? []));

function withSiblings(design: MailDesign, { parent, column }: Place, change: (blocks: MailBlock[]) => MailBlock[]): MailDesign {
  if (parent === null) return { ...design, blocks: change(design.blocks) };
  return { ...design, blocks: design.blocks.map((block) => (block.id === parent ? { ...block, columns: (block.columns ?? []).map((inner, i) => (i === column ? change(inner) : inner)) } : block)) };
}

export const insertBlock = (design: MailDesign, block: MailBlock, place: Place) => withSiblings(design, place, (blocks) => blocks.toSpliced(place.index, 0, block));

export function removeBlock(design: MailDesign, id: string): MailDesign {
  const found = locate(design, id);
  return found ? withSiblings(design, found.place, (blocks) => blocks.filter((block) => block.id !== id)) : design;
}

export function moveBlock(design: MailDesign, id: string, to: Place): MailDesign {
  const found = locate(design, id);
  if (!found || to.parent === id) return design;
  const { block, place: from } = found;
  const isSameList = from.parent === to.parent && from.column === to.column;
  const index = isSameList && from.index < to.index ? to.index - 1 : to.index;
  if (isSameList && index === from.index) return design;
  // Conditions belong to the top level only.
  return insertBlock(removeBlock(design, id), to.parent === null ? block : { ...block, show_if: null }, { ...to, index });
}

export function updateBlock(design: MailDesign, id: string, change: (block: MailBlock) => MailBlock): MailDesign {
  const found = locate(design, id);
  return found ? withSiblings(design, found.place, (blocks) => blocks.map((block) => (block.id === id ? change(block) : block))) : design;
}

/** After a change of the layout: blocks of a column that is gone move into the last one. */
export function fitColumns(block: MailBlock): MailBlock {
  const count = columnCount(block);
  const columns = block.columns ?? [];
  if (columns.length === count) return block;
  return { ...block, columns: Array.from({ length: count }, (_, i) => (i === count - 1 ? columns.slice(i).flat() : (columns[i] ?? []))) };
}

export function createBlock(schema: BlockSchema): MailBlock {
  const block: MailBlock = {
    id: newId(),
    type: schema.key,
    settings: structuredClone(Object.fromEntries(schema.fields.map((field) => [field.key, field.default]))),
    style: { background: null, padding_top: null, padding_bottom: null },
    show_if: null,
  };
  return schema.key === 'columns' ? { ...block, columns: [[], []] } : block;
}

export const copyBlock = (block: MailBlock): MailBlock => ({ ...structuredClone(block), id: newId(), ...(block.columns && { columns: block.columns.map((inner) => inner.map(copyBlock)) }) });
/** A copy of a whole mail whose blocks do not share ids with the original. */
export const copyDesign = (design: MailDesign): MailDesign => ({ ...design, blocks: design.blocks.map(copyBlock) });

/** Position of a block in the paths the server names in its errors: "design.blocks.3" or "design.blocks.3.columns.0.1". */
export function pathOf(design: MailDesign, id: string): string {
  const { parent, column, index } = locate(design, id)?.place ?? { parent: null, column: 0, index: -1 };
  return parent === null ? `design.blocks.${index}` : `design.blocks.${design.blocks.findIndex((block) => block.id === parent)}.columns.${column}.${index}`;
}

// ── What a mail may use ─────────────────────────────────────

export function groupsOf(schema: EmailSchema, use: MailUse): VariableGroup[] {
  if (use.type === 'template') return schema.templates.find((template) => template.key === use.key)?.groups ?? [];
  if (use.type === 'flow') return schema.triggers.find((trigger) => trigger.key === use.key)?.groups ?? [];
  return ['person'];
}

export function variablesFor(schema: EmailSchema, use: MailUse): MailVariable[] {
  const groups = new Set<VariableGroup>([...groupsOf(schema, use), 'store']);
  return schema.variables.filter((variable) => groups.has(variable.group));
}

export const isService = (use: MailUse) => use.type === 'template' || (use.type === 'flow' && use.is_service);

/** Blocks that can be added to this mail. */
export function blocksFor(schema: EmailSchema, use: MailUse): BlockSchema[] {
  const groups = groupsOf(schema, use);
  return schema.blocks.filter((block) => !block.locked && (!block.needs.length || block.needs.some((group) => groups.includes(group))) && !(isService(use) && (block.key === 'products' || block.key === 'coupon')));
}

const NAMES: Record<string, string> = { first_name: 'there', customer_name: 'customer' };
/** Names are often unknown, so they come with a word that stands in for them. */
export const tokenOf = (name: string) => `{{${name}${NAMES[name] ? `|${NAMES[name]}` : ''}}}`;

/** Text with its variables replaced by examples, for labels and the inbox line. */
export const withExamples = (text: string, variables: MailVariable[]) =>
  text.replace(/\{\{\s*(\w+)\s*(?:\|[^{}]*)?\}\}/g, (_, name: string) => variables.find((variable) => variable.name === name)?.example ?? '');

const plain = (html: string) => new DOMParser().parseFromString(html.replace(/<\/(p|h\d|li)>|<br>/g, ' '), 'text/html').body.textContent.trim();

/** The first words of a block, to tell blocks of one kind apart. */
export function excerpt(block: MailBlock): string {
  const { settings } = block;
  for (const key of ['title', 'text', 'label', 'html', 'image_alt', 'alt', 'code']) {
    const value = settings[key];
    if (typeof value === 'string' && value.trim()) return plain(value).slice(0, 80);
  }
  const first = Array.isArray(settings.items) ? settings.items[0] : null;
  return typeof first === 'string' ? first.slice(0, 80) : '';
}
