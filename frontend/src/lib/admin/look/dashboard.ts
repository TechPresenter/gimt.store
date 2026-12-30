import type { AdminLook } from '@/types/appearance';

export type DashboardCard = AdminLook['dashboard'][number];
export type CardWidth = DashboardCard['width'];

/** Name and content of the dashboard's cards, by their key in AdminLook.dashboard. */
export const DASHBOARD_CARDS: Record<string, { label: string; text: string; /** Share of a row of three on wide screens. */ weight?: number }> = {
  numbers: { label: 'Key numbers', text: 'Revenue, orders, average order and new customers' },
  sales: { label: 'Sales', text: 'Chart of revenue or orders', weight: 1.55 },
  todo: { label: 'Waiting for you', text: 'Orders to pack, returns, messages, low stock and reviews' },
  categories: { label: 'Top categories', text: 'Which categories sell most', weight: 1.2 },
  traffic: { label: 'Website traffic', text: 'Visitors, page views and who is there right now', weight: 1.3 },
  seo: { label: 'SEO health', text: 'Score of the last check and what is open' },
  actions: { label: 'Quick actions', text: 'Buttons for the daily work', weight: 0.85 },
  orders: { label: 'Recent orders', text: 'The latest orders with their status', weight: 1.5 },
  best_sellers: { label: 'Best sellers', text: 'Products sold most often', weight: 1.1 },
  inventory: { label: 'Stock', text: 'In stock, low and sold out', weight: 0.95 },
};

/** Sixths of a row. */
export const SHARE: Record<CardWidth, number> = { third: 2, half: 3, two_thirds: 4, full: 6 };

/** The shown cards in rows: a card that no longer fits begins the next row, and the cards of a row share its whole width. */
export function dashboardRows(cards: DashboardCard[], can: (key: string) => boolean = () => true): DashboardCard[][] {
  const rows: DashboardCard[][] = [];
  let used = 6;
  for (const card of cards) {
    if (!card.show || !(card.key in DASHBOARD_CARDS) || !can(card.key)) continue;
    if (used + SHARE[card.width] > 6) {
      rows.push([]);
      used = 0;
    }
    rows.at(-1)?.push(card);
    used += SHARE[card.width];
  }
  return rows;
}

/** Columns of a row in fr. A row of thirds gives tables more room than short lists; "two thirds" beside a third is 3 to 2. */
export function rowColumns(row: DashboardCard[]): string {
  const thirds = row.length === 3;
  return row.map(({ key, width }) => `minmax(0,${thirds ? (DASHBOARD_CARDS[key]?.weight ?? 1) : width === 'two_thirds' ? 3 : width === 'half' ? 1 : 2}fr)`).join(' ');
}
