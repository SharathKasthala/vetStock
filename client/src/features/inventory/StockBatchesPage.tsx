import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getMedicineBatches, type StockBatch } from '@/api/inventory';
import { useAuth } from '@/features/auth/AuthProvider';
import { formatDate, formatMoney, formatQty } from '@/lib/format';
import { formatPacks } from './stockFormat';

function batchTag(b: StockBatch) {
  if (b.status === 'expired') return { label: 'Expired', cls: 'bg-danger-bg text-danger' };
  if (b.status === 'blocked') return { label: 'Blocked', cls: 'bg-danger-bg text-danger' };
  if (b.status === 'exhausted') return { label: 'Used up', cls: 'bg-[#eef1f0] text-[#3e4c47]' };
  if (b.nearExpiry) return { label: 'Near expiry', cls: 'bg-warn-bg text-warn' };
  return { label: 'Sellable', cls: 'bg-ok-bg text-ok' };
}

export function StockBatchesPage() {
  const { id } = useParams();
  const medicineId = Number(id);
  const { user } = useAuth();
  const isOwner = user?.role === 'owner';
  const [showEmpty, setShowEmpty] = useState(false);

  const query = useQuery({
    queryKey: ['inventory', 'batches', medicineId, showEmpty],
    queryFn: () => getMedicineBatches(medicineId, showEmpty),
  });

  if (query.isLoading) return <p className="text-ink-muted">Loading…</p>;
  if (query.isError) return <p className="text-danger">{query.error.message}</p>;
  const { medicine, batches, sellableStock, nearExpiryDays } = query.data!;

  // Largest pack (e.g. box of 100) for the packs + loose display.
  const packs = medicine.units.filter((u) => Number(u.baseQty) > 1);
  const pack = packs.length ? packs[packs.length - 1] : null;
  const firstSellable = batches.find((b) => b.status === 'active');
  const expiredQty = batches
    .filter((b) => b.status === 'expired')
    .reduce((sum, b) => sum + Number(b.qtyAvailable), 0);

  const colCount = isOwner ? 9 : 7;

  return (
    <div className="flex flex-col gap-5">
      <div>
        <Link to="/inventory" className="text-sm text-ink-muted hover:underline">
          ← Inventory
        </Link>
        <h1 className="mt-1 text-2xl font-bold">
          {medicine.name}
          <span className="ml-2 text-base font-normal text-ink-muted">{medicine.code}</span>
        </h1>
        <p className="mt-1 text-sm text-ink-muted">
          {medicine.categoryName ?? 'No category'} · Min stock {formatQty(medicine.minStock)}{' '}
          {medicine.baseUnit}
          {!medicine.active && ' · Inactive'}
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-line bg-white p-4">
          <div className="text-xs font-semibold text-ink-muted">Sellable stock</div>
          <div className="mt-1.5 text-xl font-bold tabular-nums">
            {formatPacks(sellableStock, medicine.baseUnit, pack)}
          </div>
          {pack && (
            <div className="text-xs text-ink-muted">
              {formatQty(sellableStock)} {medicine.baseUnit}
            </div>
          )}
        </div>
        <div className="rounded-xl border border-line bg-white p-4">
          <div className="text-xs font-semibold text-ink-muted">Sells next (oldest expiry)</div>
          <div className="mt-1.5 text-xl font-bold">{firstSellable?.batchNo ?? '—'}</div>
          {firstSellable && (
            <div className="text-xs text-ink-muted">
              Expires {formatDate(firstSellable.expiryDate)} ({firstSellable.daysLeft} days)
            </div>
          )}
        </div>
        <div className="rounded-xl border border-line bg-white p-4">
          <div className="text-xs font-semibold text-ink-muted">Expired, not sellable</div>
          <div
            className={`mt-1.5 text-xl font-bold tabular-nums ${expiredQty ? 'text-danger' : ''}`}
          >
            {formatQty(expiredQty)} {medicine.baseUnit}
          </div>
        </div>
      </div>

      <section className="overflow-hidden rounded-xl border border-line bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          <h2 className="font-semibold">
            Batches <span className="text-xs font-normal text-ink-muted">oldest expiry first</span>
          </h2>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={showEmpty}
              onChange={(e) => setShowEmpty(e.target.checked)}
            />
            Show used-up batches
          </label>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#fafbfa] text-left text-xs font-semibold text-ink-muted">
              <tr>
                <th className="px-3 py-2.5">Batch</th>
                <th className="px-3 py-2.5">Expiry</th>
                <th className="px-3 py-2.5 text-right">Available</th>
                <th className="px-3 py-2.5 text-right">Received</th>
                <th className="px-3 py-2.5 text-right">MRP</th>
                {isOwner && <th className="px-3 py-2.5 text-right">Cost / {medicine.baseUnit}</th>}
                {isOwner && <th className="px-3 py-2.5 text-right">Value</th>}
                <th className="px-3 py-2.5">From</th>
                <th className="px-3 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody>
              {batches.length === 0 && (
                <tr>
                  <td colSpan={colCount} className="px-3 py-8 text-center text-ink-muted">
                    No stock for this medicine.
                  </td>
                </tr>
              )}
              {batches.map((b) => {
                const tag = batchTag(b);
                return (
                  <tr key={b.id} className="border-t border-[#eef2f0]">
                    <td className="px-3 py-2.5 font-medium">{b.batchNo}</td>
                    <td className="px-3 py-2.5">
                      {formatDate(b.expiryDate)}
                      <span
                        className={`ml-1.5 text-xs ${
                          b.daysLeft <= 0
                            ? 'font-semibold text-danger'
                            : b.daysLeft <= nearExpiryDays
                              ? 'font-semibold text-warn'
                              : 'text-ink-muted'
                        }`}
                      >
                        {b.daysLeft <= 0 ? `(${-b.daysLeft} days ago)` : `(${b.daysLeft} days)`}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                      {formatQty(b.qtyAvailable)}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-ink-muted">
                      {formatQty(b.qtyReceived)}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {formatMoney(b.mrp)}
                      {b.mrpUnitName && (
                        <span className="text-xs text-ink-muted"> /{b.mrpUnitName}</span>
                      )}
                    </td>
                    {isOwner && (
                      <td className="px-3 py-2.5 text-right tabular-nums text-ink-muted">
                        {formatMoney(b.costPerBase)}
                      </td>
                    )}
                    {isOwner && (
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {formatMoney(b.stockValue)}
                      </td>
                    )}
                    <td className="px-3 py-2.5 text-ink-muted">
                      {b.source === 'opening' ? (
                        'Opening stock'
                      ) : isOwner && b.purchaseId ? (
                        <Link to={`/purchases/${b.purchaseId}`} className="hover:underline">
                          {b.grnNo}
                        </Link>
                      ) : (
                        b.grnNo
                      )}
                      {b.supplierName && <div className="text-xs">{b.supplierName}</div>}
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${tag.cls}`}
                      >
                        {tag.label}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}