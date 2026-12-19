import { useState, type FormEvent } from 'react';
import { X, Minus, Plus, Trash2, CheckCircle2, AlertCircle } from 'lucide-react';
import { computeCartTotals, formatPrice } from '../lib/commerce.ts';
import { placeOrder } from '../lib/api.ts';
import type { CartItem, Order, UserProfile } from '../types.ts';

interface CartDrawerProps {
  isOpen: boolean;
  items: CartItem[];
  user: UserProfile | null;
  onClose: () => void;
  onUpdateQty: (productId: string, quantity: number) => void;
  onRemoveItem: (productId: string) => void;
  onOrderSuccess: (orders: Order[]) => void;
}

export function CartDrawer({
  isOpen,
  items,
  user,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onOrderSuccess,
}: CartDrawerProps) {
  const [buyerName, setBuyerName] = useState(user?.displayName || '');
  const [buyerEmail, setBuyerEmail] = useState(user?.email || '');
  const [shippingAddress, setShippingAddress] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmedOrders, setConfirmedOrders] = useState<Order[] | null>(null);

  if (!isOpen) return null;

  const totals = computeCartTotals(items);
  const progressPercent = Math.min(100, Math.round((totals.subtotalCents / 10000) * 100));

  const handleCheckout = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const nameToUse = buyerName.trim() || user?.displayName || '';
      const emailToUse = buyerEmail.trim() || user?.email || '';
      const res = await placeOrder({
        items: items.map((item) => ({
          productId: item.product.id,
          quantity: item.quantity,
        })),
        buyerName: nameToUse,
        buyerEmail: emailToUse,
        shippingAddress: shippingAddress.trim(),
      });
      setConfirmedOrders(res.orders);
      setShippingAddress('');
      onOrderSuccess(res.orders);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not complete checkout.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cart-drawer-title"
    >
      <div className="w-full max-w-md bg-white h-full flex flex-col border-l border-[#D5D9D9]">
        <div className="px-5 py-3.5 border-b border-[#232F3E] bg-[#131921] text-white flex items-center justify-between">
          <div>
            <h2 id="cart-drawer-title" className="text-base font-bold">
              Shopping Cart
            </h2>
            <p className="text-xs text-[#CCCCCC] tabular-nums">
              {totals.itemCount} {totals.itemCount === 1 ? 'item' : 'items'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setConfirmedOrders(null);
              onClose();
            }}
            aria-label="Close shopping cart"
            className="p-1.5 text-[#CCCCCC] hover:text-white rounded hover:bg-[#232F3E] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {confirmedOrders ? (
            <div className="space-y-4">
              <div className="p-4 bg-[#F0F9F0] border border-[#007600]/30 rounded-md flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-[#007600] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <h3 className="text-sm font-bold text-[#007600]">
                    Order placed — preparing shipment
                  </h3>
                  <p className="text-xs text-[#0F1111] mt-1">
                    Your order has been sent to the seller and stock has been updated.
                  </p>
                </div>
              </div>

              {confirmedOrders.map((ord) => (
                <div
                  key={ord.id}
                  className="p-4 bg-[#F7F8F8] border border-[#D5D9D9] rounded-md space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-[#0F1111]">
                      {ord.orderNumber}
                    </span>
                    <span className="text-xs text-[#007600] font-semibold">{ord.status}</span>
                  </div>
                  <p className="text-xs text-[#565959]">Seller: {ord.shopName}</p>
                  <div className="border-t border-[#D5D9D9] pt-2 space-y-1">
                    {ord.items.map((line) => (
                      <div key={line.id} className="flex justify-between text-xs text-[#0F1111]">
                        <span>
                          {line.productTitle} × {line.quantity}
                        </span>
                        <span className="font-mono tabular-nums">
                          {formatPrice(line.unitPriceCents * line.quantity)}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="border-t border-[#D5D9D9] pt-2 flex justify-between text-sm font-bold text-[#0F1111]">
                    <span>Order Total</span>
                    <span className="font-mono tabular-nums">{formatPrice(ord.totalCents)}</span>
                  </div>
                </div>
              ))}

              <button
                type="button"
                onClick={() => {
                  setConfirmedOrders(null);
                  onClose();
                }}
                className="w-full py-2.5 px-4 text-sm font-bold text-[#0F1111] bg-[#FFD814] hover:bg-[#F7CA00] border border-[#FCD200] rounded-full cursor-pointer"
              >
                Continue Shopping
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <div className="text-4xl" aria-hidden="true">
                🛒
              </div>
              <p className="text-sm font-bold text-[#0F1111]">Your Aliet Mart cart is empty</p>
              <p className="text-xs text-[#565959]">
                Add items from any seller shop to start your order.
              </p>
            </div>
          ) : (
            <>
              <div className="p-3 bg-[#F0F2F2] border border-[#D5D9D9] rounded-md space-y-2">
                <p className="text-xs text-[#0F1111]">
                  {totals.freeShippingRemainingCents === 0 ? (
                    <span className="font-semibold text-[#007600]">
                      Your order qualifies for FREE standard shipping.
                    </span>
                  ) : (
                    `Add ${formatPrice(totals.freeShippingRemainingCents)} more for FREE shipping.`
                  )}
                </p>
                <div className="w-full h-1.5 bg-[#D5D9D9] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#007600] transition-all"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>

              <div className="divide-y divide-[#E7E7E7] border-y border-[#E7E7E7]">
                {items.map((item) => (
                  <div key={item.product.id} className="py-3.5 flex gap-3">
                    <div className="w-16 h-16 shrink-0 bg-[#F7F8F8] border border-[#D5D9D9] rounded-md overflow-hidden flex items-center justify-center">
                      {item.product.imageData ? (
                        <img
                          src={item.product.imageData}
                          alt={item.product.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-2xl" aria-hidden="true">
                          {item.product.emojiIcon}
                        </span>
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[11px] text-[#007185] truncate">
                            {item.product.shopName}
                          </p>
                          <p className="text-sm font-medium text-[#0F1111] truncate">
                            {item.product.title}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.product.id)}
                          aria-label={`Remove ${item.product.title}`}
                          className="p-1 text-[#565959] hover:text-[#B12704] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="mt-2 flex items-center justify-between">
                        <div className="inline-flex items-center border border-[#D5D9D9] rounded-md bg-[#F0F2F2]">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateQty(item.product.id, Math.max(1, item.quantity - 1))
                            }
                            aria-label={`Decrease quantity for ${item.product.title}`}
                            className="p-1.5 text-[#0F1111] hover:bg-[#E3E6E6] cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-2.5 text-xs font-mono tabular-nums text-[#0F1111] bg-white border-x border-[#D5D9D9] py-1">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateQty(
                                item.product.id,
                                Math.min(item.product.stock, item.quantity + 1),
                              )
                            }
                            aria-label={`Increase quantity for ${item.product.title}`}
                            className="p-1.5 text-[#0F1111] hover:bg-[#E3E6E6] cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <span className="text-sm font-mono font-bold tabular-nums text-[#0F1111]">
                          {formatPrice(item.product.priceCents * item.quantity, item.product.shopCurrency)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-1.5 text-sm">
                <div className="flex justify-between text-[#565959]">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums">{formatPrice(totals.subtotalCents)}</span>
                </div>
                <div className="flex justify-between text-[#565959]">
                  <span>Shipping</span>
                  <span className="font-mono tabular-nums">
                    {totals.shippingCents === 0 ? 'FREE' : formatPrice(totals.shippingCents)}
                  </span>
                </div>
                <div className="flex justify-between font-bold text-[#B12704] pt-2 border-t border-[#E7E7E7]">
                  <span>Order Total</span>
                  <span className="font-mono tabular-nums">{formatPrice(totals.totalCents)}</span>
                </div>
              </div>

              <form onSubmit={handleCheckout} className="space-y-3 pt-2 border-t border-[#E7E7E7]">
                <h3 className="text-sm font-bold text-[#0F1111]">Shipping Details</h3>
                <div>
                  <label htmlFor="checkout-name" className="block text-xs font-semibold text-[#0F1111] mb-1">
                    Full Name
                  </label>
                  <input
                    id="checkout-name"
                    type="text"
                    required
                    value={buyerName || user?.displayName || ''}
                    onChange={(e) => setBuyerName(e.target.value)}
                    placeholder="Jordan Lee"
                    className="w-full px-3 py-2 text-sm border border-[#A6A6A6] rounded-md focus:outline-none focus:border-[#007185]"
                  />
                </div>
                <div>
                  <label htmlFor="checkout-email" className="block text-xs font-semibold text-[#0F1111] mb-1">
                    Email
                  </label>
                  <input
                    id="checkout-email"
                    type="email"
                    required
                    value={buyerEmail || user?.email || ''}
                    onChange={(e) => setBuyerEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3 py-2 text-sm border border-[#A6A6A6] rounded-md focus:outline-none focus:border-[#007185]"
                  />
                </div>
                <div>
                  <label htmlFor="checkout-address" className="block text-xs font-semibold text-[#0F1111] mb-1">
                    Delivery Address
                  </label>
                  <input
                    id="checkout-address"
                    type="text"
                    required
                    value={shippingAddress}
                    onChange={(e) => setShippingAddress(e.target.value)}
                    placeholder="420 Mercer Street, Apt 4B, New York"
                    className="w-full px-3 py-2 text-sm border border-[#A6A6A6] rounded-md focus:outline-none focus:border-[#007185]"
                  />
                </div>

                {error && (
                  <div
                    role="alert"
                    className="p-3 bg-[#FFF4F4] border border-[#B12704]/30 rounded-md text-xs text-[#B12704] flex items-start gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 text-sm font-bold text-[#0F1111] bg-[#FFD814] hover:bg-[#F7CA00] border border-[#FCD200] rounded-full disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {submitting ? 'Placing Order...' : `Place Your Order (${formatPrice(totals.totalCents)})`}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
