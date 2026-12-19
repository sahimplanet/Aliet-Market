import { useMemo, useState } from 'react';
import { Store, Plus, Tag, ShieldCheck, Truck } from 'lucide-react';
import { formatPrice } from '../lib/commerce.ts';
import type { Product, Shop } from '../types.ts';

interface StorefrontViewProps {
  shops: Shop[];
  products: Product[];
  loading: boolean;
  searchQuery: string;
  selectedCategory: string;
  onSearchChange: (value: string) => void;
  onCategoryChange: (category: string) => void;
  onSelectProduct: (product: Product) => void;
  onAddToCart: (product: Product) => void;
  onOpenShopStudio: (shopId?: string) => void;
}

type SortOption = 'newest' | 'price-asc' | 'price-desc';

function splitPriceParts(cents: number, currency = 'USD'): { symbol: string; whole: string; frac: string } {
  const formatted = formatPrice(cents, currency);
  const match = formatted.match(/^([^\d]*)([\d,]+)\.(\d{2})$/);
  if (!match) return { symbol: '', whole: formatted, frac: '' };
  return { symbol: match[1], whole: match[2], frac: match[3] };
}

export function StorefrontView({
  shops,
  products,
  loading,
  searchQuery,
  selectedCategory,
  onSearchChange,
  onCategoryChange,
  onSelectProduct,
  onAddToCart,
  onOpenShopStudio,
}: StorefrontViewProps) {
  const [selectedShopId, setSelectedShopId] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortOption>('newest');

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      if (selectedCategory !== 'All' && p.category !== selectedCategory) return false;
      if (selectedShopId !== 'all' && p.shopId !== selectedShopId) return false;
      if (
        q &&
        !p.title.toLowerCase().includes(q) &&
        !p.description.toLowerCase().includes(q) &&
        !p.shopName.toLowerCase().includes(q) &&
        !p.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    if (sortBy === 'price-asc') {
      return [...list].sort((a, b) => a.priceCents - b.priceCents);
    }
    if (sortBy === 'price-desc') {
      return [...list].sort((a, b) => b.priceCents - a.priceCents);
    }
    return list;
  }, [products, searchQuery, selectedCategory, selectedShopId, sortBy]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) || selectedCategory !== 'All' || selectedShopId !== 'all';

  return (
    <div className="max-w-[1440px] mx-auto px-3 sm:px-5 py-4 space-y-5 pb-14">
      {/* Compact Utility Marketplace Banner (Flat Solid Colors, Zero Gradients) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <div className="lg:col-span-8 bg-[#232F3E] text-white rounded-md border border-[#131921] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="space-y-2 max-w-xl">
            <p className="text-xs font-bold uppercase tracking-wide text-[#FEBD69]">
              Aliet Mart Marketplace
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight leading-tight">
              Buy everyday items or open your own shop to start selling.
            </h1>
            <p className="text-xs sm:text-sm text-[#E6E6E6] leading-relaxed">
              List products, track sales and customer orders, and run your store from one direct
              console.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenShopStudio()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-bold text-[#0F1111] bg-[#FFD814] hover:bg-[#F7CA00] border border-[#FCD200] rounded-md whitespace-nowrap cursor-pointer transition-colors"
            >
              <Store className="w-4 h-4" aria-hidden="true" />
              <span>Start Selling</span>
            </button>
            <a
              href="#catalog-section"
              className="inline-flex items-center justify-center px-5 py-2 text-xs font-semibold text-white bg-[#131921] hover:bg-[#0D1117] border border-white/25 rounded-md whitespace-nowrap"
            >
              Browse Listings
            </a>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white border border-[#D5D9D9] rounded-md p-4 grid grid-cols-3 lg:grid-cols-1 gap-3 lg:gap-0 lg:divide-y divide-[#E7E7E7]">
          <div className="flex flex-col lg:flex-row lg:items-center gap-2 lg:gap-3 lg:py-2 first:pt-0">
            <Tag className="w-4 h-4 text-[#007185] shrink-0" aria-hidden="true" />
            <div>
              <p className="text-xs font-bold text-[#0F1111]">Direct Seller Pricing</p>
              <p className="text-[11px] text-[#565959] hidden sm:block">
                Real inventory managed directly by shop owners.
              </p>
            </div>
          </div>
          <div className="flex flex-col lg:flex-row lg:items-center gap-2 lg:gap-3 lg:py-2">
            <Truck className="w-4 h-4 text-[#007185] shrink-0" aria-hidden="true" />
            <div>
              <p className="text-xs font-bold text-[#0F1111]">Free Shipping Threshold</p>
              <p className="text-[11px] text-[#565959] hidden sm:block">
                Configurable per storefront inside Settings.
              </p>
            </div>
          </div>
          <div className="flex flex-col lg:flex-row lg:items-center gap-2 lg:gap-3 lg:py-2 last:pb-0">
            <ShieldCheck className="w-4 h-4 text-[#007600] shrink-0" aria-hidden="true" />
            <div>
              <p className="text-xs font-bold text-[#0F1111]">Verified Shop Consoles</p>
              <p className="text-[11px] text-[#565959] hidden sm:block">
                Public shops are view-only for non-owners.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Results Toolbar */}
      <section id="catalog-section" className="space-y-3">
        <div className="bg-white border border-[#D5D9D9] rounded-md px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-[#0F1111]">
            <span className="font-semibold tabular-nums">
              {filteredProducts.length}{' '}
              {filteredProducts.length === 1 ? 'result' : 'results'}
            </span>
            <span className="text-[#565959]">
              across {shops.length} {shops.length === 1 ? 'shop' : 'shops'}
            </span>
            {selectedCategory !== 'All' && (
              <span className="text-[#C7511F] font-semibold">in &ldquo;{selectedCategory}&rdquo;</span>
            )}
            {searchQuery.trim() && (
              <span className="text-[#0F1111]">
                for <span className="font-bold text-[#C7511F]">&ldquo;{searchQuery.trim()}&rdquo;</span>
              </span>
            )}
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  onSearchChange('');
                  onCategoryChange('All');
                  setSelectedShopId('all');
                }}
                className="text-xs font-semibold text-[#007185] hover:text-[#C7511F] hover:underline ml-1 cursor-pointer"
              >
                Clear filters
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {shops.length > 0 && (
              <select
                value={selectedShopId}
                onChange={(e) => setSelectedShopId(e.target.value)}
                aria-label="Filter by shop"
                className="px-2.5 py-1.5 text-xs font-medium bg-[#F0F2F2] hover:bg-[#E3E6E6] border border-[#D5D9D9] rounded-md text-[#0F1111] focus:outline-none focus:border-[#007185] cursor-pointer"
              >
                <option value="all">Seller: All Shops</option>
                {shops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.avatarEmoji} {s.name}
                  </option>
                ))}
              </select>
            )}

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="Sort listings"
              className="px-2.5 py-1.5 text-xs font-medium bg-[#F0F2F2] hover:bg-[#E3E6E6] border border-[#D5D9D9] rounded-md text-[#0F1111] focus:outline-none focus:border-[#007185] cursor-pointer"
            >
              <option value="newest">Sort by: Newest</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
            </select>
          </div>
        </div>

        {/* Dense Marketplace Grid */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {[1, 2, 3, 4].map((slot) => (
              <div
                key={slot}
                className="h-80 bg-white border border-[#D5D9D9] rounded-md animate-pulse"
              />
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="bg-white border border-[#D5D9D9] rounded-md p-10 sm:p-14 text-center space-y-4">
            <div className="w-14 h-14 mx-auto rounded-md bg-[#F0F2F2] border border-[#D5D9D9] flex items-center justify-center text-3xl">
              📦
            </div>
            <div className="max-w-md mx-auto space-y-1.5">
              <h2 className="text-lg font-bold text-[#0F1111]">
                {products.length === 0
                  ? 'No items listed on Aliet Mart yet'
                  : 'No matching items found'}
              </h2>
              <p className="text-sm text-[#565959]">
                {products.length === 0
                  ? 'Aliet Mart launches clean without demo inventory. Sign in, open your shop, and publish your first product listing.'
                  : 'Try another search term or clear your category and seller filters.'}
              </p>
            </div>
            {products.length === 0 ? (
              <button
                type="button"
                onClick={() => onOpenShopStudio()}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-[#0F1111] bg-[#FFD814] hover:bg-[#F7CA00] border border-[#FCD200] rounded-md cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Create Your First Shop</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onSearchChange('');
                  onCategoryChange('All');
                  setSelectedShopId('all');
                }}
                className="px-4 py-2 text-xs font-semibold text-[#0F1111] bg-[#F0F2F2] hover:bg-[#E3E6E6] border border-[#D5D9D9] rounded-md cursor-pointer"
              >
                Reset All Filters
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {filteredProducts.map((product) => {
              const price = splitPriceParts(product.priceCents, product.shopCurrency);
              return (
                <article
                  key={product.id}
                  className="bg-white border border-[#D5D9D9] hover:border-[#A6A6A6] rounded-md overflow-hidden flex flex-col transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onSelectProduct(product)}
                    className="aspect-square max-h-56 w-full bg-[#F7F8F8] border-b border-[#E7E7E7] overflow-hidden flex items-center justify-center cursor-pointer"
                  >
                    {product.imageData ? (
                      <img
                        src={product.imageData}
                        alt={product.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center gap-2 p-4">
                        <span className="text-5xl" aria-hidden="true">
                          {product.emojiIcon}
                        </span>
                        <span className="text-[11px] font-medium text-[#565959]">
                          {product.category}
                        </span>
                      </div>
                    )}
                  </button>

                  <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                    <div className="space-y-1.5">
                      <button
                        type="button"
                        onClick={() => onSelectProduct(product)}
                        className="text-left block w-full cursor-pointer"
                      >
                        <h3 className="text-sm font-medium text-[#0F1111] hover:text-[#C7511F] line-clamp-2 leading-snug">
                          {product.title}
                        </h3>
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenShopStudio(product.shopId)}
                        className="inline-flex items-center gap-1 text-xs text-[#007185] hover:text-[#C7511F] hover:underline cursor-pointer max-w-full"
                      >
                        <span aria-hidden="true">{product.shopAvatarEmoji}</span>
                        <span className="truncate">{product.shopName}</span>
                      </button>

                      <div className="flex items-baseline gap-0.5 text-[#0F1111] tabular-nums pt-0.5">
                        <span className="text-xs font-medium align-top self-start mt-1">
                          {price.symbol}
                        </span>
                        <span className="text-2xl font-bold leading-none">{price.whole}</span>
                        {price.frac && (
                          <span className="text-xs font-bold align-top self-start mt-0.5">
                            {price.frac}
                          </span>
                        )}
                      </div>

                      <p
                        className={`text-xs font-medium tabular-nums ${
                          product.stock > 5
                            ? 'text-[#007600]'
                            : product.stock > 0
                              ? 'text-[#B12704]'
                              : 'text-[#B12704]'
                        }`}
                      >
                        {product.stock > 5
                          ? `In Stock (${product.stock})`
                          : product.stock > 0
                            ? `Only ${product.stock} left in stock`
                            : 'Currently unavailable'}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={product.stock <= 0}
                      onClick={() => onAddToCart(product)}
                      aria-label={`Add ${product.title} to cart`}
                      className="w-full py-2 px-3 text-xs font-bold text-[#0F1111] bg-[#FFD814] hover:bg-[#F7CA00] border border-[#FCD200] rounded-full disabled:opacity-40 disabled:bg-[#F0F2F2] disabled:border-[#D5D9D9] transition-colors cursor-pointer"
                    >
                      {product.stock > 0 ? 'Add to Cart' : 'Out of Stock'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
