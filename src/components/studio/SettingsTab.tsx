import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  BarChart3,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Globe,
  Lock,
  Megaphone,
  ShieldBan,
  Smile,
  Store,
  Truck,
  UserCheck,
  Users,
} from 'lucide-react';
import { updateShopSettings, updateShopUserStatus } from '../../lib/api.ts';
import type { Shop, ShopUserSummary } from '../../types.ts';

interface SettingsTabProps {
  shop: Shop;
  users: ShopUserSummary[];
  canEdit: boolean;
  onRefresh: () => Promise<void>;
}

const SHOP_EMOJIS = ['🏪', '🏺', '🧵', '🪴', '☕', '📚', '🎧', '✨', '🕯️', '🚲'];

type ExpandedSection = 'profile' | 'avatar' | 'shipping' | null;

function FlatToggle({
  checked,
  disabled,
  label,
  onChange,
}: {
  checked: boolean;
  disabled: boolean;
  label: string;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-[#00A854] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
        checked ? 'bg-[#00A854] border-[#00A854]' : 'bg-[#D1D5DB] border-[#D1D5DB]'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
          checked ? 'translate-x-5.5' : 'translate-x-0.5'
        }`}
      />
    </button>
  );
}

export function SettingsTab({ shop, users, canEdit, onRefresh }: SettingsTabProps) {
  const [name, setName] = useState(shop.name);
  const [description, setDescription] = useState(shop.description);
  const [avatarEmoji, setAvatarEmoji] = useState(shop.avatarEmoji);
  const [isPublic, setIsPublic] = useState(shop.isPublic);
  const [allowGuestCheckout, setAllowGuestCheckout] = useState(shop.allowGuestCheckout);
  const [freeShippingDollars, setFreeShippingDollars] = useState(
    String(Math.round(shop.freeShippingThresholdCents / 100)),
  );
  const [suspendNewSignups, setSuspendNewSignups] = useState(shop.suspendNewSignups);

  const [expanded, setExpanded] = useState<ExpandedSection>(null);
  const [metaNotice, setMetaNotice] = useState('');
  const [saveMessage, setSaveMessage] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const persistPartial = async (
    patch: Partial<{
      name: string;
      description: string;
      avatarEmoji: string;
      isPublic: boolean;
      allowGuestCheckout: boolean;
      freeShippingThresholdDollars: number;
      suspendNewSignups: boolean;
    }>,
    successText: string,
  ) => {
    if (!canEdit) return;
    setError('');
    setSaveMessage('');
    setSaving(true);
    try {
      await updateShopSettings(shop.id, patch);
      await onRefresh();
      setSaveMessage(successText);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save setting.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    await persistPartial({ name, description }, 'Shop profile updated.');
    setExpanded(null);
  };

  const handleSaveShipping = async (e: FormEvent) => {
    e.preventDefault();
    await persistPartial(
      { freeShippingThresholdDollars: Math.max(0, Number(freeShippingDollars) || 0) },
      'Free shipping threshold updated.',
    );
    setExpanded(null);
  };

  const handleSelectEmoji = async (emoji: string) => {
    setAvatarEmoji(emoji);
    if (canEdit) {
      await persistPartial({ avatarEmoji: emoji }, 'Shop avatar updated.');
    }
  };

  const handleToggleUserSuspend = async (u: ShopUserSummary) => {
    if (!canEdit || u.id === shop.ownerId) return;
    setError('');
    setSaveMessage('');
    try {
      const nextStatus = u.status === 'suspended' ? 'active' : 'suspended';
      await updateShopUserStatus(shop.id, u.id, nextStatus);
      await onRefresh();
      setSaveMessage(
        nextStatus === 'suspended'
          ? `${u.displayName} has been suspended in this shop.`
          : `${u.displayName} has been reactivated in this shop.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update user status.');
    }
  };

  const handleMetaPreviewClick = () => {
    setMetaNotice(
      'Meta Ads and Meta Ads Manager automatic performance tracking are currently disabled (preview only). Live ad delivery and tracking are not connected yet.',
    );
  };

  const suspendedCount = users.filter((u) => u.status === 'suspended').length;

  return (
    <div className="bg-[#F7F8FA] border border-[#E5E7EB] rounded-2xl py-8 px-4 sm:px-6">
      <div className="max-w-2xl mx-auto space-y-6">
        {/* Centered Shop Identity Header */}
        <div className="text-center space-y-2 pb-2">
          <div className="w-14 h-14 mx-auto rounded-full bg-white border border-[#E5E7EB] shadow-[0_1px_2px_rgba(16,24,40,0.06)] flex items-center justify-center text-2xl">
            {avatarEmoji}
          </div>
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-[#111827]">{shop.name}</h2>
            <p className="text-xs text-[#6B7280] mt-0.5 inline-flex items-center justify-center gap-1.5">
              <span>{shop.category}</span>
              <span aria-hidden="true">·</span>
              <span>{shop.currency}</span>
              {shop.isPublic && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-[#00A854] font-medium">
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    Public
                  </span>
                </>
              )}
            </p>
          </div>
          {!canEdit && (
            <p className="text-xs text-[#6B7280]">
              You are viewing these settings in read-only mode. Only the shop owner can edit.
            </p>
          )}
        </div>

        {/* Inline Feedback */}
        {error && (
          <div
            role="alert"
            className="px-4 py-3 bg-[#FEF2F2] border border-[#FECACA] rounded-xl text-xs text-[#B91C1C] flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {saveMessage && (
          <div
            role="status"
            className="px-4 py-3 bg-[#ECFDF3] border border-[#ABEFC6] rounded-xl text-xs text-[#027A48] flex items-start gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{saveMessage}</span>
          </div>
        )}

        {/* Group 1: Shop Profile */}
        <section className="space-y-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] px-1">
            Shop Profile
          </h3>
          <div className="bg-white border border-[#E6E8EC] rounded-2xl shadow-[0_1px_2px_rgba(16,24,40,0.04)] divide-y divide-[#ECEEF2] overflow-hidden">
            {/* Name & Description Row */}
            <div>
              <button
                type="button"
                onClick={() => setExpanded(expanded === 'profile' ? null : 'profile')}
                className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#F9FAFB] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <span className="w-9 h-9 rounded-full bg-[#F1F3F6] text-[#374151] flex items-center justify-center shrink-0">
                    <Store className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#111827]">Store name &amp; details</p>
                    <p className="text-xs text-[#6B7280] truncate">{shop.name} · {shop.description}</p>
                  </div>
                </div>
                {expanded === 'profile' ? (
                  <ChevronDown className="w-4 h-4 text-[#9CA3AF] shrink-0" aria-hidden="true" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-[#9CA3AF] shrink-0" aria-hidden="true" />
                )}
              </button>

              {expanded === 'profile' && (
                <form
                  onSubmit={handleSaveProfile}
                  className="px-4 sm:px-5 pb-4 pt-2 bg-[#F9FAFB] border-t border-[#ECEEF2] space-y-3"
                >
                  <div>
                    <label
                      htmlFor="settings-shop-name"
                      className="block text-xs font-medium text-[#374151] mb-1"
                    >
                      Shop Name
                    </label>
                    <input
                      id="settings-shop-name"
                      type="text"
                      disabled={!canEdit}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-[#D1D5DB] rounded-xl focus:outline-none focus:border-[#00A854] disabled:bg-[#F3F4F6]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="settings-description"
                      className="block text-xs font-medium text-[#374151] mb-1"
                    >
                      Description
                    </label>
                    <textarea
                      id="settings-description"
                      rows={2}
                      disabled={!canEdit}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-[#D1D5DB] rounded-xl focus:outline-none focus:border-[#00A854] disabled:bg-[#F3F4F6]"
                    />
                  </div>
                  {canEdit && (
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setExpanded(null)}
                        className="px-3.5 py-1.5 text-xs font-medium text-[#374151] bg-white border border-[#D1D5DB] rounded-lg hover:bg-[#F3F4F6] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={saving}
                        className="px-4 py-1.5 text-xs font-semibold text-white bg-[#00A854] hover:bg-[#008F47] rounded-lg disabled:opacity-50 cursor-pointer"
                      >
                        {saving ? 'Saving...' : 'Save changes'}
                      </button>
                    </div>
                  )}
                </form>
              )}
            </div>

            {/* Emoji Avatar Row */}
            <div>
              <button
                type="button"
                onClick={() => setExpanded(expanded === 'avatar' ? null : 'avatar')}
                className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#F9FAFB] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <span className="w-9 h-9 rounded-full bg-[#F1F3F6] text-[#374151] flex items-center justify-center shrink-0">
                    <Smile className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#111827]">Shop avatar</p>
                    <p className="text-xs text-[#6B7280]">Displayed beside listings and receipts</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-lg leading-none">{avatarEmoji}</span>
                  {expanded === 'avatar' ? (
                    <ChevronDown className="w-4 h-4 text-[#9CA3AF]" aria-hidden="true" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-[#9CA3AF]" aria-hidden="true" />
                  )}
                </div>
              </button>

              {expanded === 'avatar' && (
                <div className="px-4 sm:px-5 pb-4 pt-3 bg-[#F9FAFB] border-t border-[#ECEEF2]">
                  <div className="flex flex-wrap gap-2">
                    {SHOP_EMOJIS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        disabled={!canEdit || saving}
                        onClick={() => void handleSelectEmoji(emoji)}
                        aria-label={`Set shop avatar to ${emoji}`}
                        className={`w-10 h-10 text-lg rounded-xl border transition-colors cursor-pointer disabled:cursor-not-allowed ${
                          avatarEmoji === emoji
                            ? 'bg-[#ECFDF3] border-[#00A854]'
                            : 'bg-white border-[#E5E7EB] hover:bg-[#F3F4F6]'
                        }`}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Free Shipping Row */}
            <div>
              <button
                type="button"
                onClick={() => setExpanded(expanded === 'shipping' ? null : 'shipping')}
                className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#F9FAFB] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <span className="w-9 h-9 rounded-full bg-[#F1F3F6] text-[#374151] flex items-center justify-center shrink-0">
                    <Truck className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#111827]">Free shipping threshold</p>
                    <p className="text-xs text-[#6B7280] tabular-nums">
                      Orders of {shop.currency} {Math.round(shop.freeShippingThresholdCents / 100)} or
                      more ship free
                    </p>
                  </div>
                </div>
                {expanded === 'shipping' ? (
                  <ChevronDown className="w-4 h-4 text-[#9CA3AF] shrink-0" aria-hidden="true" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-[#9CA3AF] shrink-0" aria-hidden="true" />
                )}
              </button>

              {expanded === 'shipping' && (
                <form
                  onSubmit={handleSaveShipping}
                  className="px-4 sm:px-5 pb-4 pt-2 bg-[#F9FAFB] border-t border-[#ECEEF2] space-y-3"
                >
                  <div>
                    <label
                      htmlFor="settings-free-shipping"
                      className="block text-xs font-medium text-[#374151] mb-1"
                    >
                      Minimum Order ({shop.currency})
                    </label>
                    <input
                      id="settings-free-shipping"
                      type="number"
                      min="0"
                      max="100000"
                      disabled={!canEdit}
                      value={freeShippingDollars}
                      onChange={(e) => setFreeShippingDollars(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#D1D5DB] rounded-xl focus:outline-none focus:border-[#00A854] disabled:bg-[#F3F4F6]"
                    />
                  </div>
                  {canEdit && (
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setExpanded(null)}
                        className="px-3.5 py-1.5 text-xs font-medium text-[#374151] bg-white border border-[#D1D5DB] rounded-lg hover:bg-[#F3F4F6] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={saving}
                        className="px-4 py-1.5 text-xs font-semibold text-white bg-[#00A854] hover:bg-[#008F47] rounded-lg disabled:opacity-50 cursor-pointer"
                      >
                        {saving ? 'Saving...' : 'Update threshold'}
                      </button>
                    </div>
                  )}
                </form>
              )}
            </div>
          </div>
        </section>

        {/* Group 2: Storefront & Checkout */}
        <section className="space-y-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] px-1">
            Storefront &amp; Checkout
          </h3>
          <div className="bg-white border border-[#E6E8EC] rounded-2xl shadow-[0_1px_2px_rgba(16,24,40,0.04)] divide-y divide-[#ECEEF2] overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="w-9 h-9 rounded-full bg-[#F1F3F6] text-[#374151] flex items-center justify-center shrink-0">
                  <Globe className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#111827]">Public storefront listing</p>
                  <p className="text-xs text-[#6B7280]">
                    Let shoppers and non-owners browse your catalog in view-only mode
                  </p>
                </div>
              </div>
              <FlatToggle
                checked={isPublic}
                disabled={!canEdit || saving}
                label="Toggle public storefront listing"
                onChange={(next) => {
                  setIsPublic(next);
                  void persistPartial(
                    { isPublic: next },
                    next ? 'Shop is now public.' : 'Shop is now private.',
                  );
                }}
              />
            </div>

            <div className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="w-9 h-9 rounded-full bg-[#F1F3F6] text-[#374151] flex items-center justify-center shrink-0">
                  <UserCheck className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#111827]">Allow guest checkout</p>
                  <p className="text-xs text-[#6B7280]">
                    Accept orders from visitors without requiring sign-in
                  </p>
                </div>
              </div>
              <FlatToggle
                checked={allowGuestCheckout}
                disabled={!canEdit || saving}
                label="Toggle guest checkout"
                onChange={(next) => {
                  setAllowGuestCheckout(next);
                  void persistPartial(
                    { allowGuestCheckout: next },
                    next ? 'Guest checkout enabled.' : 'Guest checkout disabled.',
                  );
                }}
              />
            </div>

            <div className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="w-9 h-9 rounded-full bg-[#F1F3F6] text-[#374151] flex items-center justify-center shrink-0">
                  <ShieldBan className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#111827]">Pause new customers</p>
                  <p className="text-xs text-[#6B7280]">
                    Block first-time orders for this shop only without affecting other shops
                  </p>
                </div>
              </div>
              <FlatToggle
                checked={suspendNewSignups}
                disabled={!canEdit || saving}
                label="Toggle pausing new customers"
                onChange={(next) => {
                  setSuspendNewSignups(next);
                  void persistPartial(
                    { suspendNewSignups: next },
                    next
                      ? 'New customer orders paused for this shop.'
                      : 'New customer orders resumed for this shop.',
                  );
                }}
              />
            </div>
          </div>
        </section>

        {/* Group 3: Access & Suspended Users */}
        <section className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
              Users &amp; Suspensions
            </h3>
            <span className="text-[11px] text-[#6B7280] tabular-nums">
              {users.length} total · {suspendedCount} suspended
            </span>
          </div>
          <div className="bg-white border border-[#E6E8EC] rounded-2xl shadow-[0_1px_2px_rgba(16,24,40,0.04)] divide-y divide-[#ECEEF2] overflow-hidden">
            {users.map((u) => (
              <div
                key={u.id}
                className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <span className="w-9 h-9 rounded-full bg-[#F1F3F6] flex items-center justify-center text-base shrink-0">
                    {u.avatarEmoji}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#111827] truncate">{u.displayName}</p>
                    <p className="text-xs text-[#6B7280] truncate">{u.email}</p>
                  </div>
                </div>

                <div className="shrink-0 flex items-center gap-2.5">
                  {u.id === shop.ownerId ? (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#00A854]">
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      Owner
                    </span>
                  ) : canEdit ? (
                    <button
                      type="button"
                      onClick={() => void handleToggleUserSuspend(u)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer transition-colors ${
                        u.status === 'suspended'
                          ? 'bg-[#ECFDF3] border-[#ABEFC6] text-[#027A48] hover:bg-[#D1FADF]'
                          : 'bg-white border-[#E5E7EB] text-[#B91C1C] hover:bg-[#FEF2F2]'
                      }`}
                    >
                      {u.status === 'suspended' ? 'Unsuspend' : 'Suspend'}
                    </button>
                  ) : (
                    <span
                      className={`text-xs font-medium ${
                        u.status === 'suspended' ? 'text-[#B91C1C]' : 'text-[#00A854]'
                      }`}
                    >
                      {u.status === 'suspended' ? 'Suspended' : 'Active'}
                    </span>
                  )}
                </div>
              </div>
            ))}
            {users.length === 0 && (
              <div className="px-5 py-6 text-center text-xs text-[#6B7280] flex items-center justify-center gap-2">
                <Users className="w-4 h-4" aria-hidden="true" />
                <span>No customers have ordered from this shop yet.</span>
              </div>
            )}
          </div>
        </section>

        {/* Group 4: Marketing & Ads (Preview Only) */}
        <section className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
              Advertising &amp; Tracking
            </h3>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#92400E]">
              <Lock className="w-3 h-3" aria-hidden="true" />
              Inactive preview
            </span>
          </div>
          <div className="bg-white border border-[#E6E8EC] rounded-2xl shadow-[0_1px_2px_rgba(16,24,40,0.04)] divide-y divide-[#ECEEF2] overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="w-9 h-9 rounded-full bg-[#F1F3F6] text-[#374151] flex items-center justify-center shrink-0">
                  <Megaphone className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#111827]">Run ads on Meta</p>
                  <p className="text-xs text-[#6B7280]">
                    Promote shop listings on Facebook and Instagram (not enabled yet)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleMetaPreviewClick}
                className="px-3 py-1.5 text-xs font-medium text-[#374151] bg-[#F3F4F6] hover:bg-[#E5E7EB] border border-[#E5E7EB] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                Preview
              </button>
            </div>

            <div className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="w-9 h-9 rounded-full bg-[#F1F3F6] text-[#374151] flex items-center justify-center shrink-0">
                  <BarChart3 className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#111827]">
                    Meta Ads Manager auto-tracking
                  </p>
                  <p className="text-xs text-[#6B7280]">
                    Automatically track ad spend and conversion performance (not connected)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleMetaPreviewClick}
                className="px-3 py-1.5 text-xs font-medium text-[#111827] bg-white hover:bg-[#F9FAFB] border border-[#D1D5DB] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                Connect
              </button>
            </div>
          </div>

          {metaNotice && (
            <div
              role="status"
              className="px-4 py-3 bg-[#FFFBEB] border border-[#FDE68A] rounded-xl text-xs text-[#92400E] flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{metaNotice}</span>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
