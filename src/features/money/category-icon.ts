import type { IconName } from '@/components/ui';

/** Seeded category icons are Ionicons names; map them to our Feather set. */
const map: Record<string, IconName> = {
  restaurant: 'coffee',
  car: 'navigation',
  home: 'home',
  flash: 'zap',
  repeat: 'repeat',
  bag: 'shopping-bag',
  medkit: 'heart',
  school: 'book-open',
  'game-controller': 'film',
  gift: 'gift',
  document: 'file-text',
  'ellipsis-horizontal': 'more-horizontal',
  cash: 'briefcase',
  receipt: 'file-plus',
  'trending-up': 'trending-up',
  'stats-chart': 'bar-chart-2',
  'add-circle': 'plus-circle',
};

/** Icons offered when adding or editing a category (Feather names, stored as-is). */
export const CATEGORY_ICONS = [
  'tag', 'coffee', 'shopping-cart', 'shopping-bag', 'navigation', 'truck', 'home', 'zap', 'droplet', 'wifi', 'smartphone',
  'heart', 'activity', 'book-open', 'film', 'music', 'gift', 'users', 'briefcase', 'file-text', 'percent', 'credit-card',
  'dollar-sign', 'trending-up', 'bar-chart-2', 'globe', 'map-pin', 'scissors', 'tool', 'monitor', 'camera', 'sun',
] as const satisfies readonly IconName[];

const feather = new Set<string>(CATEGORY_ICONS);

/** Seeded categories store Ionicons names (mapped above); ones added in the app store a Feather name. */
export const categoryIcon = (icon: string | null | undefined): IconName => (icon ? map[icon] ?? (feather.has(icon) ? (icon as IconName) : undefined) : undefined) ?? 'tag';

export const walletIcon: Record<'cash' | 'bank' | 'card' | 'investment', IconName> = {
  cash: 'dollar-sign',
  bank: 'briefcase',
  card: 'credit-card',
  investment: 'trending-up',
};
