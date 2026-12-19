import { Plus, Eye, Settings2 } from 'lucide-react';
import type { Shop, UserProfile } from '../types.ts';

interface ShopsDirectoryViewProps {
  shops: Shop[];
  user: UserProfile | null;
  onOpenShopConsole: (shopId: string) => void;
  onCreateShop: () => void;
}

export function ShopsDirectoryView({
  shops,
  user,
  onOpenShopConsole,
  onCreateShop,
}: ShopsDirectoryViewProps) {
  return (
    <div className="max-w-[1440px] mx-auto px-3 sm:px-5 py-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#D5D9D9] pb-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F1111]">Seller Shops Directory</h1>
          <p className="text-xs sm:text-sm text-[#565959] mt-1">
            Browse public shops on Aliet Mart. Owners manage inventory, sales, users, and settings;
            visitors can view any public shop in read-only mode.
          </p>
        </div>

        <button
          type="button"
          onClick={onCreateShop}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold text-[#0F1111] bg-[#FFD814] hover:bg-[#F7CA00] border border-[#FCD200] rounded-full whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Create Shop</span>
        </button>
      </div>

      {shops.length === 0 ? (
        <div className="bg-white border border-[#D5D9D9] rounded-md p-12 text-center space-y-4">
          <div className="text-4xl" aria-hidden="true">
            🏬
          </div>
          <h2 className="text-lg font-bold text-[#0F1111]">No shops created yet</h2>
          <p className="text-sm text-[#565959] max-w-md mx-auto">
            Open the first seller shop on Aliet Mart to list products and manage sales.
          </p>
          <button
            type="button"
            onClick={onCreateShop}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-bold text-[#0F1111] bg-[#FFD814] hover:bg-[#F7CA00] border border-[#FCD200] rounded-full cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Create First Shop</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {shops.map((shop) => {
            const isOwner = Boolean(user && user.id === shop.ownerId);
            return (
              <div
                key={shop.id}
                className="bg-white border border-[#D5D9D9] rounded-md p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="w-11 h-11 rounded-md bg-[#F0F2F2] border border-[#D5D9D9] flex items-center justify-center text-2xl shrink-0">
                      {shop.avatarEmoji}
                    </div>
                    <span
                      className={`text-[11px] font-bold ${
                        isOwner ? 'text-[#007600]' : 'text-[#565959]'
                      }`}
                    >
                      {isOwner ? 'Your Shop' : 'View Only'}
                    </span>
                  </div>

                  <div>
                    <h2 className="text-base font-bold text-[#0F1111]">{shop.name}</h2>
                    <p className="text-xs text-[#565959] mt-0.5">
                      {shop.category} · {shop.ownerAvatarEmoji} {shop.ownerName}
                    </p>
                  </div>

                  <p className="text-xs text-[#0F1111] line-clamp-2">{shop.description}</p>
                </div>

                <div className="pt-3 border-t border-[#E7E7E7] flex items-center justify-between gap-3">
                  <span className="text-xs text-[#565959] tabular-nums">
                    {shop.productCount} {shop.productCount === 1 ? 'listing' : 'listings'}
                  </span>

                  <button
                    type="button"
                    onClick={() => onOpenShopConsole(shop.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-[#0F1111] bg-[#F0F2F2] hover:bg-[#E3E6E6] border border-[#D5D9D9] rounded-md cursor-pointer"
                  >
                    {isOwner ? (
                      <>
                        <Settings2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Manage Console</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>View Console</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
