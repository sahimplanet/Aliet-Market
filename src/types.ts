export type AuthProvider = 'email' | 'google' | 'microsoft' | 'meta' | 'github';
export type UserStatus = 'active' | 'suspended';
export type OrderStatus = 'Confirmed' | 'Fulfilled' | 'Cancelled';

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  avatarEmoji: string;
  provider: AuthProvider;
  status: UserStatus;
  createdAt: string;
}

export interface Shop {
  id: string;
  ownerId: string;
  ownerName: string;
  ownerAvatarEmoji: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  avatarEmoji: string;
  currency: string;
  isPublic: boolean;
  allowGuestCheckout: boolean;
  freeShippingThresholdCents: number;
  suspendNewSignups: boolean;
  metaAdsEnabled: boolean;
  metaAdsManagerId: string;
  metaAutoTrack: boolean;
  productCount: number;
  createdAt: string;
}

export interface Product {
  id: string;
  shopId: string;
  shopName: string;
  shopSlug: string;
  shopAvatarEmoji: string;
  shopCurrency: string;
  title: string;
  description: string;
  category: string;
  priceCents: number;
  stock: number;
  sku: string;
  emojiIcon: string;
  imageData: string;
  isActive: boolean;
  createdAt: string;
}

export interface OrderItem {
  id: string;
  orderId: string;
  productId: string;
  productTitle: string;
  unitPriceCents: number;
  quantity: number;
}

export interface Order {
  id: string;
  orderNumber: string;
  shopId: string;
  shopName: string;
  buyerUserId: string | null;
  buyerName: string;
  buyerEmail: string;
  shippingAddress: string;
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
  status: OrderStatus;
  items: OrderItem[];
  createdAt: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export interface ShopUserSummary {
  id: string;
  email: string;
  displayName: string;
  avatarEmoji: string;
  provider: AuthProvider;
  status: UserStatus;
  role: 'Owner' | 'Customer' | 'Member';
  ordersCount: number;
  totalSpentCents: number;
  createdAt: string;
}

export interface ShopWorkspacePayload {
  shop: Shop;
  products: Product[];
  sales: Order[];
  users: ShopUserSummary[];
  canEdit: boolean;
}
