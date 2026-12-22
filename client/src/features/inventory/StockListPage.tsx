import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { getStockSummary, listStock, type StockFilter } from '@/api/inventory';
import { listMasters } from '@/api/masters';
import { useAuth } from '@/features/auth/AuthProvider';
import { formatDate, formatMoney, formatQty } from '@/lib/format';
import { formatPacks, TAG_STYLE } from './stockFormat';

const PAGE_SIZE = 25;

export function StockListPage() {
  const { user } = useAuth();
  const isOwner = user?.role === 'owner';

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState<number | undefined>();
  const [filter, setFilter] = useState<StockFilter>('all');
  const [page, setPage] = useState(1);

  // Wait until typing pauses before searching.
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const params = { search, categoryId, filter, page, pageSize: PAGE_SIZE };

  const query = useQuery({
    queryKey: ['inventory', 'list', params],
    queryFn: () => listStock(params),
    placeholderData: keepPreviousData,
  });

  const summary = useQuery({
    queryKey: ['inventory', 'summary'],
    queryFn: getStockSummary,
  });

  const categories = useQuery({
    queryKey: ['masters', 'categories'],
    queryFn: () => listMasters('categories'),
  });

  const data = query.data;
  const s = summary.data;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const nearDays = s?.nearExpiryDays ?? data?.nearExpiryDays ?? 90;

  const chooseFilter = (f: StockFilter) => {
    setFilter((cur) => (cur === f ? 'all' : f));
    setPage(1);
  };

  const cards: { key: StockFilter; label: string; value: number | undefined; tone: string }[] = [
    { key: 'low', label: 'Low stock', value: s?.lowCount, tone: 'text-warn' },
    {
      key: 'near_expiry',
      label: `Near expiry (${nearDays} days)`,
      value: s?.nearExpiryCount,
      tone: 'text-warn',
    },
    { key: 'expired', label: 'Expired stock', value: s?.expiredCount, tone: 'text-danger' },
    { key: 'out', label: 'Out of stock', value: s?.outCount, tone: 'text-danger' },
  ];

  const filters: { key: StockFilter; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'low', label: 'Low stock' },
    { key: 'near_expiry', label: 'Near expiry' },
    { key: 'expired', label: 'Expired' },
    { key: 'out', label: 'Out of stock' },
  ];

  const colCount = isOwner ? 7 : 6;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Inventory</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Stock on hand by medicine. Expired batches are blocked from sale automatically.
          </p>
        </div>
        {isOwner && (
          <Link
            to="/purchases/new"
            className="rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark"
          >
            + Receive stock
          </Link>
        )}
      </div>

      {/* Summary cards — click one to filter the list */}
      <div className={`grid gap-3 sm:grid-cols-2 ${isOwner ? 'lg:grid-cols-5' : 'lg:grid-cols-4'}`}>
        {isOwner && (
          <div className="rounded-xl border border-line bg-white p-4">
            <div className="text-xs font-semibold text-ink-muted">Stock value (at cost)</div>
            <div className="mt-1.5 text-xl font-bold tabular-nums">
              {s ? formatMoney(s.stockValue) : '…'}
            </div>
          </div>
        )}
        {cards.map((c) => (
          <button
            key={c.key}
            type="button"
            onClick={() => chooseFilter(c.key)}
            className={`rounded-xl border bg-white p-4 text-left ${
              filter === c.key ? 'border-brand ring-2 ring-brand/20' : 'border-line'
            }`}
          >
            <div className="text-xs font-semibold text-ink-muted">{c.label}</div>
            <div className={`mt-1.5 text-xl font-bold tabular-nums ${c.value ? c.tone : ''}`}>
              {c.value ?? '…'}
              <span className="ml-1 text-xs font-normal text-ink-muted">medicines</span>
            </div>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <input
          aria-label="Search stock"
          placeholder="Search medicine name or code"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          className="min-w-0 flex-[1_1_240px] rounded-lg border border-[#cbd5d1] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-brand"
        />
        <select
          aria-label="Category"
          value={categoryId ?? ''}
          onChange={(e) => {
            setCategoryId(e.target.value ? Number(e.target.value) : undefined);
            setPage(1);
          }}
          className="rounded-lg border border-[#cbd5d1] bg-white px-3 py-2.5 text-sm outline-none focus:border-brand"
        >
          <option value="">All categories</option>
          {categories.data?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Stock filter">
          {filters.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => {
                setFilter(f.key);
                setPage(1);
              }}
              className={`rounded-full border px-3 py-1.5 text-sm ${
                filter === f.key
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
                <th className="px-3 py-2.5">Medicine</th>
                <th className="px-3 py-2.5">Category</th>
                <th className="px-3 py-2.5 text-right">Stock</th>
                <th className="px-3 py-2.5 text-right">Batches</th>
                <th className="px-3 py-2.5">Nearest expiry</th>
                {isOwner && <th className="px-3 py-2.5 text-right">Value</th>}
                <th className="px-3 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody>
              {query.isLoading && (
                <tr>
                  <td colSpan={colCount} className="px-3 py-8 text-center text-ink-muted">
                    Loading…
                  </td>
                </tr>
              )}
              {query.isError && (
                <tr>
                  <td colSpan={colCount} className="px-3 py-8 text-center text-danger">
                    {query.error.message}
                  </td>
                </tr>
              )}
              {data?.rows.length === 0 && (
                <tr>
                  <td colSpan={colCount} className="px-3 py-8 text-center text-ink-muted">
                    No medicines found.
                  </td>
                </tr>
              )}
              {data?.rows.map((r) => (
                <tr key={r.id} className="border-t border-[#eef2f0]">
                  <td className="px-3 py-2.5">
                    <Link to={`/inventory/${r.id}`} className="font-medium hover:underline">
                      {r.name}
                    </Link>
                    <span className="ml-2 text-xs text-ink-muted">{r.code}</span>
                    {!r.active && <span className="ml-2 text-xs text-ink-muted">(inactive)</span>}
                  </td>
                  <td className="px-3 py-2.5 text-ink-muted">{r.categoryName ?? '—'}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    <div className="font-semibold">
                      {formatPacks(r.stock, r.baseUnit, r.packUnit)}
                    </div>
                    {r.packUnit && Number(r.stock) > 0 && (
                      <div className="text-xs text-ink-muted">
                        {formatQty(r.stock)} {r.baseUnit}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{r.batchCount}</td>
                  <td className="px-3 py-2.5">
                    {r.nearestExpiry ? (
                      <>
                        {formatDate(r.nearestExpiry)}
                        <span
                          className={`ml-1.5 text-xs ${
                            r.daysToNearestExpiry !== null && r.daysToNearestExpiry <= nearDays
                              ? 'font-semibold text-warn'
                              : 'text-ink-muted'
                          }`}
                        >
                          ({r.daysToNearestExpiry} days)
                        </span>
                      </>
                    ) : (
                      <span className="text-ink-muted">—</span>
                    )}
                  </td>
                  {isOwner && (
                    <td className="px-3 py-2.5 text-right tabular-nums text-ink-muted">
                      {formatMoney(r.stockValue)}
                    </td>
                  )}
                  <td className="px-3 py-2.5">
                    <div className="flex flex-wrap gap-1">
                      {r.tags.map((t) => (
                        <span
                          key={t}
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${TAG_STYLE[t].cls}`}
                        >
                          {TAG_STYLE[t].label}
                        </span>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {data && data.total > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-[#fafbfa] px-4 py-2.5 text-xs text-ink-muted">
            <span>
              {data.total} medicine{data.total === 1 ? '' : 's'} · page {data.page} of {totalPages}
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