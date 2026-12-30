import {
  BadgeCheck, BadgePercent, Bell, BookOpen, Building2, CalendarX, Check, Clock, Columns2, FileText, Gift, GraduationCap, Heading, Headphones, Heart, Hourglass, Image, Info, KeyRound, Lightbulb, ListChecks,
  ListOrdered, Mail, MailPlus, MapPin, MessageCircle, Minus, MousePointerClick, MoveVertical, OctagonX, Package, PackageCheck, PackagePlus, PanelBottom, PanelTop, PanelTopOpen, Percent, ReceiptText, RotateCcw,
  School, Shapes, Share2, ShieldCheck, ShoppingBag, ShoppingCart, Sparkles, Split, Star, Store, Table, Table2, TabletSmartphone, Tag, Text, TicketPercent, Truck, UserPlus, Wallet, X, type LucideIcon,
} from 'lucide-react';

/** Every icon named in backend/config/email.php and in the ready-made flows and campaigns. */
const ICONS: Record<string, LucideIcon> = {
  'badge-check': BadgeCheck, 'badge-percent': BadgePercent, bell: Bell, 'book-open': BookOpen, 'building-2': Building2, 'calendar-x': CalendarX, check: Check, clock: Clock, 'columns-2': Columns2, 'file-text': FileText, gift: Gift,
  'graduation-cap': GraduationCap, heading: Heading, headphones: Headphones, heart: Heart, hourglass: Hourglass, image: Image, info: Info, 'key-round': KeyRound, lightbulb: Lightbulb, 'list-checks': ListChecks, 'list-ordered': ListOrdered,
  mail: Mail, 'mail-plus': MailPlus, 'map-pin': MapPin, 'message-circle': MessageCircle, minus: Minus, 'mouse-pointer-click': MousePointerClick, 'move-vertical': MoveVertical, 'octagon-x': OctagonX, package: Package,
  'package-check': PackageCheck, 'package-plus': PackagePlus, 'panel-bottom': PanelBottom, 'panel-top': PanelTop, 'panel-top-open': PanelTopOpen, percent: Percent, 'receipt-text': ReceiptText, 'rotate-ccw': RotateCcw, school: School,
  'share-2': Share2, 'shield-check': ShieldCheck, 'shopping-bag': ShoppingBag, 'shopping-cart': ShoppingCart, sparkles: Sparkles, split: Split, star: Star, store: Store, table: Table, 'table-2': Table2,
  'tablet-smartphone': TabletSmartphone, tag: Tag, text: Text, 'ticket-percent': TicketPercent, truck: Truck, 'user-plus': UserPlus, wallet: Wallet, x: X,
};

export const mailIcon = (name: string): LucideIcon => ICONS[name] ?? Shapes;
