import React, { useEffect, useState } from 'react'
import { Card, Row, Col, Tag, Table, Button, Spin } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { getServiceHealth, getServiceTimeline, getSchedulerStatus, getOrchestratorStatus } from '../../api'
import { fmtTime } from '../../utils/format'
import { useThemeToken } from '../../components/app-layout/theme'
import './index.less'

function StatusDot({ ok }: { ok: boolean }) {
  return <span className={`service-dot service-dot--${ok ? 'ok' : 'err'}`} />
}

function KV({ label, value }: { label: string; value: any }) {
  return (
    <div className="kv-row">
      <span className="kv-row__label">{label}</span>
      <span className="kv-row__value">{value ?? '--'}</span>
    </div>
  )
}

export default function Service() {
  const tk = useThemeToken()
  const cardStyle = { background: tk.bgCard, border: `1px solid ${tk.border}` }
  const headStyle = { borderBottom: `1px solid ${tk.border}`, color: tk.textPrimary }

  const [health,       setHealth]       = useState<any>(null)
  const [timeline,     setTimeline]     = useState<any>(null)
  const [scheduler,    setScheduler]    = useState<any>(null)
  const [orchestrator, setOrchestrator] = useState<any>(null)
  const [loading,      setLoading]      = useState(true)

  const load = async () => {
    try {
      const [h, tl, sc, oc] = await Promise.all([
        getServiceHealth().catch(() => null),
        getServiceTimeline().catch(() => null),
        getSchedulerStatus().catch(() => null),
        getOrchestratorStatus().catch(() => null),
      ])
      setHealth(h)
      setTimeline(tl)
      setScheduler(sc)
      setOrchestrator(oc)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    const t = setInterval(load, 10000)
    return () => clearInterval(t)
  }, [])

  if (loading) return <Spin className="page-loading" />

  const modules: any[] = health?.modules ?? []
  const overall = modules.length > 0 && modules.every((m) => m.status === 'healthy')

  const modCols: ColumnsType<any> = [
    { title: '模块', dataIndex: 'module', width: 100 },
    {
      title: '状态', dataIndex: 'status', width: 80,
      render: (v) => <Tag color={v === 'healthy' ? 'green' : v === 'error' ? 'red' : 'orange'}>{v}</Tag>,
    },
    { title: '24h 执行', dataIndex: 'recent_24h', align: 'right', width: 80 },
    {
      title: '24h 错误', dataIndex: 'errors_24h', align: 'right', width: 80,
      render: (v) => <span style={{ color: v > 0 ? '#f44336' : '#4caf50' }}>{v}</span>,
    },
    {
      title: '平均耗时', dataIndex: 'avg_elapsed_ms', align: 'right', width: 90,
      render: (v) => v ? `${Number(v).toFixed(0)}ms` : '--',
    },
    { title: '最后运行', dataIndex: 'last_run', render: (v) => fmtTime(v) },
  ]

  const jobs: any[] = scheduler?.jobs ?? []
  const jobCols: ColumnsType<any> = [
    { title: 'Job ID', dataIndex: 'id', ellipsis: true },
    { title: '名称', dataIndex: 'name', ellipsis: true },
    { title: '下次运行', dataIndex: 'next_run_time', render: (v) => fmtTime(v) },
    { title: 'Trigger', dataIndex: 'trigger', ellipsis: true },
  ]

  const tlRows: any[] = (timeline?.series ?? []).map((s: any) => {
    const lastMs = s.avg_ms?.filter((v: any) => v != null).slice(-1)[0]
    return { module: s.module, last_avg_ms: lastMs, label: timeline?.labels?.slice(-1)[0] }
  })
  const tlCols: ColumnsType<any> = [
    { title: '模块', dataIndex: 'module' },
    { title: '最新时段', dataIndex: 'label', width: 80 },
    {
      title: '平均耗时', dataIndex: 'last_avg_ms', align: 'right',
      render: (v) => v != null ? `${Number(v).toFixed(0)}ms` : '--',
    },
  ]

  const oc = orchestrator ?? {}

  return (
    <div>
      {/* 总体健康状态 */}
      <Card
        size="small"
        style={{ ...cardStyle, marginBottom: 12 }}
        headStyle={headStyle}
        title={
          <span>
            <StatusDot ok={overall} />
            系统健康状态
            <Tag color={overall ? 'green' : modules.length === 0 ? 'default' : 'orange'} style={{ marginLeft: 8 }}>
              {modules.length === 0 ? '无数据' : overall ? 'HEALTHY' : 'DEGRADED'}
            </Tag>
          </span>
        }
        extra={<Button size="small" onClick={load}>刷新</Button>}
      >
        <Table
          dataSource={modules}
          columns={modCols}
          rowKey="module"
          size="small"
          pagination={false}
          locale={{ emptyText: '暂无运行记录' }}
        />
      </Card>

      <Row gutter={[12, 12]} style={{ marginBottom: 12 }}>
        {/* 调度器状态 */}
        <Col span={12}>
          <Card title="APScheduler 调度器" size="small" style={cardStyle} headStyle={headStyle}>
            <KV
              label="状态"
              value={<Tag color={scheduler?.running ? 'green' : 'red'}>{scheduler?.running ? '运行中' : '已停止'}</Tag>}
            />
            <KV label="Job 数量" value={jobs.length} />
            {jobs.length > 0 && (
              <Table
                dataSource={jobs}
                columns={jobCols}
                rowKey="id"
                size="small"
                pagination={false}
                scroll={{ y: 180 }}
                style={{ marginTop: 8 }}
              />
            )}
          </Card>
        </Col>

        {/* 编排器状态 */}
        <Col span={12}>
          <Card title="Trading Orchestrator" size="small" style={cardStyle} headStyle={headStyle}>
            <KV
              label="状态"
              value={<Tag color={oc.is_running ? 'green' : 'default'}>{oc.is_running ? '运行中' : '空闲'}</Tag>}
            />
            <KV label="上次运行" value={fmtTime(oc.last_run_time ?? oc.last_run)} />
            <KV label="本交易日" value={oc.market_open_today != null ? (oc.market_open_today ? '开市' : '休市') : '--'} />
            <KV label="执行轮次" value={oc.cycle_count ?? oc.total_cycles} />
            {oc.last_error && (
              <div className="service-error-box">{oc.last_error}</div>
            )}
            {Object.keys(oc)
              .filter(k => !['is_running', 'last_run_time', 'last_run', 'market_open_today', 'cycle_count', 'total_cycles', 'last_error'].includes(k))
              .slice(0, 6)
              .map(k => (
                <KV key={k} label={k} value={String((oc as any)[k] ?? '--')} />
              ))
            }
          </Card>
        </Col>
      </Row>

      {/* 耗时趋势 */}
      <Card title="模块耗时趋势（最新时段）" size="small" style={cardStyle} headStyle={headStyle}>
        {tlRows.length > 0 ? (
          <Table
            dataSource={tlRows}
            columns={tlCols}
            rowKey="module"
            size="small"
            pagination={false}
          />
        ) : (
          <div className="service-empty">暂无趋势数据</div>
        )}
      </Card>
    </div>
  )
}