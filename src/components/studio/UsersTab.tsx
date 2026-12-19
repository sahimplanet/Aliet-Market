import { useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { updateShopUserStatus } from '../../lib/api.ts';
import { formatPrice } from '../../lib/commerce.ts';
import type { Shop, ShopUserSummary } from '../../types.ts';

interface UsersTabProps {
  shop: Shop;
  users: ShopUserSummary[];
  canEdit: boolean;
  onRefresh: () => Promise<void>;
}

export function UsersTab({ shop, users, canEdit, onRefresh }: UsersTabProps) {
  const [error, setError] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const handleToggleSuspend = async (target: ShopUserSummary) => {
    if (!canEdit || target.id === shop.ownerId) return;
    setError('');
    setUpdatingId(target.id);
    try {
      const nextStatus = target.status === 'suspended' ? 'active' : 'suspended';
      await updateShopUserStatus(shop.id, target.id, nextStatus);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update user status.');
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-[#0F1111]">Shop Users &amp; Customers</h2>
        <p className="text-xs text-[#565959] tabular-nums">
          {users.length} {users.length === 1 ? 'member' : 'members'} associated with {shop.name} ·{' '}
          {users.filter((u) => u.status === 'suspended').length} suspended from this shop
        </p>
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

      <div className="bg-white border border-[#D5D9D9] rounded-md overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[#D5D9D9] bg-[#F0F2F2] text-xs font-bold text-[#0F1111]">
              <th className="py-2.5 px-4">User</th>
              <th className="py-2.5 px-4">Provider</th>
              <th className="py-2.5 px-4">Role</th>
              <th className="py-2.5 px-4 text-right">Orders</th>
              <th className="py-2.5 px-4 text-right">Spent</th>
              <th className="py-2.5 px-4">Shop Status</th>
              {canEdit && <th className="py-2.5 px-4 text-right">Access</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E7E7E7] text-sm">
            {users.map((u) => (
              <tr key={u.id} className="hover:bg-[#F7F8F8]">
                <td className="py-2.5 px-4">
                  <div className="flex items-center gap-3">
                    <span className="w-8 h-8 rounded-full bg-[#F0F2F2] border border-[#D5D9D9] flex items-center justify-center text-sm shrink-0">
                      {u.avatarEmoji}
                    </span>
                    <div>
                      <p className="font-medium text-[#0F1111]">{u.displayName}</p>
                      <p className="text-xs text-[#565959]">{u.email}</p>
                    </div>
                  </div>
                </td>
                <td className="py-2.5 px-4 text-xs text-[#565959] capitalize">{u.provider}</td>
                <td className="py-2.5 px-4 text-xs text-[#0F1111] font-semibold">{u.role}</td>
                <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-[#0F1111]">
                  {u.ordersCount}
                </td>
                <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-[#0F1111]">
                  {formatPrice(u.totalSpentCents, shop.currency)}
                </td>
                <td className="py-2.5 px-4">
                  <span
                    className={`text-xs font-bold ${
                      u.status === 'suspended' ? 'text-[#B12704]' : 'text-[#007600]'
                    }`}
                  >
                    {u.status === 'suspended' ? 'Suspended' : 'Active'}
                  </span>
                </td>
                {canEdit && (
                  <td className="py-2.5 px-4 text-right">
                    {u.id === shop.ownerId ? (
                      <span className="text-xs text-[#565959]">Owner</span>
                    ) : (
                      <button
                        type="button"
                        disabled={updatingId === u.id}
                        onClick={() => handleToggleSuspend(u)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-md border cursor-pointer disabled:opacity-50 ${
                          u.status === 'suspended'
                            ? 'bg-white border-[#007600] text-[#007600] hover:bg-[#F0F9F0]'
                            : 'bg-white border-[#B12704] text-[#B12704] hover:bg-[#FFF4F4]'
                        }`}
                      >
                        {u.status === 'suspended' ? 'Reactivate' : 'Suspend in Shop'}
                      </button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
