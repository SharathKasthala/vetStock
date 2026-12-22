import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createCustomer,
  getCustomer,
  updateCustomer,
  type CustomerDetail,
  type CustomerInput,
  type CustomerType,
} from '@/api/customers';
import { ApiRequestError } from '@/api/client';
import { useAuth } from '@/features/auth/AuthProvider';
import { formatMoney } from '@/lib/format';

type FormState = {
  name: string;
  type: CustomerType;
  phone: string;
  altContact: string;
  address: string;
  gstin: string;
  drugLicenceNo: string;
  creditLimit: string;
  openingBalance: string;
};

const emptyForm: FormState = {
  name: '',
  type: 'retail',
  phone: '',
  altContact: '',
  address: '',
  gstin: '',
  drugLicenceNo: '',
  creditLimit: '100000',
  openingBalance: '0',
};

/** "100000.00" -> "100000" for editing. */
const trimMoney = (v: string | null) => (v === null ? '' : String(Number(v)));

function fromCustomer(c: CustomerDetail): FormState {
  return {
    name: c.name,
    type: c.type,
    phone: c.phone,
    altContact: c.altContact ?? '',
    address: c.address ?? '',
    gstin: c.gstin ?? '',
    drugLicenceNo: c.drugLicenceNo ?? '',
    creditLimit: trimMoney(c.creditLimit),
    openingBalance: trimMoney(c.openingBalance),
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

export function CustomerFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const customerId = Number(id);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const isOwner = user?.role === 'owner';

  const [form, setForm] = useState<FormState>(emptyForm);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const existing = useQuery({
    queryKey: ['customers', 'detail', customerId],
    queryFn: () => getCustomer(customerId),
    enabled: isEdit,
  });

  useEffect(() => {
    if (existing.data) setForm(fromCustomer(existing.data));
  }, [existing.data]);

  const saveMutation = useMutation({
    mutationFn: (input: CustomerInput) =>
      isEdit ? updateCustomer(customerId, input) : createCustomer(input),
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      navigate(`/customers/${saved.id}`);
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

    const input: CustomerInput = {
      name: form.name,
      type: form.type,
      phone: form.phone,
      altContact: form.altContact.trim() || null,
      address: form.address.trim() || null,
      gstin: form.gstin.trim() || null,
      drugLicenceNo: form.drugLicenceNo.trim() || null,
      // Only the owner sends these; billing staff edits keep the current values.
      ...(isOwner
        ? {
            creditLimit: form.creditLimit.trim() || null,
            openingBalance: form.openingBalance.trim() || '0',
          }
        : {}),
    };
    saveMutation.mutate(input);
  }

  const err = (path: string) => fieldErrors[path];

  if (isEdit && existing.isLoading) return <p className="text-sm text-ink-muted">Loading…</p>;
  if (isEdit && existing.isError)
    return <p className="text-sm text-danger">{existing.error.message}</p>;

  return (
    <form onSubmit={handleSubmit} noValidate className="flex max-w-4xl flex-col gap-5">
      <div>
        <div className="text-sm text-ink-muted">
          <Link to="/customers" className="text-brand">
            Customers
          </Link>{' '}
          / {isEdit ? 'Edit' : 'New'}
        </div>
        <h1 className="mt-1 text-2xl font-bold">{isEdit ? existing.data?.name : 'Add customer'}</h1>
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
        <h2 className="text-base font-semibold">Customer details</h2>
        <div className="mt-4 grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-4">
          <Field label="Name *" error={err('name')}>
            <input
              value={form.name}
              onChange={(e) => set('name', e.target.value)}
              className={inputClass}
            />
          </Field>

          <fieldset className="text-sm font-medium">
            <legend>Type *</legend>
            <div className="mt-1.5 flex gap-2">
              {(['retail', 'wholesale'] as const).map((t) => (
                <label
                  key={t}
                  className={`flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg border px-3 py-2 ${
                    form.type === t
                      ? 'border-brand bg-brand-tint text-brand-dark'
                      : 'border-[#cbd5d1]'
                  }`}
                >
                  <input
                    type="radio"
                    name="type"
                    value={t}
                    checked={form.type === t}
                    onChange={() => set('type', t)}
                    className="accent-brand"
                  />
                  {t === 'retail' ? 'Retail' : 'Wholesale'}
                </label>
              ))}
            </div>
            {err('type') && <span className="mt-1 block text-xs text-danger">{err('type')}</span>}
          </fieldset>

          <Field label="Phone *" error={err('phone')} hint="10-digit mobile, must be unique">
            <input
              type="tel"
              inputMode="tel"
              value={form.phone}
              onChange={(e) => set('phone', e.target.value)}
              className={inputClass}
            />
          </Field>

          <Field label="Alternate contact" error={err('altContact')} hint="Another phone or email">
            <input
              value={form.altContact}
              onChange={(e) => set('altContact', e.target.value)}
              className={inputClass}
            />
          </Field>
        </div>

        <div className="mt-4">
          <Field label="Address / village" error={err('address')}>
            <textarea
              rows={2}
              value={form.address}
              onChange={(e) => set('address', e.target.value)}
              className={inputClass}
            />
          </Field>
        </div>

        <div className="mt-4 grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-4">
          <Field label="GSTIN" error={err('gstin')} hint="For GST bills (mostly wholesale)">
            <input
              value={form.gstin}
              onChange={(e) => set('gstin', e.target.value.toUpperCase())}
              maxLength={15}
              className={inputClass}
            />
          </Field>
          <Field label="Drug licence no." error={err('drugLicenceNo')}>
            <input
              value={form.drugLicenceNo}
              onChange={(e) => set('drugLicenceNo', e.target.value)}
              className={inputClass}
            />
          </Field>
        </div>
      </section>

      <section className="rounded-xl border border-line bg-white p-5">
        <h2 className="text-base font-semibold">Credit</h2>
        {isOwner ? (
          <div className="mt-4 grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-4">
            <Field
              label="Credit limit (₹)"
              error={err('creditLimit')}
              hint="Leave empty for no limit"
            >
              <input
                inputMode="decimal"
                value={form.creditLimit}
                onChange={(e) => set('creditLimit', e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field
              label="Opening balance (₹)"
              error={err('openingBalance')}
              hint="Amount already owed before using this app"
            >
              <input
                inputMode="decimal"
                value={form.openingBalance}
                onChange={(e) => set('openingBalance', e.target.value)}
                className={inputClass}
              />
            </Field>
          </div>
        ) : (
          <p className="mt-2 text-sm text-ink-muted">
            Credit limit:{' '}
            <b className="text-ink">
              {isEdit
                ? existing.data?.creditLimit
                  ? formatMoney(existing.data.creditLimit)
                  : 'No limit'
                : formatMoney('100000')}
            </b>
            . Only the owner can change the credit limit or opening balance.
          </p>
        )}
      </section>

      <div className="flex justify-end gap-3">
        <Link
          to={isEdit ? `/customers/${customerId}` : '/customers'}
          className="rounded-lg border border-[#cbd5d1] bg-white px-4 py-2.5 text-sm font-medium"
        >
          Cancel
        </Link>
        <button
          type="submit"
          disabled={saveMutation.isPending}
          className="rounded-lg bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
        >
          {saveMutation.isPending ? 'Saving…' : isEdit ? 'Save changes' : 'Add customer'}
        </button>
      </div>
    </form>
  );
}