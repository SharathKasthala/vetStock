import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createSupplier,
  getSupplier,
  updateSupplier,
  type SupplierDetail,
  type SupplierInput,
} from '@/api/suppliers';
import { ApiRequestError } from '@/api/client';

type FormState = {
  name: string;
  phone: string;
  email: string;
  address: string;
  gstin: string;
  creditDays: string;
  openingBalance: string;
};

const emptyForm: FormState = {
  name: '',
  phone: '',
  email: '',
  address: '',
  gstin: '',
  creditDays: '30',
  openingBalance: '0',
};

function fromSupplier(s: SupplierDetail): FormState {
  return {
    name: s.name,
    phone: s.phone,
    email: s.email ?? '',
    address: s.address ?? '',
    gstin: s.gstin ?? '',
    creditDays: String(s.creditDays),
    openingBalance: String(Number(s.openingBalance)),
  };
}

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

export function SupplierFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const supplierId = Number(id);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [form, setForm] = useState<FormState>(emptyForm);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const existing = useQuery({
    queryKey: ['suppliers', 'detail', supplierId],
    queryFn: () => getSupplier(supplierId),
    enabled: isEdit,
  });

  useEffect(() => {
    if (existing.data) setForm(fromSupplier(existing.data));
  }, [existing.data]);

  const saveMutation = useMutation({
    mutationFn: (input: SupplierInput) =>
      isEdit ? updateSupplier(supplierId, input) : createSupplier(input),
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      navigate(`/suppliers/${saved.id}`);
    },
    onError: (err) => {
      if (err instanceof ApiRequestError && Array.isArray(err.details)) {
        const map: Record<string, string> = {};
        for (const d of err.details as { path: string; message: string }[]) {
          map[d.path] ??= d.message;
        }
        setFieldErrors(map);
        setFormError('Please fix the highlighted fields.');
      } else if (err instanceof ApiRequestError && err.code === 'PHONE_TAKEN') {
        setFieldErrors({ phone: err.message });
        setFormError(null);
      } else {
        setFieldErrors({});
        setFormError(err instanceof ApiRequestError ? err.message : 'Could not save');
      }
    },
  });

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setFieldErrors((errs) => {
      if (!(key in errs)) return errs;
      const next = { ...errs };
      delete next[key];
      return next;
    });
  };

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setFieldErrors({});

    saveMutation.mutate({
      name: form.name,
      phone: form.phone,
      email: form.email.trim() || null,
      address: form.address.trim() || null,
      gstin: form.gstin.trim() || null,
      // Sent as typed; the server checks it is a whole number 0–365. Empty = 30.
      creditDays: form.creditDays.trim() || '30',
      openingBalance: form.openingBalance.trim() || '0',
    });
  }

  const err = (path: string) => fieldErrors[path];

  if (isEdit && existing.isLoading) return <p className="text-sm text-ink-muted">Loading…</p>;
  if (isEdit && existing.isError)
    return <p className="text-sm text-danger">{existing.error.message}</p>;

  return (
    <form onSubmit={handleSubmit} noValidate className="flex max-w-4xl flex-col gap-5">
      <div>
        <div className="text-sm text-ink-muted">
          <Link to="/suppliers" className="text-brand">
            Suppliers
          </Link>{' '}
          / {isEdit ? 'Edit' : 'New'}
        </div>
        <h1 className="mt-1 text-2xl font-bold">{isEdit ? existing.data?.name : 'Add supplier'}</h1>
        {isEdit && existing.data?.code && (
          <p className="mt-1 text-sm text-ink-muted">{existing.data.code}</p>
        )}
      </div>

      {formError && (
        <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger">
          {formError}
        </p>
      )}

      <section className="rounded-xl border border-line bg-white p-5">
        <h2 className="text-base font-semibold">Supplier details</h2>
        <div className="mt-4 grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-4">
          <Field label="Name *" error={err('name')}>
            <input
              value={form.name}
              onChange={(e) => set('name', e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Phone *" error={err('phone')} hint="10-digit mobile, must be unique">
            <input
              type="tel"
              inputMode="tel"
              value={form.phone}
              onChange={(e) => set('phone', e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Email" error={err('email')}>
            <input
              type="email"
              value={form.email}
              onChange={(e) => set('email', e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="GSTIN" error={err('gstin')} hint="The state is taken from the GSTIN">
            <input
              value={form.gstin}
              onChange={(e) => set('gstin', e.target.value.toUpperCase())}
              maxLength={15}
              className={inputClass}
            />
          </Field>
        </div>
        <div className="mt-4">
          <Field label="Address" error={err('address')}>
            <textarea
              rows={2}
              value={form.address}
              onChange={(e) => set('address', e.target.value)}
              className={inputClass}
            />
          </Field>
        </div>
      </section>

      <section className="rounded-xl border border-line bg-white p-5">
        <h2 className="text-base font-semibold">Payment terms</h2>
        <div className="mt-4 grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-4">
          <Field
            label="Credit days"
            error={err('creditDays')}
            hint="Each purchase is due this many days after its invoice date"
          >
            <input
              inputMode="numeric"
              value={form.creditDays}
              onChange={(e) => set('creditDays', e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field
            label="Opening balance (₹)"
            error={err('openingBalance')}
            hint="Amount already owed to them before using this app"
          >
            <input
              inputMode="decimal"
              value={form.openingBalance}
              onChange={(e) => set('openingBalance', e.target.value)}
              className={inputClass}
            />
          </Field>
        </div>
      </section>

      <div className="flex justify-end gap-3">
        <Link
          to={isEdit ? `/suppliers/${supplierId}` : '/suppliers'}
          className="rounded-lg border border-[#cbd5d1] bg-white px-4 py-2.5 text-sm font-medium"
        >
          Cancel
        </Link>
        <button
          type="submit"
          disabled={saveMutation.isPending}
          className="rounded-lg bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
        >
          {saveMutation.isPending ? 'Saving…' : isEdit ? 'Save changes' : 'Add supplier'}
        </button>
      </div>
    </form>
  );
}