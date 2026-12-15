export default function AppLoading() {
  return (
    <div role="status" aria-live="polite">
      <div className="animate-pulse" aria-hidden="true">
        <div className="h-2.5 w-28 rounded-full bg-mist" />
        <div className="mt-3 h-7 w-64 max-w-full rounded-xl bg-mist" />
        <div className="mt-2 h-3 w-80 max-w-full rounded-full bg-mist/70" />

        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div
              key={index}
              className="rounded-[22px] border border-line bg-paper p-4 shadow-soft"
            >
              <div className="flex items-center gap-2">
                <div className="h-9 w-9 rounded-xl bg-mist" />
                <div className="h-3 w-24 rounded-full bg-mist" />
              </div>
              <div className="mt-4 h-3 w-full rounded-full bg-mist/70" />
              <div className="mt-2 h-3 w-4/5 rounded-full bg-mist/60" />
              <div className="mt-4 h-2 w-full rounded-full bg-mist/70" />
            </div>
          ))}
        </div>
      </div>

      <p className="mt-6 text-center text-[12px] font-medium text-muted">
        Getting things in order…
      </p>
    </div>
  );
}
