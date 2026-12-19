import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Plus, Trash2, AlertCircle, Image as ImageIcon } from 'lucide-react';
import { createShopProduct, deleteProduct, updateProduct } from '../../lib/api.ts';
import { formatPrice } from '../../lib/commerce.ts';
import type { Product, Shop } from '../../types.ts';

interface InventoryTabProps {
  shop: Shop;
  products: Product[];
  canEdit: boolean;
  onRefresh: () => Promise<void>;
}

const PRODUCT_EMOJIS = ['📦', '🏺', '☕', '🕯️', '🧥', '🪑', '🎧', '📚', '🪴', '⌚'];
const PRODUCT_CATEGORIES = [
  'Home & Living',
  'Apparel',
  'Objects',
  'Food & Drink',
  'Audio & Tech',
  'Books',
];

export function InventoryTab({ shop, products, canEdit, onRefresh }: InventoryTabProps) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [title, setTitle] = useState('');
  const [priceDollars, setPriceDollars] = useState('');
  const [stock, setStock] = useState('10');
  const [category, setCategory] = useState(shop.category || 'Home & Living');
  const [description, setDescription] = useState('');
  const [emojiIcon, setEmojiIcon] = useState('📦');
  const [imageData, setImageData] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleImageFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setError('Image must be 2 MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageData(reader.result);
        setError('');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAddProduct = async (e: FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    setError('');
    setSubmitting(true);
    try {
      await createShopProduct(shop.id, {
        title,
        description,
        category,
        priceDollars: Number(priceDollars),
        stock: Number(stock),
        emojiIcon,
        imageData,
      });
      setTitle('');
      setPriceDollars('');
      setStock('10');
      setDescription('');
      setImageData('');
      setShowAddForm(false);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add item.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStockChange = async (product: Product, delta: number) => {
    if (!canEdit) return;
    const nextStock = Math.max(0, product.stock + delta);
    try {
      await updateProduct(product.id, { stock: nextStock });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update stock.');
    }
  };

  const handleDelete = async (product: Product) => {
    if (!canEdit) return;
    try {
      await deleteProduct(product.id);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete item.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#0F1111]">Inventory Listings</h2>
          <p className="text-xs text-[#565959] tabular-nums">
            {products.length} {products.length === 1 ? 'listing' : 'listings'} in {shop.name}
          </p>
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-[#0F1111] bg-[#FFD814] hover:bg-[#F7CA00] border border-[#FCD200] rounded-full cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>{showAddForm ? 'Cancel' : 'Add Item'}</span>
          </button>
        )}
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

      {canEdit && showAddForm && (
        <form
          onSubmit={handleAddProduct}
          className="bg-white border border-[#D5D9D9] rounded-md p-5 space-y-4"
        >
          <h3 className="text-sm font-bold text-[#0F1111]">New Product Listing</h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="item-title" className="block text-xs font-bold text-[#0F1111] mb-1">
                Item Title
              </label>
              <input
                id="item-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Wireless Desk Lamp"
                className="w-full px-3 py-2 text-sm border border-[#A6A6A6] rounded-md focus:outline-none focus:border-[#007185]"
              />
            </div>

            <div>
              <label htmlFor="item-category" className="block text-xs font-bold text-[#0F1111] mb-1">
                Category
              </label>
              <select
                id="item-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#A6A6A6] rounded-md focus:outline-none focus:border-[#007185]"
              >
                {PRODUCT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="item-price" className="block text-xs font-bold text-[#0F1111] mb-1">
                Price ({shop.currency})
              </label>
              <input
                id="item-price"
                type="number"
                step="0.01"
                min="0.01"
                required
                value={priceDollars}
                onChange={(e) => setPriceDollars(e.target.value)}
                placeholder="32.00"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#A6A6A6] rounded-md focus:outline-none focus:border-[#007185]"
              />
            </div>

            <div>
              <label htmlFor="item-stock" className="block text-xs font-bold text-[#0F1111] mb-1">
                Initial Stock
              </label>
              <input
                id="item-stock"
                type="number"
                min="0"
                required
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#A6A6A6] rounded-md focus:outline-none focus:border-[#007185]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="item-description" className="block text-xs font-bold text-[#0F1111] mb-1">
              Description
            </label>
            <textarea
              id="item-description"
              required
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Practical everyday details, size, and shipping notes."
              className="w-full px-3 py-2 text-sm border border-[#A6A6A6] rounded-md focus:outline-none focus:border-[#007185]"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
            <div>
              <span className="block text-xs font-bold text-[#0F1111] mb-1.5">
                Item Icon Emoji
              </span>
              <div className="flex flex-wrap gap-1.5">
                {PRODUCT_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => setEmojiIcon(emoji)}
                    aria-label={`Select ${emoji} item icon`}
                    className={`w-9 h-9 text-base rounded-md border cursor-pointer ${
                      emojiIcon === emoji
                        ? 'bg-[#FFD814] border-[#C7511F]'
                        : 'bg-[#F0F2F2] border-[#D5D9D9] hover:bg-[#E3E6E6]'
                    }`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="item-image-upload" className="block text-xs font-bold text-[#0F1111] mb-1.5">
                Optional Product Image
              </label>
              <label
                htmlFor="item-image-upload"
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#0F1111] bg-[#F0F2F2] border border-[#D5D9D9] rounded-md hover:bg-[#E3E6E6] cursor-pointer"
              >
                <ImageIcon className="w-4 h-4" aria-hidden="true" />
                <span>{imageData ? 'Image Selected (Change)' : 'Upload Image'}</span>
              </label>
              <input
                id="item-image-upload"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleImageFile}
                className="sr-only"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 text-xs font-bold text-[#0F1111] bg-[#FFD814] hover:bg-[#F7CA00] border border-[#FCD200] rounded-full disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Publishing...' : 'Publish Listing'}
            </button>
          </div>
        </form>
      )}

      {products.length === 0 ? (
        <div className="bg-white border border-[#D5D9D9] rounded-md p-10 text-center space-y-2">
          <div className="text-3xl" aria-hidden="true">
            📦
          </div>
          <p className="text-sm font-bold text-[#0F1111]">No items in this shop yet</p>
          <p className="text-xs text-[#565959]">
            {canEdit
              ? 'Click "Add Item" above to publish your first listing on Aliet Mart.'
              : 'The shop owner has not listed any items yet.'}
          </p>
        </div>
      ) : (
        <div className="bg-white border border-[#D5D9D9] rounded-md overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#D5D9D9] bg-[#F0F2F2] text-xs font-bold text-[#0F1111]">
                <th className="py-2.5 px-4">Item</th>
                <th className="py-2.5 px-4">SKU</th>
                <th className="py-2.5 px-4">Category</th>
                <th className="py-2.5 px-4 text-right">Price</th>
                <th className="py-2.5 px-4 text-right">Stock</th>
                {canEdit && <th className="py-2.5 px-4 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E7E7] text-sm">
              {products.map((product) => (
                <tr key={product.id} className="hover:bg-[#F7F8F8]">
                  <td className="py-2.5 px-4">
                    <div className="flex items-center gap-3">
                      <span className="w-9 h-9 rounded-md bg-[#F0F2F2] border border-[#D5D9D9] flex items-center justify-center text-base shrink-0">
                        {product.emojiIcon}
                      </span>
                      <span className="font-medium text-[#0F1111]">{product.title}</span>
                    </div>
                  </td>
                  <td className="py-2.5 px-4 font-mono text-xs text-[#565959]">{product.sku}</td>
                  <td className="py-2.5 px-4 text-xs text-[#565959]">{product.category}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-[#0F1111]">
                    {formatPrice(product.priceCents, product.shopCurrency)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                    {canEdit ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleStockChange(product, -1)}
                          aria-label={`Decrease stock for ${product.title}`}
                          className="w-6 h-6 text-xs border border-[#D5D9D9] rounded bg-[#F0F2F2] hover:bg-[#E3E6E6] cursor-pointer"
                        >
                          -
                        </button>
                        <span className="w-7 text-center">{product.stock}</span>
                        <button
                          type="button"
                          onClick={() => handleStockChange(product, 1)}
                          aria-label={`Increase stock for ${product.title}`}
                          className="w-6 h-6 text-xs border border-[#D5D9D9] rounded bg-[#F0F2F2] hover:bg-[#E3E6E6] cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    ) : (
                      <span>{product.stock}</span>
                    )}
                  </td>
                  {canEdit && (
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleDelete(product)}
                        aria-label={`Delete ${product.title}`}
                        className="p-1.5 text-[#565959] hover:text-[#B12704] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
