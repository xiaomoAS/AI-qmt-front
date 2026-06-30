import React, { useEffect, useRef, useState, useCallback } from 'react'
import {
  Card, Table, Tag, Button, Space, Input,
  Spin, Typography, message, Collapse, Form, InputNumber,
  Modal, Select,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import {
  getStrategyCurrentProfile, getStrategyProfiles, getStrategyCode,
  createStrategyDraft, approveStrategyProfile,
  runBacktest, getBacktestStatus, getBacktestResult,
  getAgentConversations, getAgentConversation,
  deleteAgentConversation,
} from '../../api'
import { fmtNum, fmtTime } from '../../utils/format'
import { useThemeToken } from '../../components/app-layout/theme'
import './index.less'

const { Text } = Typography
const { Panel } = Collapse

const RUNNER_META: Record<string, { label: string; file: string; section: string; color: string }> = {
  market:  { label: 'MarketRunner',  file: 'market_runner.py',  section: 'market_params',  color: '#4fc3f7' },
  stock:   { label: 'StockRunner',   file: 'stock_runner.py',   section: 'stock_params',   color: '#4caf50' },
  trading: { label: 'TradingRunner', file: 'trading_runner.py', section: 'trading_params', color: '#ff9800' },
}

const SUMMARY_KEYS: Record<string, string[]> = {
  market_params:  ['ma_short', 'ma_mid', 'ma_long', 'bull_threshold', 'bear_mild_threshold', 'confidence_cap'],
  stock_params:   ['max_watchlist', 'max_scan', 'momentum_window', 'weight_momentum', 'weight_above_ma'],
  trading_params: ['ma_short', 'ma_mid', 'close_loss_threshold', 'trailing_stop_trigger', 'max_daily_new_positions'],
}

const STRATEGY_PCT_KEYS = new Set([
  'stop_loss_pct', 'trailing_stop_trigger', 'trailing_stop_pct', 'max_drawdown_pct',
  'daily_loss_limit_pct', 'reduce_target_pct', 'max_single_position_pct',
  'concentration_limit_pct', 'sector_max_pct', 'bull_max_pos', 'bull_weak_max_pos',
  'range_max_pos', 'bear_mild_max_pos', 'bear_max_pos',
])

function fmtParamVal(key: string, value: any): string {
  if (typeof value === 'number' && STRATEGY_PCT_KEYS.has(key)) {
    return (value * 100).toFixed(2).replace(/\.?0+$/, '') + '%'
  }
  if (typeof value === 'number') {
    return Number.isInteger(value) ? String(value) : value.toFixed(4).replace(/0+$/, '').replace(/\.$/, '')
  }
  return String(value ?? '')
}

// ─── 策略参数展示区 ───────────────────────────────────
function ParamSection({
  runnerKey, params, onViewCode,
}: {
  runnerKey: string
  params: Record<string, any>
  onViewCode: (key: string) => void
}) {
  const meta = RUNNER_META[runnerKey]
  const summaryKeys = SUMMARY_KEYS[meta.section] ?? []
  const sectionParams = params[meta.section] ?? {}

  const headerExtra = (
    <Button size="small" onClick={(e) => { e.stopPropagation(); onViewCode(runnerKey) }}>
      查看代码
    </Button>
  )

  return (
    <Collapse ghost>
      <Panel
        key={runnerKey}
        header={
          <span>
            <span className="so-param-dot" style={{ background: meta.color }} />
            <strong>{runnerKey === 'market' ? '大盘参数' : runnerKey === 'stock' ? '选股参数' : '交易参数'}</strong>
            <Tag style={{ marginLeft: 8, fontSize: 10 }}>{meta.label}</Tag>
          </span>
        }
        extra={headerExtra}
      >
       <div className="so-param-summary">
          {summaryKeys.filter(k => sectionParams[k] !== undefined).map(k => (
            <span key={k}>
              <span className="so-param-summary-key">{k}: </span>
              <span className="so-param-summary-val">{fmtParamVal(k, sectionParams[k])}</span>
            </span>
          ))}
        </div>
        <div className="so-param-grid">
          {Object.entries(sectionParams).map(([k, v]) => (
            <div key={k}>
              <span className="so-param-grid-key">{k}: </span>
              <span className="so-param-grid-val">{fmtParamVal(k, v as any)}</span>
            </div>
          ))}
        </div>
      </Panel>
    </Collapse>
  )
}

// ─── 风控/分仓参数表单 ────────────────────────────────
function RiskPositionForm({
  params,
  onChange,
}: {
  params: Record<string, any>
  onChange: (section: string, key: string, val: number) => void
}) {
  const tk = useThemeToken()
  const risk = params.risk_params ?? {}
  const pos  = params.position_params ?? {}
  const pct = (v: any) => v != null ? +(v * 100).toFixed(4) : undefined

  const riskFields = [
    { key: 'stop_loss_pct',          label: '止损线 (%)',         min: 1,  max: 30, step: 0.5 },
    { key: 'trailing_stop_trigger',  label: '跟踪止盈触发 (%)',   min: 5,  max: 50, step: 1 },
    { key: 'trailing_stop_pct',      label: '跟踪止盈回撤 (%)',   min: 3,  max: 20, step: 0.5 },
    { key: 'max_drawdown_pct',       label: '最大回熔断 (%)',   min: 3,  max: 20, step: 0.5 },
    { key: 'time_stop_days',         label: '时间止损 (天)',       min: 5,  max: 60, step: 1, noPct: true },
    { key: 'daily_loss_limit_pct',   label: '单日亏损上限 (%)',   min: 1,  max: 10, step: 0.5 },
  ]
  const posFields = [
    { key: 'max_single_position_pct', label: '单只最大仓位 (%)', min: 5,  max: 30, step: 1 },
    { key: 'concentration_limit_pct', label: '集中度上限 (%)',   min: 10, max: 40, step: 1 },
    { key: 'max_daily_new_positions', label: '每日最大新开仓',   min: 1,  max: 10, step: 1, noPct: true },
    { key: 'sector_max_pct',          label: '行业集中度上限 (%)',min: 20, max: 50, step: 1 },
  ]

  return (
    <div className="so-risk">
      <div className="so-risk__section-title">风控参数</div>
      <div className="so-risk__grid">
        {riskFields.map(f => (
          <Form.Item key={f.key} label={<span className="so-param-grid-key">{f.label}</span>} style={{ margin: 0 }}>
            <InputNumber
              size="small"
              min={f.min} max={f.max} step={f.step}
              defaultValue={(f as any).noPct ? risk[f.key] : pct(risk[f.key])}
              style={{ width: '100%', background: tk.bgPrimary, borderColor: tk.border, color: tk.textPrimary }}
              onChange={v => { if (v != null) onChange('risk', f.key, (f as any).noPct ? v : v / 100) }}
            />
          </Form.Item>
        ))}
      </div>
      <div className="so-risk__section-title">分仓参数</div>
      <div className="so-risk__grid">
        {posFields.map(f => (
          <Form.Item key={f.key} label={<span className="so-param-grid-key">{f.label}</span>} style={{ margin: 0 }}>
            <InputNumber
              size="small"
              min={f.min} max={f.max} step={f.step}
              defaultValue={(f as any).noPct ? pos[f.key] : pct(pos[f.key])}
              style={{ width: '100%', background: tk.bgPrimary, borderColor: tk.border, color: tk.textPrimary }}
              onChange={v => { if (v != null) onChange('position', f.key, (f as any).noPct ? v : v / 100) }}
            />
          </Form.Item>
        ))}
      </div>
    </div>
  )
}

// ─── 代码查看器（Modal）────────────────────────────────
function CodeViewerModal({
  runnerKey, onClose,
}: {
  runnerKey: string | null
  onClose: () => void
}) {
  const [code, setCode]       = useState('')
  const [loading, setLoading] = useState(false)
  const tk = useThemeToken()

  useEffect(() => {
    if (!runnerKey) return
    setLoading(true)
    getStrategyCode(runnerKey).then((r: any) => {
      setCode(r?.content ?? '// 无法加载')
    }).catch(() => setCode('// 加载失败')).finally(() => setLoading(false))
  }, [runnerKey])

  const meta = runnerKey ? RUNNER_META[runnerKey] : null

  return (
    <Modal
      open={!!runnerKey}
      onCancel={onClose}
      footer={null}
      width={800}
      title={<span style={{ color: tk.textPrimary }}>{meta?.label} — {meta?.file}</span>}
      style={{ background: tk.bgCard, border: `1px solid ${tk.border}` }}
      styles={{ header: { background: tk.bgCard, borderBottom: `1px solid ${tk.border}` } }}
    >
      {loading ? <Spin /> : <pre className="so-code-pre">{code}</pre>}
    </Modal>
  )
}

// ─── AI 策略顾问（SSE 流式）──────────────────────────
function AIAdvisor() {
  const tk = useThemeToken()
  const [msgs, setMsgs] = useState<{ role: string; content: string }[]>([
    { role: 'ai', content: '你好！我是策略优化 Agent。你可以向我描述策略调整需求，例如："分析一下当前策略的绩效表现"、"帮我优化风控参数"。我会自动调用工具获取数据并给出建议。' },
  ])
  const [input, setInput]                 = useState('')
  const [loading, setLoading]             = useState(false)
  const [convId, setConvId]               = useState<string | null>(null)
  const [conversations, setConversations] = useState<any[]>([])
  const [showManage, setShowManage]       = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)

  const scrollBottom = () => setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50)

  const loadConvs = useCallback(async () => {
    try {
      const r: any = await getAgentConversations()
      setConversations(r?.conversations ?? [])
    } catch { /* ignore */ }
  }, [])

  useEffect(() => { loadConvs() }, [loadConvs])

  const startNew = () => {
    setConvId(null)
    setMsgs([{ role: 'ai', content: '新对话已开始。请描述你的策略调整需求。' }])
  }

  const switchConv = async (id: string) => {
    try {
      const r: any = await getAgentConversation(id)
      setConvId(id)
      const history = (r?.messages ?? []).map((m: any) => ({ role: m.role === 'assistant' ? 'ai' : m.role, content: m.content }))
      setMsgs(history.length > 0 ? history : [{ role: 'ai', content: '对话为空，请开始提问。' }])
      scrollBottom()
    } catch { message.error('切换对话失败') }
  }

  const send = async () => {
    const text = input.trim()
    if (!text || loading) return
    setInput('')
    setMsgs(prev => [...prev, { role: 'user', content: text }])
    setLoading(true)
    const isFirstMsg = !convId
    const aiMsgIndex = { current: -1 }

    setMsgs(prev => {
      aiMsgIndex.current = prev.length
      return [...prev, { role: 'ai', content: '▍' }]
    })

    try {
      const response = await fetch('/api/agent/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, history: [], conversation_id: convId ?? '' }),
      })

      if (!response.ok) {
        let errBody = ''
        try { errBody = await response.text() } catch { /* ignore */ }
        throw new Error(`HTTP ${response.status}${errBody ? ': ' + errBody.slice(0, 200) : ''}`)
      }

      const reader = response.body!.getReader()
      const decoder = new TextDecoder()
      let sseBuffer = ''
      let tokenBuffer = ''
      let gotDone = false

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        sseBuffer += decoder.decode(value, { stream: true })
        const lines = sseBuffer.split('\n')
        sseBuffer = lines.pop() ?? ''

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue
          const raw = line.slice(6)
          if (raw === '[DONE]') { gotDone = true; continue }
          let event: any
          try { event = JSON.parse(raw) } catch { continue }

          if (event.type === 'conversation') {
            setConvId(event.conversation_id)
            if (isFirstMsg) setTimeout(loadConvs, 3000)
          } else if (event.type === 'thinking') {
            tokenBuffer = ''
            setMsgs(prev => { const n = [...prev]; n[aiMsgIndex.current] = { role: 'ai', content: '🤔 正在思考...' }; return n })
          } else if (event.type === 'executing') {
            tokenBuffer = ''
            setMsgs(prev => { const n = [...prev]; n[aiMsgIndex.current] = { role: 'ai', content: `⚙️ 正在调用 ${event.tool}...` }; return n })
          } else if (event.type === 'token') {
            tokenBuffer += event.content
            setMsgs(prev => { const n = [...prev]; n[aiMsgIndex.current] = { role: 'ai', content: tokenBuffer }; return n })
          } else if (event.type === 'done') {
            gotDone = true
            setMsgs(prev => { const n = [...prev]; n[aiMsgIndex.current] = { role: 'ai', content: tokenBuffer || event.reply || '' }; return n })
          } else if (event.type === 'error') {
            gotDone = true
            throw new Error(event.message || event.error || 'Agent 返回错误')
          }
        }
      }

      if (!gotDone) {
        setMsgs(prev => {
          const n = [...prev]
          const cur = n[aiMsgIndex.current]
          if (!cur || cur.content === '▍' || cur.content.endsWith('...')) {
            n[aiMsgIndex.current] = { role: 'ai', content: tokenBuffer || '（响应为空，请检查后端日志）' }
          }
          return n
        })
      }
    } catch (e: any) {
      setMsgs(prev => {
        const n = [...prev]
        n[aiMsgIndex.current] = { role: 'ai', content: '❌ 调用失败: ' + (e?.message ?? String(e)) }
        return n
      })
    } finally {
      setLoading(false)
      scrollBottom()
    }
  }
  const delConv = async (id: string) => {
    await deleteAgentConversation(id).catch(() => message.error('删除失败'))
    if (id === convId) startNew()
    loadConvs()
  }

  return (
    <div>
      <div className="so-ai-controls">
        <Button size="small" onClick={startNew}>+ 新对话</Button>
        <Select
          size="small"
          style={{ flex: 1, maxWidth: 300 }}
          value={convId ?? ''}
          onChange={v => v ? switchConv(v) : startNew()}
          options={[
            { value: '', label: '-- 选择对话 --' },
            ...conversations.map(c => ({
              value: c.id,
              label: (c.title || '新对话') + (c.updated_at ? ` (${new Date(c.updated_at).toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' })})` : ''),
            })),
          ]}
        />
        <Button size="small" onClick={() => setShowManage(true)}>⋮ 管理</Button>
      </div>

      <div className="so-ai-messages">
        {msgs.map((m, i) => (
          <div key={i} style={{ marginBottom: 10, textAlign: m.role === 'user' ? 'right' : 'left' }}>
            <div className={`so-ai-bubble so-ai-bubble--${m.role === 'user' ? 'user' : m.content.startsWith('❌') ? 'err' : 'ai'}`}>
              {m.content}
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      <div className="so-ai-input-row">
        <Input
          value={input}
          onChange={e => setInput(e.target.value)}
          onPressEnter={send}
          placeholder="输入策略调整需求，回车发送..."
          style={{ background: tk.bgPrimary, borderColor: tk.border, color: tk.textPrimary }}
          disabled={loading}
        />
        <Button type="primary" onClick={send} loading={loading}>发送</Button>
      </div>

      <Modal
        open={showManage}
        onCancel={() => setShowManage(false)}
        footer={null}
        title="管理对话"
        style={{ background: tk.bgCard }}
        styles={{ header: { background: tk.bgCard, borderBottom: `1px solid ${tk.border}` } }}
      >
        {conversations.length === 0 ? (
          <div className="so-conv-empty">暂无对话记录</div>
        ) : conversations.map(c => (
          <div key={c.id} className="so-conv-row">
            <div className="so-conv-row__title">{c.title || '新对话'}</div>
            <div className="so-conv-row__date">{c.updated_at ? new Date(c.updated_at).toLocaleDateString('zh-CN') : ''}</div>
            <Button size="small" onClick={() => { switchConv(c.id); setShowManage(false) }}>打开</Button>
            <Button size="small" danger onClick={() => delConv(c.id)}>删除</Button>
          </div>
        ))}
      </Modal>
    </div>
  )
}

// ─── 版本历史 ────────────────────────────────────────
function VersionHistory({ onBacktest }: { onBacktest: (id: number) => void }) {
  const [profiles, setProfiles] = useState<any[]>([])
  const [loading, setLoading]   = useState(true)

  const load = useCallback(() => {
    setLoading(true)
    getStrategyProfiles().then((r: any) => {
      setProfiles(Array.isArray(r) ? r : r?.items ?? [])
    }).catch(() => {}).finally(() => setLoading(false))
  }, [])

  useEffect(() => { load() }, [load])

  const STATUS_LABELS: Record<string, string> = {
    active: '生效中', candidate: '待回测', backtesting: '回测中',
    activatable: '可激活', archived: '已归档', rejected: '已拒绝',
  }
  const STATUS_COLORS: Record<string, string> = {
    active: 'green', candidate: 'blue', backtesting: 'processing',
    activatable: 'cyan', archived: 'default', rejected: 'red',
  }

  const cols: ColumnsType<any> = [
    {
      title: 'ID', dataIndex: 'profile_id', width: 60,
      render: v => <span className="so-version-id">{v}</span>,
    },
    { title: '名称', dataIndex: 'name', ellipsis: true, render: (v, r) => v || r.profile_id },
    {
      title: '状态', dataIndex: 'status', width: 80,
      render: v => <Tag color={STATUS_COLORS[v] ?? 'default'}>{STATUS_LABELS[v] ?? v}</Tag>,
    },
    { title: '创建时间', dataIndex: 'created_at', render: v => fmtTime(v), width: 130 },
    {
      title: '操作', width: 150,
      render: (_, r) => (
        <Space>
          <Button size="small" onClick={() => rollback(r.profile_id)}>回滚</Button>
          <Button size="small" type="dashed" onClick={() => onBacktest(Number(r.profile_id))}>回测</Button>
        </Space>
      ),
    },
  ]

  const rollback = async (id: string) => {
    const draftName = 'rollback-' + id + '-' + new Date().toISOString().slice(5, 16).replace(/[-T:]/g, '')
    try {
      await createStrategyDraft({ name: draftName, params: {}, base_profile_id: Number(id) })
      message.success('已创建回滚草稿')
      load()
    } catch { message.error('回滚失败') }
  }

  return (
    <Spin spinning={loading}>
      <Table dataSource={profiles} columns={cols} rowKey="profile_id" size="small" pagination={{ pageSize: 8 }} />
    </Spin>
  )
}

// ── 回测弹窗 ────────────────────────────────────────
function BacktestModal({
  open, profileId, onClose, onActivate,
}: {
  open: boolean
  profileId: number | null
  onClose: () => void
  onActivate: () => void
}) {
  const [startDate, setStartDate] = useState(() => {
    const d = new Date(); d.setFullYear(d.getFullYear() - 1); return d.toISOString().slice(0, 10)
  })
  const [endDate,   setEndDate]   = useState(() => new Date().toISOString().slice(0, 10))
  const [maxStocks, setMaxStocks] = useState(10)
  const [running,   setRunning]   = useState(false)
  const [status,    setStatus]    = useState('')
  const [result,    setResult]    = useState<any>(null)
  const pollRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const tk = useThemeToken()

   
  useEffect(() => {
    if (open) {
      setResult(null)
      setStatus('')
    }
    return () => { if (pollRef.current) clearTimeout(pollRef.current) }
  }, [open])

  const poll = async () => {
    const s: any = await getBacktestStatus().catch(() => null)
    if (!s) { setStatus('状态查询失败'); setRunning(false); return }
    if (s.status === 'running')  { setStatus('回测运行中...'); pollRef.current = setTimeout(poll, 2000); return }
    if (s.status === 'error')    { setStatus('回测失败: ' + (s.error ?? '未知')); setRunning(false); return }
    setStatus('回测已完成')
    setRunning(false)
    const data: any = await getBacktestResult().catch(() => null)
    if (data) setResult(data.report ?? data)
  }

  const runBT = async () => {
    setRunning(true)
    setStatus('正在启动回测...')
    setResult(null)
    const opts: any = { start_date: startDate, end_date: endDate, max_stocks: maxStocks }
    if (profileId) opts.profile_id = profileId
    try {
      await runBacktest(opts)
      setStatus('回测运行中...')
      poll()
    } catch {
      setStatus('启动失败')
      setRunning(false)
    }
  }

  const summary = result?.summary ?? {}
  const pct = (v: any) => v != null ? (v * 100).toFixed(2) + '%' : '--'

  const metrics = [
    { name: 'Calmar 比率',  value: summary.calmar_ratio != null ? Number(summary.calmar_ratio).toFixed(1) : '--' },
    { name: '最大回撤',     value: pct(summary.max_drawdown) },
    { name: '恢复期',       value: summary.max_drawdown_recovery_days != null ? summary.max_drawdown_recovery_days + '天' : '--' },
    { name: '总收益',       value: pct(summary.total_return) },
    { name: '年化收益',     value: pct(summary.annual_return) },
    { name: 'Sharpe',      value: fmtNum(summary.sharpe_ratio) },
    { name: 'Sortino',     value: fmtNum(summary.sortino_ratio) },
    { name: '胜率',         value: pct(summary.win_rate) },
    { name: '盈亏比',       value: fmtNum(summary.profit_factor) },
    { name: '总交易次数',   value: summary.total_trades ?? '--' },
    { name: '交易天数',     value: summary.trading_days ?? '--' },
  ]

  return (
    <Modal
      open={open}
      onCancel={onClose}
      title={profileId ? `回测 — 版本 ${profileId}` : '回测 — 当前策略'}
      width={700}
      footer={
        <Space>
          {result && <Button type="primary" onClick={onActivate}>激活此版本</Button>}
          <Button onClick={onClose}>关闭</Button>
        </Space>
      }
      style={{ background: tk.bgCard }}
      styles={{ header: { background: tk.bgCard, borderBottom: `1px solid ${tk.border}` } }}
    >
      <div className="so-bt-controls">
        <div>
          <div className="so-bt-date-label">开始日期</div>
          <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="so-bt-date-input" />
        </div>
        <div>
          <div className="so-bt-date-label">结束日期</div>
          <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className="so-bt-date-input" />
        </div>
        <div>
          <div className="so-bt-date-label">股票数量</div>
          <InputNumber min={1} max={100} value={maxStocks} onChange={v => setMaxStocks(v ?? 10)} size="small" style={{ width: 80 }} />
        </div>
        <Button type="default" onClick={runBT} loading={running}>运行回测</Button>
      </div>

      {status && <div className="so-bt-status">{status}</div>}

      {result && (
        <div className="so-bt-metrics">
          {metrics.map(m => (
            <div key={m.name} className="so-bt-metric-card">
              <div className="so-bt-metric-label">{m.name}</div>
              <div className="so-bt-metric-value">{m.value}</div>
            </div>
          ))}
        </div>
      )}
    </Modal>
  )
}

// ─── 主页面 ──────────────────────────────────────────
export default function StrategyOpt() {
  const tk = useThemeToken()
  const cardStyle = { background: tk.bgCard, border: `1px solid ${tk.border}` }
  const headStyle = { borderBottom: `1px solid ${tk.border}`, color: tk.textPrimary }

  const [stratData,    setStratData]    = useState<any>(null)
  const [loading,      setLoading]      = useState(true)
  const [editedParams, setEditedParams] = useState<Record<string, any>>({})
  const [hasChanges,   setHasChanges]   = useState(false)
  const [codeRunner,   setCodeRunner]   = useState<string | null>(null)
  const [btOpen,       setBtOpen]       = useState(false)
  const [btProfileId,  setBtProfileId]  = useState<number | null>(null)
  const [submitting,   setSubmitting]   = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    const data: any = await getStrategyCurrentProfile().catch(() => null)
    setStratData(data)
    setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])

  const onParamChange = (section: string, key: string, val: number) => {
    setEditedParams(prev => {
      const k = section + '_params'
      return { ...prev, [k]: { ...(prev[k] ?? {}), [key]: val } }
    })
    setHasChanges(true)
  }

  const submitChanges = async () => {
    if (!hasChanges) { message.info('没有待提交的变更'); return }
    setSubmitting(true)
    const draftName = 'edit-' + new Date().toISOString().slice(5, 16).replace(/[-T:]/g, '')
    try {
      await createStrategyDraft({ name: draftName, params: editedParams })
      message.success('变更已提交')
      setEditedParams({})
      setHasChanges(false)
      setBtOpen(true)
      load()
    } catch (e: any) {
      message.error('提交失败: ' + (e?.message ?? '未知错误'))
    } finally {
      setSubmitting(false)
    }
  }

  const revertChanges = () => {
    setEditedParams({})
    setHasChanges(false)
    message.success('已撤销所有变更')
  }

  const openBacktest = (profileId?: number) => {
    setBtProfileId(profileId ?? null)
    setBtOpen(true)
  }

  const handleActivate = async () => {
    const profiles = (await getStrategyProfiles().catch(() => [])) as any[]
    const candidate = profiles.find((p: any) => p.status === 'activatable')
    if (!candidate) { message.info('没有可激活的版本'); return }
    await approveStrategyProfile(candidate.profile_id).catch(() => message.error('激活失败'))
    message.success('版本已激活')
    setBtOpen(false)
    load()
  }

  const params    = stratData?.params ?? {}
  const stratName = stratData?.name ?? stratData?.profile_id ?? '--'

  return (
    <Spin spinning={loading}>
      <div className="so-title-bar">
        <span className="so-title-bar__name">当前策略:</span>
        <span className="so-title-bar__value">{stratName}</span>
        <Tag color="green">active</Tag>
      </div>

      <Card title="策略模块" size="small" style={{ ...cardStyle, marginBottom: 14 }} headStyle={headStyle}>
        {(['market', 'stock', 'trading'] as const).map(key => (
          <ParamSection key={key} runnerKey={key} params={params} onViewCode={k => setCodeRunner(k)} />
        ))}
        <RiskPositionForm params={params} onChange={onParamChange} />
      </Card>

      <div className="so-actions">
        <Button type="primary" disabled={!hasChanges} loading={submitting} onClick={submitChanges}>提交变更</Button>
        <Button danger onClick={revertChanges}>撤销变更</Button>
        <Button onClick={() => openBacktest()}>发起回测</Button>
        {hasChanges && <Text className="so-warn">⚠ 有未提交变更</Text>}
      </div>

      <Card
        title={<span>AI 策略顾问 <Tag color="blue" style={{ fontSize: 10, marginLeft: 6 }}>ReAct Agent</Tag></span>}
        size="small"
        style={{ ...cardStyle, marginBottom: 14 }}
        headStyle={headStyle}
      >
        <AIAdvisor />
      </Card>

      <Card title="版本历史" size="small" style={cardStyle} headStyle={headStyle}>
        <VersionHistory onBacktest={openBacktest} />
      </Card>

      <CodeViewerModal runnerKey={codeRunner} onClose={() => setCodeRunner(null)} />

      <BacktestModal
        open={btOpen}
        profileId={btProfileId}
        onClose={() => setBtOpen(false)}
        onActivate={handleActivate}
      />
    </Spin>
  )
}