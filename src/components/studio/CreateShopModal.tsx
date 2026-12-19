import { useState, type FormEvent } from 'react';
import { X, AlertCircle } from 'lucide-react';
import { createShop } from '../../lib/api.ts';
import type { Shop } from '../../types.ts';

interface CreateShopModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (shop: Shop) => void;
}

const SHOP_EMOJIS = ['🏪', '🏺', '🧵', '🪴', '☕', '📚', '🎧', '✨', '🕯️', '🚲'];
const SHOP_CATEGORIES = [
  'Home & Living',
  'Apparel',
  'Objects',
  'Food & Drink',
  'Audio & Tech',
  'Books',
];

export function CreateShopModal({ isOpen, onClose, onCreated }: CreateShopModalProps) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Home & Living');
  const [description, setDescription] = useState('');
  const [avatarEmoji, setAvatarEmoji] = useState('🏪');
  const [currency, setCurrency] = useState('USD');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await createShop({
        name,
        category,
        description,
        avatarEmoji,
        currency,
      });
      setName('');
      setDescription('');
      onCreated(res.shop);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create shop.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-shop-title"
    >
      <div className="w-full max-w-lg bg-white border border-[#D5D9D9] rounded-lg overflow-hidden shadow-lg">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#232F3E] bg-[#131921] text-white">
          <h2 id="create-shop-title" className="text-base font-bold">
            Open a Shop on Aliet Mart
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close create shop dialog"
            className="p-1.5 text-[#CCCCCC] hover:text-white rounded hover:bg-[#232F3E] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <span className="block text-xs font-bold text-[#0F1111] mb-1.5">
              Shop Emoji Avatar
            </span>
            <div className="flex flex-wrap gap-2">
              {SHOP_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => setAvatarEmoji(emoji)}
                  aria-label={`Select ${emoji} shop avatar`}
                  className={`w-10 h-10 text-lg flex items-center justify-center rounded-md border cursor-pointer transition-colors ${
                    avatarEmoji === emoji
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
            <label htmlFor="shop-name" className="block text-xs font-bold text-[#0F1111] mb-1">
              Shop Name
            </label>
            <input
              id="shop-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Northside Electronics"
              className="w-full px-3 py-2 text-sm border border-[#A6A6A6] rounded-md focus:outline-none focus:border-[#007185]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="shop-category" className="block text-xs font-bold text-[#0F1111] mb-1">
                Category
              </label>
              <select
                id="shop-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#A6A6A6] rounded-md focus:outline-none focus:border-[#007185]"
              >
                {SHOP_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="shop-currency" className="block text-xs font-bold text-[#0F1111] mb-1">
                Currency
              </label>
              <select
                id="shop-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#A6A6A6] rounded-md focus:outline-none focus:border-[#007185]"
              >
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="shop-description" className="block text-xs font-bold text-[#0F1111] mb-1">
              Description
            </label>
            <textarea
              id="shop-description"
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Everyday essentials, home gear, and fast shipping."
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

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-[#0F1111] bg-[#F0F2F2] hover:bg-[#E3E6E6] border border-[#D5D9D9] rounded-full cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 text-xs font-bold text-[#0F1111] bg-[#FFD814] hover:bg-[#F7CA00] border border-[#FCD200] rounded-full disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Creating...' : 'Create Shop'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
