import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { listMedicines, setMedicineActive, type MedicineListItem } from '@/api/medicines';
import { listMasters } from '@/api/masters';
import { ApiRequestError } from '@/api/client';
import { useAuth } from '@/features/auth/AuthProvider';
import { formatQty } from '@/lib/format';

const PAGE_SIZE = 25;
type StatusFilter = 'active' | 'inactive' | 'all';

/** Stock status shown as a coloured tag. */
function stockStatus(m: MedicineListItem): { label: string; className: string } {
  if (!m.active) return { label: 'Inactive', className: 'bg-[#eef1f0] text-[#3e4c47]' };
  const stock = Number(m.stock);
  if (stock <= 0) return { label: 'Out of stock', className: 'bg-danger-bg text-danger' };
  if (stock < Number(m.minStock)) return { label: 'Low', className: 'bg-warn-bg text-warn' };
  return { label: 'In stock', className: 'bg-ok-bg text-ok' };
}

export function MedicinesListPage() {
  const { user } = useAuth();
  const isOwner = user?.role === 'owner';
  const queryClient = useQueryClient();

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState<number | undefined>();
  const [status, setStatus] = useState<StatusFilter>('active');
  const [page, setPage] = useState(1);
  const [actionError, setActionError] = useState<string | null>(null);

  // Wait until typing pauses before searching, so the server isn't asked on every key press.
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const params = { search, categoryId, status, page, pageSize: PAGE_SIZE };

  const medicinesQuery = useQuery({
    queryKey: ['medicines', 'list', params],
    queryFn: () => listMedicines(params),
    placeholderData: keepPreviousData,
  });

  const categoriesQuery = useQuery({
    queryKey: ['masters', 'categories'],
    queryFn: () => listMasters('categories'),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, active }: { id: number; active: boolean }) => setMedicineActive(id, active),
    onSuccess: () => {
      setActionError(null);
      queryClient.invalidateQueries({ queryKey: ['medicines'] });
    },
    onError: (err) =>
      setActionError(err instanceof ApiRequestError ? err.message : 'Could not update'),
  });

  const data = medicinesQuery.data;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Medicines</h1>
          <p className="mt-1 text-sm text-ink-muted">Product catalogue, packaging and prices.</p>
        </div>
        {isOwner && (
          <Link
            to="/medicines/new"
            className="rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark"
          >
            + Add medicine
          </Link>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        <input
          aria-label="Search medicines"
          placeholder="Search by name or code"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          className="min-w-0 flex-[1_1_260px] rounded-lg border border-[#cbd5d1] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-brand"
        />
        <select
          aria-label="Category"
          value={categoryId ?? ''}
          onChange={(e) => {
            setCategoryId(e.target.value ? Number(e.target.value) : undefined);
            setPage(1);
          }}
          className="rounded-lg border border-[#cbd5d1] bg-white px-3 py-2.5 text-sm"
        >
          <option value="">All categories</option>
          {categoriesQuery.data?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as StatusFilter);
            setPage(1);
          }}
          className="rounded-lg border border-[#cbd5d1] bg-white px-3 py-2.5 text-sm"
        >
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="all">All</option>
        </select>
      </div>

      {actionError && (
        <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger">
          {actionError}
        </p>
      )}

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-line bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#fafbfa] text-left text-xs font-semibold text-ink-muted">
              <tr>
                <th className="px-3 py-2.5">Code</th>
                <th className="px-3 py-2.5">Medicine</th>
                <th className="px-3 py-2.5">Category</th>
                <th className="px-3 py-2.5 text-right">GST %</th>
                <th className="px-3 py-2.5 text-right">Stock</th>
                <th className="px-3 py-2.5 text-right">Min stock</th>
                <th className="px-3 py-2.5">Status</th>
                {isOwner && <th className="px-3 py-2.5" />}
              </tr>
            </thead>
            <tbody>
              {medicinesQuery.isLoading && (
                <tr>
                  <td colSpan={8} className="px-3 py-8 text-center text-ink-muted">
                    Loading…
                  </td>
                </tr>
              )}

              {medicinesQuery.isError && (
                <tr>
                  <td colSpan={8} className="px-3 py-8 text-center text-danger">
                    {medicinesQuery.error.message}
                  </td>
                </tr>
              )}

              {data?.rows.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-3 py-8 text-center text-ink-muted">
                    No medicines found.
                  </td>
                </tr>
              )}

              {data?.rows.map((m) => {
                const tag = stockStatus(m);
                return (
                  <tr key={m.id} className="border-t border-[#eef2f0]">
                    <td className="px-3 py-2.5 text-ink-muted">{m.code}</td>
                    <td className="px-3 py-2.5 font-medium">
                      {isOwner ? (
                        <Link to={`/medicines/${m.id}/edit`} className="hover:underline">
                          {m.name}
                        </Link>
                      ) : (
                        m.name
                      )}
                      {m.manufacturerName && (
                        <div className="text-xs font-normal text-ink-muted">
                          {m.manufacturerName}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-ink-muted">{m.categoryName ?? '—'}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{formatQty(m.gstRate)}%</td>
                    <td className="px-3 py-2.5 text-right tabular-nums font-medium">
                      {formatQty(m.stock)} {m.baseUnit}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-ink-muted">
                      {formatQty(m.minStock)} {m.baseUnit}
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${tag.className}`}
                      >
                        {tag.label}
                      </span>
                    </td>
                    {isOwner && (
                      <td className="whitespace-nowrap px-3 py-2.5 text-right text-xs">
                        <Link to={`/medicines/${m.id}/edit`} className="font-semibold text-brand">
                          Edit
                        </Link>
                        <span className="px-1.5 text-line">|</span>
                        <button
                          type="button"
                          disabled={statusMutation.isPending}
                          onClick={() => statusMutation.mutate({ id: m.id, active: !m.active })}
                          className="font-semibold text-ink-muted hover:text-ink disabled:opacity-50"
                        >
                          {m.active ? 'Deactivate' : 'Activate'}
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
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