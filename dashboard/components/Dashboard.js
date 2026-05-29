'use client'

import { useState, useCallback } from 'react'
import useSWR from 'swr'
import Header from './Header'
import StatusPanel from './StatusPanel'
import StartStopButton from './StartStopButton'
import BankrollCard from './BankrollCard'
import DailyPnLCard from './DailyPnLCard'
import WinRateCard from './WinRateCard'
import ExposureCard from './ExposureCard'
import StrategyIndicators from './StrategyIndicators'
import NextWindowCard from './NextWindowCard'
import RiskMetricsCard from './RiskMetricsCard'
import OpenPositionsTable from './OpenPositionsTable'
import LogsPanel from './LogsPanel'
import PaperTradingPanel from './PaperTradingPanel'
import DailyPnLChart from './charts/DailyPnLChart'
import WinRateChart from './charts/WinRateChart'
import PositionHistoryChart from './charts/PositionHistoryChart'

const fetcher = (url) =>
  fetch(url)
    .then((r) => r.json())
    .catch(() => null)

export default function Dashboard() {
  const [isToggling, setIsToggling] = useState(false)

  const { data: status, mutate: mutateStatus } = useSWR('/api/status', fetcher, {
    refreshInterval: 2000,
    revalidateOnFocus: false,
    shouldRetryOnError: true,
    errorRetryInterval: 3000,
  })

  const { data: tradesData } = useSWR('/api/trades', fetcher, {
    refreshInterval: 5000,
    revalidateOnFocus: false,
  })

  const handleToggle = useCallback(async () => {
    setIsToggling(true)
    try {
      const endpoint = status?.running ? '/api/stop' : '/api/start'
      await fetch(`${process.env.BACKEND_URL}${endpoint}`, {
  method: 'POST'
})
      // Revalidate immediately then after 1s for the state to propagate
      await mutateStatus()
      setTimeout(() => mutateStatus(), 1000)
    } catch (err) {
      console.error('Toggle failed:', err)
    } finally {
      setIsToggling(false)
    }
  }, [status?.running, mutateStatus])

  const trades = tradesData?.trades ?? []
  const closedTrades = trades.filter((t) => t.status === 'closed')
  const backendOnline = status !== null

  return (
    <div className="min-h-screen bg-[#070d1a]">
      <Header status={status} backendOnline={backendOnline} />

      <main className="max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-4">

        {/* Row 1: Status bar + Start/Stop */}
        <div className="flex flex-col lg:flex-row gap-4 items-start lg:items-stretch">
          <div className="flex-1 min-w-0">
            <StatusPanel status={status} backendOnline={backendOnline} />
          </div>
          <div className="flex items-center lg:items-stretch">
            <StartStopButton
              running={status?.running}
              loading={isToggling}
              onToggle={handleToggle}
              disabled={!backendOnline}
            />
          </div>
        </div>

        {/* Row 2: Key metric cards */}
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
          <BankrollCard bankroll={status?.bankroll} />
          <DailyPnLCard dailyPnL={status?.dailyPnL} dailyPnLPct={status?.dailyPnLPct} />
          <WinRateCard trades={closedTrades} />
          <ExposureCard openExposure={status?.openExposure} bankroll={status?.bankroll} />
        </div>

        {/* Row 3: Strategy indicators + Next window + Risk */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <StrategyIndicators
            activeStrategies={status?.activeStrategies ?? []}
            positions={status?.openPositions ?? []}
          />
          <NextWindowCard window={status?.nextHighProbabilityWindow} />
          <RiskMetricsCard risk={status?.riskMetrics} />
        </div>

        {/* Row 4: Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <DailyPnLChart dailyPnL={status?.dailyPnL} />
          <WinRateChart trades={closedTrades} />
          <PositionHistoryChart trades={closedTrades} />
        </div>

        {/* Row 5: Positions table */}
        <OpenPositionsTable positions={status?.openPositions ?? []} />

        {/* Row 6: Paper trading + Activity log */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <PaperTradingPanel />
          <LogsPanel status={status} trades={trades} backendOnline={backendOnline} />
        </div>
      </main>
    </div>
  )
}
