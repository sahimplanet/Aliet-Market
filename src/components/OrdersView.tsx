import { formatPrice } from '../lib/commerce.ts';
import type { Order, UserProfile } from '../types.ts';

interface OrdersViewProps {
  user: UserProfile | null;
  orders: Order[];
  onOpenAuth: () => void;
  onBrowseStorefront: () => void;
}

export function OrdersView({
  user,
  orders,
  onOpenAuth,
  onBrowseStorefront,
}: OrdersViewProps) {
  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-5 py-6 space-y-5">
      <div className="border-b border-[#D5D9D9] pb-4">
        <h1 className="text-2xl font-bold text-[#0F1111]">Your Orders</h1>
        <p className="text-xs sm:text-sm text-[#565959] mt-1">
          Track purchases made across seller shops on Aliet Mart.
        </p>
      </div>

      {!user ? (
        <div className="bg-white border border-[#D5D9D9] rounded-md p-10 text-center space-y-4">
          <div className="text-4xl" aria-hidden="true">
            📦
          </div>
          <h2 className="text-lg font-bold text-[#0F1111]">
            Sign in to view your orders
          </h2>
          <p className="text-sm text-[#565959] max-w-md mx-auto">
            Orders placed while signed in appear here with live seller fulfillment status.
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="px-6 py-2.5 text-sm font-bold text-[#0F1111] bg-[#FFD814] hover:bg-[#F7CA00] border border-[#FCD200] rounded-full cursor-pointer"
          >
            Sign In
          </button>
        </div>
      ) : orders.length === 0 ? (
        <div className="bg-white border border-[#D5D9D9] rounded-md p-10 text-center space-y-4">
          <div className="text-4xl" aria-hidden="true">
            🛍️
          </div>
          <h2 className="text-lg font-bold text-[#0F1111]">No orders yet</h2>
          <p className="text-sm text-[#565959]">
            Once you check out from any shop on Aliet Mart, your receipt and status appear here.
          </p>
          <button
            type="button"
            onClick={onBrowseStorefront}
            className="px-6 py-2.5 text-sm font-bold text-[#0F1111] bg-[#FFD814] hover:bg-[#F7CA00] border border-[#FCD200] rounded-full cursor-pointer"
          >
            Browse Listings
          </button>
        </div>
      ) : (
        <div className="space-y-3.5">
          {orders.map((order) => (
            <div
              key={order.id}
              className="bg-white border border-[#D5D9D9] rounded-md overflow-hidden"
            >
              <div className="bg-[#F0F2F2] border-b border-[#D5D9D9] px-5 py-2.5 flex flex-wrap items-center justify-between gap-4 text-xs">
                <div className="flex flex-wrap items-center gap-5">
                  <div>
                    <span className="block uppercase text-[10px] text-[#565959] font-semibold">
                      Order Placed
                    </span>
                    <span className="text-[#0F1111] tabular-nums">
                      {new Date(order.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <div>
                    <span className="block uppercase text-[10px] text-[#565959] font-semibold">
                      Total
                    </span>
                    <span className="font-mono font-semibold text-[#0F1111] tabular-nums">
                      {formatPrice(order.totalCents)}
                    </span>
                  </div>
                  <div>
                    <span className="block uppercase text-[10px] text-[#565959] font-semibold">
                      Seller
                    </span>
                    <span className="text-[#007185] font-medium">{order.shopName}</span>
                  </div>
                </div>

                <div className="text-right">
                  <span className="block uppercase text-[10px] text-[#565959] font-semibold">
                    Order # {order.orderNumber}
                  </span>
                  <span
                    className={`font-bold ${
                      order.status === 'Fulfilled'
                        ? 'text-[#007600]'
                        : order.status === 'Cancelled'
                          ? 'text-[#B12704]'
                          : 'text-[#C45500]'
                    }`}
                  >
                    {order.status}
                  </span>
                </div>
              </div>

              <div className="p-5 space-y-2.5">
                {order.items.map((item) => (
                  <div key={item.id} className="flex justify-between text-sm text-[#0F1111]">
                    <span>
                      {item.productTitle} <span className="text-[#565959]">× {item.quantity}</span>
                    </span>
                    <span className="font-mono tabular-nums font-medium">
                      {formatPrice(item.unitPriceCents * item.quantity)}
                    </span>
                  </div>
                ))}
                <div className="pt-2.5 border-t border-[#E7E7E7] text-xs text-[#565959]">
                  Ship to: <span className="text-[#0F1111]">{order.shippingAddress}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
