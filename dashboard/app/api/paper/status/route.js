import { NextResponse } from 'next/server'

const BACKEND = process.env.BACKEND_URL || 'http://localhost:4000'

export async function GET() {
  try {
    const res = await fetch(`${BACKEND}/api/paper/status`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    })
    const data = await res.json()
    return NextResponse.json(data)
  } catch {
    return NextResponse.json(
      { running: false, bankroll: 1000, startingBankroll: 1000, totalPnL: 0, tradesTotal: 0, winRate: 0 },
      { status: 503 }
    )
  }
}
