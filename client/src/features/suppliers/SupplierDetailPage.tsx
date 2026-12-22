import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getSupplier,
  getSupplierHistory,
  setSupplierActive,
  type SupplierHistory,
} from '@/api/suppliers';
import { ApiRequestError } from '@/api/client';
import { formatDate, formatMoney, formatQty } from '@/lib/format';

type Tab = 'purchases' | 'items' | 'payments';

const paymentModeLabel: Record<SupplierHistory['payments'][number]['mode'], string> = {
  cash: 'Cash',
  upi: 'UPI',
  card: 'Card',
  bank_transfer: 'Bank transfer',
};

/** Status tag for a purchase: draft, cancelled, paid, part paid, unpaid, or overdue. */
function purchaseStatus(p: SupplierHistory['purchases'][number]) {
  if (p.status === 'draft') return { label: 'Draft', cls: 'bg-[#eef1f0] text-[#3e4c47]' };
  if (p.status === 'cancelled') return { label: 'Cancelled', cls: 'bg-[#eef1f0] text-[#3e4c47]' };
  const pending = Number(p.pending);
  if (pending <= 0) return { label: 'Paid', cls: 'bg-ok-bg text-ok' };
  // Today in India as YYYY-MM-DD (same day the server uses).
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  if (p.dueDate && p.dueDate < today) return { label: 'Overdue', cls: 'bg-danger-bg text-danger' };
  if (Number(p.paid) > 0) return { label: 'Part paid', cls: 'bg-warn-bg text-warn' };
  return { label: 'Unpaid', cls: 'bg-warn-bg text-warn' };
}

function SummaryBox(props: { label: string; value: string; tone?: 'warn' | 'ok' | 'danger' }) {
  const tone =
    props.tone === 'warn'
      ? 'bg-warn-bg text-warn'
      : props.tone === 'ok'
        ? 'bg-ok-bg text-ok'
        : props.tone === 'danger'
          ? 'bg-danger-bg text-danger'
          : 'bg-page text-ink';
  return (
    <div className={`rounded-xl px-4 py-3 ${tone}`}>
      <div className="text-xs opacity-80">{props.label}</div>
      <div className="mt-0.5 text-xl font-bold tabular-nums">{props.value}</div>
    </div>
  );
}

const th = 'px-3 py-2.5';
const td = 'px-3 py-2.5 border-t border-[#eef2f0]';

export function SupplierDetailPage() {
  const { id } = useParams();
  const supplierId = Number(id);
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>('purchases');

  const supplierQuery = useQuery({
    queryKey: ['suppliers', 'detail', supplierId],
    queryFn: () => getSupplier(supplierId),
  });

  const historyQuery = useQuery({
    queryKey: ['suppliers', 'history', supplierId],
    queryFn: () => getSupplierHistory(supplierId),
  });

  const statusMutation = useMutation({
    mutationFn: (active: boolean) => setSupplierActive(supplierId, active),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['suppliers'] }),
  });

  if (supplierQuery.isLoading) return <p className="text-sm text-ink-muted">Loading…</p>;
  if (supplierQuery.isError)
    return <p className="text-sm text-danger">{supplierQuery.error.message}</p>;

  const s = supplierQuery.data!;
  const owed = Number(s.owed);
  const overdue = Number(s.overdue);
  const history = historyQuery.data;

  const tabs: { key: Tab; label: string; count?: number }[] = [
    { key: 'purchases', label: 'Purchases', count: history?.purchases.length },
    { key: 'items', label: 'Items received', count: history?.items.length },
    { key: 'payments', label: 'Payments made', count: history?.payments.length },
  ];

  return (
    <div className="flex max-w-6xl flex-col gap-5">
      <div className="text-sm text-ink-muted">
        <Link to="/suppliers" className="text-brand">
          Suppliers
        </Link>{' '}
        / {s.name}
      </div>

      {/* Header + details */}
      <section className="rounded-xl border border-line bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold">{s.name}</h1>
              {!s.active && (
                <span className="rounded-full bg-[#eef1f0] px-2.5 py-0.5 text-xs font-semibold text-[#3e4c47]">
                  Inactive
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-ink-muted">
              {s.code} · Supplier since {formatDate(s.createdAt)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to={`/suppliers/${s.id}/edit`}
              className="rounded-lg border border-[#cbd5d1] bg-white px-3.5 py-2 text-sm font-medium"
            >
              Edit
            </Link>
            <button
              type="button"
              disabled={statusMutation.isPending}
              onClick={() => statusMutation.mutate(!s.active)}
              className="rounded-lg border border-[#cbd5d1] bg-white px-3.5 py-2 text-sm font-medium disabled:opacity-50"
            >
              {s.active ? 'Deactivate' : 'Activate'}
            </button>
            <Link
              to="/purchases"
              className="rounded-lg bg-brand px-3.5 py-2 text-sm font-semibold text-white hover:bg-brand-dark"
            >
              Receive stock
            </Link>
          </div>
        </div>

        {statusMutation.isError && (
          <p role="alert" className="mt-3 rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger">
            {statusMutation.error instanceof ApiRequestError
              ? statusMutation.error.message
              : 'Could not update'}
          </p>
        )}

        <div className="mt-5 grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-5 text-sm">
          <div>
            <div className="text-xs text-ink-muted">Contact</div>
            <div className="mt-1 leading-relaxed">
              {s.phone}
              {s.email && <div>{s.email}</div>}
            </div>
          </div>
          <div>
            <div className="text-xs text-ink-muted">Address</div>
            <div className="mt-1 whitespace-pre-line leading-relaxed">{s.address || '—'}</div>
          </div>
          <div>
            <div className="text-xs text-ink-muted">Tax &amp; terms</div>
            <div className="mt-1 leading-relaxed">
              GSTIN {s.gstin || '—'}
              <div>Credit: {s.creditDays} days</div>
            </div>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-3">
          <SummaryBox
            label="Amount we owe"
            value={owed > 0 ? formatMoney(s.owed) : '₹0.00'}
            tone={owed > 0 ? 'warn' : 'ok'}
          />
          <SummaryBox
            label="Overdue"
            value={formatMoney(s.overdue)}
            tone={overdue > 0 ? 'danger' : undefined}
          />
          <SummaryBox
            label="Oldest unpaid purchase"
            value={s.oldestUnpaidDays === null ? '—' : `${s.oldestUnpaidDays} days`}
          />
          <SummaryBox label="Bought this year" value={formatMoney(s.boughtThisYear)} />
        </div>
        {Number(s.openingBalance) > 0 && (
          <p className="mt-2 text-xs text-ink-muted">
            Includes opening balance of {formatMoney(s.openingBalance)}.
          </p>
        )}
      </section>

      {/* Tabs */}
      <section className="overflow-hidden rounded-xl border border-line bg-white">
        <div
          role="tablist"
          aria-label="Supplier history"
          className="flex flex-wrap gap-1 border-b border-line px-3 pt-2"
        >
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={`border-b-2 px-3.5 py-3 text-sm font-semibold ${
                tab === t.key
                  ? 'border-brand text-brand-dark'
                  : 'border-transparent text-ink-muted hover:text-ink'
              }`}
            >
              {t.label}
              {t.count !== undefined && (
                <span className="ml-1.5 text-xs font-normal opacity-70">({t.count})</span>
              )}
            </button>
          ))}
        </div>

        <div className="overflow-x-auto">
          {historyQuery.isLoading && <p className="px-4 py-6 text-sm text-ink-muted">Loading…</p>}
          {historyQuery.isError && (
            <p className="px-4 py-6 text-sm text-danger">{historyQuery.error.message}</p>
          )}

          {history && tab === 'purchases' && (
            <table className="w-full text-sm">
              <thead className="bg-[#fafbfa] text-left text-xs font-semibold text-ink-muted">
                <tr>
                  <th className={th}>GRN</th>
                  <th className={th}>Supplier invoice</th>
                  <th className={th}>Invoice date</th>
                  <th className={th}>Due date</th>
                  <th className={`${th} text-right`}>Amount</th>
                  <th className={`${th} text-right`}>Paid</th>
                  <th className={`${th} text-right`}>Pending</th>
                  <th className={th}>Status</th>
                </tr>
              </thead>
              <tbody>
                {history.purchases.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-3 py-8 text-center text-ink-muted">
                      No purchases yet.
                    </td>
                  </tr>
                )}
                {history.purchases.map((p) => {
                  const st = purchaseStatus(p);
                  return (
                    <tr key={p.id}>
                      <td className={`${td} font-medium`}>{p.grnNo}</td>
                      <td className={td}>{p.supplierInvoiceNo}</td>
                      <td className={`${td} text-ink-muted`}>{formatDate(p.invoiceDate)}</td>
                      <td className={`${td} text-ink-muted`}>{formatDate(p.dueDate)}</td>
                      <td className={`${td} text-right tabular-nums`}>{formatMoney(p.total)}</td>
                      <td className={`${td} text-right tabular-nums text-ink-muted`}>
                        {formatMoney(p.paid)}
                      </td>
                      <td className={`${td} text-right font-semibold tabular-nums`}>
                        {formatMoney(p.pending)}
                      </td>
                      <td className={td}>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${st.cls}`}
                        >
                          {st.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          {history && tab === 'items' && (
            <table className="w-full text-sm">
              <thead className="bg-[#fafbfa] text-left text-xs font-semibold text-ink-muted">
                <tr>
                  <th className={th}>Received</th>
                  <th className={th}>GRN</th>
                  <th className={th}>Medicine</th>
                  <th className={th}>Batch</th>
                  <th className={th}>Expiry</th>
                  <th className={`${th} text-right`}>Qty</th>
                  <th className={`${th} text-right`}>Free</th>
                  <th className={`${th} text-right`}>Rate</th>
                  <th className={`${th} text-right`}>Amount</th>
                </tr>
              </thead>
              <tbody>
                {history.items.length === 0 && (
                  <tr>
                    <td colSpan={9} className="px-3 py-8 text-center text-ink-muted">
                      No items received yet.
                    </td>
                  </tr>
                )}
                {history.items.map((r, i) => (
                  <tr key={`${r.purchaseId}-${i}`}>
                    <td className={`${td} text-ink-muted`}>{formatDate(r.receivedDate)}</td>
                    <td className={td}>{r.grnNo}</td>
                    <td className={`${td} font-medium`}>{r.medicineName}</td>
                    <td className={td}>{r.batchNo}</td>
                    <td className={`${td} text-ink-muted`}>{formatDate(r.expiryDate)}</td>
                    <td className={`${td} text-right tabular-nums`}>
                      {formatQty(r.qty)} {r.unitName}
                    </td>
                    <td className={`${td} text-right tabular-nums text-ink-muted`}>
                      {Number(r.freeQty) > 0 ? formatQty(r.freeQty) : '—'}
                    </td>
                    <td className={`${td} text-right tabular-nums`}>{formatMoney(r.rate)}</td>
                    <td className={`${td} text-right font-semibold tabular-nums`}>
                      {formatMoney(r.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {history && tab === 'payments' && (
            <table className="w-full text-sm">
              <thead className="bg-[#fafbfa] text-left text-xs font-semibold text-ink-muted">
                <tr>
                  <th className={th}>Date</th>
                  <th className={th}>Mode</th>
                  <th className={th}>Reference</th>
                  <th className={th}>Against GRN</th>
                  <th className={`${th} text-right`}>Amount</th>
                </tr>
              </thead>
              <tbody>
                {history.payments.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-3 py-8 text-center text-ink-muted">
                      No payments yet.
                    </td>
                  </tr>
                )}
                {history.payments.map((p) => (
                  <tr key={p.id}>
                    <td className={`${td} text-ink-muted`}>{formatDate(p.paidOn)}</td>
                    <td className={td}>{paymentModeLabel[p.mode]}</td>
                    <td className={`${td} text-ink-muted`}>{p.reference || '—'}</td>
                    <td className={td}>{p.grnNos || 'Opening balance / advance'}</td>
                    <td className={`${td} text-right font-semibold tabular-nums`}>
                      {formatMoney(p.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <p className="bg-[#fafbfa] px-4 py-2.5 text-xs text-ink-muted">Newest first.</p>
      </section>
    </div>
  );
}