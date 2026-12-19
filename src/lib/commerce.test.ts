import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALLOWED_CURRENCIES,
  canManageShop,
  computeCartTotals,
  computeSalesMetrics,
  formatPrice,
  maskDisplayNameForViewer,
  maskEmailForViewer,
  slugifyShopName,
  validateProductInput,
  validateSafeImageUrl,
  validateShopInput,
} from './commerce.ts';
import type { Order, Product, UserProfile } from '../types.ts';

const ownerUser: UserProfile = {
  id: 'u1',
  email: 'test@app.con',
  displayName: 'Test Merchant',
  avatarEmoji: '🛍️',
  provider: 'email',
  status: 'active',
  createdAt: '2026-12-18T00:00:00.000Z',
};

const otherUser: UserProfile = {
  ...ownerUser,
  id: 'u2',
  email: 'buyer@app.con',
  displayName: 'Viewer User',
};

const sampleProduct: Product = {
  id: 'p1',
  shopId: 's1',
  shopName: 'North Studio',
  shopSlug: 'north-studio',
  shopAvatarEmoji: '🏪',
  shopCurrency: 'USD',
  title: 'Ceramic Pour-Over Dripper',
  description: 'Wheel-thrown stoneware coffee dripper.',
  category: 'Home & Living',
  priceCents: 4500,
  stock: 8,
  sku: 'NS-001',
  emojiIcon: '☕',
  imageData: '',
  isActive: true,
  createdAt: '2026-12-18T00:00:00.000Z',
};

test('formatPrice renders USD currency accurately', () => {
  assert.equal(formatPrice(4500, 'USD'), '$45.00');
  assert.equal(formatPrice(0, 'USD'), '$0.00');
});

test('slugifyShopName normalizes names cleanly', () => {
  assert.equal(slugifyShopName('  Atelier & Clay Co.  '), 'atelier-clay-co');
});

test('canManageShop enforces owner match and active status', () => {
  assert.equal(canManageShop(ownerUser, { ownerId: 'u1' }), true);
  assert.equal(canManageShop(otherUser, { ownerId: 'u1' }), false);
  assert.equal(canManageShop(null, { ownerId: 'u1' }), false);
  assert.equal(canManageShop({ ...ownerUser, status: 'suspended' }, { ownerId: 'u1' }), false);
});

test('maskEmailForViewer protects email privacy for non-owners', () => {
  assert.equal(maskEmailForViewer('test@app.con', true), 'test@app.con');
  assert.equal(maskEmailForViewer('test@app.con', false), 't***@app.con');
});

test('computeCartTotals applies shipping below threshold and waives above', () => {
  const below = computeCartTotals([{ product: sampleProduct, quantity: 2 }], 10000);
  assert.equal(below.subtotalCents, 9000);
  assert.equal(below.shippingCents, 1200);
  assert.equal(below.totalCents, 10200);
  assert.equal(below.freeShippingRemainingCents, 1000);

  const above = computeCartTotals([{ product: sampleProduct, quantity: 3 }], 10000);
  assert.equal(above.subtotalCents, 13500);
  assert.equal(above.shippingCents, 0);
  assert.equal(above.totalCents, 13500);
  assert.equal(above.freeShippingRemainingCents, 0);
});

test('computeSalesMetrics excludes cancelled orders from revenue', () => {
  const orders: Order[] = [
    {
      id: 'o1',
      orderNumber: 'ORD-1001',
      shopId: 's1',
      shopName: 'North Studio',
      buyerUserId: 'u2',
      buyerName: 'Buyer One',
      buyerEmail: 'buyer@app.con',
      shippingAddress: '12 Oak St',
      subtotalCents: 4500,
      shippingCents: 1200,
      totalCents: 5700,
      status: 'Fulfilled',
      items: [],
      createdAt: '2026-12-18T00:00:00.000Z',
    },
    {
      id: 'o2',
      orderNumber: 'ORD-1002',
      shopId: 's1',
      shopName: 'North Studio',
      buyerUserId: null,
      buyerName: 'Buyer Two',
      buyerEmail: 'two@app.con',
      shippingAddress: '34 Pine St',
      subtotalCents: 4500,
      shippingCents: 1200,
      totalCents: 5700,
      status: 'Cancelled',
      items: [],
      createdAt: '2026-12-18T00:00:00.000Z',
    },
  ];
  const metrics = computeSalesMetrics(orders);
  assert.equal(metrics.totalRevenueCents, 5700);
  assert.equal(metrics.orderCount, 2);
  assert.equal(metrics.fulfilledCount, 1);
  assert.equal(metrics.averageOrderCents, 5700);
});

test('validation rejects invalid inputs and unsafe image URLs', () => {
  assert.ok(validateShopInput({ name: 'A', description: 'Too short', category: 'Home' }));
  assert.equal(
    validateShopInput({ name: 'North Studio', description: 'Handcrafted ceramic wares', category: 'Home' }),
    null,
  );
  assert.ok(validateProductInput({ title: 'Mug', priceDollars: 0, stock: 5, category: 'Home', description: 'Clay mug' }));
  assert.equal(
    validateProductInput({ title: 'Clay Mug', priceDollars: '28.50', stock: 5, category: 'Home', description: 'Handmade clay mug' }),
    null,
  );
  assert.equal(validateSafeImageUrl('javascript:alert(1)'), false);
  assert.equal(validateSafeImageUrl('https://example.com/item.jpg'), true);
});

test('maskDisplayNameForViewer masks buyer names for non-owners', () => {
  assert.equal(maskDisplayNameForViewer('Jordan Lee', true), 'Jordan Lee');
  assert.equal(maskDisplayNameForViewer('Jordan Lee', false), 'J***');
  assert.equal(maskDisplayNameForViewer('   ', false), 'Customer');
});

test('ALLOWED_CURRENCIES includes supported marketplace currencies', () => {
  assert.deepEqual(ALLOWED_CURRENCIES, ['USD', 'EUR', 'GBP']);
});

