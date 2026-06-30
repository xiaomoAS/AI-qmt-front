import React, { useEffect, useState } from 'react'
import { Layout, Menu, Badge, Button, Space, Typography, Tag, message, Switch, ConfigProvider, theme as antTheme } from 'antd'
import { useNavigate, useLocation } from 'react-router-dom'
import {
  DashboardOutlined,
  FundOutlined,
  RocketOutlined,
  ExperimentOutlined,
  MonitorOutlined,
  PlayCircleOutlined,
  ReloadOutlined,
  BulbOutlined,
} from '@ant-design/icons'
import { getStatus, getPortfolio, runPipeline } from '../../api'
import { fmtCNY, fmtPct } from '../../utils/format'
import { DARK_TOKEN, LIGHT_TOKEN, ThemeContext, useTheme } from './theme'
import './index.less'

const { Header, Sider, Content } = Layout
const { Text } = Typography

const NAV_ITEMS = [
  { key: '/',              label: '总览',    icon: <DashboardOutlined /> },
  { key: '/positions',     label: '当前持仓', icon: <FundOutlined /> },
  { key: '/strategy-run',  label: '策略运行', icon: <RocketOutlined /> },
  { key: '/strategy-opt',  label: '策略优化', icon: <ExperimentOutlined /> },
  { key: '/service',       label: '服务状态', icon: <MonitorOutlined /> },
]

interface AppLayoutProps { children: React.ReactNode }

function AppLayoutInner({ children }: AppLayoutProps) {
  const navigate  = useNavigate()
  const location  = useLocation()
  const { isDark, toggleTheme } = useTheme()
  const tk = isDark ? DARK_TOKEN : LIGHT_TOKEN

  const [status,    setStatus]    = useState<any>(null)
  const [portfolio, setPortfolio] = useState<any>(null)
  const [running,   setRunning]   = useState(false)

  const fetchHeader = async () => {
    try {
      const [s, p] = await Promise.all([getStatus(), getPortfolio()])
      setStatus(s)
      setPortfolio(p)
    } catch (e) {
      console.log(e)
    }
  }

  useEffect(() => {
    fetchHeader()
    const t = setInterval(fetchHeader, 10000)
    return () => clearInterval(t)
  }, [])

  const handleRun = async () => {
    setRunning(true)
    try {
      await runPipeline()
      message.success('流水线已触发')
    } catch { message.error('触发失败') }
    finally { setRunning(false) }
  }

  const isHalted   = status?.is_halted
  const selectedKey = NAV_ITEMS.find(i => i.key === location.pathname)?.key ?? '/'

  return (
    <Layout className="app-layout">
      <Header className="app-header">
        <Space size={16}>
         <Text className="app-header__title">量化交易平台</Text>
          <Tag className="app-header__tag" color={isDark ? 'blue' : 'geekblue'}>
            v{status?.version ?? '0.3.0'}
          </Tag>
          {isHalted
            ? <Badge status="error"   text={<Text className="app-header__status t-error">已熔断</Text>} />
            : <Badge status="success" text={<Text className="app-header__status t-success">运行中</Text>} />
          }
        </Space>

        <Space size={16}>
          {portfolio && (
            <>
              <Text className="app-header__asset-label">
                总资产 <Text className="app-header__asset-value">{fmtCNY(portfolio.total_asset)}</Text>
              </Text>
              <Text className="app-header__asset-label">
                仓位 <Text className="app-header__asset-value">{fmtPct(portfolio.position_ratio)}</Text>
              </Text>
            </>
          )}

          <Space size={6}>
            <BulbOutlined
              className="app-header__theme-icon"
              style={{ color: isDark ? tk.textMuted : '#f59e0b' }}
            />
            <Switch
              size="small"
              checked={isDark}
              onChange={toggleTheme}
              checkedChildren="暗"
              unCheckedChildren="亮"
            />
          </Space>

          <Button size="small" icon={<ReloadOutlined />} onClick={fetchHeader}>刷新</Button>
          <Button size="small" type="primary" icon={<PlayCircleOutlined />} loading={running} onClick={handleRun}>
            运行
          </Button>
        </Space>
      </Header>

      <Layout>
        <Sider width={160} className="app-sider">
          <Menu
            className="app-sider__menu"
            mode="inline"
            selectedKeys={[selectedKey]}
            items={NAV_ITEMS}
            onClick={({ key }) => navigate(key)}
          />
        </Sider>

        <Content className="app-content">
          {children}
        </Content>
      </Layout>
    </Layout>
  )
}

export default function AppLayout({ children }: AppLayoutProps) {
  const [isDark, setIsDark] = useState<boolean>(() => {
    const saved = localStorage.getItem('qmt-theme')
    return saved !== null ? saved === 'dark' : true
  })

  const toggleTheme = () => {
    setIsDark(prev => {
      const next = !prev
      localStorage.setItem('qmt-theme', next ? 'dark' : 'light')
      return next
    })
  }

  useEffect(() => {
    const t    = isDark ? DARK_TOKEN : LIGHT_TOKEN
    const root = document.documentElement
    root.style.setProperty('--bg-primary',   t.bgPrimary)
    root.style.setProperty('--bg-card',      t.bgCard)
    root.style.setProperty('--bg-secondary', t.bgSurface)
    root.style.setProperty('--border',       t.border)
    root.style.setProperty('--text-primary', t.textPrimary)
    root.style.setProperty('--text-muted',   t.textMuted)
    root.style.setProperty('--accent',       t.accent)
  }, [isDark])

  const tk = isDark ? DARK_TOKEN : LIGHT_TOKEN

  return (
    <ThemeContext.Provider value={{ isDark, toggleTheme }}>
      <ConfigProvider
        theme={{
          algorithm: isDark ? antTheme.darkAlgorithm : antTheme.defaultAlgorithm,
          token: {
            colorPrimary:       tk.accent,
            colorBgContainer:   tk.bgCard,
            colorBgElevated:    tk.bgSurface,
            colorBgLayout:      tk.bgPrimary,
            colorBorder:        isDark ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.15)',
            colorText:          tk.textPrimary,
            colorTextSecondary: isDark ? '#a0a0a0' : '#666666',
            borderRadius:       6,
          },
        }}
      >
        <AppLayoutInner>{children}</AppLayoutInner>
      </ConfigProvider>
    </ThemeContext.Provider>
  )
}