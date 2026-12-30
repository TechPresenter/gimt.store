import {
  type LucideIcon,
  Activity, Archive, ArrowDownUp, BadgePercent, Ban, Blocks, BookOpen, Boxes, Braces, Building2, Calculator, ChartLine, ChartNoAxesCombined, ChartSpline, CircleQuestionMark, ClipboardList,
  CornerDownRight, CreditCard, DatabaseBackup, DatabaseZap, Feather, FileDown, FileText, Files, Filter, FolderOpen, FolderTree, Gauge, Globe, GraduationCap, HandCoins, Handshake, History, House, Images, KeyRound, Layers, Link2,
  ListChecks, Mail, MailCheck, MapPin, Megaphone, MessageCircle, MessageSquare, MonitorSmartphone, MousePointerClick, Newspaper, NotebookText, Package, PackageCheck, PackagePlus, PackageSearch, Paintbrush, Palette, Plug, PlugZap, Power, Radar,
  ReceiptIndianRupee, ReceiptText, RotateCcw, ScanBarcode, ScanEye, School, ScrollText, Search, SearchCheck, Send, Settings, ShieldAlert, ShieldCheck, ShoppingCart, SlidersHorizontal, Split, Star, Store, Tag, TableProperties, TextSearch,
  TicketPercent, TrendingUp, Truck, Type, Undo2, UserCheck, UserCog, UserPlus, UserRound, Users, WalletCards, Waypoints, Workflow, Zap,
} from 'lucide-react';
import { resourceOf, tabHref, TABS } from '@/lib/admin/appearance/tabs';
import type { AdminMe, AdminResource, Permissions } from '@/types/admin';

export type Level = 'view' | 'edit';

export interface NavItem {
  label: string;
  /** Shorter name on its tab. */
  short?: string;
  /** In the search with Ctrl K and on the help page. */
  icon: LucideIcon;
  href: string;
  /** Any one of these is enough. */
  resource: AdminResource | readonly AdminResource[];
  level?: Level;
  /** Badge from AdminMe.counts. */
  count?: keyof AdminMe['counts'];
  /** One or two sentences for the help page. */
  help: string;
  /** What people type into the search instead of the name. */
  words?: string;
}
export interface NavGroup {
  key: string;
  label: string;
  icon: LucideIcon;
  items: NavItem[];
}

export const NAV: NavGroup[] = [
  {
    key: 'dashboard', label: 'Dashboard', icon: House,
    items: [{ label: 'Dashboard', icon: House, href: '/admin', resource: 'dashboard', help: 'Orders, revenue, customers and stock at a glance. The date control at the top changes every number and chart; "View All" opens the full list.' }],
  },
  {
    key: 'analytics', label: 'Analytics', icon: ChartSpline,
    items: [
      { label: 'Overview', icon: ChartSpline, href: '/admin/analytics', resource: 'analytics', help: 'Visitors, visits, pages, how long people stay and what they buy, for any period and compared with the one before. The shop counts by itself, without cookies and without another service.' },
      { label: 'Real-time', icon: Activity, href: '/admin/analytics/live', resource: 'analytics', help: 'Who is on the website right now: the page they look at, where they came from, and what they do. It renews itself every ten seconds.' },
      { label: 'Traffic sources', short: 'Sources', icon: Split, href: '/admin/analytics/sources', resource: 'analytics', help: 'Google, WhatsApp, social media, other websites, advertisements and campaigns: how many visits and orders each one brings.' },
      { label: 'Pages', icon: Files, href: '/admin/analytics/pages', resource: 'analytics', help: 'Which pages are read most, where visits begin and where they end. Open a page to see its sources, the way before and after it, and how far people scroll.' },
      { label: 'Audience', icon: Globe, href: '/admin/analytics/audience', resource: 'analytics', help: 'Countries, states and cities, phones and computers, browsers, languages, and the hours in which people visit.' },
      { label: 'Behaviour', icon: MousePointerClick, href: '/admin/analytics/behaviour', resource: 'analytics', help: 'What people click, how far they scroll, which way they take through the shop, and where they click in vain.' },
      { label: 'Conversions', icon: Filter, href: '/admin/analytics/conversions', resource: 'analytics', help: 'The way from a visit to an order, step by step: where people leave, which goals they reach, and which products are looked at but not bought.' },
      { label: 'Clarity', icon: ScanEye, href: '/admin/analytics/clarity', resource: 'analytics', help: 'Microsoft Clarity: numbers about clicks, scrolling and annoyed visitors, and the way to recordings and heatmaps. Free; needs an account at Microsoft.' },
      { label: 'Custom reports', short: 'Reports', icon: TableProperties, href: '/admin/analytics/reports', resource: 'analytics', help: 'Put together your own report: split visits by what you like, choose the numbers and filters, save it for the team or download it.' },
      { label: 'Counting', icon: SlidersHorizontal, href: '/admin/analytics/settings', resource: 'analytics', help: 'Switch the statistics on and off, leave out your own team, decide how long visits are kept, and install the file that knows states and cities.' },
    ],
  },
  {
    key: 'orders', label: 'Orders', icon: ShoppingCart,
    items: [
      { label: 'All orders', icon: ShoppingCart, href: '/admin/orders', resource: 'orders', count: 'orders_to_process', help: 'Move an order forward step by step: placed, processing, packed, shipped, delivered. Open an order to book a courier or enter a tracking number, print the invoice and the label, cancel or refund. The badge counts orders waiting to be packed.' },
      { label: 'Returns', icon: Undo2, href: '/admin/returns', resource: 'orders', count: 'open_returns', help: 'Requests from customers to send items back. Approve or reject them, mark the parcel as received and choose whether the items go back into stock.' },
    ],
  },
  {
    key: 'products', label: 'Products', icon: Package,
    items: [
      { label: 'All products', icon: Package, href: '/admin/products', resource: 'products', help: 'Everything the store sells. Filter by category, brand, status or stock, select rows to activate or archive several at once, and open a product to edit it.' },
      { label: 'Add product', icon: PackagePlus, href: '/admin/products/new', resource: 'products', level: 'edit', help: 'Create a book, e-book, combo or any other item. Keep it as a draft until the price, pictures and description are ready, then set it to active.' },
      { label: 'Import / export', icon: ArrowDownUp, href: '/admin/products/import', resource: 'products', help: 'Download the catalogue as a CSV file, change it in Excel and upload it again. The check run shows what would change before anything is saved.' },
      { label: 'Reviews', icon: Star, href: '/admin/reviews', resource: 'reviews', count: 'pending_reviews', help: 'New reviews appear in the store only after you approve them. You can answer a review and feature good ones on the homepage.' },
    ],
  },
  {
    key: 'categories', label: 'Categories', icon: FolderOpen,
    items: [
      { label: 'Categories', icon: FolderTree, href: '/admin/categories', resource: 'categories', help: 'The category tree behind the store menu. Change names, pictures, order and search engine texts, or hide a category from the menu.' },
      { label: 'Collections', icon: Layers, href: '/admin/collections', resource: 'categories', help: 'Groups such as New Arrivals or Under ₹199. A collection is filled by a rule or by products you pick yourself.' },
      { label: 'Classes, exams & subjects', short: 'Classes & exams', icon: GraduationCap, href: '/admin/terms', resource: 'categories', help: 'Labels that connect products with a class, course, exam, subject, board or language. They drive the filters and the exam and class pages.' },
    ],
  },
  {
    key: 'books', label: 'Books', icon: BookOpen,
    items: [
      { label: 'Publishers & brands', short: 'Publishers', icon: Building2, href: '/admin/brands', resource: 'books', help: 'Publishers of books and brands of other products, with their logos. Featured ones are shown on the homepage.' },
      { label: 'Authors', icon: Feather, href: '/admin/authors', resource: 'books', help: 'Author names, photos and short biographies for the author pages.' },
      { label: 'ISBN manager', icon: ScanBarcode, href: '/admin/isbn', resource: 'books', help: 'Find books with a missing or wrong ISBN and correct them. The check digit is verified for you.' },
      { label: 'E-book files', icon: FileDown, href: '/admin/ebooks', resource: 'books', help: 'Upload the PDF, EPUB or ZIP files customers get after buying an e-book, and mark a file as the free sample.' },
    ],
  },
  {
    key: 'inventory', label: 'Inventory', icon: Archive,
    items: [
      { label: 'Stock levels', icon: Boxes, href: '/admin/inventory', resource: 'inventory', count: 'low_stock', help: 'How many pieces are left of every product. Adjust stock after a count and set the level at which you want to be warned.' },
      { label: 'Movements', icon: History, href: '/admin/inventory/movements', resource: 'inventory', help: 'The history of every stock change: sales, purchases, returns, damage and corrections, with the person who made it.' },
      { label: 'Purchases', icon: ClipboardList, href: '/admin/purchases', resource: 'vendors', help: 'Record what you buy from a supplier. Stock goes up and the cost price is updated when you mark the purchase as received.' },
      { label: 'Vendors & suppliers', short: 'Vendors', icon: Handshake, href: '/admin/vendors', resource: 'vendors', count: 'vendor_applications', help: 'Suppliers, their contact and GST details and what you still owe them. New applications from the website wait here for approval.' },
    ],
  },
  {
    key: 'customers', label: 'Customers', icon: Users,
    items: [
      { label: 'All customers', icon: Users, href: '/admin/customers', resource: 'customers', help: 'Customer details, orders and total spending. You can add a private note or block an account.' },
      { label: 'Messages', icon: MessageSquare, href: '/admin/messages', resource: 'customers', count: 'new_messages', help: 'Messages from the contact form. Mark them as replied or closed so that nothing is forgotten.' },
    ],
  },
  {
    key: 'marketing', label: 'Marketing', icon: Megaphone,
    items: [
      { label: 'E-mail overview', short: 'Overview', icon: ChartLine, href: '/admin/email', resource: 'marketing', help: 'How many mails of your flows and campaigns were delivered, opened and clicked in the last 30 days, what was sold through them, and what is on its way right now.' },
      { label: 'Shop mails', icon: Mail, href: '/admin/email/templates', resource: 'marketing', help: 'The mails the shop sends by itself: order received, shipped, welcome, new password. Open one to change its words, pictures and order of blocks, and send yourself a test. The original can always be brought back.' },
      { label: 'Flows', icon: Workflow, href: '/admin/email/flows', resource: 'marketing', help: 'Mails that leave by themselves when something happens, for example a reminder one hour after a cart was left behind. Twelve flows are ready to use. Try one with the test run, then switch it on.' },
      { label: 'Campaigns', icon: Megaphone, href: '/admin/email/campaigns', resource: 'marketing', help: 'One mail to many people. Choose who gets it, start from a ready-made design, send it now or at a time you choose, and see who opened, clicked and bought. Only people who agreed to offers are written to.' },
      { label: 'Mail look & limits', short: 'Look & limits', icon: Paintbrush, href: '/admin/email/brand', resource: 'marketing', help: 'Logo, colours, font and the bottom lines of every mail. Also the quiet hours in which no offers leave, and how many of them a person gets per week.' },
      { label: 'Delivery log', icon: ListChecks, href: '/admin/email/log', resource: 'marketing', help: 'Every mail the shop has written, whether it left, and the reason when it did not. Open one to see it as the customer got it.' },
      { label: 'Subscribers', icon: UserPlus, href: '/admin/subscribers', resource: 'marketing', help: 'People who signed up for the newsletter. Download the list as CSV for your mailing tool.' },
    ],
  },
  {
    key: 'seo', label: 'SEO', icon: SearchCheck,
    items: [
      { label: 'Overview', icon: Gauge, href: '/admin/seo', resource: 'seo', help: 'How well search engines can find and show the shop: the score of the last check, what to do first, the state of all tools, and products with missing data.' },
      { label: 'Site audit', icon: Radar, href: '/admin/seo/audit', resource: 'seo', help: 'Opens the pages of the shop like a search engine and lists broken links, missing titles, slow pages and more, with the reason and the way to fix each. It runs once a week by itself, or whenever you start it.' },
      { label: 'Rankings', icon: TrendingUp, href: '/admin/seo/rankings', resource: 'seo', help: 'The place of your most important search words in Google, day by day. Needs Search Console; you choose the words or take them from the suggestions.' },
      { label: 'Indexing', icon: DatabaseZap, href: '/admin/seo/indexing', resource: 'seo', help: 'Which pages of the shop Google has in its index and why others are missing. A part of the pages is checked every day.' },
      { label: 'Backlinks', icon: Waypoints, href: '/admin/seo/backlinks', resource: 'seo', help: 'Other websites that link to the shop: new ones, lost ones and the words of the links. They come from Bing, from the list you export in Search Console, and from visitors.' },
      { label: 'Meta editor', icon: Type, href: '/admin/seo/meta', resource: 'seo', help: 'Title, description, picture and focus keyword of every page, with a preview of the Google result. Patterns write the titles of all pages that have none of their own.' },
      { label: 'Search Console', icon: Search, href: '/admin/seo/search', resource: 'seo', help: 'Clicks, search terms and positions from Google, whether a page is in the index, and sending the sitemap. Needs a free key from Google; the page explains the steps.' },
      { label: 'Speed & vitals', short: 'Speed', icon: Zap, href: '/admin/seo/speed', resource: 'seo', help: 'How fast one page of each kind loads on a phone and a computer, measured by Google, with advice and the history.' },
      { label: 'Redirects & 404', short: 'Redirects', icon: CornerDownRight, href: '/admin/seo/redirects', resource: 'seo', help: 'Addresses that visitors opened in vain, with a suggestion for the right page, and all redirects from old to new addresses. Lists can be imported and exported.' },
      { label: 'Structured data & files', short: 'Schema', icon: Braces, href: '/admin/seo/files', resource: 'seo', help: 'What search engines read besides the pages: details of the company, delivery and returns, robots.txt, the sitemap and llms.txt for AI assistants.' },
      { label: 'Links & images', short: 'Links', icon: Link2, href: '/admin/seo/links', resource: 'seo', help: 'Pages that few others link to, with ideas where a link fits, and pictures without an alternative text.' },
      { label: 'IndexNow', icon: Send, href: '/admin/seo/indexnow', resource: 'seo', help: 'Tells Bing, Yandex and others about new and changed pages at once, and shows what was sent.' },
    ],
  },
  {
    key: 'offers', label: 'Offers', icon: Tag,
    items: [
      { label: 'Coupons', icon: TicketPercent, href: '/admin/coupons', resource: 'offers', help: 'Discount codes in percent or rupees or for free delivery, with a minimum order, dates and usage limits.' },
      { label: 'Deals', icon: BadgePercent, href: '/admin/deals', resource: 'offers', help: 'A lower price for one product for a limited time, including the Deal of the Day on the homepage.' },
    ],
  },
  {
    key: 'bulk', label: 'Bulk orders', icon: School,
    items: [{ label: 'Bulk orders', icon: School, href: '/admin/bulk-orders', resource: 'bulk_orders', count: 'new_bulk_quotes', help: 'Enquiries from schools, colleges and partners. Read the requirement, send a quotation and follow it until it is accepted.' }],
  },
  {
    key: 'reports', label: 'Reports', icon: ChartNoAxesCombined,
    items: [
      { label: 'Sales', icon: ChartNoAxesCombined, href: '/admin/reports/sales', resource: 'reports', help: 'Sales by day, category, product, payment method and state for any period, with CSV download.' },
      { label: 'GST', icon: ReceiptIndianRupee, href: '/admin/reports/tax', resource: 'reports', help: 'Taxable value, CGST, SGST and IGST by rate and HSN code for your GST return.' },
      { label: 'Accounting', icon: Calculator, href: '/admin/reports/accounting', resource: 'reports', help: 'A simple profit and loss statement. Add expenses such as rent or packing material so that the profit is right.' },
      { label: 'Search terms', icon: TextSearch, href: '/admin/reports/search', resource: 'reports', help: 'What visitors search for, and searches that find nothing: a good hint for new products.' },
    ],
  },
  {
    key: 'payments', label: 'Payments', icon: WalletCards,
    items: [
      { label: 'Payments', icon: CreditCard, href: '/admin/payments', resource: 'payments', help: 'Every online and cash payment. Ask Cashfree again if a payment looks stuck.' },
      { label: 'Refunds', icon: RotateCcw, href: '/admin/refunds', resource: 'payments', help: 'Refunds that were made, through Cashfree or by hand. Start a refund from the order page.' },
      { label: 'Vendor payouts', icon: HandCoins, href: '/admin/payouts', resource: 'payments', help: 'Payments you made to suppliers. Recording them keeps the balance of each vendor correct.' },
    ],
  },
  {
    key: 'shipping', label: 'Shipping', icon: Truck,
    items: [
      { label: 'Shipments', icon: Truck, href: '/admin/shipping/shipments', resource: 'shipping', help: 'All parcels with courier, tracking number and status, booked here or entered by hand. Marking a parcel as delivered also completes its order.' },
      { label: 'Courier bookings', short: 'Bookings', icon: PackageSearch, href: '/admin/shipping/bookings', resource: 'shipping', help: 'Parcels booked with Shiprocket, Shipway or Shadowfax: where each one is, what it costs, its label, and which ones need your attention. The shop follows them by itself until they are delivered or back.',
        words: 'awb label pickup courier track shiprocket shipway shadowfax rto lost' },
      { label: 'Delivery methods', icon: PackageCheck, href: '/admin/shipping/methods', resource: 'shipping', help: 'Prices by weight, free delivery limit and delivery time for each delivery method.' },
      { label: 'Pincodes', icon: MapPin, href: '/admin/shipping/pincodes', resource: 'shipping', help: 'Rules for areas you do not deliver to, areas without cash on delivery and areas with an extra charge.' },
      { label: 'Shipping partners', short: 'Partners', icon: PlugZap, href: '/admin/shipping/partners', resource: 'settings', help: 'Connect Shiprocket, Shipway or Shadowfax to book couriers from the order page. Also the usual size and weight of a parcel, and when an order counts as shipped.',
        words: 'shiprocket shipway shadowfax courier api key token webhook box weight pickup warehouse' },
    ],
  },
  {
    key: 'cms', label: 'Content', icon: NotebookText,
    items: [
      { label: 'Pages', icon: FileText, href: '/admin/cms/pages', resource: 'cms', help: 'About us, terms, privacy, shipping and returns policy and your own pages.' },
      { label: 'Blog', icon: Newspaper, href: '/admin/cms/blog', resource: 'cms', help: 'Articles for students and parents. Save a draft first and publish when it is ready.' },
      { label: 'FAQs', icon: CircleQuestionMark, href: '/admin/cms/faqs', resource: 'cms', help: 'Questions and answers on the help page, grouped by topic.' },
      { label: 'Media', icon: Images, href: '/admin/cms/media', resource: ['cms', 'products', 'books', 'categories'], help: 'All uploaded pictures. A picture that is still in use cannot be deleted.' },
    ],
  },
  {
    key: 'appearance', label: 'Appearance', icon: Palette,
    items: TABS.map(({ key, label, help, Icon }) => ({ label, icon: Icon, href: tabHref(key), resource: resourceOf(key), help })),
  },
  {
    key: 'security', label: 'Security', icon: ShieldCheck,
    items: [
      { label: 'Security overview', short: 'Overview', icon: ShieldCheck, href: '/admin/security', resource: 'staff', help: 'Who is signed in, failed sign-ins, open incidents, and a list of checks that says what should be made safer.' },
      { label: 'Sign-in policy', short: 'Policy', icon: SlidersHorizontal, href: '/admin/security/policy', resource: 'staff', help: 'After how many wrong passwords an account is locked, when somebody is signed out without activity, how long passwords must be, and which roles need a second step.' },
      { label: 'Accounts & 2FA', short: 'Accounts', icon: UserCheck, href: '/admin/security/users', resource: 'staff', help: 'Two-factor sign-in and passwords of your team. Unlock an account, help somebody who lost a phone, or sign somebody out everywhere.' },
      { label: 'Active sessions', short: 'Sessions', icon: MonitorSmartphone, href: '/admin/security/sessions', resource: 'staff', help: 'Computers and phones that are signed in to the panel now. End any of them.' },
      { label: 'Sign-in history', short: 'History', icon: History, href: '/admin/security/history', resource: 'staff', help: 'Every sign-in and every failed try of the last six months, with device and address.' },
      { label: 'IP addresses', short: 'IP rules', icon: Ban, href: '/admin/security/addresses', resource: 'staff', help: 'Block an address, or let only the addresses of your office open the panel.' },
      { label: 'Incidents', icon: ShieldAlert, href: '/admin/security/incidents', resource: 'staff', help: 'Locks, guessing attacks and failed checks are written down here by themselves. Choose who gets an e-mail about them.' },
      { label: 'Backups', icon: DatabaseBackup, href: '/admin/security/backups', resource: 'staff', help: 'Encrypted copies of the whole database, by plan or by button. Each one is read back to prove that it works. Download them and keep one somewhere else.' },
      { label: 'Audit log', short: 'Audit', icon: ScrollText, href: '/admin/audit', resource: 'staff', help: 'Who changed what and when, with the old and the new value.' },
      { label: 'Connections', short: 'Services', icon: Plug, href: '/admin/security/connections', resource: 'staff', help: 'E-mail, WhatsApp, https, Cloudflare and virus scanner: what protects the shop from outside and carries alerts.' },
      { label: 'Site control', icon: Power, href: '/admin/security/emergency', resource: 'staff', help: 'Turn maintenance mode, buying, customer sign-in and the ways to pay on or off, sign everybody out, or lock this panel.',
        words: 'maintenance mode close shop offline disable stop user users customers login log in sign in registration logout log out sign out all everybody team lock panel emergency' },
    ],
  },
  {
    key: 'settings', label: 'Settings', icon: Settings,
    items: [
      { label: 'General', icon: Store, href: '/admin/settings', resource: 'settings', help: 'Name, address, phone and e-mail of the shop, and the links to your social media pages and apps.' },
      { label: 'Orders & invoice', short: 'Orders', icon: ReceiptText, href: '/admin/settings/orders', resource: 'settings', help: 'The limit for free delivery, how long customers may return something, when unpaid orders are cancelled, and the GST details printed on invoices.' },
      { label: 'E-commerce integrations', short: 'E-commerce', icon: Blocks, href: '/admin/settings/ecommerce', resource: 'settings', help: 'Everything the shop works with in one place: Cashfree, WhatsApp, e-mail, shipping partners, product search, Google Merchant Center and Meta Pixel, each with its state.' },
      { label: 'Payment gateway', short: 'Payments', icon: CreditCard, href: '/admin/settings/payments', resource: 'settings', help: 'Your Cashfree keys, test or live mode, the ways to pay and the rules for cash on delivery. “Check keys” tells you whether Cashfree accepts them, without creating anything.' },
      { label: 'WhatsApp', icon: MessageCircle, href: '/admin/whatsapp', resource: 'marketing', help: 'Order updates and reminders on WhatsApp through Snapkio (snapkio.com). Connect your account, choose a template for each event, and see in the log what was sent and why something was not. Customers only get messages they agreed to.' },
      { label: 'E-mail server', short: 'E-mail', icon: MailCheck, href: '/admin/settings/email', resource: 'settings', help: 'The e-mail account the store sends from, a connection check, a test e-mail, and the list of all outgoing e-mails with the reason when one failed.' },
      { label: 'SEO integrations', short: 'SEO', icon: SearchCheck, href: '/admin/settings/seo', resource: 'settings', help: 'Google Analytics, Tag Manager, Clarity, Search Console, Bing, IndexNow and the key for speed tests: enter each id or key once, and see which ones are in use.' },
      { label: 'Staff', icon: UserCog, href: '/admin/staff', resource: 'staff', help: 'Add colleagues and give each one a role. New staff get an e-mail with a link to choose their password.' },
      { label: 'Roles & permissions', short: 'Roles', icon: KeyRound, href: '/admin/roles', resource: 'staff', help: 'What each role may see and change. Rights of the ready roles can be changed, and you can make roles of your own.' },
    ],
  },
];

/** Pages for everybody that are not in the menu. */
export const OTHER_PAGES: Pick<NavItem, 'label' | 'icon' | 'href' | 'help' | 'words'>[] = [
  { label: 'My profile', icon: UserRound, href: '/admin/profile', help: 'Own password, two-factor sign-in, devices and activity.' },
  { label: 'Help', icon: CircleQuestionMark, href: '/admin/help', help: 'How to do things in the panel.' },
];

/** Pages without a sidebar entry that need more than their parent. */
const EXTRA: (Pick<NavItem, 'href' | 'resource' | 'level'> & { icon?: LucideIcon })[] = [
  { href: '/admin/purchases/new', resource: 'vendors', level: 'edit' },
  { href: '/admin/design', resource: 'appearance' },
  { href: '/admin/appearance', resource: 'appearance' },
];

const RULES = [...NAV.flatMap((group) => group.items), ...EXTRA].sort((a, b) => b.href.length - a.href.length);

const matches = (path: string, href: string) => path === href || (href !== '/admin' && path.startsWith(`${href}/`));

/** The sidebar entry a path belongs to: "/admin/orders/12" → "/admin/orders". */
export const navItemOf = (path: string) => RULES.find((rule) => matches(path, rule.href));

export function hasPermission(permissions: Permissions, resource: NavItem['resource'], level: Level = 'view'): boolean {
  const wanted = Array.isArray(resource) ? (resource as readonly AdminResource[]) : [resource as AdminResource];
  return wanted.some((name) => (level === 'edit' ? permissions[name] === 'edit' : !!permissions[name]));
}

/** Groups and entries this person may open. */
export const visibleNav = (permissions: Permissions): NavGroup[] =>
  NAV.map((group) => ({ ...group, items: group.items.filter((item) => hasPermission(permissions, item.resource, item.level)) })).filter((group) => group.items.length);

/** What can be made from anywhere: the "New" button at the top and the search with Ctrl K. */
export const CREATE: Pick<NavItem, 'label' | 'icon' | 'href' | 'resource' | 'level'>[] = [
  { label: 'Product', icon: PackagePlus, href: '/admin/products/new', resource: 'products', level: 'edit' },
  { label: 'E-book file', icon: BookOpen, href: '/admin/ebooks?new=1', resource: 'books', level: 'edit' },
  { label: 'Coupon', icon: TicketPercent, href: '/admin/coupons?new=1', resource: 'offers', level: 'edit' },
  { label: 'Deal', icon: BadgePercent, href: '/admin/deals?new=1', resource: 'offers', level: 'edit' },
  { label: 'Category', icon: FolderOpen, href: '/admin/categories?new=1', resource: 'categories', level: 'edit' },
  { label: 'Blog article', icon: Newspaper, href: '/admin/cms/blog/new', resource: 'cms', level: 'edit' },
  { label: 'Purchase', icon: ClipboardList, href: '/admin/purchases/new', resource: 'vendors', level: 'edit' },
];

export const visibleCreate = (permissions: Permissions) => CREATE.filter((item) => hasPermission(permissions, item.resource, item.level));
