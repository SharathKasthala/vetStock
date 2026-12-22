import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { cancelPurchase, deletePurchase, getPurchase } from '@/api/purchases';
import { formatDate, formatMoney, formatQty } from '@/lib/format';
import { purchaseTag } from './PurchasesListPage';

const MODE_LABEL: Record<string, string> = {
  cash: 'Cash',
  upi: 'UPI',
  card: 'Card',
  bank_transfer: 'Bank transfer',
};

export function PurchaseDetailPage() {
  const { id } = useParams();
  const purchaseId = Number(id);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [actionError, setActionError] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['purchases', 'detail', purchaseId],
    queryFn: () => getPurchase(purchaseId),
  });

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ['purchases'] });
    queryClient.invalidateQueries({ queryKey: ['medicines'] });
    queryClient.invalidateQueries({ queryKey: ['suppliers'] });
  };

  const remove = useMutation({
    mutationFn: () => deletePurchase(purchaseId),
    onSuccess: () => {
      refreshAll();
      navigate('/purchases', { replace: true });
    },
    onError: (err) => setActionError(err.message),
  });

  const cancel = useMutation({
    mutationFn: () => cancelPurchase(purchaseId),
    onSuccess: () => {
      setActionError(null);
      refreshAll();
    },
    onError: (err) => setActionError(err.message),
  });

  if (query.isLoading) return <p className="text-ink-muted">Loading…</p>;
  if (query.isError) return <p className="text-danger">{query.error.message}</p>;
  const p = query.data!;
  const tag = purchaseTag(p);
  const pending = Number(p.total) - Number(p.paid);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link to="/purchases" className="text-sm text-ink-muted hover:underline">
            ← Purchases
          </Link>
          <h1 className="mt-1 flex flex-wrap items-center gap-3 text-2xl font-bold">
            {p.status === 'draft' ? 'Draft purchase' : p.grnNo}
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${tag.cls}`}>
              {tag.label}
            </span>
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            <Link to={`/suppliers/${p.supplierId}`} className="hover:underline">
              {p.supplierName}
            </Link>{' '}
            · Invoice {p.supplierInvoiceNo} dated {formatDate(p.invoiceDate)} · Received{' '}
            {formatDate(p.receivedDate)}
          </p>
        </div>

        <div className="flex gap-2">
          {p.status === 'draft' && (
            <>
              <Link
                to={`/purchases/${p.id}/edit`}
                className="rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark"
              >
                Edit / Confirm
              </Link>
              <button
                type="button"
                disabled={remove.isPending}
                onClick={() => {
                  if (window.confirm('Delete this draft?')) remove.mutate();
                }}
                className="rounded-lg border border-danger/40 bg-white px-4 py-2.5 text-sm font-semibold text-danger disabled:opacity-50"
              >
                Delete draft
              </button>
            </>
          )}
          {p.status === 'confirmed' && (
            <button
              type="button"
              disabled={cancel.isPending}
              onClick={() => {
                if (
                  window.confirm(
                    'Cancel this purchase? Its stock will be removed. Any payment stays with the supplier as an advance.',
                  )
                )
                  cancel.mutate();
              }}
              className="rounded-lg border border-danger/40 bg-white px-4 py-2.5 text-sm font-semibold text-danger disabled:opacity-50"
            >
              {cancel.isPending ? 'Cancelling…' : 'Cancel purchase'}
            </button>
          )}
        </div>
      </div>

      {actionError && (
        <div className="rounded-lg border border-danger/30 bg-danger-bg px-4 py-3 text-sm text-danger">
          {actionError}
        </div>
      )}

      {p.status === 'draft' && (
        <div className="rounded-lg border border-line bg-[#fafbfa] px-4 py-3 text-sm text-ink-muted">
          This is a draft. No stock has been added yet. Open it and press “Confirm receipt” when
          the goods are checked.
        </div>
      )}
      {p.status === 'cancelled' && (
        <div className="rounded-lg border border-danger/30 bg-danger-bg px-4 py-3 text-sm text-danger">
          This purchase was cancelled. Its stock was removed. Enter a new purchase if needed.
        </div>
      )}

      <section className="overflow-hidden rounded-xl border border-line bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#fafbfa] text-left text-xs font-semibold text-ink-muted">
              <tr>
                <th className="px-3 py-2.5">Medicine</th>
                <th className="px-3 py-2.5">Batch</th>
                <th className="px-3 py-2.5">Expiry</th>
                <th className="px-3 py-2.5 text-right">Qty</th>
                <th className="px-3 py-2.5 text-right">Free</th>
                <th className="px-3 py-2.5 text-right">Rate</th>
                <th className="px-3 py-2.5 text-right">MRP</th>
                <th className="px-3 py-2.5 text-right">Disc %</th>
                <th className="px-3 py-2.5 text-right">GST %</th>
                <th className="px-3 py-2.5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {p.items.map((i) => (
                <tr key={i.id} className="border-t border-[#eef2f0] align-top">
                  <td className="px-3 py-2.5">
                    <div className="font-medium">{i.medicineName}</div>
                    <div className="text-xs text-ink-muted">
                      {formatQty(i.baseQty)} {i.baseUnit} {p.status === 'draft' ? 'to add' : 'added'}
                    </div>
                  </td>
                  <td className="px-3 py-2.5">{i.batchNo}</td>
                  <td className="px-3 py-2.5 text-ink-muted">{formatDate(i.expiryDate)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {formatQty(i.qty)} {i.unitName}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{formatQty(i.freeQty)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{formatMoney(i.rate)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {formatMoney(i.mrp)}
                    {i.mrpUnitName && (
                      <span className="text-xs text-ink-muted"> /{i.mrpUnitName}</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {formatQty(i.discountPct)}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{formatQty(i.gstRate)}</td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                    {formatMoney(i.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <div className="flex flex-col gap-4 rounded-xl border border-line bg-white p-5 text-sm">
          <h2 className="font-semibold">Payments</h2>
          {p.payments.length === 0 ? (
            <p className="text-ink-muted">No payment linked to this purchase.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {p.payments.map((pay) => (
                <li key={pay.id} className="flex justify-between gap-3">
                  <span>
                    {formatDate(pay.paidOn)} · {MODE_LABEL[pay.mode] ?? pay.mode}
                    {pay.reference && (
                      <span className="text-ink-muted"> · {pay.reference}</span>
                    )}
                  </span>
                  <span className="font-semibold tabular-nums">{formatMoney(pay.amount)}</span>
                </li>
              ))}
            </ul>
          )}
          {p.notes && (
            <div>
              <h2 className="font-semibold">Notes</h2>
              <p className="mt-1 whitespace-pre-wrap text-ink-muted">{p.notes}</p>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2.5 rounded-xl border border-line bg-white p-5 text-sm">
          <Row label="Gross" value={formatMoney(p.gross)} />
          <Row label="Discount" value={`− ${formatMoney(p.discount)}`} />
          <Row label="Taxable" value={formatMoney(p.taxable)} />
          {p.isInterstate ? (
            <Row label="IGST" value={formatMoney(p.igst)} />
          ) : (
            <>
              <Row label="CGST" value={formatMoney(p.cgst)} />
              <Row label="SGST" value={formatMoney(p.sgst)} />
            </>
          )}
          <Row label="Round off" value={formatMoney(p.roundOff)} />
          <div className="flex justify-between border-t border-line pt-3 text-base font-bold">
            <span>Total</span>
            <span className="tabular-nums">{formatMoney(p.total)}</span>
          </div>
          {p.status === 'confirmed' && (
            <>
              <Row label="Paid" value={formatMoney(p.paid)} />
              <Row label="Pending" value={formatMoney(Math.max(pending, 0))} />
              <Row label="Due date" value={formatDate(p.dueDate)} />
            </>
          )}
        </div>
      </section>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <span className="text-ink-muted">{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}