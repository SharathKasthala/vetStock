import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getCustomer,
  getCustomerHistory,
  setCustomerActive,
  type CustomerHistory,
} from '@/api/customers';
import { ApiRequestError } from '@/api/client';
import { useAuth } from '@/features/auth/AuthProvider';
import { formatDate, formatMoney, formatQty } from '@/lib/format';

type Tab = 'items' | 'bills' | 'payments';

const paymentModeLabel: Record<CustomerHistory['payments'][number]['mode'], string> = {
  cash: 'Cash',
  upi: 'UPI',
  card: 'Card',
  bank_transfer: 'Bank transfer',
};

function billStatus(b: CustomerHistory['bills'][number]) {
  if (b.status === 'cancelled') return { label: 'Cancelled', cls: 'bg-[#eef1f0] text-[#3e4c47]' };
  if (b.status === 'paid') return { label: 'Paid', cls: 'bg-ok-bg text-ok' };
  if (b.status === 'part_paid') return { label: 'Part paid', cls: 'bg-warn-bg text-warn' };
  return { label: 'Unpaid', cls: 'bg-danger-bg text-danger' };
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

export function CustomerDetailPage() {
  const { id } = useParams();
  const customerId = Number(id);
  const { user } = useAuth();
  const isOwner = user?.role === 'owner';
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>('items');

  const customerQuery = useQuery({
    queryKey: ['customers', 'detail', customerId],
    queryFn: () => getCustomer(customerId),
  });

  const historyQuery = useQuery({
    queryKey: ['customers', 'history', customerId],
    queryFn: () => getCustomerHistory(customerId),
  });

  const statusMutation = useMutation({
    mutationFn: (active: boolean) => setCustomerActive(customerId, active),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['customers'] }),
  });

  if (customerQuery.isLoading) return <p className="text-sm text-ink-muted">Loading…</p>;
  if (customerQuery.isError)
    return <p className="text-sm text-danger">{customerQuery.error.message}</p>;

  const c = customerQuery.data!;
  const pending = Number(c.pending);
  const history = historyQuery.data;

  const tabs: { key: Tab; label: string; count?: number }[] = [
    { key: 'items', label: 'Items bought', count: history?.items.length },
    { key: 'bills', label: 'Bills & pending', count: history?.bills.length },
    { key: 'payments', label: 'Payments received', count: history?.payments.length },
  ];

  return (
    <div className="flex max-w-6xl flex-col gap-5">
      <div className="text-sm text-ink-muted">
        <Link to="/customers" className="text-brand">
          Customers
        </Link>{' '}
        / {c.name}
      </div>

      {/* Header + details */}
      <section className="rounded-xl border border-line bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold">{c.name}</h1>
              <span className="rounded-full bg-[#e6eef8] px-2.5 py-0.5 text-xs font-semibold capitalize text-[#1e4e8c]">
                {c.type}
              </span>
              {!c.active && (
                <span className="rounded-full bg-[#eef1f0] px-2.5 py-0.5 text-xs font-semibold text-[#3e4c47]">
                  Inactive
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-ink-muted">
              {c.code} · Customer since {formatDate(c.createdAt)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to={`/customers/${c.id}/edit`}
              className="rounded-lg border border-[#cbd5d1] bg-white px-3.5 py-2 text-sm font-medium"
            >
              Edit
            </Link>
            {isOwner && (
              <button
                type="button"
                disabled={statusMutation.isPending}
                onClick={() => statusMutation.mutate(!c.active)}
                className="rounded-lg border border-[#cbd5d1] bg-white px-3.5 py-2 text-sm font-medium disabled:opacity-50"
              >
                {c.active ? 'Deactivate' : 'Activate'}
              </button>
            )}
            <Link
              to="/billing"
              className="rounded-lg bg-brand px-3.5 py-2 text-sm font-semibold text-white hover:bg-brand-dark"
            >
              New bill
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
              {c.phone}
              {c.altContact && <div>{c.altContact}</div>}
            </div>
          </div>
          <div>
            <div className="text-xs text-ink-muted">Address</div>
            <div className="mt-1 whitespace-pre-line leading-relaxed">{c.address || '—'}</div>
          </div>
          <div>
            <div className="text-xs text-ink-muted">Tax &amp; licence</div>
            <div className="mt-1 leading-relaxed">
              GSTIN {c.gstin || '—'}
              <div>Drug lic. {c.drugLicenceNo || '—'}</div>
            </div>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-3">
          <SummaryBox
            label={c.overLimit ? 'Amount pending · over limit' : 'Amount pending'}
            value={pending > 0 ? formatMoney(c.pending) : '₹0.00'}
            tone={c.overLimit ? 'danger' : pending > 0 ? 'warn' : 'ok'}
          />
          <SummaryBox
            label="Credit limit"
            value={c.creditLimit ? formatMoney(c.creditLimit) : 'No limit'}
          />
          <SummaryBox
            label="Oldest unpaid bill"
            value={c.oldestUnpaidDays === null ? '—' : `${c.oldestUnpaidDays} days`}
          />
          <SummaryBox label="Bought this year" value={formatMoney(c.boughtThisYear)} />
        </div>
        {Number(c.openingBalance) > 0 && (
          <p className="mt-2 text-xs text-ink-muted">
            Includes opening balance of {formatMoney(c.openingBalance)}.
          </p>
        )}
      </section>

      {/* Tabs */}
      <section className="overflow-hidden rounded-xl border border-line bg-white">
        <div
          role="tablist"
          aria-label="Customer history"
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

          {history && tab === 'items' && (
            <table className="w-full text-sm">
              <thead className="bg-[#fafbfa] text-left text-xs font-semibold text-ink-muted">
                <tr>
                  <th className={th}>Date</th>
                  <th className={th}>Invoice</th>
                  <th className={th}>Medicine</th>
                  <th className={th}>Batch</th>
                  <th className={`${th} text-right`}>Qty</th>
                  <th className={`${th} text-right`}>Rate</th>
                  <th className={`${th} text-right`}>Amount</th>
                </tr>
              </thead>
              <tbody>
                {history.items.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-3 py-8 text-center text-ink-muted">
                      No purchases yet.
                    </td>
                  </tr>
                )}
                {history.items.map((r, i) => (
                  <tr key={`${r.saleId}-${i}`}>
                    <td className={`${td} text-ink-muted`}>{formatDate(r.saleDate)}</td>
                    <td className={td}>{r.invoiceNo}</td>
                    <td className={`${td} font-medium`}>{r.medicineName}</td>
                    <td className={`${td} text-ink-muted`}>{r.batchNos || '—'}</td>
                    <td className={`${td} text-right tabular-nums`}>
                      {formatQty(r.qty)} {r.unitName}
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

          {history && tab === 'bills' && (
            <table className="w-full text-sm">
              <thead className="bg-[#fafbfa] text-left text-xs font-semibold text-ink-muted">
                <tr>
                  <th className={th}>Invoice</th>
                  <th className={th}>Date</th>
                  <th className={`${th} text-right`}>Bill amount</th>
                  <th className={`${th} text-right`}>Paid</th>
                  <th className={`${th} text-right`}>Pending</th>
                  <th className={th}>Status</th>
                </tr>
              </thead>
              <tbody>
                {history.bills.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-3 py-8 text-center text-ink-muted">
                      No bills yet.
                    </td>
                  </tr>
                )}
                {history.bills.map((b) => {
                  const s = billStatus(b);
                  return (
                    <tr key={b.id}>
                      <td className={`${td} font-medium`}>{b.invoiceNo}</td>
                      <td className={`${td} text-ink-muted`}>{formatDate(b.saleDate)}</td>
                      <td className={`${td} text-right tabular-nums`}>{formatMoney(b.total)}</td>
                      <td className={`${td} text-right tabular-nums text-ink-muted`}>
                        {formatMoney(b.paid)}
                      </td>
                      <td className={`${td} text-right font-semibold tabular-nums`}>
                        {formatMoney(b.pending)}
                      </td>
                      <td className={td}>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.cls}`}
                        >
                          {s.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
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
                  <th className={th}>Against invoice</th>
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
                    <td className={td}>{p.invoiceNos || 'Opening balance / advance'}</td>
                    <td className={`${td} text-right font-semibold tabular-nums text-ok`}>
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