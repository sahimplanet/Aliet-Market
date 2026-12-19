import { useCallback, useEffect, useState } from 'react';
import { Plus, Eye, ShieldCheck, AlertCircle } from 'lucide-react';
import { fetchShopWorkspace } from '../lib/api.ts';
import { InventoryTab } from './studio/InventoryTab.tsx';
import { SalesTab } from './studio/SalesTab.tsx';
import { UsersTab } from './studio/UsersTab.tsx';
import { SettingsTab } from './studio/SettingsTab.tsx';
import type { Shop, ShopWorkspacePayload, UserProfile } from '../types.ts';

export type StudioTab = 'inventory' | 'sales' | 'users' | 'settings';

interface ShopStudioViewProps {
  shops: Shop[];
  selectedShopId: string | null;
  onSelectShop: (shopId: string) => void;
  user: UserProfile | null;
  onRequestCreateShop: () => void;
  onRequestAuth: () => void;
  onStorefrontChanged: () => Promise<void>;
}

export function ShopStudioView({
  shops,
  selectedShopId,
  onSelectShop,
  user,
  onRequestCreateShop,
  onRequestAuth,
  onStorefrontChanged,
}: ShopStudioViewProps) {
  const [activeTab, setActiveTab] = useState<StudioTab>('inventory');
  const [workspace, setWorkspace] = useState<ShopWorkspacePayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const effectiveShopId =
    selectedShopId && shops.some((s) => s.id === selectedShopId)
      ? selectedShopId
      : shops.find((s) => user && s.ownerId === user.id)?.id || shops[0]?.id || null;

  const loadWorkspace = useCallback(async () => {
    if (!effectiveShopId) {
      setWorkspace(null);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const data = await fetchShopWorkspace(effectiveShopId);
      setWorkspace(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load shop console.');
      setWorkspace(null);
    } finally {
      setLoading(false);
    }
  }, [effectiveShopId]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace, user?.id]);

  const handleRefreshAll = async () => {
    await loadWorkspace();
    await onStorefrontChanged();
  };

  if (shops.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-3 sm:px-5 py-10">
        <div className="bg-white border border-[#D5D9D9] rounded-md p-10 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-md bg-[#F0F2F2] border border-[#D5D9D9] flex items-center justify-center text-3xl">
            🏪
          </div>
          <div className="space-y-1.5 max-w-md mx-auto">
            <h1 className="text-xl font-bold text-[#0F1111]">
              Create your Aliet Mart shop to start selling
            </h1>
            <p className="text-sm text-[#565959]">
              Once your shop is open, manage inventory, track sales, review customers, and adjust
              settings here.
            </p>
          </div>
          {user ? (
            <button
              type="button"
              onClick={onRequestCreateShop}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-bold text-[#0F1111] bg-[#FFD814] hover:bg-[#F7CA00] border border-[#FCD200] rounded-full cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Create Shop</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onRequestAuth}
              className="px-6 py-2.5 text-sm font-bold text-[#0F1111] bg-[#FFD814] hover:bg-[#F7CA00] border border-[#FCD200] rounded-full cursor-pointer"
            >
              Sign In to Create a Shop
            </button>
          )}
        </div>
      </div>
    );
  }

  const tabs: Array<{ id: StudioTab; label: string }> = [
    { id: 'inventory', label: 'Inventory' },
    { id: 'sales', label: 'Sales' },
    { id: 'users', label: 'Users' },
    { id: 'settings', label: 'Settings' },
  ];

  return (
    <div className="max-w-[1440px] mx-auto px-3 sm:px-5 py-5 space-y-4">
      {/* Seller Console Header */}
      <div className="bg-white border border-[#D5D9D9] rounded-md p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-md bg-[#F0F2F2] border border-[#D5D9D9] flex items-center justify-center text-2xl shrink-0">
            {workspace?.shop.avatarEmoji || '🏪'}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-[#0F1111] truncate">
                {workspace?.shop.name || 'Seller Console'}
              </h1>
              {workspace && (
                <span
                  className={`text-xs font-bold ${
                    workspace.canEdit ? 'text-[#007600]' : 'text-[#565959]'
                  }`}
                >
                  · {workspace.canEdit ? 'Owner Access' : 'View Only'}
                </span>
              )}
            </div>
            <p className="text-xs text-[#565959] truncate">
              {workspace?.shop.category} · Owner: {workspace?.shop.ownerAvatarEmoji}{' '}
              {workspace?.shop.ownerName}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <select
            value={effectiveShopId || ''}
            onChange={(e) => onSelectShop(e.target.value)}
            aria-label="Select shop to view or manage"
            className="px-3 py-2 text-xs sm:text-sm bg-[#F0F2F2] border border-[#D5D9D9] rounded-md text-[#0F1111] focus:outline-none focus:border-[#007185] cursor-pointer"
          >
            {shops.map((s) => (
              <option key={s.id} value={s.id}>
                {s.avatarEmoji} {s.name}
                {user && s.ownerId === user.id ? ' (Yours)' : ''}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={user ? onRequestCreateShop : onRequestAuth}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold text-[#0F1111] bg-[#FFD814] hover:bg-[#F7CA00] border border-[#FCD200] rounded-full whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>New Shop</span>
          </button>
        </div>
      </div>

      {/* Access Notice */}
      {workspace && !workspace.canEdit && (
        <div
          role="status"
          className="bg-white border border-[#D5D9D9] border-l-4 border-l-[#007185] rounded-md px-4 py-3 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2 text-xs sm:text-sm text-[#0F1111]">
            <Eye className="w-4 h-4 text-[#007185] shrink-0" aria-hidden="true" />
            <span>
              <strong>View-Only Mode:</strong> Non-owners can browse Inventory, Sales, Users, and
              Settings, while only the shop owner can make changes.
            </span>
          </div>
          {!user && (
            <button
              type="button"
              onClick={onRequestAuth}
              className="text-xs font-semibold text-[#007185] hover:text-[#C7511F] hover:underline cursor-pointer whitespace-nowrap"
            >
              Sign in as owner
            </button>
          )}
        </div>
      )}

      {workspace && workspace.canEdit && (
        <div className="bg-white border border-[#D5D9D9] border-l-4 border-l-[#007600] rounded-md px-4 py-2.5 flex items-center gap-2 text-xs text-[#007600] font-medium">
          <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>
            Signed in as store owner ({user?.avatarEmoji} {user?.displayName}). Full editing enabled.
          </span>
        </div>
      )}

      {/* Tabs */}
      <div
        className="border-b border-[#D5D9D9] flex items-center gap-1 overflow-x-auto bg-white px-3 rounded-t-md border-t border-x"
        role="tablist"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-3 text-xs sm:text-sm font-semibold border-b-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                isActive
                  ? 'border-[#C7511F] text-[#0F1111]'
                  : 'border-transparent text-[#565959] hover:text-[#0F1111]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {error && (
        <div
          role="alert"
          className="p-4 bg-[#FFF4F4] border border-[#B12704]/30 rounded-md text-sm text-[#B12704] flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {loading && !workspace ? (
        <div className="h-64 bg-white border border-[#D5D9D9] rounded-md animate-pulse" />
      ) : workspace ? (
        <div>
          {activeTab === 'inventory' && (
            <InventoryTab
              shop={workspace.shop}
              products={workspace.products}
              canEdit={workspace.canEdit}
              onRefresh={handleRefreshAll}
            />
          )}
          {activeTab === 'sales' && (
            <SalesTab
              shop={workspace.shop}
              sales={workspace.sales}
              canEdit={workspace.canEdit}
              onRefresh={handleRefreshAll}
            />
          )}
          {activeTab === 'users' && (
            <UsersTab
              shop={workspace.shop}
              users={workspace.users}
              canEdit={workspace.canEdit}
              onRefresh={handleRefreshAll}
            />
          )}
          {activeTab === 'settings' && (
            <SettingsTab
              shop={workspace.shop}
              users={workspace.users}
              canEdit={workspace.canEdit}
              onRefresh={handleRefreshAll}
            />
          )}
        </div>
      ) : null}
    </div>
  );
}
