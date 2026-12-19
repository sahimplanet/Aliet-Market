import { Search, ShoppingCart, LogOut, Menu, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { UserProfile } from '../types.ts';

export type AppSection = 'storefront' | 'shops' | 'studio' | 'orders';

export const MARKET_CATEGORIES = [
  'All',
  'Home & Living',
  'Apparel',
  'Objects',
  'Food & Drink',
  'Audio & Tech',
  'Books',
];

interface NavbarProps {
  activeSection: AppSection;
  onNavigate: (section: AppSection) => void;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  selectedCategory: string;
  onCategoryChange: (category: string) => void;
  cartCount: number;
  onOpenCart: () => void;
  user: UserProfile | null;
  onOpenAuth: () => void;
  onLogout: () => void;
}

export function Navbar({
  activeSection,
  onNavigate,
  searchQuery,
  onSearchChange,
  selectedCategory,
  onCategoryChange,
  cartCount,
  onOpenCart,
  user,
  onOpenAuth,
  onLogout,
}: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: Array<{ id: AppSection; label: string }> = [
    { id: 'storefront', label: 'Storefront' },
    { id: 'shops', label: 'Shops' },
    { id: 'studio', label: 'Shop Console' },
    { id: 'orders', label: 'Orders' },
  ];

  const handleNav = (id: AppSection) => {
    onNavigate(id);
    setMobileMenuOpen(false);
  };

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    onNavigate('storefront');
    const el = document.getElementById('catalog-section');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleCategoryClick = (cat: string) => {
    onCategoryChange(cat);
    onNavigate('storefront');
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-30">
      {/* Row 1: Primary dark utility bar */}
      <div className="bg-[#131921] text-white">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-5 h-15 flex items-center justify-between gap-2 sm:gap-4">
          {/* Brand */}
          <button
            type="button"
            onClick={() => handleNav('storefront')}
            className="flex items-center gap-2 whitespace-nowrap shrink-0 px-1.5 py-1 rounded border border-transparent hover:border-white/70 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FEBD69]"
          >
            <span className="text-lg leading-none" aria-hidden="true">
              🛒
            </span>
            <span className="text-lg sm:text-xl font-bold tracking-tight leading-none">
              Aliet <span className="text-[#FEBD69]">Mart</span>
            </span>
          </button>

          {/* Desktop Integrated Search Bar */}
          <form
            onSubmit={handleSearchSubmit}
            className="hidden md:flex flex-1 max-w-2xl h-10 rounded-md overflow-hidden bg-white focus-within:ring-2 focus-within:ring-[#FEBD69]"
            role="search"
          >
            <select
              value={selectedCategory}
              onChange={(e) => {
                onCategoryChange(e.target.value);
                onNavigate('storefront');
              }}
              aria-label="Filter category"
              className="bg-[#E6E6E6] hover:bg-[#D4D4D4] text-[#0F1111] text-xs font-medium px-2.5 border-r border-[#CDCDCD] focus:outline-none cursor-pointer shrink-0 max-w-36"
            >
              {MARKET_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === 'All' ? 'All Departments' : cat}
                </option>
              ))}
            </select>

            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search Aliet Mart items or shops..."
              aria-label="Search Aliet Mart"
              className="flex-1 min-w-0 px-3 text-sm text-[#0F1111] placeholder:text-[#565959] bg-white focus:outline-none"
            />

            <button
              type="submit"
              aria-label="Search"
              className="px-4 bg-[#FEBD69] hover:bg-[#F3A847] text-[#131921] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
            >
              <Search className="w-5 h-5" aria-hidden="true" />
            </button>
          </form>

          {/* Right Account / Orders / Cart */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {user ? (
              <div className="hidden sm:flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleNav('studio')}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded border border-transparent hover:border-white/70 text-left cursor-pointer whitespace-nowrap"
                >
                  <span aria-hidden="true" className="text-lg leading-none">
                    {user.avatarEmoji}
                  </span>
                  <span className="leading-tight">
                    <span className="block text-[11px] text-[#CCCCCC]">Hello,</span>
                    <span className="block text-xs font-bold max-w-28 truncate">
                      {user.displayName}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onLogout}
                  aria-label="Sign out"
                  title="Sign out"
                  className="p-2 text-[#CCCCCC] hover:text-white rounded border border-transparent hover:border-white/70 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="hidden sm:flex flex-col items-start px-2.5 py-1 rounded border border-transparent hover:border-white/70 leading-tight whitespace-nowrap cursor-pointer"
              >
                <span className="text-[11px] text-[#CCCCCC]">Hello, sign in</span>
                <span className="text-xs font-bold">Account &amp; Shops</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => handleNav('orders')}
              className="hidden lg:flex flex-col items-start px-2.5 py-1 rounded border border-transparent hover:border-white/70 leading-tight whitespace-nowrap cursor-pointer"
            >
              <span className="text-[11px] text-[#CCCCCC]">Returns</span>
              <span className="text-xs font-bold">&amp; Orders</span>
            </button>

            <button
              type="button"
              onClick={onOpenCart}
              aria-label={`Open shopping cart with ${cartCount} items`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-transparent hover:border-white/70 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="relative inline-flex items-center">
                <ShoppingCart className="w-6 h-6" aria-hidden="true" />
                <span className="absolute -top-2 -right-2 min-w-[18px] h-[18px] px-1 rounded-full bg-[#F08804] text-[#131921] text-[11px] font-bold flex items-center justify-center tabular-nums">
                  {cartCount}
                </span>
              </span>
              <span className="text-xs font-bold hidden sm:inline ml-1">Cart</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileMenuOpen}
              className="md:hidden p-2 text-white rounded border border-white/25 cursor-pointer shrink-0"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Search Bar */}
        <div className="md:hidden px-3 pb-2.5">
          <form
            onSubmit={handleSearchSubmit}
            className="flex h-9 rounded-md overflow-hidden bg-white"
            role="search"
          >
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search Aliet Mart..."
              aria-label="Search Aliet Mart"
              className="flex-1 min-w-0 px-3 text-sm text-[#0F1111] placeholder:text-[#565959] bg-white focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Search"
              className="px-3.5 bg-[#FEBD69] text-[#131921] flex items-center justify-center shrink-0 cursor-pointer"
            >
              <Search className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>
        </div>
      </div>

      {/* Row 2: Secondary slate navigation strip */}
      <div className="bg-[#232F3E] text-white hidden md:block">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-5 h-10 flex items-center gap-1 overflow-x-auto">
          <nav className="flex items-center gap-1 shrink-0" aria-label="Primary navigation">
            {navItems.map((item) => {
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    active
                      ? 'border-white bg-[#131921] text-white'
                      : 'border-transparent text-white hover:border-white/70'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <span className="h-4 w-px bg-white/25 mx-2 shrink-0" aria-hidden="true" />

          <div className="flex items-center gap-1 overflow-x-auto">
            {MARKET_CATEGORIES.filter((c) => c !== 'All').map((cat) => {
              const active = activeSection === 'storefront' && selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => handleCategoryClick(cat)}
                  className={`px-2.5 py-1 text-xs rounded border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    active
                      ? 'border-[#FEBD69] text-[#FEBD69] font-semibold'
                      : 'border-transparent text-[#E6E6E6] hover:border-white/60 hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Mobile Dropdown Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-[#232F3E] text-white border-t border-white/15 px-3 py-3 space-y-3">
          <div className="flex flex-wrap gap-2">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded border whitespace-nowrap ${
                  activeSection === item.id
                    ? 'bg-[#FEBD69] text-[#131921] border-[#FEBD69]'
                    : 'bg-[#131921] text-white border-white/20'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-1.5 pt-2 border-t border-white/15">
            {MARKET_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => handleCategoryClick(cat)}
                className={`px-2.5 py-1 text-xs rounded border whitespace-nowrap ${
                  selectedCategory === cat
                    ? 'border-[#FEBD69] text-[#FEBD69]'
                    : 'border-white/20 text-[#E6E6E6]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="pt-2 border-t border-white/15 flex items-center justify-between gap-2">
            {user ? (
              <>
                <span className="inline-flex items-center gap-2 text-xs font-semibold">
                  <span aria-hidden="true">{user.avatarEmoji}</span>
                  <span>{user.displayName}</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onLogout();
                    setMobileMenuOpen(false);
                  }}
                  className="px-3 py-1.5 text-xs font-semibold bg-[#131921] border border-white/30 rounded text-white"
                >
                  Sign Out
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onOpenAuth();
                  setMobileMenuOpen(false);
                }}
                className="w-full px-4 py-2 text-xs font-bold bg-[#FFD814] text-[#0F1111] rounded-md"
              >
                Sign In / Create Account
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
