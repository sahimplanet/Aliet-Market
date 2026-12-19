import { useCallback, useEffect, useRef, useState } from 'react';
import {
  exchangeSupabaseSession,
  fetchMyOrders,
  fetchSession,
  fetchStorefront,
  logoutSession,
  supabaseClient,
} from './lib/api.ts';
import { Navbar, type AppSection } from './components/Navbar.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { CartDrawer } from './components/CartDrawer.tsx';
import { StorefrontView } from './components/StorefrontView.tsx';
import { ShopsDirectoryView } from './components/ShopsDirectoryView.tsx';
import { ShopStudioView } from './components/ShopStudioView.tsx';
import { OrdersView } from './components/OrdersView.tsx';
import { LegalPageView } from './components/LegalPageView.tsx';
import { ProductDetailModal } from './components/ProductDetailModal.tsx';
import { CreateShopModal } from './components/studio/CreateShopModal.tsx';
import type { CartItem, Order, Product, Shop, UserProfile } from './types.ts';

function readLegalPageFromPath(): 'privacy' | 'terms' | null {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  if (path === '/privacy') return 'privacy';
  if (path === '/terms') return 'terms';
  return null;
}

export default function App() {
  const [activeSection, setActiveSection] = useState<AppSection>('storefront');
  const [legalPage, setLegalPage] = useState<'privacy' | 'terms' | null>(() =>
    readLegalPageFromPath(),
  );
  const [user, setUser] = useState<UserProfile | null>(null);
  const [supabaseConfigured, setSupabaseConfigured] = useState(false);
  const [metaConfigured, setMetaConfigured] = useState(false);
  const [githubConfigured, setGithubConfigured] = useState(false);

  const [shops, setShops] = useState<Shop[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [myOrders, setMyOrders] = useState<Order[]>([]);
  const [loadingStorefront, setLoadingStorefront] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedShopId, setSelectedShopId] = useState<string | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [authError, setAuthError] = useState('');
  const [createShopOpen, setCreateShopOpen] = useState(false);
  const exchangingRef = useRef(false);

  const refreshStorefront = useCallback(async () => {
    try {
      const data = await fetchStorefront();
      setShops(data.shops);
      setProducts(data.products);
    } catch {
      // keep existing state on transient error
    } finally {
      setLoadingStorefront(false);
    }
  }, []);

  const refreshOrders = useCallback(async (signedInUser: UserProfile | null) => {
    if (!signedInUser) {
      setMyOrders([]);
      return;
    }
    try {
      const data = await fetchMyOrders();
      setMyOrders(data.orders);
    } catch {
      setMyOrders([]);
    }
  }, []);

  useEffect(() => {
    let active = true;

    const cleanOAuthParamsFromUrl = () => {
      const url = new URL(window.location.href);
      const hasOAuthHash =
        url.hash.includes('access_token=') ||
        url.hash.includes('error=') ||
        url.hash.includes('error_description=');
      const hasOAuthQuery =
        url.searchParams.has('code') ||
        url.searchParams.has('error') ||
        url.searchParams.has('error_description');
      if (hasOAuthQuery) {
        url.searchParams.delete('code');
        url.searchParams.delete('error');
        url.searchParams.delete('error_code');
        url.searchParams.delete('error_description');
      }
      if (hasOAuthHash || hasOAuthQuery) {
        window.history.replaceState(null, '', url.pathname + url.search);
      }
    };

    const readOAuthErrorFromUrl = (): string | null => {
      const searchParams = new URLSearchParams(window.location.search);
      const hashStr = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : '';
      const hashParams = new URLSearchParams(hashStr);
      const desc =
        searchParams.get('error_description') ||
        hashParams.get('error_description') ||
        searchParams.get('error') ||
        hashParams.get('error');
      return desc ? desc.replace(/\+/g, ' ') : null;
    };

    const isPopupCallback = Boolean(window.opener && window.opener !== window);

    const completeSupabaseExchange = async (
      accessToken: string,
      rawProvider: string | undefined,
    ): Promise<UserProfile | null> => {
      if (exchangingRef.current) return null;
      exchangingRef.current = true;
      try {
        const provider =
          rawProvider === 'google'
            ? 'google'
            : rawProvider === 'azure'
              ? 'microsoft'
              : rawProvider === 'facebook'
                ? 'meta'
                : rawProvider === 'github'
                  ? 'github'
                  : 'email';
        const exchanged = await exchangeSupabaseSession(accessToken, provider);
        cleanOAuthParamsFromUrl();
        if (isPopupCallback) {
          window.opener?.postMessage({ type: 'OAUTH_AUTH_SUCCESS' }, window.location.origin);
          window.close();
          return exchanged.user;
        }
        return exchanged.user;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Sign-in could not be completed.';
        cleanOAuthParamsFromUrl();
        if (isPopupCallback) {
          window.opener?.postMessage(
            { type: 'OAUTH_AUTH_ERROR', error: msg },
            window.location.origin,
          );
          window.close();
          return null;
        }
        if (active) {
          setAuthError(msg);
          setAuthOpen(true);
        }
        return null;
      } finally {
        exchangingRef.current = false;
      }
    };

    const bootstrap = async () => {
      try {
        const urlError = readOAuthErrorFromUrl();
        if (urlError) {
          cleanOAuthParamsFromUrl();
          if (isPopupCallback) {
            window.opener?.postMessage(
              { type: 'OAUTH_AUTH_ERROR', error: urlError },
              window.location.origin,
            );
            window.close();
            return;
          }
          if (active) {
            setAuthError(urlError);
            setAuthOpen(true);
          }
        }

        const sessionInfo = await fetchSession();
        if (!active) return;
        let currentUser = sessionInfo.user;
        setSupabaseConfigured(sessionInfo.supabaseConfigured);
        setMetaConfigured(sessionInfo.metaConfigured);
        setGithubConfigured(sessionInfo.githubConfigured);

        const hashHasToken = window.location.hash.includes('access_token=');
        if (supabaseClient && (!currentUser || hashHasToken || isPopupCallback)) {
          const { data } = await supabaseClient.auth.getSession();
          const token = data.session?.access_token;
          if (token) {
            const rawProvider = data.session?.user?.app_metadata?.provider as string | undefined;
            const exchangedUser = await completeSupabaseExchange(token, rawProvider);
            if (exchangedUser) {
              currentUser = exchangedUser;
            }
          }
        }

        if (!active) return;
        setUser(currentUser);
        await Promise.all([refreshStorefront(), refreshOrders(currentUser)]);
      } catch {
        if (active) setLoadingStorefront(false);
      }
    };

    void bootstrap();

    const authSubscription = supabaseClient
      ? supabaseClient.auth.onAuthStateChange((event, session) => {
          if (event === 'SIGNED_IN' && session?.access_token && active) {
            const rawProvider = session.user?.app_metadata?.provider as string | undefined;
            void completeSupabaseExchange(session.access_token, rawProvider).then(
              async (signedInUser) => {
                if (signedInUser && active && !isPopupCallback) {
                  setUser(signedInUser);
                  setAuthOpen(false);
                  setAuthError('');
                  await Promise.all([refreshStorefront(), refreshOrders(signedInUser)]);
                }
              },
            );
          }
        }).data.subscription
      : null;

    return () => {
      active = false;
      authSubscription?.unsubscribe();
    };
  }, [refreshStorefront, refreshOrders]);

  const handleAuthSuccess = async (signedInUser: UserProfile) => {
    setUser(signedInUser);
    setAuthOpen(false);
    setAuthError('');
    await Promise.all([refreshStorefront(), refreshOrders(signedInUser)]);
  };

  const handleLogout = async () => {
    await logoutSession();
    setUser(null);
    setMyOrders([]);
    await refreshStorefront();
  };

  const handleAddToCart = (product: Product, quantity = 1) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        return prev.map((item) =>
          item.product.id === product.id
            ? {
                ...item,
                quantity: Math.min(product.stock, item.quantity + quantity),
              }
            : item,
        );
      }
      return [...prev, { product, quantity: Math.min(product.stock, quantity) }];
    });
    setCartOpen(true);
  };

  const handleUpdateCartQty = (productId: string, quantity: number) => {
    setCart((prev) =>
      prev.map((item) =>
        item.product.id === productId ? { ...item, quantity } : item,
      ),
    );
  };

  const handleRemoveCartItem = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  };

  const handleOrderSuccess = async () => {
    setCart([]);
    await Promise.all([refreshStorefront(), refreshOrders(user)]);
  };

  const handleOpenShopStudio = (shopId?: string) => {
    if (shopId) {
      setSelectedShopId(shopId);
      setActiveSection('studio');
      return;
    }
    if (shops.length === 0) {
      if (user) {
        setCreateShopOpen(true);
      } else {
        setAuthOpen(true);
      }
      return;
    }
    setActiveSection('studio');
  };

  const handleRequestCreateShop = () => {
    if (!user) {
      setAuthOpen(true);
      return;
    }
    setCreateShopOpen(true);
  };

  const handleShopCreated = async (shop: Shop) => {
    setCreateShopOpen(false);
    setSelectedShopId(shop.id);
    setActiveSection('studio');
    await refreshStorefront();
  };

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  useEffect(() => {
    const handlePopState = () => {
      setLegalPage(readLegalPageFromPath());
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigateSection = (section: AppSection) => {
    setLegalPage(null);
    setActiveSection(section);
    if (window.location.pathname !== '/') {
      window.history.pushState(null, '', '/');
    }
  };

  const navigateLegal = (page: 'privacy' | 'terms') => {
    const targetPath = page === 'privacy' ? '/privacy' : '/terms';
    setLegalPage(page);
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, '', targetPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#EAEDED] text-[#0F1111]">
      <Navbar
        activeSection={activeSection}
        onNavigate={navigateSection}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        selectedCategory={selectedCategory}
        onCategoryChange={setSelectedCategory}
        cartCount={cartCount}
        onOpenCart={() => setCartOpen(true)}
        user={user}
        onOpenAuth={() => setAuthOpen(true)}
        onLogout={handleLogout}
      />

      <main className="flex-1">
        {legalPage ? (
          <LegalPageView
            page={legalPage}
            onBack={() => navigateSection('storefront')}
            onNavigateLegal={navigateLegal}
          />
        ) : (
          <>
            {activeSection === 'storefront' && (
              <StorefrontView
                shops={shops}
                products={products}
                loading={loadingStorefront}
                searchQuery={searchQuery}
                selectedCategory={selectedCategory}
                onSearchChange={setSearchQuery}
                onCategoryChange={setSelectedCategory}
                onSelectProduct={setSelectedProduct}
                onAddToCart={(p) => handleAddToCart(p, 1)}
                onOpenShopStudio={handleOpenShopStudio}
              />
            )}

            {activeSection === 'shops' && (
              <ShopsDirectoryView
                shops={shops}
                user={user}
                onOpenShopConsole={(shopId) => {
                  setSelectedShopId(shopId);
                  navigateSection('studio');
                }}
                onCreateShop={handleRequestCreateShop}
              />
            )}

            {activeSection === 'studio' && (
              <ShopStudioView
                shops={shops}
                selectedShopId={selectedShopId}
                onSelectShop={setSelectedShopId}
                user={user}
                onRequestCreateShop={handleRequestCreateShop}
                onRequestAuth={() => setAuthOpen(true)}
                onStorefrontChanged={refreshStorefront}
              />
            )}

            {activeSection === 'orders' && (
              <OrdersView
                user={user}
                orders={myOrders}
                onOpenAuth={() => setAuthOpen(true)}
                onBrowseStorefront={() => navigateSection('storefront')}
              />
            )}
          </>
        )}
      </main>

      <footer className="bg-[#131921] text-[#CCCCCC] border-t border-[#232F3E]">
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="w-full py-2.5 text-xs font-semibold text-white bg-[#232F3E] hover:bg-[#37475A] cursor-pointer"
        >
          Back to top
        </button>
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          <span className="font-semibold text-white">🛒 Aliet Mart · Marketplace &amp; Seller Console</span>
          <div className="flex flex-wrap items-center justify-center gap-5">
            <button
              type="button"
              onClick={() => navigateSection('storefront')}
              className="hover:text-white hover:underline cursor-pointer"
            >
              Storefront
            </button>
            <button
              type="button"
              onClick={() => navigateSection('shops')}
              className="hover:text-white hover:underline cursor-pointer"
            >
              Shops
            </button>
            <button
              type="button"
              onClick={() => navigateSection('studio')}
              className="hover:text-white hover:underline cursor-pointer"
            >
              Shop Console
            </button>
            <button
              type="button"
              onClick={() => navigateSection('orders')}
              className="hover:text-white hover:underline cursor-pointer"
            >
              Orders
            </button>
            <a
              href="/privacy"
              onClick={(e) => {
                e.preventDefault();
                navigateLegal('privacy');
              }}
              className="hover:text-white hover:underline"
            >
              Privacy Policy
            </a>
            <a
              href="/terms"
              onClick={(e) => {
                e.preventDefault();
                navigateLegal('terms');
              }}
              className="hover:text-white hover:underline"
            >
              Terms of Service
            </a>
          </div>
        </div>
      </footer>

      <AuthModal
        isOpen={authOpen}
        supabaseConfigured={supabaseConfigured}
        metaConfigured={metaConfigured}
        githubConfigured={githubConfigured}
        externalError={authError}
        onClearExternalError={() => setAuthError('')}
        onClose={() => {
          setAuthOpen(false);
          setAuthError('');
        }}
        onSuccess={handleAuthSuccess}
      />

      <CreateShopModal
        isOpen={createShopOpen}
        onClose={() => setCreateShopOpen(false)}
        onCreated={handleShopCreated}
      />

      <ProductDetailModal
        product={selectedProduct}
        onClose={() => setSelectedProduct(null)}
        onAddToCart={handleAddToCart}
        onOpenShopConsole={(shopId) => {
          setSelectedShopId(shopId);
          setActiveSection('studio');
        }}
      />

      <CartDrawer
        isOpen={cartOpen}
        items={cart}
        user={user}
        onClose={() => setCartOpen(false)}
        onUpdateQty={handleUpdateCartQty}
        onRemoveItem={handleRemoveCartItem}
        onOrderSuccess={handleOrderSuccess}
      />
    </div>
  );
}
