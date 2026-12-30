import { api } from '@/lib/api-client';

/** Opens the shop in a new tab, also while it is closed for visitors. Rejects with a sentence for the person who clicked. */
export async function lookAtShop(path = '/'): Promise<void> {
  // Opened first: after waiting for an answer, browsers take a new tab for a popup.
  const tab = window.open('', '_blank');
  try {
    const { pass } = await api.post<{ pass: string }>('/admin/shop-pass', { look: true });
    const answer = await fetch('/admin/shop-look', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pass }) });
    if (!answer.ok) throw new Error('The shop could not be opened. Please try again.');
  } catch (error) {
    tab?.close();
    throw error;
  }
  if (tab) tab.location.href = path;
  else location.href = path;
}
