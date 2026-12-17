import { useQuery } from '@tanstack/react-query';
import { getHealth } from '@/api/health';

function Check({ label, ok, detail }: { label: string; ok: boolean; detail?: string }) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-line bg-white px-5 py-4">
      <div>
        <div className="font-medium">{label}</div>
        {detail && <div className="mt-0.5 text-xs text-ink-muted">{detail}</div>}
      </div>
      <span
        className={`rounded-full px-3 py-1 text-xs font-semibold ${
          ok ? 'bg-ok-bg text-ok' : 'bg-danger-bg text-danger'
        }`}
      >
        {ok ? 'Connected' : 'Not connected'}
      </span>
    </div>
  );
}

export function SystemStatusPage() {
  const { data, error, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['health'],
    queryFn: getHealth,
    retry: false,
  });

  return (
    <div className="max-w-xl">
      <h1 className="text-2xl font-bold">System status</h1>
      <p className="mt-1 text-sm text-ink-muted">
        Checks that the frontend, API server and database are talking to each other.
      </p>

      <div className="mt-6 flex flex-col gap-3">
        {isLoading ? (
          <div className="text-sm text-ink-muted">Checking…</div>
        ) : (
          <>
            <Check label="Frontend" ok />
            <Check label="API server" ok={!error} detail={error ? error.message : undefined} />
            <Check label="Database" ok={data?.database === 'ok'} detail={data?.databaseError} />
          </>
        )}
      </div>

      <button
        type="button"
        onClick={() => refetch()}
        disabled={isFetching}
        className="mt-5 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
      >
        {isFetching ? 'Checking…' : 'Check again'}
      </button>
    </div>
  );
}
