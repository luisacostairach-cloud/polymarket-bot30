import { NextResponse } from 'next/server'

const BACKEND = process.env.BACKEND_URL || 'http://localhost:4000'

export async function GET() {
  try {
    const res = await fetch(`${BACKEND}/api/status`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    })
    const data = await res.json()
    return NextResponse.json(data)
  } catch {
    return NextResponse.json(
      { error: 'Backend unavailable', running: false, bankroll: 0, dailyPnL: 0, openPositions: [] },
      { status: 503 }
    )
  }
}
