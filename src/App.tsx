export default function App() {
  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
      <div className="w-full max-w-2xl rounded-2xl border border-slate-800 bg-slate-900/90 p-8 shadow-2xl">
        <div className="flex items-center gap-4 mb-6">
          <div className="flex -space-x-2 select-none" aria-hidden="true">
            <span className="inline-flex h-11 w-8 items-center justify-center rounded-md border border-slate-700 bg-slate-800 text-base font-semibold text-rose-400 shadow">
              ♥
            </span>
            <span className="inline-flex h-11 w-8 items-center justify-center rounded-md border border-slate-700 bg-slate-800 text-base font-semibold text-sky-400 shadow">
              ♠
            </span>
            <span className="inline-flex h-11 w-8 items-center justify-center rounded-md border border-slate-700 bg-slate-800 text-base font-semibold text-amber-400 shadow">
              ♦
            </span>
            <span className="inline-flex h-11 w-8 items-center justify-center rounded-md border border-slate-700 bg-slate-800 text-base font-semibold text-emerald-400 shadow">
              ♣
            </span>
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">
              Hero Card Arcade 4 in 1
            </h1>
            <p className="text-sm text-slate-400">
              gopichandran1994/4in1-card-arcade-game
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 mb-6">
          <h2 className="text-sm font-semibold text-amber-300 mb-1">
            Game source archive was not included in the import
          </h2>
          <p className="text-sm leading-relaxed text-amber-100/80">
            The dev server is now running, but the imported repository only
            contained{' '}
            <code className="rounded bg-slate-950/70 px-1.5 py-0.5 text-xs text-amber-200">
              .github/workflows/build-y8.yml
            </code>
            . That workflow expects{' '}
            <code className="rounded bg-slate-950/70 px-1.5 py-0.5 text-xs text-amber-200">
              4in1-card-arcade-y8-relative-path-fix.zip
            </code>
            , which contains the actual{' '}
            <code className="rounded bg-slate-950/70 px-1.5 py-0.5 text-xs text-amber-200">
              4in1-card-arcade
            </code>{' '}
            source code.
          </p>
        </div>

        <section className="space-y-4">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
            How to load your game
          </h3>
          <ol className="space-y-3 text-sm text-slate-300">
            <li className="flex gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-800 text-xs font-semibold text-slate-200">
                1
              </span>
              <span>
                Extract{' '}
                <code className="rounded bg-slate-950 px-1.5 py-0.5 text-xs text-slate-200">
                  4in1-card-arcade-y8-relative-path-fix.zip
                </code>{' '}
                and commit the unpacked{' '}
                <code className="rounded bg-slate-950 px-1.5 py-0.5 text-xs text-slate-200">
                  4in1-card-arcade/
                </code>{' '}
                source files directly to your GitHub repository, then re-import.
              </span>
            </li>
            <li className="flex gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-800 text-xs font-semibold text-slate-200">
                2
              </span>
              <span>
                Or upload the extracted source files here so they can be wired
                into this Vite dev server (migrated from Bun to npm).
              </span>
            </li>
            <li className="flex gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-800 text-xs font-semibold text-slate-200">
                3
              </span>
              <span>
                If you prefer a fresh build instead, reply in chat with the 4
                card games you want included.
              </span>
            </li>
          </ol>
        </section>

        <footer className="mt-8 border-t border-slate-800 pt-4 text-xs text-slate-500">
          Workflow summary: <span className="text-slate-400">bun install</span>{' '}
          &rarr; <span className="text-slate-400">bun run build:y8</span> &rarr;{' '}
          <span className="text-slate-400">dist/index.html</span>
        </footer>
      </div>
    </main>
  );
}
