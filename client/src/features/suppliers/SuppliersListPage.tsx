import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { listSuppliers } from '@/api/suppliers';
import { formatMoney } from '@/lib/format';

const PAGE_SIZE = 25;
type StatusFilter = 'active' | 'inactive' | 'all';

export function SuppliersListPage() {
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [hasDues, setHasDues] = useState(false);
  const [status, setStatus] = useState<StatusFilter>('active');
  const [page, setPage] = useState(1);

  // Wait until typing pauses before searching.
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const params = { search, hasDues, status, page, pageSize: PAGE_SIZE };

  const query = useQuery({
    queryKey: ['suppliers', 'list', params],
    queryFn: () => listSuppliers(params),
    placeholderData: keepPreviousData,
  });

  const data = query.data;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Suppliers</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Who you buy from, what you received, and what you still owe them.
          </p>
        </div>
        <Link
          to="/suppliers/new"
          className="rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark"
        >
          + Add supplier
        </Link>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        <input
          aria-label="Search suppliers"
          placeholder="Search name, phone, code or GSTIN"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          className="min-w-0 flex-[1_1_260px] rounded-lg border border-[#cbd5d1] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-brand"
        />
        <button
          type="button"
          aria-pressed={hasDues}
          onClick={() => {
            setHasDues((v) => !v);
            setPage(1);
          }}
          className={`rounded-full border px-3 py-1.5 text-sm ${
            hasDues
              ? 'border-brand bg-brand-tint font-semibold text-brand-dark'
              : 'border-[#cbd5d1] bg-white text-[#33413c]'
          }`}
        >
          We owe
        </button>
        <select
          aria-label="Status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as StatusFilter);
            setPage(1);
          }}
          className="rounded-lg border border-[#cbd5d1] bg-white px-3 py-2 text-sm"
        >
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="all">All</option>
        </select>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-line bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#fafbfa] text-left text-xs font-semibold text-ink-muted">
              <tr>
                <th className="px-3 py-2.5">Code</th>
                <th className="px-3 py-2.5">Supplier</th>
                <th className="px-3 py-2.5">Phone</th>
                <th className="px-3 py-2.5 text-right">Credit days</th>
                <th className="px-3 py-2.5 text-right">Amount we owe</th>
                <th className="px-3 py-2.5">Oldest unpaid</th>
                <th className="px-3 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {query.isLoading && (
                <tr>
                  <td colSpan={7} className="px-3 py-8 text-center text-ink-muted">
                    Loading…
                  </td>
                </tr>
              )}
              {query.isError && (
                <tr>
                  <td colSpan={7} className="px-3 py-8 text-center text-danger">
                    {query.error.message}
                  </td>
                </tr>
              )}
              {data?.rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-3 py-8 text-center text-ink-muted">
                    No suppliers found.
                  </td>
                </tr>
              )}

              {data?.rows.map((s) => {
                const owed = Number(s.owed);
                const overdue = Number(s.overdue);
                return (
                  <tr key={s.id} className="border-t border-[#eef2f0]">
                    <td className="px-3 py-2.5 text-ink-muted">{s.code}</td>
                    <td className="px-3 py-2.5">
                      <Link to={`/suppliers/${s.id}`} className="font-medium hover:underline">
                        {s.name}
                      </Link>
                      {!s.active && (
                        <span className="ml-2 rounded-full bg-[#eef1f0] px-2 py-0.5 text-xs font-semibold text-[#3e4c47]">
                          Inactive
                        </span>
                      )}
                      {s.gstin && <div className="text-xs text-ink-muted">GSTIN {s.gstin}</div>}
                    </td>
                    <td className="px-3 py-2.5 tabular-nums">{s.phone}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{s.creditDays}</td>
                    <td
                      className={`px-3 py-2.5 text-right font-semibold tabular-nums ${
                        overdue > 0 ? 'text-danger' : owed > 0 ? 'text-ink' : 'text-ok'
                      }`}
                    >
                      {owed > 0 ? formatMoney(s.owed) : 'Nothing due'}
                      {overdue > 0 && (
                        <div className="text-xs font-normal text-danger">
                          {formatMoney(s.overdue)} overdue
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-ink-muted">
                      {s.oldestUnpaidDays === null ? '—' : `${s.oldestUnpaidDays} days`}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right text-xs">
                      <Link to={`/suppliers/${s.id}`} className="font-semibold text-brand">
                        View
                      </Link>
                      <span className="px-1.5 text-line">|</span>
                      <Link to={`/suppliers/${s.id}/edit`} className="font-semibold text-ink-muted">
                        Edit
                      </Link>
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
              {data.total} supplier{data.total === 1 ? '' : 's'} · page {data.page} of {totalPages}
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