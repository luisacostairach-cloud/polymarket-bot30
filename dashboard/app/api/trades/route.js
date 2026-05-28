import { NextResponse } from 'next/server'

const BACKEND = process.env.BACKEND_URL || 'http://localhost:4000'

export async function GET() {
  try {
    const res = await fetch(`${BACKEND}/api/trades`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    })
    const data = await res.json()
    return NextResponse.json(data)
  } catch {
    return NextResponse.json({ trades: [], total: 0, closed: 0, open: 0, totalPnL: 0 }, { status: 503 })
  }
}
