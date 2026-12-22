import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createPurchase,
  getMedicinePurchaseInfo,
  getPurchase,
  updatePurchase,
  type MedicinePurchaseInfo,
  type PaymentMode,
  type PurchaseDetail,
  type PurchaseInput,
} from '@/api/purchases';
import { listSuppliers } from '@/api/suppliers';
import { ApiRequestError } from '@/api/client';
import { MedicineSearch } from '@/components/shared/MedicineSearch';
import { formatDate, formatMoney, formatQty } from '@/lib/format';

/** One row of the GRN. `key` stays fixed for the row's life so errors stay on the right row. */
type Line = {
  key: number;
  medicine: MedicinePurchaseInfo;
  unitId: string;
  batchNo: string;
  mfgDate: string;
  expiryDate: string;
  qty: string;
  freeQty: string;
  rate: string;
  mrp: string;
  mrpUnitId: string;
  discountPct: string;
  gstRate: string;
  /** MRP from the last purchase, to warn when it changes. */
  lastMrp: string | null;
  lastMrpUnitId: number | null;
};

type Header = {
  supplierId: string;
  supplierInvoiceNo: string;
  invoiceDate: string;
  receivedDate: string;
  notes: string;
};

type Payment = { amount: string; mode: PaymentMode; reference: string };

const inputClass =
  'w-full rounded-lg border border-[#cbd5d1] bg-white px-2.5 py-2 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20';
const cellInput =
  'w-full rounded-md border border-[#cbd5d1] bg-white px-2 py-1.5 text-sm outline-none focus:border-brand';

/** Today's date in India as YYYY-MM-DD. */
function todayIST(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

function monthsBetween(from: string, to: string): number {
  const a = new Date(from);
  const b = new Date(to);
  return (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
}

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const num = (s: string) => (s.trim() === '' || isNaN(Number(s)) ? 0 : Number(s));

/** Rough line figures for the live preview. The server does the exact maths on save. */
function previewLine(l: Line) {
  const gross = round2(num(l.qty) * num(l.rate));
  const discount = round2((gross * num(l.discountPct)) / 100);
  const taxable = round2(gross - discount);
  const tax = round2((taxable * num(l.gstRate)) / 100);
  return { gross, discount, taxable, tax, amount: round2(taxable + tax) };
}

function Field(props: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className="block text-sm font-medium">
      {props.label}
      <div className="mt-1.5">{props.children}</div>
      {props.error && (
        <span className="mt-1 block text-xs font-normal text-danger">{props.error}</span>
      )}
    </label>
  );
}

function CellError({ msg }: { msg?: string }) {
  return msg ? <span className="mt-0.5 block text-[11px] text-danger">{msg}</span> : null;
}

export function PurchaseFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const purchaseId = Number(id);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const nextKey = useRef(1);

  const [header, setHeader] = useState<Header>({
    supplierId: '',
    supplierInvoiceNo: '',
    invoiceDate: todayIST(),
    receivedDate: todayIST(),
    notes: '',
  });
  const [lines, setLines] = useState<Line[]>([]);
  const [payNow, setPayNow] = useState(false);
  const [payment, setPayment] = useState<Payment>({ amount: '', mode: 'upi', reference: '' });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [addingMedicine, setAddingMedicine] = useState(false);
  const [loadedDraft, setLoadedDraft] = useState(false);

  const suppliers = useQuery({
    queryKey: ['suppliers', 'list', { status: 'active', pageSize: 100 }],
    queryFn: () => listSuppliers({ status: 'active', pageSize: 100 }),
  });

  const existing = useQuery({
    queryKey: ['purchases', 'detail', purchaseId],
    queryFn: () => getPurchase(purchaseId),
    enabled: isEdit,
  });

  // When editing a draft, load its header and rows once.
  useEffect(() => {
    const p = existing.data;
    if (!p || loadedDraft || p.status !== 'draft') return;
    setLoadedDraft(true);
    setHeader({
      supplierId: String(p.supplierId),
      supplierInvoiceNo: p.supplierInvoiceNo,
      invoiceDate: p.invoiceDate,
      receivedDate: p.receivedDate,
      notes: p.notes ?? '',
    });
    void loadDraftLines(p);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existing.data]);

  async function loadDraftLines(p: PurchaseDetail) {
    const ids = [...new Set(p.items.map((i) => i.medicineId))];
    const infos = await Promise.all(ids.map((mid) => getMedicinePurchaseInfo(mid)));
    const byId = new Map(infos.map((m) => [m.id, m]));
    setLines(
      p.items.map((i) => ({
        key: nextKey.current++,
        medicine: byId.get(i.medicineId)!,
        unitId: String(i.unitId),
        batchNo: i.batchNo,
        mfgDate: i.mfgDate ?? '',
        expiryDate: i.expiryDate,
        qty: String(Number(i.qty)),
        freeQty: String(Number(i.freeQty)),
        rate: String(Number(i.rate)),
        mrp: i.mrp ? String(Number(i.mrp)) : '',
        mrpUnitId: i.mrpUnitId ? String(i.mrpUnitId) : '',
        discountPct: String(Number(i.discountPct)),
        gstRate: String(Number(i.gstRate)),
        lastMrp: byId.get(i.medicineId)?.last?.mrp ?? null,
        lastMrpUnitId: byId.get(i.medicineId)?.last?.mrpUnitId ?? null,
      })),
    );
  }

  async function addMedicine(medicineId: number) {
    setAddingMedicine(true);
    try {
      const info = await getMedicinePurchaseInfo(medicineId);
      const buyUnits = info.units.filter((u) => u.canPurchase);
      const last = info.last;
      const unitId =
        last?.unitId && buyUnits.some((u) => u.id === last.unitId)
          ? last.unitId
          : (buyUnits[buyUnits.length - 1]?.id ?? info.units[0]?.id);
      const mrpUnitId = last?.mrpUnitId ?? info.units.find((u) => u.canSell)?.id ?? unitId;
      setLines((ls) => [
        ...ls,
        {
          key: nextKey.current++,
          medicine: info,
          unitId: unitId ? String(unitId) : '',
          batchNo: '',
          mfgDate: '',
          expiryDate: '',
          qty: '',
          freeQty: '0',
          rate: last?.rate ? String(Number(last.rate)) : '',
          mrp: last?.mrp ? String(Number(last.mrp)) : '',
          mrpUnitId: mrpUnitId ? String(mrpUnitId) : '',
          discountPct: last?.discountPct ? String(Number(last.discountPct)) : '0',
          gstRate: String(Number(info.gstRate)),
          lastMrp: last?.mrp ?? null,
          lastMrpUnitId: last?.mrpUnitId ?? null,
        },
      ]);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not load the medicine');
    } finally {
      setAddingMedicine(false);
    }
  }

  function updateLine(key: number, patch: Partial<Line>) {
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  }

  function removeLine(key: number) {
    setLines((ls) => ls.filter((l) => l.key !== key));
  }

  const totals = useMemo(() => {
    const t = { gross: 0, discount: 0, taxable: 0, tax: 0 };
    lines.forEach((l) => {
      const p = previewLine(l);
      t.gross += p.gross;
      t.discount += p.discount;
      t.taxable += p.taxable;
      t.tax += p.tax;
    });
    const exact = round2(t.taxable + t.tax);
    const total = Math.round(exact);
    return { ...t, roundOff: round2(total - exact), total };
  }, [lines]);

  const selectedSupplier = suppliers.data?.rows.find((s) => String(s.id) === header.supplierId);

  const save = useMutation({
    mutationFn: (input: PurchaseInput) =>
      isEdit ? updatePurchase(purchaseId, input) : createPurchase(input),
    onSuccess: (p) => {
      queryClient.invalidateQueries({ queryKey: ['purchases'] });
      queryClient.invalidateQueries({ queryKey: ['medicines'] });
      queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      navigate(`/purchases/${p.id}`, { replace: true });
    },
    onError: (err) => {
      if (err instanceof ApiRequestError && Array.isArray(err.details)) {
        const map: Record<string, string> = {};
        (err.details as { path: string; message: string }[]).forEach((d) => {
          // Server paths use the row index; turn them into the row's fixed key.
          const m = d.path.match(/^lines\.(\d+)\.(\w+)$/);
          if (m) {
            const line = lines[Number(m[1])];
            if (line) map[`line:${line.key}.${m[2]}`] = d.message;
          } else {
            map[d.path] = d.message;
          }
        });
        setFieldErrors(map);
        setFormError('Please fix the highlighted fields.');
      } else {
        setFieldErrors({});
        setFormError(err instanceof Error ? err.message : 'Could not save');
      }
    },
  });

  function submit(confirm: boolean) {
    setFormError(null);
    setFieldErrors({});
    if (lines.length === 0) {
      setFormError('Add at least one medicine');
      return;
    }
    if (confirm && !window.confirm('Confirm receipt? Stock will be added and this GRN locked.')) {
      return;
    }
    const input: PurchaseInput = {
      supplierId: Number(header.supplierId) || 0,
      supplierInvoiceNo: header.supplierInvoiceNo,
      invoiceDate: header.invoiceDate,
      receivedDate: header.receivedDate,
      notes: header.notes.trim() || null,
      confirm,
      payment:
        confirm && payNow && payment.amount.trim() !== '' && Number(payment.amount) > 0
          ? {
              amount: payment.amount.trim(),
              mode: payment.mode,
              reference: payment.reference.trim() || null,
            }
          : null,
      lines: lines.map((l) => ({
        medicineId: l.medicine.id,
        unitId: Number(l.unitId),
        batchNo: l.batchNo,
        mfgDate: l.mfgDate || null,
        expiryDate: l.expiryDate,
        qty: l.qty.trim(),
        freeQty: l.freeQty.trim() || '0',
        rate: l.rate.trim(),
        mrp: l.mrp.trim(),
        mrpUnitId: Number(l.mrpUnitId),
        discountPct: l.discountPct.trim() || '0',
        gstRate: l.gstRate.trim(),
      })),
    };
    save.mutate(input);
  }

  if (isEdit && existing.isLoading) return <p className="text-ink-muted">Loading…</p>;
  if (isEdit && existing.isError) return <p className="text-danger">{existing.error.message}</p>;
  if (isEdit && existing.data && existing.data.status !== 'draft') {
    return (
      <div className="rounded-xl border border-line bg-white p-6">
        <p>This purchase is {existing.data.status} and can't be edited.</p>
        <Link to={`/purchases/${purchaseId}`} className="mt-3 inline-block text-brand underline">
          View purchase
        </Link>
      </div>
    );
  }

  const fe = (k: string) => fieldErrors[k];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link to="/purchases" className="text-sm text-ink-muted hover:underline">
            ← Purchases
          </Link>
          <h1 className="mt-1 text-2xl font-bold">
            {isEdit ? 'Edit draft purchase' : 'Receive stock (GRN)'}
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Enter the supplier's bill. Rates are without GST. Stock is added only when you
            confirm.
          </p>
        </div>
      </div>

      {formError && (
        <div className="rounded-lg border border-danger/30 bg-danger-bg px-4 py-3 text-sm text-danger">
          {formError}
        </div>
      )}

      {/* Supplier bill details */}
      <section className="grid gap-4 rounded-xl border border-line bg-white p-5 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Supplier" error={fe('supplierId')}>
          <select
            className={inputClass}
            value={header.supplierId}
            onChange={(e) => setHeader({ ...header, supplierId: e.target.value })}
          >
            <option value="">Select supplier</option>
            {suppliers.data?.rows.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.code})
              </option>
            ))}
          </select>
        </Field>
        <Field label="Supplier invoice no." error={fe('supplierInvoiceNo')}>
          <input
            className={inputClass}
            value={header.supplierInvoiceNo}
            onChange={(e) => setHeader({ ...header, supplierInvoiceNo: e.target.value })}
          />
        </Field>
        <Field label="Invoice date" error={fe('invoiceDate')}>
          <input
            type="date"
            className={inputClass}
            value={header.invoiceDate}
            onChange={(e) => setHeader({ ...header, invoiceDate: e.target.value })}
          />
        </Field>
        <Field label="Received date" error={fe('receivedDate')}>
          <input
            type="date"
            className={inputClass}
            value={header.receivedDate}
            onChange={(e) => setHeader({ ...header, receivedDate: e.target.value })}
          />
        </Field>
        {selectedSupplier && (
          <p className="text-xs text-ink-muted sm:col-span-2 lg:col-span-4">
            Credit: {selectedSupplier.creditDays} days · Currently owed{' '}
            {formatMoney(selectedSupplier.owed)}
          </p>
        )}
      </section>

      {/* Items */}
      <section className="rounded-xl border border-line bg-white">
        <div className="border-b border-line p-4">
          <MedicineSearch onSelect={(m) => void addMedicine(m.id)} label="Add medicine" />
          {addingMedicine && <p className="mt-2 text-xs text-ink-muted">Adding…</p>}
          {fe('lines') && <p className="mt-2 text-xs text-danger">{fe('lines')}</p>}
        </div>

        {lines.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-ink-muted">
            Search above to add medicines from the supplier's bill.
          </p>
        ) : (
          <div className="flex flex-col divide-y divide-[#eef2f0]">
            {lines.map((l, idx) => {
              const unit = l.medicine.units.find((u) => String(u.id) === l.unitId);
              const p = previewLine(l);
              const baseAdded = (num(l.qty) + num(l.freeQty)) * Number(unit?.baseQty ?? 0);
              const e = (f: string) => fe(`line:${l.key}.${f}`);
              const shortExpiry =
                l.expiryDate &&
                header.receivedDate &&
                l.expiryDate > header.receivedDate &&
                monthsBetween(header.receivedDate, l.expiryDate) < 6;
              const mrpChanged =
                l.lastMrp !== null &&
                l.mrp.trim() !== '' &&
                String(l.lastMrpUnitId) === l.mrpUnitId &&
                Number(l.lastMrp) !== Number(l.mrp);
              const lastMrpUnit = l.medicine.units.find((u) => u.id === l.lastMrpUnitId);

              return (
                <div key={l.key} className="p-4">
                  <div className="mb-3 flex items-start justify-between gap-3">
                    <div>
                      <span className="text-xs text-ink-muted">{idx + 1}.</span>{' '}
                      <span className="font-semibold">{l.medicine.name}</span>
                      <span className="ml-2 text-xs text-ink-muted">{l.medicine.code}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeLine(l.key)}
                      className="text-xs font-semibold text-danger hover:underline"
                    >
                      Remove
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
                    <label className="text-xs font-medium text-ink-muted">
                      Batch no.
                      <input
                        className={cellInput}
                        value={l.batchNo}
                        onChange={(ev) =>
                          updateLine(l.key, { batchNo: ev.target.value.toUpperCase() })
                        }
                      />
                      <CellError msg={e('batchNo')} />
                    </label>
                    <label className="text-xs font-medium text-ink-muted">
                      Mfg date
                      <input
                        type="date"
                        className={cellInput}
                        value={l.mfgDate}
                        onChange={(ev) => updateLine(l.key, { mfgDate: ev.target.value })}
                      />
                      <CellError msg={e('mfgDate')} />
                    </label>
                    <label className="text-xs font-medium text-ink-muted">
                      Expiry date
                      <input
                        type="date"
                        className={cellInput}
                        value={l.expiryDate}
                        onChange={(ev) => updateLine(l.key, { expiryDate: ev.target.value })}
                      />
                      <CellError msg={e('expiryDate')} />
                    </label>
                    <label className="text-xs font-medium text-ink-muted">
                      Unit
                      <select
                        className={cellInput}
                        value={l.unitId}
                        onChange={(ev) => updateLine(l.key, { unitId: ev.target.value })}
                      >
                        {l.medicine.units
                          .filter((u) => u.canPurchase || String(u.id) === l.unitId)
                          .map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.unitName} ({formatQty(u.baseQty)} {l.medicine.baseUnit})
                            </option>
                          ))}
                      </select>
                      <CellError msg={e('unitId')} />
                    </label>
                    <label className="text-xs font-medium text-ink-muted">
                      Qty
                      <input
                        inputMode="decimal"
                        className={cellInput}
                        value={l.qty}
                        onChange={(ev) => updateLine(l.key, { qty: ev.target.value })}
                      />
                      <CellError msg={e('qty')} />
                    </label>
                    <label className="text-xs font-medium text-ink-muted">
                      Free qty
                      <input
                        inputMode="decimal"
                        className={cellInput}
                        value={l.freeQty}
                        onChange={(ev) => updateLine(l.key, { freeQty: ev.target.value })}
                      />
                      <CellError msg={e('freeQty')} />
                    </label>
                    <label className="text-xs font-medium text-ink-muted">
                      Rate / {unit?.unitName ?? 'unit'} (ex-GST)
                      <input
                        inputMode="decimal"
                        className={cellInput}
                        value={l.rate}
                        onChange={(ev) => updateLine(l.key, { rate: ev.target.value })}
                      />
                      <CellError msg={e('rate')} />
                    </label>
                    <label className="text-xs font-medium text-ink-muted">
                      Disc %
                      <input
                        inputMode="decimal"
                        className={cellInput}
                        value={l.discountPct}
                        onChange={(ev) => updateLine(l.key, { discountPct: ev.target.value })}
                      />
                      <CellError msg={e('discountPct')} />
                    </label>
                    <label className="text-xs font-medium text-ink-muted">
                      MRP
                      <input
                        inputMode="decimal"
                        className={cellInput}
                        value={l.mrp}
                        onChange={(ev) => updateLine(l.key, { mrp: ev.target.value })}
                      />
                      <CellError msg={e('mrp')} />
                    </label>
                    <label className="text-xs font-medium text-ink-muted">
                      MRP per
                      <select
                        className={cellInput}
                        value={l.mrpUnitId}
                        onChange={(ev) => updateLine(l.key, { mrpUnitId: ev.target.value })}
                      >
                        {l.medicine.units.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.unitName}
                          </option>
                        ))}
                      </select>
                      <CellError msg={e('mrpUnitId')} />
                    </label>
                    <label className="text-xs font-medium text-ink-muted">
                      GST %
                      <select
                        className={cellInput}
                        value={l.gstRate}
                        onChange={(ev) => updateLine(l.key, { gstRate: ev.target.value })}
                      >
                        {['0', '5', '12', '18', '28'].includes(l.gstRate) ? null : (
                          <option value={l.gstRate}>{l.gstRate}</option>
                        )}
                        {['0', '5', '12', '18', '28'].map((g) => (
                          <option key={g} value={g}>
                            {g}%
                          </option>
                        ))}
                      </select>
                      <CellError msg={e('gstRate')} />
                    </label>
                    <div className="text-xs font-medium text-ink-muted sm:col-span-2 lg:col-span-2">
                      Amount
                      <div className="mt-1 py-1.5 text-sm font-semibold text-ink tabular-nums">
                        {formatMoney(p.amount)}
                        <span className="ml-2 text-xs font-normal text-ink-muted">
                          (taxable {formatMoney(p.taxable)} + GST {formatMoney(p.tax)})
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-2.5 flex flex-wrap gap-2 text-xs">
                    {baseAdded > 0 && (
                      <span className="rounded-full bg-brand-tint px-2.5 py-0.5 text-brand-dark">
                        Adds {formatQty(baseAdded)} {l.medicine.baseUnit} to stock
                      </span>
                    )}
                    {shortExpiry && (
                      <span className="rounded-full bg-warn-bg px-2.5 py-0.5 text-warn">
                        Short expiry: less than 6 months left
                      </span>
                    )}
                    {mrpChanged && (
                      <span className="rounded-full bg-warn-bg px-2.5 py-0.5 text-warn">
                        MRP changed: last was {formatMoney(l.lastMrp)} per{' '}
                        {lastMrpUnit?.unitName ?? 'unit'}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Totals, payment and actions */}
      <section className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <div className="flex flex-col gap-4 rounded-xl border border-line bg-white p-5">
          <Field label="Notes (optional)" error={fe('notes')}>
            <textarea
              rows={2}
              className={inputClass}
              value={header.notes}
              onChange={(e) => setHeader({ ...header, notes: e.target.value })}
            />
          </Field>

          <label className="flex items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              checked={payNow}
              onChange={(e) => setPayNow(e.target.checked)}
            />
            Paid something to the supplier at receipt
          </label>

          {payNow && (
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Amount paid" error={fe('payment.amount')}>
                <input
                  inputMode="decimal"
                  className={inputClass}
                  value={payment.amount}
                  onChange={(e) => setPayment({ ...payment, amount: e.target.value })}
                />
              </Field>
              <Field label="Mode" error={fe('payment.mode')}>
                <select
                  className={inputClass}
                  value={payment.mode}
                  onChange={(e) => setPayment({ ...payment, mode: e.target.value as PaymentMode })}
                >
                  <option value="cash">Cash</option>
                  <option value="upi">UPI</option>
                  <option value="card">Card</option>
                  <option value="bank_transfer">Bank transfer</option>
                </select>
              </Field>
              <Field label="Reference (optional)" error={fe('payment.reference')}>
                <input
                  className={inputClass}
                  value={payment.reference}
                  onChange={(e) => setPayment({ ...payment, reference: e.target.value })}
                />
              </Field>
              <p className="text-xs text-ink-muted sm:col-span-3">
                The payment is recorded only when you confirm receipt, not on a draft.
              </p>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-3 rounded-xl border border-line bg-white p-5 text-sm">
          <div className="flex justify-between">
            <span className="text-ink-muted">Gross</span>
            <span className="tabular-nums">{formatMoney(totals.gross)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-ink-muted">Discount</span>
            <span className="tabular-nums">− {formatMoney(totals.discount)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-ink-muted">Taxable</span>
            <span className="tabular-nums">{formatMoney(totals.taxable)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-ink-muted">GST</span>
            <span className="tabular-nums">{formatMoney(totals.tax)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-ink-muted">Round off</span>
            <span className="tabular-nums">{formatMoney(totals.roundOff)}</span>
          </div>
          <div className="flex justify-between border-t border-line pt-3 text-base font-bold">
            <span>Total</span>
            <span className="tabular-nums">{formatMoney(totals.total)}</span>
          </div>
          {selectedSupplier && header.invoiceDate && (
            <p className="text-xs text-ink-muted">
              Due by{' '}
              {formatDate(
                new Date(
                  new Date(header.invoiceDate).getTime() +
                    selectedSupplier.creditDays * 86_400_000,
                ),
              )}
            </p>
          )}
          <p className="text-xs text-ink-muted">
            Preview only. Exact GST split (CGST/SGST or IGST) is worked out when you save.
          </p>

          <div className="mt-2 flex flex-col gap-2">
            <button
              type="button"
              disabled={save.isPending}
              onClick={() => submit(true)}
              className="rounded-lg bg-brand px-4 py-2.5 font-semibold text-white hover:bg-brand-dark disabled:opacity-50"
            >
              {save.isPending ? 'Saving…' : 'Confirm receipt'}
            </button>
            <button
              type="button"
              disabled={save.isPending}
              onClick={() => submit(false)}
              className="rounded-lg border border-[#cbd5d1] bg-white px-4 py-2.5 font-semibold disabled:opacity-50"
            >
              Save draft
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}