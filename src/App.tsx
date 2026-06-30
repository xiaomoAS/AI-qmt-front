import React, { lazy, Suspense } from 'react'
import { Routes, Route } from 'react-router-dom'
import { Spin } from 'antd'
import AppLayout from './components/app-layout'

const Overview = lazy(() => import('./pages/overview'))
const Positions = lazy(() => import('./pages/positions'))
const StrategyRun = lazy(() => import('./pages/strategy-run'))
const StrategyOpt = lazy(() => import('./pages/strategy-opt'))
const Service = lazy(() => import('./pages/service'))

export default function App() {
  return (
    <AppLayout>
      <Suspense fallback={<Spin style={{ marginTop: 80, display: 'block', textAlign: 'center' }} />}>
        <Routes>
          <Route path="/" element={<Overview />} />
          <Route path="/positions" element={<Positions />} />
          <Route path="/strategy-run" element={<StrategyRun />} />
          <Route path="/strategy-opt" element={<StrategyOpt />} />
          <Route path="/service" element={<Service />} />
        </Routes>
      </Suspense>
    </AppLayout>
  )
}