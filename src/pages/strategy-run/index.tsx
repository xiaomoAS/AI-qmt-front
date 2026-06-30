import React, { useEffect, useState } from 'react'
import { Card, Row, Col, Table, Tag, Button, Select, Spin } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import {
  getRuntimeStatus, getRuntimeMarket, getRuntimeWatchlist,
  getRuntimeRisk, getRuntimeTrading, getUnifiedLog, triggerModule, getDataStatus,
} from '../../api'
import { fmtPct, fmtTime, pnlColor } from '../../utils/format'
import { useThemeToken } from '../../components/app-layout/theme'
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

export default function StrategyRun() {
  const tk = useThemeToken()
  const cardStyle = { background: tk.bgCard, border: `1px solid ${tk.border}` }
  const headStyle = { borderBottom: `1px solid ${tk.border}`, color: tk.textPrimary }

  const [rtStatus,   setRtStatus]   = useState<any>(null)
  const [market,     setMarket]     = useState<any>(null)
  const [watchlist,  setWatchlist]  = useState<any>(null)
  const [risk,       setRisk]       = useState<any>(null)
  const [trading,    setTrading]    = useState<any>(null)
  const [dataStatus, setDataStatus] = useState<any>(null)
  const [logs,       setLogs]       = useState<any[]>([])
  const [logModule,  setLogModule]  = useState<string | undefined>(undefined)
  const [loading,    setLoading]    = useState(true)

  const load = async () => {
    try {
      const [rs, m, w, r, t, l, ds] = await Promise.all([
        getRuntimeStatus().catch(() => null),
        getRuntimeMarket().catch(() => null),
        getRuntimeWatchlist().catch(() => null),
        getRuntimeRisk().catch(() => null),
        getRuntimeTrading().catch(() => null),
        getUnifiedLog(logModule).catch(() => []),
        getDataStatus().catch(() => null),
      ])
      setRtStatus(rs); setMarket(m); setWatchlist(w)
      setRisk(r); setTrading(t)
      setLogs(Array.isArray(l) ? l : [])
      setDataStatus(ds)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    const t = setInterval(load, 10000)
    return () => clearInterval(t)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logModule])

  const handleTrigger = async (mod: string) => {
    await triggerModule(mod).catch(() => null)
    setTimeout(load, 1000)
  }

  if (loading) return <Spin className="page-loading" />

  const mData   = market?.data ?? null
  const regime  = mData?.regime ?? 'unknown'
  const ri      = REGIME_MAP[regime] ?? { cn: regime || '--', label: (regime || '--').toUpperCase(), color: tk.textMuted }
  const stocks  = watchlist?.stocks ?? []
  const changes = watchlist?.changes ?? {}

  const modDot = (mod: any) => {
    if (!mod) return tk.textMuted
    if (mod.is_running) return '#58a6ff'
    if (mod.last_error) return '#f44336'
    if (mod.last_run)   return '#4caf50'
    return tk.textMuted
  }
  const modMeta = (mod: any) => {
    if (!mod) return '--'
    if (mod.is_running) return '运行中...'
    if (mod.last_run) return `${fmtTime(mod.last_run)}${mod.last_elapsed_ms ? ' ' + Math.round(mod.last_elapsed_ms) + 'ms' : ''}`
    if (mod.last_error) return `错误: ${mod.last_error}`
    return '--'
  }

  const sigBadgeColor: Record<string, string> = { new: 'blue', up: 'green', down: 'orange', hold: 'default', out: '#8b949e' }
  const sigLabel: Record<string, string> = { new: '新进', up: '↑升', down: '↓降', hold: '持有', out: '退出' }

  const fmtImpact = (obj: any) => {
    if (!obj || !Object.keys(obj).length) return '--'
    return Object.entries(obj).map(([k, v]) =>
      `${k}: ${typeof v === 'boolean' ? (v ? '是' : '否') : typeof v === 'number' ? Number(v).toFixed(3) : v}`
    ).join('  ')
  }

  const watchColumns: ColumnsType<any> = [
    { title: '#', dataIndex: 'rank', width: 36, render: (v: any, _: any, i: number) => v ?? i + 1 },
    {
      title: '代码', dataIndex: 'stock_code', width: 80,
      render: (v) => <span className="t-code" style={{ fontFamily: 'monospace' }}>{v}</span>,
    },
    { title: '名称', dataIndex: 'stock_name', width: 90 },
    {
      title: '综合分', dataIndex: 'total_score', align: 'right',
      render: (v) => <strong className="t-accent">{v != null ? Number(v).toFixed(2) : '--'}</strong>,
    },
    { title: '价格', dataIndex: 'price', align: 'right', render: (v) => v > 0 ? v.toFixed(2) : '--' },
    {
      title: '涨跌%', dataIndex: 'change_pct', align: 'right',
      render: (v) => v != null ? <span style={{ color: pnlColor(v) }}>{fmtPct(v)}</span> : '--',
    },
    {
      title: '信号', dataIndex: 'signal', width: 60,
      render: (v) => <Tag color={sigBadgeColor[v] ?? 'default'} style={{ fontSize: 10 }}>{sigLabel[v] ?? v ?? '--'}</Tag>,
    },
    {
      title: '因子', dataIndex: 'factors', ellipsis: true,
      render: (f) => {
        if (!f) return '--'
        const keys = Object.keys(f).slice(0, 4)
        return (
          <span className="t-muted" style={{ fontSize: 10 }}>
            {keys.map(k => `${k}=${typeof f[k] === 'number' ? f[k].toFixed(2) : f[k]}`).join(' ')}
          </span>
        )
      },
    },
  ]

  const logColumns: ColumnsType<any> = [
    { title: '时间', dataIndex: 'time', width: 140, render: (v) => fmtTime(v) },
    { title: '模块', dataIndex: 'module', width: 80, render: (v) => <Tag style={{ fontSize: 10 }}>{v}</Tag> },
    { title: '动作', dataIndex: 'action', width: 100, ellipsis: true },
    { title: '耗时', dataIndex: 'elapsed_ms', width: 65, render: (v) => v != null ? `${v}ms` : '--' },
    {
      title: '输出/结果', dataIndex: 'detail', ellipsis: true,
      render: (v) => {
        try {
          const d = typeof v === 'string' ? JSON.parse(v) : v
          if (d && typeof d === 'object') {
            const parts: string[] = []
            if (d.orders != null) parts.push(`订单:${d.orders}`)
            if (d.filled != null) parts.push(`成交:${d.filled}`)
            if (d.regime)         parts.push(`regime:${d.regime}`)
            if (d.watchlist_count != null) parts.push(`监控:${d.watchlist_count}`)
            return parts.join(' ') || JSON.stringify(d).substring(0, 80)
          }
          return String(d || '').substring(0, 80)
        } catch { return String(v || '').substring(0, 80) }
      },
    },
    {
      title: '来源', dataIndex: 'source_table', width: 55,
      render: (v) => <Tag color={v === 'run' ? 'blue' : 'green'} style={{ fontSize: 9 }}>{v === 'run' ? '运行' : '决策'}</Tag>,
    },
  ]

  const macro   = dataStatus?.macro   ?? {}
  const breadth = dataStatus?.breadth ?? {}
  const news    = dataStatus?.news    ?? []

  return (
    <div>
 {/* 模块运行状态栏 */}
      <Card
        title="模块运行状态"
        size="small"
        style={{ ...cardStyle, marginBottom: 12 }}
        headStyle={headStyle}
        extra={
          <span style={{ display: 'flex', gap: 8 }}>
            {(['market', 'stock', 'trading'] as const).map((mod) => (
              <Button key={mod} size="small" onClick={() => handleTrigger(mod)}>
                ⟳ {mod === 'market' ? '大盘' : mod === 'stock' ? '选股' : '交易'}
              </Button>
            ))}
          </span>
        }
      >
        <div className="sr-status-bar">
          {([
            { key: 'market',  label: '大盘分析' },
            { key: 'stock',   label: '选股策略' },
            { key: 'trading', label: '交易策略' },
          ] as const).map(({ key, label }) => {
            const mod = rtStatus?.[key]
            return (
              <div key={key} className="sr-mod-item">
                <span className="sr-mod-dot" style={{ background: modDot(mod) }} />
                <span className="sr-mod-label">{label}</span>
                <span className="sr-mod-meta">{modMeta(mod)}</span>
              </div>
            )
          })}
          <span className="sr-stat">周期 <strong>{rtStatus?.total_cycles ?? 0}</strong></span>
          <span className="sr-stat">监控 <strong>{rtStatus?.watchlist_count ?? 0}</strong></span>
          <span className={`sr-stat${(rtStatus?.risk_alert_count ?? 0) > 0 ? ' sr-stat--alert' : ''}`}>
            告警 <strong>{rtStatus?.risk_alert_count ?? 0}</strong>
          </span>
        </div>
      </Card>

      {/* 大盘判定 + 下游影响 */}
      <Row gutter={[12, 12]} style={{ marginBottom: 12 }}>
        <Col span={12}>
          <Card
            title={
              <span>
                大盘判定
                {market?.last_updated && (
                  <span className="sr-mod-meta" style={{ marginLeft: 6 }}>更新于 {fmtTime(market.last_updated)}</span>
                )}
              </span>
            }
            size="small" style={cardStyle} headStyle={headStyle}
          >
            <div style={{ marginBottom: 8 }}>
              <span className="sr-market-label">市场状态 </span>
              {market?.available === false ? (
                <Tag color="default">等待分析</Tag>
              ) : (
                <Tag color={ri.color} style={{ marginLeft: 4 }}>{ri.cn} ({ri.label})</Tag>
              )}
            </div>
            <KV label="综合评分" value={mData?.score != null ? Number(mData.score).toFixed(1) : '--'} />
            <KV label="最大仓位" value={mData?.max_position_pct != null ? fmtPct(mData.max_position_pct) : '--'} />
            <KV label="置信度"   value={mData?.confidence != null ? fmtPct(mData.confidence) : '--'} />
            <p className="sr-reasoning">{mData?.reasoning ?? '等待分析...'}</p>
          </Card>
        </Col>
        <Col span={12}>
          <Card title="下游影响参数" size="small" style={cardStyle} headStyle={headStyle}>
            {[
              { label: '选股模块', value: fmtImpact(mData?.stock_impact) },
              { label: '交易模块', value: fmtImpact(mData?.trading_impact) },
              { label: '风控模块', value: fmtImpact(mData?.risk_impact) },
            ].map(({ label, value }) => (
              <div key={label} className="sr-impact">
                <div className="sr-impact__label">{label}</div>
                <div className="sr-impact__value">{value}</div>
              </div>
            ))}
          </Card>
        </Col>
      </Row>
      {/* 市场环境 */}
      <Card title="市场环境" size="small" style={{ ...cardStyle, marginBottom: 12 }} headStyle={headStyle}>
        <Row gutter={[16, 8]}>
          <Col span={8}>
            <div className="sr-env-title">宏观指标</div>
            <KV label="PMI"      value={macro.pmi ?? '--'} />
            <KV label="CPI 同比" value={macro.cpi_yoy != null ? `${macro.cpi_yoy}%` : '--'} />
            <KV label="M2 同比"  value={macro.m2_yoy  != null ? `${macro.m2_yoy}%`  : '--'} />
          </Col>
          <Col span={8}>
            <div className="sr-env-title">市场广度</div>
            <KV label="涨停"      value={breadth.limit_up_count   ?? '--'} color="#4caf50" />
            <KV label="跌停"      value={breadth.limit_down_count  ?? '--'} color="#f44336" />
            <KV label="涨跌比"    value={breadth.breadth != null ? fmtPct(breadth.breadth) : '--'} />
            <KV label="上涨/下跌" value={breadth.advance_count != null ? `${breadth.advance_count} / ${breadth.decline_count}` : '--'} />
          </Col>
          <Col span={8}>
            <div className="sr-env-title">热点资讯</div>
            {news.length === 0
              ? <span className="sr-empty">暂无资讯</span>
              : news.slice(0, 5).map((n: any, i: number) => (
                <div key={i} className="sr-news-row">
                  <Tag style={{ fontSize: 9, flexShrink: 0 }}>{n.source ?? 'news'}</Tag>
                  {n.url
                    ? <a href={n.url} target="_blank" rel="noopener noreferrer">{n.title}</a>
                    : <span>{n.title}</span>
                  }
                </div>
              ))
            }
          </Col>
        </Row>
      </Card>

      {/* 选股监控池 */}
      <Card
        title={
          <span>
            选股监控池 <Tag color="blue">{watchlist?.count ?? 0}</Tag>
            {changes && Object.keys(changes).length > 0 && (
              <span className="sr-mod-meta" style={{ marginLeft: 8 }}>
                {[['new','新增'],['up','↑升'],['down','↓降'],['out','退出']].filter(([k]) => (changes as any)[k] > 0).map(([k, l]) => `${l}${(changes as any)[k]}`).join(' ')}
              </span>
            )}
            {watchlist?.last_updated && (
              <span className="sr-mod-meta" style={{ marginLeft: 8 }}>更新于 {fmtTime(watchlist.last_updated)}</span>
            )}
          </span>
        }
        size="small" style={{ ...cardStyle, marginBottom: 12 }} headStyle={headStyle}
      >
        <Table
          dataSource={stocks}
          columns={watchColumns}
          rowKey={(r: any, i: any) => r.stock_code ?? i}
          size="small"
          pagination={false}
          scroll={{ y: 320 }}
          locale={{ emptyText: '等待选股分析...' }}
        />
      </Card>

      {/* 风控 + 交易动作 */}
      <Row gutter={[12, 12]} style={{ marginBottom: 12 }}>
        <Col span={12}>
          <Card title="风控状态" size="small" style={cardStyle} headStyle={headStyle}>
            <div style={{ marginBottom: 8 }}>
              <Tag color={risk?.is_halted ? 'red' : 'green'}>{risk?.is_halted ? '已熔断' : '正常'}</Tag>
              <span className="kv-row__label" style={{ marginLeft: 8 }}>
                组合回撤 <span className="t-primary">{fmtPct(risk?.portfolio_drawdown)}</span>
              </span>
            </div>
            <div style={{ maxHeight: 200, overflowY: 'auto' }}>
              {risk?.alerts?.length > 0
                ? risk.alerts.slice().reverse().map((a: any, i: number) => (
                  <div key={i} className="sr-alert-row">
                    <span className="sr-alert-row__time">{fmtTime(a.timestamp)}</span>
                    <strong style={{ margin: '0 6px' }}>{a.rule}</strong>
                    {a.stock && <span className="sr-alert-row__stock">{a.stock}</span>}
                    {a.detail && <span className="sr-alert-row__detail">{a.detail}</span>}
                  </div>
                ))
                : <div className="sr-empty">暂无告警</div>
              }
            </div>
          </Card>
        </Col>
        <Col span={12}>
          <Card title="最近交易动作" size="small" style={cardStyle} headStyle={headStyle}>
            <div style={{ maxHeight: 260, overflowY: 'auto' }}>
              {trading?.actions?.length > 0
                ? [...trading.actions].reverse().map((a: any, i: number) => {
                  const orderInfo = `${a.orders?.length ?? 0}条订单${a.filled?.length ? ', ' + a.filled.length + '条成交' : ''}`
                  const riskSummary = a.risk_checks?.filter((c: any) => c.triggered).map((c: any) => c.rule).join(', ')
                  return (
                    <div key={i} className="sr-action-row">
                      <div className="sr-action-row__meta">
                        <span className="sr-action-row__time">{fmtTime(a.timestamp)}</span>
                        <span className="sr-action-row__cycle">#{a.cycle_id}</span>
                        <span className="sr-action-row__elapsed">{Math.round(a.elapsed_ms ?? 0)}ms</span>
                        {a.is_halted && <Tag color="red" style={{ fontSize: 10 }}>熔断</Tag>}
                        {!a.is_halted && a.risk_triggered && <Tag color="orange" style={{ fontSize: 10 }}>风控触发</Tag>}
                      </div>
                      <div className="sr-action-row__info">
                        {orderInfo}{riskSummary ? ` | 触发: ${riskSummary}` : ''}
                      </div>
                    </div>
                  )
                })
                : <div className="sr-empty">暂无交易记录</div>
              }
            </div>
          </Card>
        </Col>
      </Row>

      {/* 执行日志 */}
      <Card
        title="执行日志"
        size="small"
        style={cardStyle}
        headStyle={headStyle}
        extra={
          <Select
            size="small"
            value={logModule}
            onChange={setLogModule}
            allowClear
            placeholder="全部模块"
            style={{ width: 120 }}
            options={[
              { label: '大盘分析', value: 'market' },
              { label: '选股策略', value: 'stock' },
              { label: '交易策略', value: 'trading' },
              { label: '风控', value: 'risk' },
              { label: '仓位', value: 'position' },
            ]}
          />
        }
      >
        <Table
          dataSource={[...logs].reverse().slice(0, 50)}
          columns={logColumns}
          rowKey={(_: any, i: any) => i}
          size="small"
          pagination={false}
          scroll={{ y: 240 }}
          locale={{ emptyText: '暂无日志' }}
        />
      </Card>
    </div>
  )
}