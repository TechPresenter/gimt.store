import {
  AppWindow, CodeXml, Component, Droplets, LayoutDashboard, LayoutTemplate, MessageCircleMore, PanelBottom, PanelTop, PanelsTopLeft, SlidersHorizontal, Smartphone, SwatchBook, ToggleRight, WandSparkles, type LucideIcon,
} from 'lucide-react';

export type TabKey = 'general' | 'themes' | 'admin' | 'website' | 'layout' | 'header' | 'footer' | 'colors' | 'elements' | 'motion' | 'floating' | 'features' | 'mobile' | 'code' | 'advanced';

export interface AppearanceTab {
  key: TabKey;
  label: string;
  /** One sentence below the title. */
  text: string;
  /** For the help page. */
  help: string;
  Icon: LucideIcon;
  /** Start and end of the colour of its sign. */
  tone: readonly [from: string, to: string];
  /** Changes here can be seen in the live preview beside the settings. */
  preview: boolean;
  /** Part of the shop the preview scrolls to. */
  part?: 'header' | 'footer' | 'floating';
}

export const TABS: readonly AppearanceTab[] = [
  { key: 'general', label: 'General Appearance', text: 'Your brand at a glance, what is new in the draft, and what to do next.',
    help: 'The place to begin: colours and fonts of the shop at a glance, logo and browser icon, everything that is new in the draft, and a list of what is worth doing next.',
    Icon: LayoutDashboard, tone: ['#7c3aed', '#a855f7'], preview: true },
  { key: 'themes', label: 'Theme Settings', text: 'Ready looks for every season, a look from one colour, and your own.',
    help: 'Ready looks with colours, fonts and buttons that go well together, a look made from one colour, and your own saved looks.',
    Icon: SwatchBook, tone: ['#db2777', '#f472b6'], preview: true },
  { key: 'admin', label: 'Admin Designer', text: 'The look of this admin panel: colours, menu, cards and sign-in page.',
    help: 'Colours, sidebar, cards, density and dashboard of this admin panel, and the sign-in page of your team. It has nothing to do with the shop.',
    Icon: PanelsTopLeft, tone: ['#4338ca', '#818cf8'], preview: false },
  { key: 'website', label: 'Website Designer', text: 'Pages and their sections: put them in order, show, hide and edit.',
    help: 'All pages with their sections. Drag sections into another order, hide them, choose the devices, or open the Website Designer to click into the page and change it there.',
    Icon: AppWindow, tone: ['#2563eb', '#60a5fa'], preview: true },
  { key: 'layout', label: 'Layout & Structure', text: 'Width, spacing, product lists and the product page.',
    help: 'How wide the shop is, the distances between sections, how many products stand in a row, where the filters are and how the product page is built. Six ready layouts to start from.',
    Icon: LayoutTemplate, tone: ['#0e7490', '#22d3ee'], preview: true },
  { key: 'header', label: 'Header & Navigation', text: 'Logo, thin bar, search, icons and the menu.',
    help: 'Logo, the thin bar at the top, search, icons and the menu, and what happens with the header while visitors scroll.',
    Icon: PanelTop, tone: ['#0f766e', '#2dd4bf'], preview: true, part: 'header' },
  { key: 'footer', label: 'Footer Designer', text: 'Promises, columns, payment logos and the small print.',
    help: 'The promises above the footer, its columns, payment logos, app buttons and the last line.',
    Icon: PanelBottom, tone: ['#15803d', '#4ade80'], preview: true, part: 'footer' },
  { key: 'colors', label: 'Colors & Typography', text: 'The palette of the shop, fonts and text sizes.',
    help: 'Every colour of the shop and what it is used for, with a warning when a text would be hard to read. Fonts and their sizes for each device.',
    Icon: Droplets, tone: ['#c026d3', '#e879f9'], preview: true },
  { key: 'elements', label: 'Components & Elements', text: 'Buttons, cards, fields, labels, icons, lines and shadows.',
    help: 'Buttons, product cards, form fields, labels, icons, lines and shadows. A sample shows every change at once.',
    Icon: Component, tone: ['#ea580c', '#fb923c'], preview: true },
  { key: 'motion', label: 'Animations & Effects', text: 'How sections appear and what happens under the mouse.',
    help: 'How much moves in the shop, how sections appear, and what cards and buttons do under the mouse. Visitors who switched animations off never see any.',
    Icon: WandSparkles, tone: ['#b45309', '#fbbf24'], preview: true },
  { key: 'floating', label: 'Floating Settings', text: 'WhatsApp, call and other floating buttons, bars and popups.',
    help: 'WhatsApp, call and other buttons that stay on the screen, announcement bars, popups and the buttons at the bottom of phones: where they are, who sees them, when and on which device.',
    Icon: MessageCircleMore, tone: ['#047857', '#34d399'], preview: true, part: 'floating' },
  { key: 'features', label: 'Website Features Control', text: 'Switch every function of the shop on or off. It works at once.',
    help: 'One switch for every function of the shop, from reviews to the checkout. Switches work at once. Important ones ask first and say what happens; every change can be undone.',
    Icon: ToggleRight, tone: ['#dc2626', '#fb7185'], preview: false },
  { key: 'mobile', label: 'Mobile Responsiveness', text: 'Everything that can differ on computers, tablets and phones.',
    help: 'Everything that can differ on computers, tablets and phones: sizes, distances, columns, and the order and visibility of sections.',
    Icon: Smartphone, tone: ['#0369a1', '#38bdf8'], preview: true },
  { key: 'code', label: 'Custom CSS & Scripts', text: 'For people who write code: own styles and scripts of other services.',
    help: 'For people who write code: own style rules with a check, and scripts of other services such as a chat. Scripts are for Super Admins only.',
    Icon: CodeXml, tone: ['#334155', '#94a3b8'], preview: true },
  { key: 'advanced', label: 'Advanced Settings', text: 'Design values, export and import, earlier versions, reset and rights.',
    help: 'Names and values of all colours and shapes, the whole design as a file, earlier versions to bring back, and the way back to the original.',
    Icon: SlidersHorizontal, tone: ['#6d28d9', '#6366f1'], preview: false },
];

/** The right somebody needs to see a tab. */
export const resourceOf = (key: TabKey) => (key === 'features' ? 'features' : 'appearance');

export const BASE = '/admin/appearance';
export const tabHref = (key: TabKey) => `${BASE}/${key}`;
export const findTab = (key: string | undefined): AppearanceTab | undefined => TABS.find((tab) => tab.key === key);
export const gradient = ([from, to]: AppearanceTab['tone']) => `linear-gradient(135deg,${from},${to})`;
