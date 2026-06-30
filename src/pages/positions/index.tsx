import React, { useEffect, useState } from 'react'
import { Card, Table, Row, Col, Tag, Spin } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { getPortfolio, getOrders, getTrades } from '../../api'
import { fmtCNY, fmtPct, pnlColor } from '../../utils/format'
import { useThemeToken } from '../../components/app-layout/theme'
import './index.less'

export default function Positions() {
  const tk = useThemeToken()
  const cardStyle = { background: tk.bgCard, border: `1px solid ${tk.border}` }
  const headStyle = { borderBottom: `1px solid ${tk.border}`, color: tk.textPrimary }

  const [portfolio, setPortfolio] = useState<any>(null)
  const [orders, setOrders]       = useState<any[]>([])
  const [trades, setTrades]       = useState<any[]>([])
  const [loading, setLoading]     = useState(true)

  useEffect(() => {
    const load = async () => {
      try {
        const [p, o, t] = await Promise.all([getPortfolio(), getOrders(), getTrades()])
        setPortfolio(p)
        setOrders(Array.isArray(o) ? o : [])
        setTrades(Array.isArray(t) ? t : [])
      } finally {
        setLoading(false)
      }
    }
    load()
    const t = setInterval(load, 10000)
    return () => clearInterval(t)
  }, [])

  if (loading) return <Spin className="page-loading" />

  const positions: any[] = portfolio?.positions ?? []
  const totalAsset = portfolio?.total_asset ?? 0

  const posColumns: ColumnsType<any> = [
    {
      title: '代码', dataIndex: 'stock_code', width: 80,
      render: (v) => <span className="t-code">{v}</span>,
    },
    { title: '名称', dataIndex: 'stock_name', width: 90 },
    { title: '数量', dataIndex: 'volume', align: 'right', width: 80 },
    { title: '成本价', dataIndex: 'avg_cost', align: 'right', render: (v) => fmtCNY(v) },
    { title: '市值', dataIndex: 'market_value', align: 'right', render: (v) => fmtCNY(v) },
    {
      title: '权重', align: 'right', width: 80,
      render: (_: any, r: any) => totalAsset > 0 ? fmtPct(r.market_value / totalAsset) : '--',
    },
    {
      title: '浮动盈亏', dataIndex: 'unrealized_pnl', align: 'right',
      render: (v) => <span style={{ color: pnlColor(v) }}>{fmtCNY(v)}</span>,
    },
    {
      title: '盈亏%', dataIndex: 'unrealized_pnl_pct', align: 'right',
      render: (v) => <span style={{ color: pnlColor(v) }}>{fmtPct(v)}</span>,
    },
  ]

  const orderColumns: ColumnsType<any> = [
    { title: '时间', dataIndex: 'created_at', width: 150, render: (v) => v?.slice(0, 19) ?? '--' },
    { title: '代码', dataIndex: 'stock_code', width: 80 },
    {
      title: '方向', dataIndex: 'side', width: 60,
      render: (v) => <Tag color={v === 'buy' ? 'green' : 'red'}>{v === 'buy' ? '买入' : '卖出'}</Tag>,
    },
    { title: '价格', dataIndex: 'price', align: 'right', render: (v) => fmtCNY(v) },
    { title: '数量', dataIndex: 'volume', align: 'right' },
    { title: '状态', dataIndex: 'status', render: (v) => <Tag>{v}</Tag> },
  ]

  const tradeColumns: ColumnsType<any> = [
    { title: '时间', dataIndex: 'traded_at', width: 150, render: (v) => v?.slice(0, 19) ?? '--' },
    { title: '代码', dataIndex: 'stock_code', width: 80 },
    {
      title: '方向', dataIndex: 'side', width: 60,
      render: (v) => <Tag color={v === 'buy' ? 'green' : 'red'}>{v === 'buy' ? '买入' : '卖出'}</Tag>,
    },
    { title: '价格', dataIndex: 'price', align: 'right', render: (v) => fmtCNY(v) },
    { title: '数量', dataIndex: 'volume', align: 'right' },
    { title: '金额', dataIndex: 'amount', align: 'right', render: (v) => fmtCNY(v) },
  ]

  return (
    <div>
      {/* 持仓表格 */}
      <Card
        title={<span>当前持仓 <Tag color="blue">{positions.length}</Tag></span>}
        size="small"
        style={{ ...cardStyle, marginBottom: 12 }}
        headStyle={headStyle}
      >
        <Table
          dataSource={positions}
          columns={posColumns}
          rowKey="stock_code"
          size="small"
          pagination={false}
          locale={{ emptyText: '暂无持仓' }}
        />
      </Card>

      {/* 仓位分配 */}
      <Card title="仓位分配" size="small" style={{ ...cardStyle, marginBottom: 12 }} headStyle={headStyle}>
        <Row gutter={[16, 8]} style={{ marginBottom: 12 }}>
          {[
            { label: '已用仓位', v: fmtPct(portfolio?.position_ratio) },
            { label: '可用空间', v: fmtPct(1 - (portfolio?.position_ratio ?? 0)) },
            { label: '持仓数量', v: positions.length },
          ].map((item, i) => (
            <Col span={6} key={i}>
              <div className="positions-alloc__label">{item.label}</div>
              <div className="positions-alloc__value">{item.v}</div>
            </Col>
          ))}
        </Row>
        <div className="positions-bar">
          {positions.map((p: any, i: number) => {
            const pct = totalAsset > 0 ? (p.market_value / totalAsset) * 100 : 0
            const colors = ['#58a6ff', '#4caf50', '#ff9800', '#9c27b0', '#00bcd4', '#f44336']
            return (
              <div
                key={i}
                title={`${p.stock_name}: ${fmtPct(p.market_value / totalAsset)}`}
                style={{ width: `${pct}%`, background: colors[i % colors.length], minWidth: 2 }}
              />
            )
          })}
          <div className="positions-bar__cash" title={`现金: ${fmtPct(1 - (portfolio?.position_ratio ?? 0))}`} />
        </div>
      </Card>

      {/* 委托 & 成交 */}
      <Row gutter={[12, 12]}>
        <Col span={12}>
          <Card title="最近委托" size="small" style={cardStyle} headStyle={headStyle}>
            <Table
              dataSource={orders.slice(0, 20)}
              columns={orderColumns}
              rowKey={(_: any, i: any) => i}
              size="small"
              pagination={false}
              scroll={{ y: 260 }}
              locale={{ emptyText: '暂无委托' }}
            />
          </Card>
        </Col>
        <Col span={12}>
          <Card title="最近成交" size="small" style={cardStyle} headStyle={headStyle}>
            <Table
              dataSource={trades.slice(0, 20)}
              columns={tradeColumns}
              rowKey={(_: any, i: any) => i}
              size="small"
              pagination={false}
              scroll={{ y: 260 }}
              locale={{ emptyText: '暂无成交' }}
            />
          </Card>
        </Col>
      </Row>
    </div>
  )
}