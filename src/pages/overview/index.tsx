import React, { useEffect, useState } from 'react'
import { Row, Col, Card, Tag, Alert, Spin } from 'antd'
import { ArrowUpOutlined, ArrowDownOutlined } from '@ant-design/icons'
import { Line, Column } from '@ant-design/charts'
import { getPortfolio, getAccountHistory, getPerformanceSummary, getRiskStatus, getRuntimeMarket } from '../../api'
import { fmtCNY, fmtPct, fmtNum, pnlColor } from '../../utils/format'
import { useThemeToken, useTheme } from '../../components/app-layout/theme'
import './index.less'

const REGIME_MAP: Record<string, { cn: string; label: string; color: string }> = {
  bull:      { cn: '牛市',     label: 'BULL',      color: '#4caf50' },
  bull_weak: { cn: '弱势牛市', label: 'BULL_WEAK', color: '#8bc34a' },
  range:     { cn: '震荡市',   label: 'RANGE',     color: '#ff9800' },
  bear_mild: { cn: '弱势熊市', label: 'BEAR_MILD', color: '#f57c00' },
  bear:      { cn: '熊市',     label: 'BEAR',      color: '#f44336' },
}

function KV({ label, value, color }: { label: string; value: any; color?: string }) {
  return (
    <div className="kv-row">
      <span className="kv-row__label">{label}</span>
      <span className="kv-row__value" style={color ? { color } : undefined}>{value ?? '--'}</span>
    </div>
  )
}

export default function Overview() {
  const tk = useThemeToken()
  const { isDark } = useTheme()

  const [portfolio, setPortfolio] = useState<any>(null)
  const [history,   setHistory]   = useState<any[]>([])
  const [perf,      setPerf]      = useState<any>(null)
  const [risk,      setRisk]      = useState<any>(null)
  const [market,    setMarket]    = useState<any>(null)
  const [loading,   setLoading]   = useState(true)

  useEffect(() => {
    const load = async () => {
      try {
        const [p, h, pf, r, m] = await Promise.all([
          getPortfolio(),
          getAccountHistory(60),
          getPerformanceSummary().catch(() => null),
          getRiskStatus().catch(() => null),
          getRuntimeMarket().catch(() => null),
        ])
        setPortfolio(p)
        setHistory(Array.isArray(h) ? h : [])
        setPerf(pf)
        setRisk(r)
        setMarket(m)
      } finally {
        setLoading(false)
      }
    }
    load()
    const t = setInterval(load, 15000)
    return () => clearInterval(t)
  }, [])

  if (loading) return <Spin className="page-loading" />

  const mData      = (market as any)?.data ?? null
  const regime     = mData?.regime ?? ''
  const regimeInfo = REGIME_MAP[regime] ?? { cn: regime || '--', label: regime?.toUpperCase() || '--', color: tk.textMuted }

  const totalPnl    = portfolio ? (portfolio.total_pnl ?? portfolio.total_asset - portfolio.initial_capital) : 0
  const totalPnlPct = portfolio?.total_pnl_pct ?? 0

  const equityData = history.map(h => ({ date: h.date, value: h.total_asset }))
  const pnlData    = history.map(h => ({ date: h.date, value: h.daily_pnl ?? 0 }))

  const cardStyle = { background: tk.bgCard, border: `1px solid ${tk.border}` }
  const headStyle = { borderBottom: `1px solid ${tk.border}`, color: tk.textPrimary }

  return (
    <div>
      {risk?.is_halted && (
        <Alert
          type="error"
          message="⚠ 风控熔断已触发 — 所有交易操作已暂停，请检查风控面板"
          style={{ marginBottom: 12 }}
          banner
        />
      )}

      {/* KPI 卡片 */}
      <Row gutter={[12, 12]} style={{ marginBottom: 12 }}>
        {[
          { title: '总资产',   value: fmtCNY(portfolio?.total_asset) },
          { title: '可用现金', value: fmtCNY(portfolio?.cash) },
          { title: '持仓市值', value: fmtCNY(portfolio?.market_value) },
          { title: '仓位比例', value: fmtPct(portfolio?.position_ratio) },
          {
            title: '总盈亏',
            value: fmtCNY(totalPnl),
            suffix: fmtPct(totalPnlPct),
            color: pnlColor(totalPnl),
            prefix: totalPnl >= 0 ? <ArrowUpOutlined /> : <ArrowDownOutlined />,
          },
          { title: 'Sharpe', value: perf?.sharpe_ratio != null ? fmtNum(perf.sharpe_ratio) : '--' },
        ].map((item, i) => (
          <Col span={4} key={i}>
            <Card size="small" style={cardStyle}>
              <div className="overview-kpi__label">{item.title}</div>
              <div className="overview-kpi__value" style={(item as any).color ? { color: (item as any).color } : undefined}>
                {(item as any).prefix}{item.value}
              </div>
              {(item as any).suffix && (
                <div className="overview-kpi__suffix" style={(item as any).color ? { color: (item as any).color } : undefined}>
                  {(item as any).suffix}
                </div>
              )}
            </Card>
          </Col>
        ))}
      </Row>

      {/* 市场状态 + 绩效摘要 */}
      <Row gutter={[12, 12]} style={{ marginBottom: 12 }}>
        <Col span={12}>
          <Card title="市场状态" size="small" style={cardStyle} headStyle={headStyle}>
            <div style={{ marginBottom: 10 }}>
              <span className="overview-market__label">当前状态 </span>
              {!(market as any)?.available ? (
                <Tag color="default">等待分析</Tag>
              ) : (
                <Tag color={regimeInfo.color} style={{ marginLeft: 4 }}>
                  {regimeInfo.cn}&nbsp;
                  <span style={{ opacity: 0.75, fontSize: 11 }}>({regimeInfo.label})</span>
                </Tag>
              )}
            </div>
            <KV label="综合评分"     value={mData?.score != null ? Number(mData.score).toFixed(1) : '--'} />
            <KV label="建议仓位上限" value={mData?.max_position_pct != null ? fmtPct(mData.max_position_pct) : '--'} />
            <KV label="置信度"       value={mData?.confidence != null ? fmtPct(mData.confidence) : '--'} />
            <p className="overview-market__reasoning">{mData?.reasoning ?? '等待大盘分析...'}</p>
          </Card>
        </Col>
        <Col span={12}>
          <Card title="绩效摘要" size="small" style={cardStyle} headStyle={headStyle}>
            <KV label="最大回撤"     value={fmtPct(perf?.max_drawdown)}    color={perf?.max_drawdown ? '#f44336' : undefined} />
            <KV label="胜率"         value={fmtPct(perf?.win_rate)} />
            <KV label="总收益率"     value={fmtPct(perf?.total_return)}    color={pnlColor(perf?.total_return)} />
            <KV label="Sharpe Ratio" value={fmtNum(perf?.sharpe_ratio)} />
            <KV label="当前回撤"     value={fmtPct(perf?.current_drawdown)} color={perf?.current_drawdown ? '#ff9800' : undefined} />
            <KV label="交易次数"     value={perf?.total_trades ?? '--'} />
          </Card>
        </Col>
      </Row>

      {/* 风控规则 */}
      <Card title="风控规则" size="small" style={{ ...cardStyle, marginBottom: 12 }} headStyle={headStyle}>
        {risk?.rules?.length > 0 ? (
          <Row gutter={[8, 4]}>
            {risk.rules.map((rule: any, i: number) => (
              <Col span={8} key={i}>
                <div className="overview-risk__row">
                  <span className="overview-risk__name">
                    {rule.stock ? `${rule.rule}(${rule.stock.slice(0, 6)})` : rule.rule}
                  </span>
                  <span style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                    <span className="overview-risk__val">{rule.current}</span>
                    <Tag color={rule.triggered ? 'red' : 'green'} style={{ fontSize: 10, padding: '0 3px', margin: 0 }}>
                      {rule.triggered ? '触发' : '正常'}
                    </Tag>
                  </span>
                </div>
              </Col>
            ))}
          </Row>
        ) : (
          <span className="overview-risk__empty">暂无风控数据</span>
        )}
      </Card>

      {/* 资金曲线 */}
      <Card title="资金曲线" size="small" style={{ ...cardStyle, marginBottom: 12 }} headStyle={headStyle}>
        {equityData.length > 0 ? (
          <Line
            data={equityData}
            xField="date"
            yField="value"
            height={200}
            theme={isDark ? 'classicDark' : 'classic'}
            smooth
            style={{ stroke: tk.accent, lineWidth: 2 }}
            point={{ sizeField: 3 }}
            axis={{
              y: {
                labelFormatter: (v: number) => {
                  if (Math.abs(v) >= 1e8) return `¥${(v / 1e8).toFixed(1)}亿`
                  if (Math.abs(v) >= 1e4) return `¥${(v / 1e4).toFixed(0)}万`
                  return `¥${v}`
                },
                style: { labelFill: tk.textMuted },
              },
              x: { style: { labelFill: tk.textMuted } },
            }}
            tooltip={{
              items: [{ field: 'value', name: '总资产', valueFormatter: (v: number) => fmtCNY(v) }],
            }}
          />
        ) : (
          <div className="overview-chart__empty">暂无历史数据</div>
        )}
      </Card>

      {/* 每日盈亏 */}
      <Card title="每日盈亏" size="small" style={cardStyle} headStyle={headStyle}>
        {pnlData.length > 0 ? (
          <Column
            data={pnlData}
            xField="date"
            yField="value"
            height={160}
            theme={isDark ? 'classicDark' : 'classic'}
            style={(d: any) => ({ fill: d.value >= 0 ? '#4caf50' : '#f44336' })}
            axis={{
              y: {
                labelFormatter: (v: number) => {
                  if (Math.abs(v) >= 1e4) return `¥${(v / 1e4).toFixed(1)}万`
                  return `¥${v.toFixed(0)}`
                },
                style: { labelFill: tk.textMuted },
              },
              x: { style: { labelFill: tk.textMuted } },
            }}
            tooltip={{
              items: [{ field: 'value', name: '日盈亏', valueFormatter: (v: number) => fmtCNY(v) }],
            }}
          />
        ) : (
          <div className="overview-chart__empty">暂无历史数据</div>
        )}
      </Card>
    </div>
  )
}