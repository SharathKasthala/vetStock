import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { listPurchases, type PurchaseListItem, type PurchaseStatus } from '@/api/purchases';
import { formatDate, formatMoney } from '@/lib/format';

const PAGE_SIZE = 25;
type StatusFilter = PurchaseStatus | 'all';

/** Status tag: draft, cancelled, or (for confirmed) paid / part paid / unpaid. */
export function purchaseTag(p: Pick<PurchaseListItem, 'status' | 'total' | 'paid'>) {
  if (p.status === 'draft') return { label: 'Draft', cls: 'bg-[#eef1f0] text-[#3e4c47]' };
  if (p.status === 'cancelled') return { label: 'Cancelled', cls: 'bg-danger-bg text-danger' };
  const pending = Number(p.total) - Number(p.paid);
  if (pending <= 0) return { label: 'Paid', cls: 'bg-ok-bg text-ok' };
  if (Number(p.paid) > 0) return { label: 'Part paid', cls: 'bg-warn-bg text-warn' };
  return { label: 'Unpaid', cls: 'bg-warn-bg text-warn' };
}

export function PurchasesListPage() {
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [page, setPage] = useState(1);

  // Wait until typing pauses before searching.
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const params = { search, status, page, pageSize: PAGE_SIZE };

  const query = useQuery({
    queryKey: ['purchases', 'list', params],
    queryFn: () => listPurchases(params),
    placeholderData: keepPreviousData,
  });

  const data = query.data;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  const filters: { key: StatusFilter; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'draft', label: 'Drafts' },
    { key: 'confirmed', label: 'Confirmed' },
    { key: 'cancelled', label: 'Cancelled' },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Purchases</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Stock received from suppliers. Confirming a purchase adds its stock.
          </p>
        </div>
        <Link
          to="/purchases/new"
          className="rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark"
        >
          + Receive stock
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <input
          aria-label="Search purchases"
          placeholder="Search GRN, supplier invoice or supplier"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          className="min-w-0 flex-[1_1_260px] rounded-lg border border-[#cbd5d1] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-brand"
        />
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Status">
          {filters.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => {
                setStatus(f.key);
                setPage(1);
              }}
              className={`rounded-full border px-3 py-1.5 text-sm ${
                status === f.key
                  ? 'border-brand bg-brand-tint font-semibold text-brand-dark'
                  : 'border-[#cbd5d1] bg-white text-[#33413c]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-line bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#fafbfa] text-left text-xs font-semibold text-ink-muted">
              <tr>
                <th className="px-3 py-2.5">GRN</th>
                <th className="px-3 py-2.5">Supplier</th>
                <th className="px-3 py-2.5">Supplier invoice</th>
                <th className="px-3 py-2.5">Received</th>
                <th className="px-3 py-2.5 text-right">Items</th>
                <th className="px-3 py-2.5 text-right">Total</th>
                <th className="px-3 py-2.5 text-right">Paid</th>
                <th className="px-3 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody>
              {query.isLoading && (
                <tr>
                  <td colSpan={8} className="px-3 py-8 text-center text-ink-muted">
                    Loading…
                  </td>
                </tr>
              )}
              {query.isError && (
                <tr>
                  <td colSpan={8} className="px-3 py-8 text-center text-danger">
                    {query.error.message}
                  </td>
                </tr>
              )}
              {data?.rows.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-3 py-8 text-center text-ink-muted">
                    No purchases found.
                  </td>
                </tr>
              )}
              {data?.rows.map((p) => {
                const tag = purchaseTag(p);
                return (
                  <tr key={p.id} className="border-t border-[#eef2f0]">
                    <td className="px-3 py-2.5">
                      <Link to={`/purchases/${p.id}`} className="font-medium hover:underline">
                        {p.status === 'draft' ? 'Draft' : p.grnNo}
                      </Link>
                    </td>
                    <td className="px-3 py-2.5">{p.supplierName}</td>
                    <td className="px-3 py-2.5 text-ink-muted">{p.supplierInvoiceNo}</td>
                    <td className="px-3 py-2.5 text-ink-muted">{formatDate(p.receivedDate)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{p.itemCount}</td>
                    <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                      {formatMoney(p.total)}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-ink-muted">
                      {formatMoney(p.paid)}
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

        {data && data.total > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-[#fafbfa] px-4 py-2.5 text-xs text-ink-muted">
            <span>
              {data.total} purchase{data.total === 1 ? '' : 's'} · page {data.page} of{' '}
              {totalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="rounded-md border border-line bg-white px-3 py-1.5 font-semibold disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-md border border-line bg-white px-3 py-1.5 font-semibold disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}