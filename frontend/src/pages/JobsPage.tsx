/**
 * Saved Jobs list — email + device key lookup against GET /jobs
 */

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { backendUrl } from '../env';
import { getJobsEmail, getOwnerKey, readOrdersKey, setJobsEmail } from '../jobsOwner';
import { metroPermitFeesUrl } from '../metroCatalog';

type Job = {
  id: string;
  address?: string;
  city?: string;
  state?: string;
  zip?: string;
  share_url?: string;
  updated_at?: string;
  last_run_at?: string;
  created_at?: string;
  status?: string;
  stamp_stale?: boolean;
  last_stamp_grade?: string;
  run_count?: number;
  recent_runs?: Array<{ research_id?: string; at?: string; stamp_grade?: string }>;
  project_type?: string;
};

function stampLabel(raw?: string): string {
  const g = (raw || '').toUpperCase();
  if (g === 'FAIL' || g === 'HOLD') return 'HOLD';
  if (g === 'PASS' || g === 'CLEAR') return 'CLEAR';
  if (g === 'CAUTION') return 'Caution';
  return raw || '';
}

export default function JobsPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState(() => getJobsEmail());
  const [jobs, setJobs] = useState<Job[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [recheckId, setRecheckId] = useState('');
  const [recheckMsg, setRecheckMsg] = useState('');

  const load = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setLoading(true);
    setError('');
    try {
      const emailNorm = email.trim().toLowerCase();
      if (emailNorm) setJobsEmail(emailNorm);
      const ownerKey = getOwnerKey();
      const qs = new URLSearchParams();
      if (emailNorm) qs.set('email', emailNorm);
      if (ownerKey) qs.set('owner_key', ownerKey);
      const ordersKey = readOrdersKey(emailNorm);
      if (ordersKey) qs.set('key', ordersKey);
      if (!emailNorm && !ownerKey) {
        setError('Enter the email used on the lookup.');
        setJobs([]);
        return;
      }
      const res = await fetch(`${backendUrl('/jobs')}?${qs.toString()}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Could not load jobs');
      setJobs(data.jobs || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Load failed');
      setJobs([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // Initial fetch from stored email / device key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900">
      <header className="bg-slate-900/80 backdrop-blur border-b border-purple-500/20 sticky top-0 z-50">
        <div className="max-w-3xl mx-auto px-4 py-4 flex items-center">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex items-center gap-2 text-purple-400 hover:text-purple-300 min-h-[44px]"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>
        </div>
      </header>

      <section className="px-4 py-12 max-w-2xl mx-auto">
        <h1 className="text-3xl font-black text-white mb-2">Saved Jobs</h1>
        <p className="mb-4">
          <button
            type="button"
            onClick={() => navigate('/bid-day')}
            className="text-sm font-semibold text-emerald-300 hover:text-emerald-200"
          >
            Screen a bid-day list
          </button>
        </p>
        <p className="text-gray-400 text-sm mb-6">
          Sites auto-save when you run a lookup with your email. Enter that same email and tap Load
          jobs. <span className="text-gray-200 font-semibold">One row per address</span> — re-runs of
          the same site update that row (they do not create duplicates). Weekly reminders use this
          list. STALE means re-check before bid. SMS consent is only collected on Results → Text me —{' '}
          <a href="/sms-opt-in" className="text-emerald-300 underline">
            /sms-opt-in
          </a>
          .
        </p>

        <form onSubmit={load} className="flex flex-col sm:flex-row gap-3 mb-4">
          <input
            type="email"
            value={email}
            onChange={(ev) => setEmail(ev.target.value)}
            placeholder="your@email.com"
            className="flex-1 rounded-lg bg-slate-800 border border-purple-500/30 px-4 py-3 text-white"
          />
          <button
            type="submit"
            disabled={loading}
            className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold disabled:opacity-50 min-h-[44px]"
          >
            {loading ? 'Loading…' : 'Load jobs'}
          </button>
        </form>

        {!loading && !error && email.trim() && (
          <p className="text-emerald-200/90 text-sm mb-6">
            {jobs.length === 0
              ? 'No saved addresses for this email yet.'
              : `Showing ${jobs.length} saved address${jobs.length === 1 ? '' : 'es'} for ${email.trim().toLowerCase()}.`}
          </p>
        )}

        {!loading && !error && jobs.length === 0 && (
          <p className="text-gray-400 text-sm mb-6">
            <button
              type="button"
              onClick={() => navigate('/bid-day')}
              className="font-semibold text-emerald-300 hover:text-emerald-200"
            >
              Screen a bid-day list
            </button>{' '}
            or run one address from the home page. The receipt you paste into the thread is what
            comes back.
          </p>
        )}

        {error && <p className="text-red-400 text-sm mb-4">{error}</p>}

        {recheckMsg && <p className="text-emerald-300 text-sm mb-4">{recheckMsg}</p>}

        <ul className="space-y-3">
          {jobs.map((j) => (
            <li
              key={j.id}
              className="border border-purple-500/20 rounded-xl px-4 py-3 bg-slate-800/40"
            >
              <p className="text-white font-semibold">{j.address || 'Site'}</p>
              <p className="text-gray-400 text-sm">
                {[j.city, j.state, j.zip].filter(Boolean).join(', ')}
                {j.project_type ? ` · ${j.project_type}` : ''}
              </p>
              {stampLabel(j.last_stamp_grade) ? (
                <p className="text-amber-200 text-xs mt-1 font-semibold">
                  Stamp: {stampLabel(j.last_stamp_grade)}
                </p>
              ) : null}
              <p className="text-gray-500 text-xs mt-1">
                {typeof j.run_count === 'number' && j.run_count > 0
                  ? `${j.run_count} run${j.run_count === 1 ? '' : 's'} · `
                  : ''}
                {j.created_at ? `First saved: ${j.created_at.slice(0, 10)} · ` : ''}
                {j.last_run_at ? `Last run: ${j.last_run_at}` : null}
              </p>
              {(j.stamp_stale || j.status === 'stale') && (
                <p className="text-xs text-amber-300 mt-1 border border-amber-500/40 rounded px-2 py-1">
                  STALE — re-run before bid (zip-watch / pack fingerprint changed).
                </p>
              )}
              <div className="flex flex-wrap gap-3 mt-2">
                {j.share_url && (
                  <a
                    href={j.share_url}
                    className="text-purple-300 text-sm hover:text-white"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open receipt
                  </a>
                )}
                <button
                  type="button"
                  className="text-emerald-300 text-sm font-semibold hover:text-white"
                  onClick={() => {
                    const place = [j.address, j.city, j.state, j.zip].filter(Boolean).join(', ');
                    const stamp = stampLabel(j.last_stamp_grade);
                    const cityPage = metroPermitFeesUrl(j.city, j.state);
                    const body = [stamp ? `${stamp} — ${place}` : place, j.share_url || '', cityPage]
                      .filter(Boolean)
                      .join('\n');
                    void navigator.clipboard.writeText(body).then(
                      () => setRecheckMsg('Receipt text copied. Paste it into the bid thread.'),
                      () => setRecheckMsg(body)
                    );
                  }}
                >
                  Copy for the thread
                </button>
                <button
                  type="button"
                  disabled={recheckId === j.id}
                  className="text-emerald-300 text-sm font-semibold hover:text-white disabled:opacity-50"
                  onClick={async () => {
                    const emailNorm = email.trim().toLowerCase();
                    setRecheckId(j.id);
                    setRecheckMsg('');
                    try {
                      const res = await fetch(backendUrl(`/jobs/${j.id}/recheck`), {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          owner_email: emailNorm,
                          owner_key: getOwnerKey() || undefined,
                        }),
                      });
                      const data = await res.json().catch(() => ({}));
                      if (!res.ok) throw new Error(data.detail || 'Recheck failed');
                      const n = data.diff?.change_count ?? 0;
                      setRecheckMsg(
                        n
                          ? `${j.address}: ${n} change(s) since last run`
                          : `${j.address}: recheck complete — no material changes`
                      );
                      sessionStorage.setItem('lastJobId', j.id);
                      await load();
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'Recheck failed');
                    } finally {
                      setRecheckId('');
                    }
                  }}
                >
                  {recheckId === j.id ? 'Re-checking…' : 'Re-check before bid'}
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
