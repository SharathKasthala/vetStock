import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { listCustomers, type CustomerType } from '@/api/customers';
import { formatMoney } from '@/lib/format';

const PAGE_SIZE = 25;
type TypeFilter = CustomerType | 'all';
type StatusFilter = 'active' | 'inactive' | 'all';

export function CustomersListPage() {
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [type, setType] = useState<TypeFilter>('all');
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

  const params = { search, type, hasDues, status, page, pageSize: PAGE_SIZE };

  const query = useQuery({
    queryKey: ['customers', 'list', params],
    queryFn: () => listCustomers(params),
    placeholderData: keepPreviousData,
  });

  const data = query.data;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  const chip = (active: boolean) =>
    `rounded-full border px-3 py-1.5 text-sm ${
      active
        ? 'border-brand bg-brand-tint font-semibold text-brand-dark'
        : 'border-[#cbd5d1] bg-white text-[#33413c]'
    }`;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Customers</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Contact details, what each customer bought, and what they still owe.
          </p>
        </div>
        <Link
          to="/customers/new"
          className="rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark"
        >
          + Add customer
        </Link>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        <input
          aria-label="Search customers"
          placeholder="Search name, phone, code or village"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          className="min-w-0 flex-[1_1_260px] rounded-lg border border-[#cbd5d1] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-brand"
        />
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Customer type">
          {(['all', 'retail', 'wholesale'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                setType(t);
                setPage(1);
              }}
              className={chip(type === t)}
            >
              {t === 'all' ? 'All' : t === 'retail' ? 'Retail' : 'Wholesale'}
            </button>
          ))}
          <button
            type="button"
            aria-pressed={hasDues}
            onClick={() => {
              setHasDues((v) => !v);
              setPage(1);
            }}
            className={chip(hasDues)}
          >
            Has dues
          </button>
        </div>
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
                <th className="px-3 py-2.5">Customer</th>
                <th className="px-3 py-2.5">Type</th>
                <th className="px-3 py-2.5">Phone</th>
                <th className="px-3 py-2.5 text-right">Amount pending</th>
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
                    No customers found.
                  </td>
                </tr>
              )}

              {data?.rows.map((c) => {
                const pending = Number(c.pending);
                const overLimit = c.creditLimit !== null && pending > Number(c.creditLimit);
                return (
                  <tr key={c.id} className="border-t border-[#eef2f0]">
                    <td className="px-3 py-2.5 text-ink-muted">{c.code}</td>
                    <td className="px-3 py-2.5">
                      <Link to={`/customers/${c.id}`} className="font-medium hover:underline">
                        {c.name}
                      </Link>
                      {!c.active && (
                        <span className="ml-2 rounded-full bg-[#eef1f0] px-2 py-0.5 text-xs font-semibold text-[#3e4c47]">
                          Inactive
                        </span>
                      )}
                      {c.address && (
                        <div className="max-w-xs truncate text-xs text-ink-muted">{c.address}</div>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="rounded-full bg-[#e6eef8] px-2.5 py-0.5 text-xs font-semibold capitalize text-[#1e4e8c]">
                        {c.type}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 tabular-nums">{c.phone}</td>
                    <td
                      className={`px-3 py-2.5 text-right font-semibold tabular-nums ${
                        overLimit ? 'text-danger' : pending > 0 ? 'text-ink' : 'text-ok'
                      }`}
                    >
                      {pending > 0 ? formatMoney(c.pending) : 'No dues'}
                      {overLimit && (
                        <div className="text-xs font-normal text-danger">Over credit limit</div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-ink-muted">
                      {c.oldestUnpaidDays === null ? '—' : `${c.oldestUnpaidDays} days`}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right text-xs">
                      <Link to={`/customers/${c.id}`} className="font-semibold text-brand">
                        View
                      </Link>
                      <span className="px-1.5 text-line">|</span>
                      <Link to={`/customers/${c.id}/edit`} className="font-semibold text-ink-muted">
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
              {data.total} customer{data.total === 1 ? '' : 's'} · page {data.page} of {totalPages}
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