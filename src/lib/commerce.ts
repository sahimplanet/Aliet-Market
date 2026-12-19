import type { CartItem, Order, Shop, UserProfile } from '../types.ts';

export const STANDARD_SHIPPING_CENTS = 1200;
export const ALLOWED_CURRENCIES = ['USD', 'EUR', 'GBP'];

export function formatPrice(cents: number, currency = 'USD'): string {
  const safeCents = Number.isFinite(cents) ? cents : 0;
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency || 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safeCents / 100);
  } catch {
    return `$${(safeCents / 100).toFixed(2)}`;
  }
}

export function slugifyShopName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

export function maskEmailForViewer(email: string, canViewFull: boolean): string {
  if (canViewFull) return email;
  const parts = email.split('@');
  if (parts.length !== 2) return '***';
  const [local, domain] = parts;
  const visible = local.slice(0, 1);
  return `${visible}***@${domain}`;
}

export function maskDisplayNameForViewer(name: string, canViewFull: boolean): string {
  if (canViewFull) return name;
  const trimmed = name.trim();
  if (!trimmed) return 'Customer';
  return `${trimmed.slice(0, 1)}***`;
}

export function canManageShop(user: UserProfile | null, shop: Pick<Shop, 'ownerId'> | null): boolean {
  if (!user || !shop) return false;
  if (user.status === 'suspended') return false;
  return user.id === shop.ownerId;
}

export function computeCartTotals(
  items: CartItem[],
  freeShippingThresholdCents = 10000,
): {
  itemCount: number;
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
  freeShippingRemainingCents: number;
} {
  if (items.length === 0) {
    return {
      itemCount: 0,
      subtotalCents: 0,
      shippingCents: 0,
      totalCents: 0,
      freeShippingRemainingCents: freeShippingThresholdCents,
    };
  }

  let itemCount = 0;
  let subtotalCents = 0;
  for (const item of items) {
    const qty = Math.max(0, Math.floor(item.quantity));
    itemCount += qty;
    subtotalCents += item.product.priceCents * qty;
  }

  const qualifiesFree = subtotalCents >= freeShippingThresholdCents;
  const shippingCents = subtotalCents > 0 && !qualifiesFree ? STANDARD_SHIPPING_CENTS : 0;
  const totalCents = subtotalCents + shippingCents;
  const freeShippingRemainingCents = Math.max(0, freeShippingThresholdCents - subtotalCents);

  return {
    itemCount,
    subtotalCents,
    shippingCents,
    totalCents,
    freeShippingRemainingCents,
  };
}

export function computeSalesMetrics(orders: Order[]): {
  totalRevenueCents: number;
  orderCount: number;
  fulfilledCount: number;
  averageOrderCents: number;
} {
  const activeOrders = orders.filter((order) => order.status !== 'Cancelled');
  const totalRevenueCents = activeOrders.reduce((sum, order) => sum + order.totalCents, 0);
  const orderCount = orders.length;
  const fulfilledCount = orders.filter((order) => order.status === 'Fulfilled').length;
  const averageOrderCents =
    activeOrders.length > 0 ? Math.round(totalRevenueCents / activeOrders.length) : 0;

  return {
    totalRevenueCents,
    orderCount,
    fulfilledCount,
    averageOrderCents,
  };
}

export function validateShopInput(input: {
  name: string;
  description: string;
  category: string;
  avatarEmoji?: string;
}): string | null {
  if (!input.name || input.name.trim().length < 2) {
    return 'Shop name must be at least 2 characters.';
  }
  if (input.name.trim().length > 60) {
    return 'Shop name must be 60 characters or fewer.';
  }
  if (!slugifyShopName(input.name)) {
    return 'Shop name must include letters or numbers.';
  }
  if (!input.category || input.category.trim().length < 2) {
    return 'Please select a shop category.';
  }
  if (!input.description || input.description.trim().length < 6) {
    return 'Please enter a short shop description (at least 6 characters).';
  }
  return null;
}

export function validateProductInput(input: {
  title: string;
  priceDollars: string | number;
  stock: string | number;
  category: string;
  description: string;
}): string | null {
  if (!input.title || input.title.trim().length < 2) {
    return 'Item title must be at least 2 characters.';
  }
  const price = typeof input.priceDollars === 'string' ? Number(input.priceDollars) : input.priceDollars;
  if (!Number.isFinite(price) || price <= 0) {
    return 'Price must be greater than $0.00.';
  }
  const stockNum = typeof input.stock === 'string' ? Number(input.stock) : input.stock;
  if (!Number.isInteger(stockNum) || stockNum < 0) {
    return 'Stock must be a whole number of 0 or more.';
  }
  if (!input.category || input.category.trim().length < 2) {
    return 'Please choose a product category.';
  }
  if (!input.description || input.description.trim().length < 4) {
    return 'Please include a brief product description.';
  }
  return null;
}

export function validateSafeImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('data:image/')) {
    return /^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-zA-Z0-9+/=]+$/.test(trimmed);
  }
  if (trimmed.startsWith('/')) {
    return !trimmed.startsWith('//');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
