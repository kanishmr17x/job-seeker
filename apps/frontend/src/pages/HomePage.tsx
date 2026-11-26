import { env } from '../utils/env';

export function HomePage() {
  return (
    <section className="w-full max-w-xl rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
        Project Initialization
      </p>
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
        JOB SEEKER Frontend
      </h1>
      <p className="mt-3 text-sm leading-6 text-slate-600">
        React, Vite, TypeScript, Tailwind CSS, React Router, and Axios are
        configured and running. Feature modules will be added in subsequent
        development phases.
      </p>

      <dl className="mt-6 grid grid-cols-1 gap-3 border-t border-slate-100 pt-5 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-slate-500">Environment</dt>
          <dd className="font-mono font-medium text-slate-900">{env.mode}</dd>
        </div>
        <div>
          <dt className="text-slate-500">API Base URL</dt>
          <dd className="font-mono font-medium text-slate-900 break-all">
            {env.apiBaseUrl}
          </dd>
        </div>
      </dl>
    </section>
  );
}
