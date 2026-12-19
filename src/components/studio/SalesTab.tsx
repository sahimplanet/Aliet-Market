import { useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { updateOrderStatus } from '../../lib/api.ts';
import { computeSalesMetrics, formatPrice } from '../../lib/commerce.ts';
import type { Order, OrderStatus, Shop } from '../../types.ts';

interface SalesTabProps {
  shop: Shop;
  sales: Order[];
  canEdit: boolean;
  onRefresh: () => Promise<void>;
}

export function SalesTab({ shop, sales, canEdit, onRefresh }: SalesTabProps) {
  const [error, setError] = useState('');
  const metrics = computeSalesMetrics(sales);

  const handleStatusChange = async (orderId: string, status: OrderStatus) => {
    if (!canEdit) return;
    setError('');
    try {
      await updateOrderStatus(orderId, status);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update order status.');
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-[#0F1111]">Sales Summary</h2>
        <p className="text-xs text-[#565959]">
          Revenue and order fulfillment for {shop.name}.
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-[#D5D9D9] rounded-md p-4">
          <p className="text-xs text-[#565959] font-medium">Total Revenue</p>
          <p className="font-mono text-xl font-bold tabular-nums text-[#0F1111] mt-1">
            {formatPrice(metrics.totalRevenueCents, shop.currency)}
          </p>
        </div>
        <div className="bg-white border border-[#D5D9D9] rounded-md p-4">
          <p className="text-xs text-[#565959] font-medium">Total Orders</p>
          <p className="font-mono text-xl font-bold tabular-nums text-[#0F1111] mt-1">
            {metrics.orderCount}
          </p>
        </div>
        <div className="bg-white border border-[#D5D9D9] rounded-md p-4">
          <p className="text-xs text-[#565959] font-medium">Fulfilled</p>
          <p className="font-mono text-xl font-bold tabular-nums text-[#007600] mt-1">
            {metrics.fulfilledCount}
          </p>
        </div>
        <div className="bg-white border border-[#D5D9D9] rounded-md p-4">
          <p className="text-xs text-[#565959] font-medium">Avg Order Value</p>
          <p className="font-mono text-xl font-bold tabular-nums text-[#0F1111] mt-1">
            {formatPrice(metrics.averageOrderCents, shop.currency)}
          </p>
        </div>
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

      {sales.length === 0 ? (
        <div className="bg-white border border-[#D5D9D9] rounded-md p-10 text-center space-y-2">
          <div className="text-3xl" aria-hidden="true">
            🧾
          </div>
          <p className="text-sm font-bold text-[#0F1111]">No sales recorded yet</p>
          <p className="text-xs text-[#565959]">
            Completed customer checkouts for items in {shop.name} will appear here.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-[#D5D9D9] rounded-md overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#D5D9D9] bg-[#F0F2F2] text-xs font-bold text-[#0F1111]">
                <th className="py-2.5 px-4">Order</th>
                <th className="py-2.5 px-4">Date</th>
                <th className="py-2.5 px-4">Customer</th>
                <th className="py-2.5 px-4">Items</th>
                <th className="py-2.5 px-4 text-right">Total</th>
                <th className="py-2.5 px-4 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E7E7] text-sm">
              {sales.map((order) => (
                <tr key={order.id} className="hover:bg-[#F7F8F8]">
                  <td className="py-2.5 px-4 font-mono text-xs font-bold text-[#0F1111]">
                    {order.orderNumber}
                  </td>
                  <td className="py-2.5 px-4 text-xs text-[#565959] tabular-nums">
                    {new Date(order.createdAt).toLocaleDateString()}
                  </td>
                  <td className="py-2.5 px-4">
                    <p className="text-sm font-medium text-[#0F1111]">{order.buyerName}</p>
                    <p className="text-xs text-[#565959]">{order.buyerEmail}</p>
                  </td>
                  <td className="py-2.5 px-4 text-xs text-[#565959]">
                    {order.items.map((item) => `${item.productTitle} ×${item.quantity}`).join(', ')}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#0F1111]">
                    {formatPrice(order.totalCents, shop.currency)}
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    {canEdit ? (
                      <select
                        value={order.status}
                        aria-label={`Update status for order ${order.orderNumber}`}
                        onChange={(e) =>
                          handleStatusChange(order.id, e.target.value as OrderStatus)
                        }
                        className="px-2.5 py-1 text-xs bg-[#F0F2F2] border border-[#D5D9D9] rounded-md focus:outline-none focus:border-[#007185]"
                      >
                        <option value="Confirmed">Confirmed</option>
                        <option value="Fulfilled">Fulfilled</option>
                        <option value="Cancelled">Cancelled</option>
                      </select>
                    ) : (
                      <span
                        className={`text-xs font-bold ${
                          order.status === 'Fulfilled'
                            ? 'text-[#007600]'
                            : order.status === 'Cancelled'
                              ? 'text-[#B12704]'
                              : 'text-[#C45500]'
                        }`}
                      >
                        {order.status}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
