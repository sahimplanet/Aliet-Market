import { createClient } from '@supabase/supabase-js';
import type {
  Order,
  OrderStatus,
  Product,
  Shop,
  ShopWorkspacePayload,
  UserProfile,
  UserStatus,
} from '../types.ts';

let memoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  memoryToken = token;
}

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabaseClient =
  supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey, {
        auth: {
          flowType: 'implicit',
          detectSessionInUrl: true,
          persistSession: true,
          autoRefreshToken: true,
        },
      })
    : null;

async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('X-Requested-With', 'XMLHttpRequest');
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }

  const res = await fetch(path, {
    ...init,
    headers,
    credentials: 'same-origin',
  });

  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export async function fetchSession(): Promise<{
  user: UserProfile | null;
  supabaseConfigured: boolean;
  metaConfigured: boolean;
  githubConfigured: boolean;
}> {
  return apiRequest('/api/auth/me');
}

export async function fetchMetaAuthUrl(): Promise<{
  enabled: boolean;
  url?: string;
  message?: string;
}> {
  return apiRequest('/api/auth/meta/url');
}

export async function fetchGithubAuthUrl(): Promise<{
  enabled: boolean;
  url?: string;
  message?: string;
}> {
  return apiRequest('/api/auth/github/url');
}

export async function loginWithEmail(
  email: string,
  password: string,
): Promise<{ user: UserProfile; token: string }> {
  const data = await apiRequest<{ user: UserProfile; token: string }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  setAuthToken(data.token);
  return data;
}

export async function registerWithEmail(payload: {
  email: string;
  password: string;
  displayName: string;
  avatarEmoji: string;
}): Promise<{ user: UserProfile; token: string }> {
  const data = await apiRequest<{ user: UserProfile; token: string }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  setAuthToken(data.token);
  return data;
}

export async function fetchSupabaseProviderStatus(): Promise<{
  configured: boolean;
  providers: { google: boolean; microsoft: boolean; meta: boolean; github: boolean } | null;
}> {
  return apiRequest('/api/auth/supabase-providers');
}

export async function getSupabaseOAuthUrl(
  provider: 'google' | 'microsoft' | 'meta' | 'github',
): Promise<string | null> {
  if (!supabaseClient) return null;

  const supabaseProvider =
    provider === 'microsoft'
      ? 'azure'
      : provider === 'meta'
        ? 'facebook'
        : provider === 'github'
          ? 'github'
          : 'google';

  const { data, error } = await supabaseClient.auth.signInWithOAuth({
    provider: supabaseProvider,
    options: {
      redirectTo: `${window.location.origin}/`,
      skipBrowserRedirect: true,
      ...(provider === 'microsoft' ? { scopes: 'email' } : {}),
      ...(provider === 'google' ? { queryParams: { prompt: 'select_account' } } : {}),
    },
  });

  if (error) {
    throw new Error(error.message);
  }
  return data.url || null;
}

export async function triggerOAuthProvider(
  provider: 'google' | 'microsoft' | 'meta' | 'github',
): Promise<void> {
  const url = await getSupabaseOAuthUrl(provider);
  if (url) {
    window.location.assign(url);
    return;
  }

  const res = await apiRequest<{ enabled: boolean; message?: string }>('/api/auth/provider', {
    method: 'POST',
    body: JSON.stringify({ provider }),
  });
  if (!res.enabled) {
    throw new Error(
      res.message ||
        'This sign-in provider is currently unavailable. Please sign in with Email & Password.',
    );
  }
}

export async function exchangeSupabaseSession(
  accessToken: string,
  provider: 'google' | 'microsoft' | 'meta' | 'github' | 'email',
): Promise<{ user: UserProfile; token: string }> {
  const data = await apiRequest<{ user: UserProfile; token: string }>(
    '/api/auth/supabase-exchange',
    {
      method: 'POST',
      body: JSON.stringify({ accessToken, provider }),
    },
  );
  setAuthToken(data.token);
  return data;
}

export async function logoutSession(): Promise<void> {
  await apiRequest('/api/auth/logout', { method: 'POST' });
  if (supabaseClient) {
    await supabaseClient.auth.signOut().catch(() => undefined);
  }
  setAuthToken(null);
}

export async function fetchStorefront(): Promise<{ shops: Shop[]; products: Product[] }> {
  return apiRequest('/api/storefront');
}

export async function fetchMyOrders(): Promise<{ orders: Order[] }> {
  return apiRequest('/api/orders/mine');
}

export async function placeOrder(payload: {
  items: Array<{ productId: string; quantity: number }>;
  buyerName: string;
  buyerEmail: string;
  shippingAddress: string;
}): Promise<{ orders: Order[] }> {
  return apiRequest('/api/orders', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function createShop(payload: {
  name: string;
  description: string;
  category: string;
  avatarEmoji: string;
  currency: string;
}): Promise<{ shop: Shop }> {
  return apiRequest('/api/shops', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchShopWorkspace(shopId: string): Promise<ShopWorkspacePayload> {
  return apiRequest(`/api/shops/${encodeURIComponent(shopId)}/workspace`);
}

export async function createShopProduct(
  shopId: string,
  payload: {
    title: string;
    description: string;
    category: string;
    priceDollars: number;
    stock: number;
    emojiIcon: string;
    imageData: string;
  },
): Promise<{ product: Product }> {
  return apiRequest(`/api/shops/${encodeURIComponent(shopId)}/products`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateProduct(
  productId: string,
  payload: { title?: string; priceDollars?: number; stock?: number; isActive?: boolean },
): Promise<{ product: Product }> {
  return apiRequest(`/api/products/${encodeURIComponent(productId)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deleteProduct(productId: string): Promise<void> {
  await apiRequest(`/api/products/${encodeURIComponent(productId)}`, {
    method: 'DELETE',
  });
}

export async function updateShopSettings(
  shopId: string,
  payload: {
    name?: string;
    description?: string;
    category?: string;
    avatarEmoji?: string;
    isPublic?: boolean;
    allowGuestCheckout?: boolean;
    freeShippingThresholdDollars?: number;
    suspendNewSignups?: boolean;
    metaAdsEnabled?: boolean;
    metaAdsManagerId?: string;
    metaAutoTrack?: boolean;
  },
): Promise<{ shop: Shop }> {
  return apiRequest(`/api/shops/${encodeURIComponent(shopId)}/settings`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function updateShopUserStatus(
  shopId: string,
  userId: string,
  status: UserStatus,
): Promise<void> {
  await apiRequest(
    `/api/shops/${encodeURIComponent(shopId)}/users/${encodeURIComponent(userId)}/status`,
    {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    },
  );
}

export async function updateOrderStatus(orderId: string, status: OrderStatus): Promise<void> {
  await apiRequest(`/api/orders/${encodeURIComponent(orderId)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}
