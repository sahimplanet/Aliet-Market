import { useEffect, useState } from 'react';
import { X, Minus, Plus, Store } from 'lucide-react';
import { formatPrice } from '../lib/commerce.ts';
import type { Product } from '../types.ts';

interface ProductDetailModalProps {
  product: Product | null;
  onClose: () => void;
  onAddToCart: (product: Product, quantity: number) => void;
  onOpenShopConsole: (shopId: string) => void;
}

export function ProductDetailModal({
  product,
  onClose,
  onAddToCart,
  onOpenShopConsole,
}: ProductDetailModalProps) {
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    setQuantity(1);
  }, [product?.id]);

  if (!product) return null;

  const handleAdd = () => {
    onAddToCart(product, quantity);
    setQuantity(1);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdp-title"
    >
      <div className="w-full max-w-3xl bg-white border border-[#D5D9D9] rounded-lg overflow-hidden shadow-lg">
        <div className="flex items-center justify-between px-5 py-3 border-b border-[#D5D9D9] bg-[#F0F2F2]">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenShopConsole(product.shopId);
            }}
            className="inline-flex items-center gap-2 text-xs font-semibold text-[#007185] hover:text-[#C7511F] hover:underline cursor-pointer"
          >
            <span aria-hidden="true">{product.shopAvatarEmoji}</span>
            <span>{product.shopName}</span>
            <span className="text-[#565959]" aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <Store className="w-3.5 h-3.5" aria-hidden="true" />
              Visit Shop Console
            </span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close product details"
            className="p-1.5 text-[#565959] hover:text-[#0F1111] rounded hover:bg-[#E3E6E6] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2">
          <div className="bg-[#F7F8F8] aspect-[4/3] md:aspect-auto md:min-h-[340px] flex items-center justify-center border-b md:border-b-0 md:border-r border-[#E7E7E7]">
            {product.imageData ? (
              <img
                src={product.imageData}
                alt={product.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="p-8 text-center">
                <span className="text-7xl block mb-3" aria-hidden="true">
                  {product.emojiIcon}
                </span>
                <p className="font-mono text-xs text-[#565959]">SKU: {product.sku}</p>
              </div>
            )}
          </div>

          <div className="p-6 flex flex-col justify-between space-y-6">
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs text-[#565959]">
                <span>{product.category}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">SKU {product.sku}</span>
              </div>

              <h2 id="pdp-title" className="text-xl font-bold text-[#0F1111] leading-snug">
                {product.title}
              </h2>

              <p className="font-mono text-2xl font-bold tabular-nums text-[#0F1111]">
                {formatPrice(product.priceCents, product.shopCurrency)}
              </p>

              <p className="text-sm text-[#0F1111] leading-relaxed">{product.description}</p>
            </div>

            <div className="space-y-4 pt-4 border-t border-[#E7E7E7]">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#565959]">Availability</span>
                <span
                  className={`font-bold tabular-nums ${
                    product.stock > 0 ? 'text-[#007600]' : 'text-[#B12704]'
                  }`}
                >
                  {product.stock > 0 ? `In Stock (${product.stock} available)` : 'Out of stock'}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <div className="inline-flex items-center border border-[#D5D9D9] rounded-md bg-[#F0F2F2]">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="Decrease quantity"
                    className="p-2 text-[#0F1111] hover:bg-[#E3E6E6] cursor-pointer"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="px-3 text-sm font-mono tabular-nums text-[#0F1111] bg-white py-1.5 border-x border-[#D5D9D9]">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(Math.max(1, product.stock), q + 1))}
                    aria-label="Increase quantity"
                    className="p-2 text-[#0F1111] hover:bg-[#E3E6E6] cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={product.stock <= 0}
                  onClick={handleAdd}
                  className="flex-1 py-2.5 px-5 text-sm font-bold text-[#0F1111] bg-[#FFD814] hover:bg-[#F7CA00] border border-[#FCD200] rounded-full disabled:opacity-40 transition-colors cursor-pointer"
                >
                  {product.stock > 0 ? 'Add to Cart' : 'Out of Stock'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
