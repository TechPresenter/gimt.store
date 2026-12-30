'use client';

import { useEditorState } from '@/lib/admin/design/use-editor';
import { withoutRoom } from '@/lib/design/menu-room';
import { Blocks } from '../block';
import { SettingsCard } from '../settings-card';

export const HeaderTab = () => (
  <Blocks>
    <SettingsCard group="logo" startsOpen />
    <SettingsCard group="menu" before={<MenuRoom />} />
    <SettingsCard group="topbar" />
    <SettingsCard group="search" />
    <SettingsCard group="links" />
    <SettingsCard group="sticky" />
    <SettingsCard group="headerLook" />
  </Blocks>
);

/** Many laptops, and the largest screens. */
const [LAPTOP, LARGE] = [1280, 1920];
const LIST = new Intl.ListFormat('en-IN');

/** Names the entries that the row of the menu has no place for: computers leave them out without a word. */
function MenuRoom() {
  const { header: { menu }, theme } = useEditorState(({ doc }) => doc);
  // The compact header has no row.
  const missing = theme.layout.header === 'compact' ? [] : withoutRoom(menu, theme, LAPTOP);
  if (!missing.length) return null;
  const isOne = missing.length === 1;
  const isEverywhere = withoutRoom(menu, theme, LARGE).length === missing.length;
  const isInAll = menu.show_all_categories && missing.every(({ kind }) => kind === 'category');
  return (
    <p role="status" className="mb-4 rounded-xl bg-amber-soft px-3.5 py-2.5 text-[13px] text-amber-ink">
      {LIST.format(missing.map(({ label }) => `“${label}”`))} {isOne ? 'has' : 'have'} no place in the menu row {isEverywhere ? 'of computers' : 'on laptops (screens 1280 pixels wide)'}. Visitors still find {isOne ? 'it' : 'them'} {isInAll && 'under “All Categories” and '}in the menu of
      phones. Shorter names, fewer small labels or a different order make room.
    </p>
  );
}
