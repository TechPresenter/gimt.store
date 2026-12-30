import type { ReactNode } from 'react';
import type { SiteBootstrap } from '@/types/api';
import { Icon, IconOf } from '@/components/ui/icon';
import { isOn } from './design/features';
import { fitClasses, shownItems } from './design/menu-room';

export interface MenuLink {
  name: string;
  slug: string;
  url: string;
}
export interface MenuCategory extends MenuLink {
  /** Without a size of its own: the menu that shows it sets one. */
  icon: ReactNode;
  image: string | null;
  tagline: string | null;
  children: MenuLink[];
}
export interface NavItem {
  id: string;
  /** Place in the design document, for the visual editor. */
  at: number;
  /** English; the menu translates it. */
  label: string;
  url: string;
  icon: ReactNode;
  badge: string | null;
  highlight: boolean;
  /** What opens below it; empty for a plain link. */
  links: MenuLink[];
  isExams: boolean;
  /** Hides the item where the row has no room for it. */
  fitClass: string;
}
export interface MenuData {
  categories: MenuCategory[];
  collections: MenuLink[];
  exams: MenuLink[];
  items: NavItem[];
  showAll: boolean;
  /** The button for all categories opens the large menu; otherwise it leads to the page with all of them. */
  hasPanel: boolean;
  button: { label: string; url: string; icon: ReactNode } | null;
}

/** Only what the menus show, so the full catalogue tree is not sent to the browser on every page. */
export function buildMenu({ categories, collections, popular_exams, design, features }: SiteBootstrap): MenuData {
  const { menu } = design.header;
  const exams = (isOn(features, 'exams') ? popular_exams : []).map(({ name, slug }) => ({ name, slug, url: `/exam/${slug}` }));
  const fit = fitClasses(menu, design.theme);
  return {
    categories: categories.map(({ name, slug, url, icon, image, tagline, children }) => ({
      name, slug, url, image, tagline,
      icon: <Icon slug={slug} name={icon} />,
      children: children.map((c) => ({ name: c.name, slug: c.slug, url: c.url })),
    })),
    collections: (isOn(features, 'collections') ? collections : []).map(({ name, slug }) => ({ name, slug, url: `/collection/${slug}` })),
    exams,
    items: shownItems(menu).map(({ id, label, url, icon, badge, highlight, kind, slug }, i) => ({
      id, label, url, badge, highlight,
      at: menu.items.findIndex((item) => item.id === id),
      // The tag hangs with its hole upwards, as in the design.
      icon: icon && <IconOf icon={icon} size={17} className={icon === 'tag' ? 'shrink-0 rotate-90' : 'shrink-0'} />,
      links: kind === 'exams' ? exams : kind === 'category' ? (categories.find((c) => c.slug === slug)?.children.map((c) => ({ name: c.name, slug: c.slug, url: c.url })) ?? []) : [],
      isExams: kind === 'exams',
      fitClass: fit[i] ?? '',
    })),
    showAll: menu.show_all_categories,
    hasPanel: isOn(features, 'mega_menu'),
    button: menu.button && { label: menu.button.label, url: menu.button.url, icon: menu.button.icon && <IconOf icon={menu.button.icon} size={17} className="shrink-0" /> },
  };
}
