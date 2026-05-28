'use client'

import { formatCurrency } from '../lib/formatters'

export default function BankrollCard({ bankroll }) {
  return (
    <div className="card p-4">
      <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-600 mb-1">
        Bankroll
      </p>
      <p className="text-2xl font-bold text-white tracking-tight">
        {formatCurrency(bankroll)}
      </p>
      <p className="text-xs text-slate-600 mt-1.5 flex items-center gap-1">
        <svg className="w-3 h-3 text-slate-700" fill="currentColor" viewBox="0 0 20 20">
          <path d="M4 4a2 2 0 00-2 2v8a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2H4zm0 2h12v2H4V6zm0 4h4v2H4v-2zm6 0h6v2h-6v-2z" />
        </svg>
        USDC balance
      </p>
    </div>
  )
}
