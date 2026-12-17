import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createMedicine,
  getMedicine,
  updateMedicine,
  type MedicineDetail,
  type MedicineInput,
} from '@/api/medicines';
import { createMaster, listMasters, type MasterKind } from '@/api/masters';
import { ApiRequestError } from '@/api/client';
import { formatQty } from '@/lib/format';

// ---------- Form state (everything is a string while typing) ----------

type UnitRow = {
  /** Local key for React lists. */
  key: string;
  /** Database id for units that already exist. */
  id?: number;
  unitName: string;
  baseQty: string;
  canSell: boolean;
  canPurchase: boolean;
  retailPrice: string;
  wholesalePrice: string;
};

type FormState = {
  code: string;
  name: string;
  categoryId: string;
  manufacturerId: string;
  description: string;
  hsn: string;
  gstRate: string;
  baseUnit: string;
  canSplit: boolean;
  minStockQty: string;
  minStockUnit: string;
  units: UnitRow[];
};

let keySeq = 0;
const newKey = () => `u${++keySeq}`;

const emptyUnit = (unitName = '', baseQty = '1'): UnitRow => ({
  key: newKey(),
  unitName,
  baseQty,
  canSell: true,
  canPurchase: true,
  retailPrice: '',
  wholesalePrice: '',
});

const emptyForm: FormState = {
  code: '',
  name: '',
  categoryId: '',
  manufacturerId: '',
  description: '',
  hsn: '',
  gstRate: '',
  baseUnit: '',
  canSplit: true,
  minStockQty: '',
  minStockUnit: '',
  units: [emptyUnit()],
};

/** Removes trailing zeros from DB decimals for editing: "10.000" -> "10". */
const trimDecimal = (v: string | null) => (v === null ? '' : String(Number(v)));

function fromMedicine(m: MedicineDetail): FormState {
  return {
    code: m.code,
    name: m.name,
    categoryId: m.categoryId ? String(m.categoryId) : '',
    manufacturerId: m.manufacturerId ? String(m.manufacturerId) : '',
    description: m.description ?? '',
    hsn: m.hsn ?? '',
    gstRate: trimDecimal(m.gstRate),
    baseUnit: m.baseUnit,
    canSplit: m.canSplit,
    // Minimum stock is stored in base units, so show it that way.
    minStockQty: Number(m.minStock) > 0 ? trimDecimal(m.minStock) : '',
    minStockUnit: m.baseUnit,
    units: m.units.map((u) => ({
      key: newKey(),
      id: u.id,
      unitName: u.unitName,
      baseQty: trimDecimal(u.baseQty),
      canSell: u.canSell,
      canPurchase: u.canPurchase,
      retailPrice: u.retailPrice ? Number(u.retailPrice).toFixed(2) : '',
      wholesalePrice: u.wholesalePrice ? Number(u.wholesalePrice).toFixed(2) : '',
    })),
  };
}

function toInput(f: FormState): MedicineInput {
  const baseUnit = f.baseUnit.trim().toLowerCase();
  return {
    code: f.code,
    name: f.name,
    categoryId: f.categoryId ? Number(f.categoryId) : null,
    manufacturerId: f.manufacturerId ? Number(f.manufacturerId) : null,
    description: f.description.trim() || null,
    hsn: f.hsn.trim() || null,
    gstRate: f.gstRate.trim() || '0',
    baseUnit,
    canSplit: f.canSplit,
    minStock: f.minStockQty.trim()
      ? { qty: f.minStockQty.trim(), unitName: f.minStockUnit || baseUnit }
      : null,
    units: f.units.map((u) => ({
      ...(u.id ? { id: u.id } : {}),
      unitName: u.unitName,
      baseQty: u.baseQty,
      canSell: u.canSell,
      canPurchase: u.canPurchase,
      retailPrice: u.retailPrice.trim() || null,
      wholesalePrice: u.wholesalePrice.trim() || null,
    })),
  };
}

// ---------- Small building blocks ----------

const inputClass =
  'mt-1.5 w-full rounded-lg border border-[#cbd5d1] bg-white px-3 py-2 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20';

function Field(props: { label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block text-sm font-medium">
      {props.label}
      {props.children}
      {props.hint && !props.error && (
        <span className="mt-1 block text-xs font-normal text-ink-muted">{props.hint}</span>
      )}
      {props.error && (
        <span className="mt-1 block text-xs font-normal text-danger">{props.error}</span>
      )}
    </label>
  );
}

/** Dropdown with an inline "+ New" option to add a category or manufacturer on the spot. */
function MasterSelect(props: {
  kind: MasterKind;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
}) {
  const queryClient = useQueryClient();
  const { data = [] } = useQuery({
    queryKey: ['masters', props.kind],
    queryFn: () => listMasters(props.kind),
  });

  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [addError, setAddError] = useState<string | null>(null);

  const addMutation = useMutation({
    mutationFn: (name: string) => createMaster(props.kind, name),
    onSuccess: (item) => {
      queryClient.invalidateQueries({ queryKey: ['masters', props.kind] });
      props.onChange(String(item.id));
      setAdding(false);
      setNewName('');
      setAddError(null);
    },
    onError: (err) => setAddError(err instanceof ApiRequestError ? err.message : 'Could not add'),
  });

  return (
    <Field label={props.label} error={props.error ?? addError ?? undefined}>
      {adding ? (
        <div className="mt-1.5 flex gap-2">
          <input
            autoFocus
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                if (newName.trim()) addMutation.mutate(newName.trim());
              }
            }}
            placeholder={`New ${props.label.toLowerCase()} name`}
            className="min-w-0 flex-1 rounded-lg border border-[#cbd5d1] px-3 py-2 text-sm outline-none focus:border-brand"
          />
          <button
            type="button"
            disabled={!newName.trim() || addMutation.isPending}
            onClick={() => addMutation.mutate(newName.trim())}
            className="rounded-lg bg-brand px-3 text-sm font-semibold text-white disabled:opacity-50"
          >
            Add
          </button>
          <button
            type="button"
            onClick={() => {
              setAdding(false);
              setAddError(null);
            }}
            className="rounded-lg border border-line px-3 text-sm"
          >
            Cancel
          </button>
        </div>
      ) : (
        <select
          value={props.value}
          onChange={(e) => {
            if (e.target.value === '__new__') setAdding(true);
            else props.onChange(e.target.value);
          }}
          className={inputClass}
        >
          <option value="">— None —</option>
          {data.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
          <option value="__new__">+ Add new…</option>
        </select>
      )}
    </Field>
  );
}

// ---------- The page ----------

export function MedicineFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const medicineId = Number(id);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [form, setForm] = useState<FormState>(emptyForm);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  /** Row keys in the order they were sent, to match server errors (by position) to rows. */
  const submittedKeys = useRef<string[]>([]);

  const existing = useQuery({
    queryKey: ['medicines', 'detail', medicineId],
    queryFn: () => getMedicine(medicineId),
    enabled: isEdit,
  });

  // Fill the form once the medicine has loaded (edit mode).
  useEffect(() => {
    if (existing.data) setForm(fromMedicine(existing.data));
  }, [existing.data]);

  const saveMutation = useMutation({
    mutationFn: (input: MedicineInput) =>
      isEdit ? updateMedicine(medicineId, input) : createMedicine(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['medicines'] });
      navigate('/medicines');
    },
    onError: (err) => {
      if (err instanceof ApiRequestError && Array.isArray(err.details)) {
        // Validation errors: show each message next to its field.
        const map: Record<string, string> = {};
        for (const d of err.details as { path: string; message: string }[]) {
          // "units.2.baseQty" -> "unit:<row key>.baseQty", so the error stays with its row
          // even if rows above it are removed later.
          const m = /^units\.(\d+)\.(.+)$/.exec(d.path);
          const rowKey = m ? submittedKeys.current[Number(m[1])] : undefined;
          const path = m && rowKey ? `unit:${rowKey}.${m[2]}` : d.path;
          map[path] ??= d.message;
        }
        setFieldErrors(map);
        setFormError('Please fix the highlighted fields.');
      } else {
        setFieldErrors({});
        setFormError(err instanceof ApiRequestError ? err.message : 'Could not save');
      }
    },
  });

  /** Removes the error shown under a field once the user starts fixing it. */
  const clearError = (...paths: string[]) =>
    setFieldErrors((errs) => {
      if (!paths.some((p) => p in errs)) return errs;
      const next = { ...errs };
      paths.forEach((p) => delete next[p]);
      return next;
    });

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    const path =
      key === 'minStockQty' ? 'minStock.qty' : key === 'minStockUnit' ? 'minStock.unitName' : key;
    clearError(path, 'units');
  };

  const setUnit = (key: string, patch: Partial<UnitRow>) => {
    setForm((f) => ({
      ...f,
      units: f.units.map((u) => (u.key === key ? { ...u, ...patch } : u)),
    }));
    clearError('units', ...Object.keys(patch).map((field) => `unit:${key}.${field}`));
  };

  const removeUnit = (key: string) => {
    setForm((f) => ({ ...f, units: f.units.filter((u) => u.key !== key) }));
    // Drop any errors that belonged to the removed row.
    setFieldErrors((errs) =>
      Object.fromEntries(Object.entries(errs).filter(([p]) => !p.startsWith(`unit:${key}.`))),
    );
  };

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setFieldErrors({});
    submittedKeys.current = form.units.map((u) => u.key);
    saveMutation.mutate(toInput(form));
  }

  const err = (path: string) => fieldErrors[path];
  const baseUnitLabel = form.baseUnit.trim().toLowerCase() || 'base unit';

  // Units the minimum stock can be entered in: the base unit plus every named pack unit.
  const minStockUnits = Array.from(
    new Set(
      [
        form.baseUnit.trim().toLowerCase(),
        ...form.units.map((u) => u.unitName.trim().toLowerCase()),
      ].filter(Boolean),
    ),
  );

  // Live preview: what the minimum stock means in base units.
  const minUnit = form.units.find(
    (u) => u.unitName.trim().toLowerCase() === (form.minStockUnit || form.baseUnit).toLowerCase(),
  );
  const minPreview =
    form.minStockQty && minUnit && form.minStockUnit !== form.baseUnit
      ? `= ${formatQty(Number(form.minStockQty) * Number(minUnit.baseQty))} ${baseUnitLabel}`
      : '';

  if (isEdit && existing.isLoading) {
    return <p className="text-sm text-ink-muted">Loading…</p>;
  }
  if (isEdit && existing.isError) {
    return <p className="text-sm text-danger">{existing.error.message}</p>;
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex max-w-5xl flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-sm text-ink-muted">
            <Link to="/medicines" className="text-brand">
              Medicines
            </Link>{' '}
            / {isEdit ? 'Edit' : 'New'}
          </div>
          <h1 className="mt-1 text-2xl font-bold">
            {isEdit ? existing.data?.name : 'Add medicine'}
          </h1>
        </div>
      </div>

      {formError && (
        <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger">
          {formError}
        </p>
      )}

      {/* Basic details */}
      <section className="rounded-xl border border-line bg-white p-5">
        <h2 className="text-base font-semibold">Details</h2>
        <div className="mt-4 grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-4">
          <Field label="Code *" error={err('code')} hint="Short unique code, e.g. ABZ">
            <input
              value={form.code}
              onChange={(e) => set('code', e.target.value.toUpperCase())}
              className={inputClass}
            />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Name *" error={err('name')}>
              <input
                value={form.name}
                onChange={(e) => set('name', e.target.value)}
                className={inputClass}
              />
            </Field>
          </div>
          <MasterSelect
            kind="categories"
            label="Category"
            value={form.categoryId}
            onChange={(v) => set('categoryId', v)}
            error={err('categoryId')}
          />
          <MasterSelect
            kind="manufacturers"
            label="Manufacturer"
            value={form.manufacturerId}
            onChange={(v) => set('manufacturerId', v)}
            error={err('manufacturerId')}
          />
          <Field label="HSN code" error={err('hsn')} hint="4, 6 or 8 digits">
            <input
              inputMode="numeric"
              value={form.hsn}
              onChange={(e) => set('hsn', e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="GST %" error={err('gstRate')} hint="Confirm with the accountant">
            <input
              inputMode="decimal"
              list="gst-rates"
              value={form.gstRate}
              onChange={(e) => set('gstRate', e.target.value)}
              className={inputClass}
            />
            <datalist id="gst-rates">
              {['0', '5', '12', '18', '28', '40'].map((r) => (
                <option key={r} value={r} />
              ))}
            </datalist>
          </Field>
        </div>
        <div className="mt-4">
          <Field label="Description" error={err('description')}>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => set('description', e.target.value)}
              className={inputClass}
            />
          </Field>
        </div>
      </section>

      {/* Packaging and prices */}
      <section className="rounded-xl border border-line bg-white p-5">
        <h2 className="text-base font-semibold">Packaging &amp; prices</h2>
        <p className="mt-1 text-sm text-ink-muted">
          Stock is counted in the base unit. Add every unit you buy or sell in, with how many base
          units it holds and its price.
        </p>

        <div className="mt-4 flex flex-wrap items-end gap-4">
          <div className="w-56">
            <Field
              label="Base unit *"
              error={err('baseUnit')}
              hint="Smallest unit: tablet, bolus, vial, ml, g…"
            >
              <input
                list="base-units"
                value={form.baseUnit}
                onChange={(e) => set('baseUnit', e.target.value)}
                className={inputClass}
              />
              <datalist id="base-units">
                {[
                  'tablet',
                  'bolus',
                  'capsule',
                  'vial',
                  'ampoule',
                  'bottle',
                  'ml',
                  'g',
                  'kg',
                  'sachet',
                ].map((u) => (
                  <option key={u} value={u} />
                ))}
              </datalist>
            </Field>
          </div>
          <label className="mb-2 flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.canSplit}
              onChange={(e) => set('canSplit', e.target.checked)}
              className="size-4 accent-brand"
            />
            Can be sold in smaller units
          </label>
        </div>

        {err('units') && <p className="mt-3 text-xs text-danger">{err('units')}</p>}

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="text-left text-xs font-semibold text-ink-muted">
              <tr>
                <th className="pb-2 pr-2">Unit name</th>
                <th className="pb-2 pr-2">Holds ({baseUnitLabel})</th>
                <th className="pb-2 pr-2">Retail price (₹)</th>
                <th className="pb-2 pr-2">Wholesale price (₹)</th>
                <th className="pb-2 pr-2 text-center">Sell</th>
                <th className="pb-2 pr-2 text-center">Buy</th>
                <th className="pb-2" />
              </tr>
            </thead>
            <tbody>
              {form.units.map((u, i) => (
                <tr key={u.key} className="align-top">
                  <td className="pb-3 pr-2">
                    <input
                      aria-label={`Unit ${i + 1} name`}
                      placeholder="strip, box…"
                      value={u.unitName}
                      onChange={(e) => setUnit(u.key, { unitName: e.target.value })}
                      className={inputClass + ' mt-0'}
                    />
                    {err(`unit:${u.key}.unitName`) && (
                      <span className="mt-1 block text-xs text-danger">
                        {err(`unit:${u.key}.unitName`)}
                      </span>
                    )}
                  </td>
                  <td className="pb-3 pr-2">
                    <input
                      aria-label={`Unit ${i + 1} holds`}
                      inputMode="decimal"
                      value={u.baseQty}
                      onChange={(e) => setUnit(u.key, { baseQty: e.target.value })}
                      className={inputClass + ' mt-0'}
                    />
                    {err(`unit:${u.key}.baseQty`) && (
                      <span className="mt-1 block text-xs text-danger">
                        {err(`unit:${u.key}.baseQty`)}
                      </span>
                    )}
                  </td>
                  <td className="pb-3 pr-2">
                    <input
                      aria-label={`Unit ${i + 1} retail price`}
                      inputMode="decimal"
                      value={u.retailPrice}
                      onChange={(e) => setUnit(u.key, { retailPrice: e.target.value })}
                      className={inputClass + ' mt-0'}
                    />
                    {err(`unit:${u.key}.retailPrice`) && (
                      <span className="mt-1 block text-xs text-danger">
                        {err(`unit:${u.key}.retailPrice`)}
                      </span>
                    )}
                  </td>
                  <td className="pb-3 pr-2">
                    <input
                      aria-label={`Unit ${i + 1} wholesale price`}
                      inputMode="decimal"
                      value={u.wholesalePrice}
                      onChange={(e) => setUnit(u.key, { wholesalePrice: e.target.value })}
                      className={inputClass + ' mt-0'}
                    />
                    {err(`unit:${u.key}.wholesalePrice`) && (
                      <span className="mt-1 block text-xs text-danger">
                        {err(`unit:${u.key}.wholesalePrice`)}
                      </span>
                    )}
                  </td>
                  <td className="pb-3 pr-2 pt-2.5 text-center">
                    <input
                      type="checkbox"
                      aria-label={`Unit ${i + 1} can sell`}
                      checked={u.canSell}
                      onChange={(e) => setUnit(u.key, { canSell: e.target.checked })}
                      className="size-4 accent-brand"
                    />
                  </td>
                  <td className="pb-3 pr-2 pt-2.5 text-center">
                    <input
                      type="checkbox"
                      aria-label={`Unit ${i + 1} can purchase`}
                      checked={u.canPurchase}
                      onChange={(e) => setUnit(u.key, { canPurchase: e.target.checked })}
                      className="size-4 accent-brand"
                    />
                  </td>
                  <td className="pb-3 pt-1.5 text-right">
                    <button
                      type="button"
                      disabled={form.units.length === 1}
                      onClick={() => removeUnit(u.key)}
                      className="rounded-md px-2 py-1 text-xs font-semibold text-ink-muted hover:text-danger disabled:opacity-30"
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <button
          type="button"
          onClick={() => set('units', [...form.units, emptyUnit('', '')])}
          className="mt-1 rounded-lg border border-dashed border-[#9fb0aa] px-3 py-2 text-sm font-semibold text-brand-dark"
        >
          + Add unit
        </button>
      </section>

      {/* Minimum stock */}
      <section className="rounded-xl border border-line bg-white p-5">
        <h2 className="text-base font-semibold">Minimum stock</h2>
        <p className="mt-1 text-sm text-ink-muted">
          The medicine shows as “Low” when stock falls below this. Optional.
        </p>
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <div className="w-40">
            <Field label="Quantity" error={err('minStock.qty')}>
              <input
                inputMode="decimal"
                value={form.minStockQty}
                onChange={(e) => set('minStockQty', e.target.value)}
                className={inputClass}
              />
            </Field>
          </div>
          <div className="w-48">
            <Field label="Unit" error={err('minStock.unitName')}>
              <select
                value={form.minStockUnit || form.baseUnit.trim().toLowerCase()}
                onChange={(e) => set('minStockUnit', e.target.value)}
                className={inputClass}
              >
                {minStockUnits.length === 0 && <option value="">Set units first</option>}
                {minStockUnits.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          {minPreview && <span className="mb-2.5 text-sm text-ink-muted">{minPreview}</span>}
        </div>
      </section>

      <div className="flex justify-end gap-3">
        <Link
          to="/medicines"
          className="rounded-lg border border-[#cbd5d1] bg-white px-4 py-2.5 text-sm font-medium"
        >
          Cancel
        </Link>
        <button
          type="submit"
          disabled={saveMutation.isPending}
          className="rounded-lg bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
        >
          {saveMutation.isPending ? 'Saving…' : isEdit ? 'Save changes' : 'Add medicine'}
        </button>
      </div>
    </form>
  );
}