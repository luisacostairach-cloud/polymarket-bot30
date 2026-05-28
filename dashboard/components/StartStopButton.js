'use client'

export default function StartStopButton({ running, loading, onToggle, disabled }) {
  const isStop = running

  return (
    <button
      onClick={onToggle}
      disabled={loading || disabled}
      className={`
        group relative flex items-center justify-center gap-2.5
        px-7 py-3 rounded-xl font-semibold text-sm
        transition-all duration-200 min-w-[148px] h-full
        focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-[#070d1a]
        disabled:opacity-50 disabled:cursor-not-allowed
        ${isStop
          ? 'bg-rose-600/90 hover:bg-rose-500 border border-rose-500/60 text-white shadow-lg shadow-rose-900/30 focus:ring-rose-500'
          : 'bg-emerald-600/90 hover:bg-emerald-500 border border-emerald-500/60 text-white shadow-lg shadow-emerald-900/30 focus:ring-emerald-500'
        }
      `}
    >
      {loading ? (
        <>
          <svg
            className="w-4 h-4 animate-spin flex-shrink-0"
            fill="none"
            viewBox="0 0 24 24"
          >
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          {isStop ? 'Stopping…' : 'Starting…'}
        </>
      ) : isStop ? (
        <>
          {/* Pause icon */}
          <svg className="w-4 h-4 flex-shrink-0" fill="currentColor" viewBox="0 0 24 24">
            <rect x="5" y="4" width="4" height="16" rx="1" />
            <rect x="15" y="4" width="4" height="16" rx="1" />
          </svg>
          Stop Bot
        </>
      ) : (
        <>
          {/* Play icon */}
          <svg className="w-4 h-4 flex-shrink-0" fill="currentColor" viewBox="0 0 24 24">
            <polygon points="5,3 20,12 5,21" />
          </svg>
          Start Bot
        </>
      )}
    </button>
  )
}
