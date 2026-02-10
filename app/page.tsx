'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import { callAIAgent, extractText, type AIAgentResponse } from '@/lib/aiAgent'
import {
  getSchedule,
  getScheduleLogs,
  pauseSchedule,
  resumeSchedule,
  cronToHuman,
  type Schedule,
  type ExecutionLog,
} from '@/lib/scheduler'
import { cn } from '@/lib/utils'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Progress } from '@/components/ui/progress'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

import {
  FiActivity,
  FiTrendingUp,
  FiTrendingDown,
  FiClock,
  FiSettings,
  FiPlay,
  FiPause,
  FiRefreshCw,
  FiPlus,
  FiX,
  FiCheck,
  FiAlertTriangle,
  FiBarChart2,
  FiCalendar,
  FiMail,
  FiSave,
  FiChevronDown,
  FiChevronUp,
  FiLoader,
  FiInfo,
  FiTrash2,
  FiSearch,
  FiGrid,
  FiList,
  FiFileText,
  FiZap,
  FiGlobe,
  FiDollarSign,
} from 'react-icons/fi'

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const AGENT_ID = '698bba5a43f032105a61b3d9'
const SCHEDULE_ID = '698bba6bebe6fd87d1dcc0e5'

const LS_KEY_PORTFOLIO = 'stock-agent-portfolio'
const LS_KEY_EMAIL = 'stock-agent-email'
const LS_KEY_DAILY_ENABLED = 'stock-agent-daily-enabled'
const LS_KEY_SCHEDULE_TIME = 'stock-agent-schedule-time'
const LS_KEY_TIMEZONE = 'stock-agent-timezone'
const LS_KEY_HISTORY = 'stock-agent-history'
const LS_KEY_LAST_ANALYSIS = 'stock-agent-last-analysis'

const DEFAULT_PORTFOLIO = ['AAPL', 'GOOGL', 'MSFT', 'AMZN', 'TSLA']

const TIMEZONES = [
  { value: 'America/New_York', label: 'Eastern (ET)' },
  { value: 'America/Chicago', label: 'Central (CT)' },
  { value: 'America/Denver', label: 'Mountain (MT)' },
  { value: 'America/Los_Angeles', label: 'Pacific (PT)' },
  { value: 'America/Anchorage', label: 'Alaska (AKT)' },
  { value: 'Pacific/Honolulu', label: 'Hawaii (HT)' },
]

const HOURS = Array.from({ length: 24 }, (_, i) => i.toString().padStart(2, '0'))
const MINUTES = ['00', '15', '30', '45']

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface AnalysisEntry {
  id: string
  date: string
  report: string
  portfolio: string[]
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function renderMarkdown(text: string): string {
  if (!text) return ''

  // Clean up the text first
  let cleaned = text.trim()

  // Escape HTML entities
  cleaned = cleaned
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')

  // Split into lines for processing
  const lines = cleaned.split('\n')
  const outputLines: string[] = []
  let inList = false
  let listItems: string[] = []

  const flushList = () => {
    if (listItems.length > 0) {
      outputLines.push('<ul class="my-3 space-y-1 text-sm">')
      for (const item of listItems) {
        outputLines.push(item)
      }
      outputLines.push('</ul>')
      listItems = []
    }
    inList = false
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const trimmed = line.trim()

    // Empty line
    if (trimmed === '') {
      flushList()
      continue
    }

    // Horizontal rule
    if (/^-{3,}$/.test(trimmed)) {
      flushList()
      outputLines.push('<hr class="my-5 border-[hsl(220,15%,88%)]" />')
      continue
    }

    // Headings
    const h4Match = trimmed.match(/^#{4}\s+(.+)$/)
    if (h4Match) {
      flushList()
      outputLines.push(`<h4 class="text-sm font-semibold mt-5 mb-2 text-[hsl(220,20%,25%)] tracking-tight">${applyInline(h4Match[1])}</h4>`)
      continue
    }
    const h3Match = trimmed.match(/^#{3}\s+(.+)$/)
    if (h3Match) {
      flushList()
      outputLines.push(`<h3 class="text-base font-semibold mt-6 mb-2 text-[hsl(220,20%,15%)] tracking-tight">${applyInline(h3Match[1])}</h3>`)
      continue
    }
    const h2Match = trimmed.match(/^#{2}\s+(.+)$/)
    if (h2Match) {
      flushList()
      outputLines.push(`<h2 class="text-lg font-semibold mt-7 mb-3 text-[hsl(220,20%,15%)] tracking-tight border-b border-[hsl(220,15%,90%)] pb-2">${applyInline(h2Match[1])}</h2>`)
      continue
    }
    const h1Match = trimmed.match(/^#{1}\s+(.+)$/)
    if (h1Match) {
      flushList()
      outputLines.push(`<h1 class="text-xl font-bold mt-7 mb-3 text-[hsl(220,20%,15%)] tracking-tight border-b border-[hsl(220,15%,88%)] pb-2">${applyInline(h1Match[1])}</h1>`)
      continue
    }

    // Unordered list items
    const ulMatch = trimmed.match(/^[-*]\s+(.+)$/)
    if (ulMatch) {
      inList = true
      const content = applyInline(ulMatch[1])
      // Check for indented sub-items
      const indent = line.search(/\S/)
      const indentClass = indent > 1 ? 'ml-5' : ''
      listItems.push(`<li class="flex items-start gap-2 py-0.5 ${indentClass}"><span class="mt-[7px] h-1.5 w-1.5 rounded-full bg-[hsl(220,75%,50%)] shrink-0 opacity-60"></span><span class="leading-relaxed">${content}</span></li>`)
      continue
    }

    // Ordered list items
    const olMatch = trimmed.match(/^(\d+)\.\s+(.+)$/)
    if (olMatch) {
      inList = true
      const num = olMatch[1]
      const content = applyInline(olMatch[2])
      listItems.push(`<li class="flex items-start gap-2 py-0.5"><span class="font-semibold text-[hsl(220,75%,50%)] shrink-0 min-w-[1.25rem] text-right">${num}.</span><span class="leading-relaxed">${content}</span></li>`)
      continue
    }

    // Regular paragraph
    flushList()
    outputLines.push(`<p class="my-2 text-sm leading-relaxed text-[hsl(220,20%,30%)]">${applyInline(trimmed)}</p>`)
  }

  // Flush any remaining list
  flushList()

  return outputLines.join('\n')
}

/** Apply inline markdown formatting (bold, italic, code, links) */
function applyInline(text: string): string {
  let result = text
  // Bold + italic
  result = result.replace(/\*\*\*(.+?)\*\*\*/g, '<strong class="font-semibold"><em>$1</em></strong>')
  // Bold
  result = result.replace(/\*\*(.+?)\*\*/g, '<strong class="font-semibold text-[hsl(220,20%,15%)]">$1</strong>')
  // Italic
  result = result.replace(/\*(.+?)\*/g, '<em class="italic">$1</em>')
  // Inline code
  result = result.replace(/`([^`]+)`/g, '<code class="bg-[hsl(220,10%,92%)] text-[hsl(220,20%,30%)] px-1.5 py-0.5 rounded text-xs font-mono">$1</code>')
  return result
}

function formatDate(dateStr: string): string {
  try {
    const d = new Date(dateStr)
    return d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return dateStr
  }
}

function formatRelativeTime(dateStr: string): string {
  try {
    const d = new Date(dateStr)
    const now = new Date()
    const diff = now.getTime() - d.getTime()
    const minutes = Math.floor(diff / 60000)
    const hours = Math.floor(diff / 3600000)
    const days = Math.floor(diff / 86400000)

    if (minutes < 1) return 'Just now'
    if (minutes < 60) return `${minutes}m ago`
    if (hours < 24) return `${hours}h ago`
    if (days < 7) return `${days}d ago`
    return formatDate(dateStr)
  } catch {
    return dateStr
  }
}

function lsGet<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback
  try {
    const raw = localStorage.getItem(key)
    if (raw === null) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function lsSet(key: string, value: unknown): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // silently fail
  }
}

function extractReportText(result: AIAgentResponse): string {
  let reportText = ''

  // 1. Try the normalized response result fields first (most reliable)
  if (result.response?.result) {
    const r = result.response.result
    if (typeof r === 'string') {
      reportText = r
    } else if (r.raw_text && typeof r.raw_text === 'string') {
      reportText = r.raw_text
    } else if (r.text && typeof r.text === 'string') {
      reportText = r.text
    } else if (r.message && typeof r.message === 'string') {
      reportText = r.message
    } else if (r.answer && typeof r.answer === 'string') {
      reportText = r.answer
    } else if (r.content && typeof r.content === 'string') {
      reportText = r.content
    }
  }

  // 2. Try extractText helper
  if (!reportText && result.response) {
    reportText = extractText(result.response)
  }

  // 3. Try response.message
  if (!reportText && result.response?.message) {
    reportText = result.response.message
  }

  // 4. Try raw_response — parse it if it's a JSON string containing raw_text
  if (!reportText && result.raw_response && typeof result.raw_response === 'string') {
    const raw = result.raw_response.trim()
    // If raw_response looks like JSON, try to extract raw_text from it
    if (raw.startsWith('{') || raw.startsWith('[')) {
      try {
        const parsed = JSON.parse(raw)
        if (parsed?.raw_text && typeof parsed.raw_text === 'string') {
          reportText = parsed.raw_text
        } else if (parsed?.response && typeof parsed.response === 'string') {
          reportText = parsed.response
        } else if (parsed?.text && typeof parsed.text === 'string') {
          reportText = parsed.text
        } else if (parsed?.message && typeof parsed.message === 'string') {
          reportText = parsed.message
        } else if (typeof parsed === 'string') {
          reportText = parsed
        }
      } catch {
        // Not valid JSON — use raw_response as-is if it looks like markdown
        if (raw.includes('#') || raw.includes('**') || raw.includes('- ')) {
          reportText = raw
        }
      }
    } else {
      // Plain text raw_response
      reportText = raw
    }
  }

  // 5. Last resort: stringify the result object
  if (!reportText && result.response?.result && typeof result.response.result === 'object') {
    reportText = JSON.stringify(result.response.result, null, 2)
  }

  return reportText
}

// ---------------------------------------------------------------------------
// Spinning Loader Component
// ---------------------------------------------------------------------------

function Spinner({ className }: { className?: string }) {
  return (
    <FiLoader className={cn('animate-spin', className)} />
  )
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export default function StockAnalysisDashboard() {
  // ---- State: Portfolio ----
  const [portfolio, setPortfolio] = useState<string[]>(DEFAULT_PORTFOLIO)
  const [newSymbol, setNewSymbol] = useState('')

  // ---- State: Settings ----
  const [email, setEmail] = useState('')
  const [dailyEnabled, setDailyEnabled] = useState(true)
  const [scheduleHour, setScheduleHour] = useState('07')
  const [scheduleMinute, setScheduleMinute] = useState('00')
  const [timezone, setTimezone] = useState('America/New_York')
  const [settingsSaved, setSettingsSaved] = useState(false)

  // ---- State: Analysis ----
  const [analysisResult, setAnalysisResult] = useState('')
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [analysisError, setAnalysisError] = useState<string | null>(null)
  const [lastAnalysis, setLastAnalysis] = useState<AnalysisEntry | null>(null)
  const [showFullReport, setShowFullReport] = useState(false)

  // ---- State: Schedule ----
  const [scheduleData, setScheduleData] = useState<Schedule | null>(null)
  const [scheduleLoading, setScheduleLoading] = useState(true)
  const [scheduleError, setScheduleError] = useState<string | null>(null)
  const [togglingSchedule, setTogglingSchedule] = useState(false)

  // ---- State: History ----
  const [analysisHistory, setAnalysisHistory] = useState<AnalysisEntry[]>([])
  const [executionLogs, setExecutionLogs] = useState<ExecutionLog[]>([])
  const [logsLoading, setLogsLoading] = useState(false)
  const [logsError, setLogsError] = useState<string | null>(null)
  const [historyDays, setHistoryDays] = useState(30)
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null)

  // ---- State: Tab ----
  const [activeTab, setActiveTab] = useState('dashboard')

  // ---- State: Hydrated flag ----
  const [hydrated, setHydrated] = useState(false)

  // -----------------------------------------------------------------------
  // Load from localStorage on mount
  // -----------------------------------------------------------------------
  useEffect(() => {
    setPortfolio(lsGet<string[]>(LS_KEY_PORTFOLIO, DEFAULT_PORTFOLIO))
    setEmail(lsGet<string>(LS_KEY_EMAIL, ''))
    setDailyEnabled(lsGet<boolean>(LS_KEY_DAILY_ENABLED, true))
    const time = lsGet<string>(LS_KEY_SCHEDULE_TIME, '07:00')
    const [h, m] = time.split(':')
    setScheduleHour(h || '07')
    setScheduleMinute(m || '00')
    setTimezone(lsGet<string>(LS_KEY_TIMEZONE, 'America/New_York'))
    setAnalysisHistory(lsGet<AnalysisEntry[]>(LS_KEY_HISTORY, []))
    setLastAnalysis(lsGet<AnalysisEntry | null>(LS_KEY_LAST_ANALYSIS, null))
    setHydrated(true)
  }, [])

  // -----------------------------------------------------------------------
  // Fetch schedule status
  // -----------------------------------------------------------------------
  const fetchScheduleStatus = useCallback(async () => {
    setScheduleLoading(true)
    setScheduleError(null)
    try {
      const result = await getSchedule(SCHEDULE_ID)
      if (result.success && result.schedule) {
        setScheduleData(result.schedule)
      } else {
        setScheduleError(result.error || 'Failed to load schedule')
      }
    } catch (err) {
      setScheduleError('Failed to load schedule status')
    } finally {
      setScheduleLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchScheduleStatus()
  }, [fetchScheduleStatus])

  // -----------------------------------------------------------------------
  // Fetch execution logs
  // -----------------------------------------------------------------------
  const fetchLogs = useCallback(async () => {
    setLogsLoading(true)
    setLogsError(null)
    try {
      const result = await getScheduleLogs(SCHEDULE_ID, { limit: 20 })
      if (result.success) {
        setExecutionLogs(Array.isArray(result.executions) ? result.executions : [])
      } else {
        setLogsError(result.error || 'Failed to load logs')
      }
    } catch {
      setLogsError('Failed to load execution logs')
    } finally {
      setLogsLoading(false)
    }
  }, [])

  useEffect(() => {
    if (activeTab === 'history') {
      fetchLogs()
    }
  }, [activeTab, fetchLogs])

  // -----------------------------------------------------------------------
  // Run analysis
  // -----------------------------------------------------------------------
  const runAnalysis = async () => {
    if (portfolio.length === 0) {
      setAnalysisError('Add at least one stock symbol to your portfolio.')
      return
    }
    setIsAnalyzing(true)
    setAnalysisError(null)
    setAnalysisResult('')

    try {
      const message = `Analyze the following stock portfolio and provide a comprehensive morning briefing: ${portfolio.join(', ')}. Include technical analysis, fundamental analysis, key alerts, market overview, and recommendations.`
      const result = await callAIAgent(message, AGENT_ID)

      if (!result.success) {
        setAnalysisError(result.error || 'Analysis failed. Please try again.')
        return
      }

      const reportText = extractReportText(result)

      if (!reportText) {
        setAnalysisError('Received empty response from the agent.')
        return
      }

      const entry: AnalysisEntry = {
        id: Date.now().toString(),
        date: new Date().toISOString(),
        report: reportText,
        portfolio: [...portfolio],
      }

      setAnalysisResult(reportText)
      setLastAnalysis(entry)
      lsSet(LS_KEY_LAST_ANALYSIS, entry)

      setAnalysisHistory((prev) => {
        const updated = [entry, ...prev].slice(0, 50) // keep last 50
        lsSet(LS_KEY_HISTORY, updated)
        return updated
      })

      setShowFullReport(true)
    } catch (err) {
      setAnalysisError(
        err instanceof Error ? err.message : 'An unexpected error occurred.'
      )
    } finally {
      setIsAnalyzing(false)
    }
  }

  // -----------------------------------------------------------------------
  // Toggle schedule
  // -----------------------------------------------------------------------
  const handleToggleSchedule = async () => {
    if (!scheduleData) return
    setTogglingSchedule(true)
    setScheduleError(null)
    try {
      const result = scheduleData.is_active
        ? await pauseSchedule(SCHEDULE_ID)
        : await resumeSchedule(SCHEDULE_ID)
      if (result.success) {
        await fetchScheduleStatus()
      } else {
        setScheduleError(result.error || 'Failed to toggle schedule')
      }
    } catch {
      setScheduleError('Failed to toggle schedule')
    } finally {
      setTogglingSchedule(false)
    }
  }

  // -----------------------------------------------------------------------
  // Portfolio management
  // -----------------------------------------------------------------------
  const addSymbol = () => {
    const sym = newSymbol.trim().toUpperCase()
    if (!sym) return
    if (portfolio.includes(sym)) {
      setNewSymbol('')
      return
    }
    const updated = [...portfolio, sym]
    setPortfolio(updated)
    lsSet(LS_KEY_PORTFOLIO, updated)
    setNewSymbol('')
  }

  const removeSymbol = (sym: string) => {
    const updated = portfolio.filter((s) => s !== sym)
    setPortfolio(updated)
    lsSet(LS_KEY_PORTFOLIO, updated)
  }

  // -----------------------------------------------------------------------
  // Settings save
  // -----------------------------------------------------------------------
  const saveSettings = () => {
    lsSet(LS_KEY_PORTFOLIO, portfolio)
    lsSet(LS_KEY_EMAIL, email)
    lsSet(LS_KEY_DAILY_ENABLED, dailyEnabled)
    lsSet(LS_KEY_SCHEDULE_TIME, `${scheduleHour}:${scheduleMinute}`)
    lsSet(LS_KEY_TIMEZONE, timezone)
    setSettingsSaved(true)
    setTimeout(() => setSettingsSaved(false), 3000)
  }

  // -----------------------------------------------------------------------
  // Filtered history
  // -----------------------------------------------------------------------
  const filteredHistory = useMemo(() => {
    const cutoff = new Date()
    cutoff.setDate(cutoff.getDate() - historyDays)
    return analysisHistory.filter((h) => new Date(h.date) >= cutoff)
  }, [analysisHistory, historyDays])

  // -----------------------------------------------------------------------
  // If not hydrated yet, show skeleton
  // -----------------------------------------------------------------------
  if (!hydrated) {
    return (
      <div className="min-h-screen bg-[hsl(220,15%,97%)] p-6">
        <div className="max-w-7xl mx-auto space-y-6">
          <Skeleton className="h-10 w-64" />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Skeleton className="h-40" />
            <Skeleton className="h-40" />
            <Skeleton className="h-40" />
          </div>
        </div>
      </div>
    )
  }

  // -----------------------------------------------------------------------
  // Render
  // -----------------------------------------------------------------------
  return (
    <div className="min-h-screen bg-[hsl(220,15%,97%)] font-sans">
      {/* Header */}
      <header className="border-b border-[hsl(220,15%,88%)] bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex items-center justify-center w-9 h-9 rounded-sm bg-[hsl(220,75%,50%)]">
              <FiBarChart2 className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-[hsl(220,20%,15%)] leading-tight">
                Stock Analysis
              </h1>
              <p className="text-xs text-[hsl(220,10%,50%)] leading-tight">
                {lastAnalysis
                  ? `Last analysis: ${formatRelativeTime(lastAnalysis.date)}`
                  : 'No analysis run yet'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge
              variant="outline"
              className={cn(
                'text-xs font-medium rounded-sm',
                scheduleData?.is_active
                  ? 'border-[hsl(160,65%,40%)] text-[hsl(160,65%,30%)] bg-[hsl(160,50%,95%)]'
                  : 'border-[hsl(220,10%,70%)] text-[hsl(220,10%,50%)]'
              )}
            >
              {scheduleData?.is_active ? (
                <><FiZap className="w-3 h-3 mr-1" /> Schedule Active</>
              ) : (
                <><FiPause className="w-3 h-3 mr-1" /> Schedule Paused</>
              )}
            </Badge>
            <Badge
              variant="outline"
              className="text-xs font-medium rounded-sm border-[hsl(220,15%,88%)] text-[hsl(220,10%,50%)]"
            >
              {portfolio.length} stocks
            </Badge>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="mb-6 bg-white border border-[hsl(220,15%,88%)] rounded-sm shadow-none">
            <TabsTrigger
              value="dashboard"
              className="rounded-sm data-[state=active]:bg-[hsl(220,75%,50%)] data-[state=active]:text-white text-sm font-medium"
            >
              <FiGrid className="w-4 h-4 mr-1.5" />
              Dashboard
            </TabsTrigger>
            <TabsTrigger
              value="history"
              className="rounded-sm data-[state=active]:bg-[hsl(220,75%,50%)] data-[state=active]:text-white text-sm font-medium"
            >
              <FiList className="w-4 h-4 mr-1.5" />
              History
            </TabsTrigger>
            <TabsTrigger
              value="settings"
              className="rounded-sm data-[state=active]:bg-[hsl(220,75%,50%)] data-[state=active]:text-white text-sm font-medium"
            >
              <FiSettings className="w-4 h-4 mr-1.5" />
              Settings
            </TabsTrigger>
          </TabsList>

          {/* ============================================================= */}
          {/* TAB: Dashboard                                                 */}
          {/* ============================================================= */}
          <TabsContent value="dashboard" className="space-y-6">
            {/* Row 1: Portfolio Summary + Schedule */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Portfolio Summary */}
              <Card className="lg:col-span-2 rounded-sm shadow-none border-[hsl(220,15%,88%)]">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle className="text-base font-semibold tracking-tight text-[hsl(220,20%,15%)]">
                        Portfolio Overview
                      </CardTitle>
                      <CardDescription className="text-xs text-[hsl(220,10%,50%)]">
                        Tracked symbols and quick actions
                      </CardDescription>
                    </div>
                    <Button
                      size="sm"
                      onClick={runAnalysis}
                      disabled={isAnalyzing || portfolio.length === 0}
                      className="rounded-sm bg-[hsl(220,75%,50%)] hover:bg-[hsl(220,75%,44%)] text-white font-medium text-sm shadow-none"
                    >
                      {isAnalyzing ? (
                        <>
                          <Spinner className="w-4 h-4 mr-1.5" />
                          Analyzing...
                        </>
                      ) : (
                        <>
                          <FiPlay className="w-4 h-4 mr-1.5" />
                          Run Analysis
                        </>
                      )}
                    </Button>
                  </div>
                </CardHeader>
                <CardContent>
                  {/* Status Messages */}
                  {analysisError && (
                    <div className="mb-4 flex items-center gap-2 p-3 rounded-sm bg-[hsl(0,80%,97%)] border border-[hsl(0,70%,85%)] text-[hsl(0,70%,40%)] text-sm">
                      <FiAlertTriangle className="w-4 h-4 shrink-0" />
                      <span>{analysisError}</span>
                    </div>
                  )}

                  {isAnalyzing && (
                    <div className="mb-4">
                      <div className="flex items-center gap-2 p-3 rounded-sm bg-[hsl(220,60%,97%)] border border-[hsl(220,60%,85%)] text-[hsl(220,75%,45%)] text-sm">
                        <Spinner className="w-4 h-4 shrink-0" />
                        <span>Running comprehensive analysis on {portfolio.length} stocks... This may take a moment.</span>
                      </div>
                      <Progress value={33} className="mt-2 h-1" />
                    </div>
                  )}

                  {/* Stock Cards Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                    {Array.isArray(portfolio) &&
                      portfolio.map((symbol) => (
                        <div
                          key={symbol}
                          className="p-3 rounded-sm border border-[hsl(220,15%,88%)] bg-[hsl(220,15%,99%)] hover:border-[hsl(220,75%,50%)] transition-colors"
                        >
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-sm font-semibold tracking-tight text-[hsl(220,20%,15%)]">
                              {symbol}
                            </span>
                            <FiActivity className="w-3.5 h-3.5 text-[hsl(220,10%,60%)]" />
                          </div>
                          <p className="text-xs text-[hsl(220,10%,50%)] leading-tight">
                            {symbol === 'AAPL' && 'Apple Inc.'}
                            {symbol === 'GOOGL' && 'Alphabet Inc.'}
                            {symbol === 'MSFT' && 'Microsoft Corp.'}
                            {symbol === 'AMZN' && 'Amazon.com Inc.'}
                            {symbol === 'TSLA' && 'Tesla Inc.'}
                            {!['AAPL', 'GOOGL', 'MSFT', 'AMZN', 'TSLA'].includes(symbol) && 'Stock'}
                          </p>
                          <div className="mt-2 flex items-center gap-1">
                            <div className="h-1.5 w-1.5 rounded-full bg-[hsl(160,65%,40%)]" />
                            <span className="text-[10px] text-[hsl(220,10%,50%)]">Tracked</span>
                          </div>
                        </div>
                      ))}
                    {portfolio.length === 0 && (
                      <div className="col-span-full text-center py-8 text-sm text-[hsl(220,10%,50%)]">
                        <FiInfo className="w-5 h-5 mx-auto mb-2 text-[hsl(220,10%,70%)]" />
                        No stocks in portfolio. Go to Settings to add symbols.
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>

              {/* Schedule Status */}
              <Card className="rounded-sm shadow-none border-[hsl(220,15%,88%)]">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base font-semibold tracking-tight text-[hsl(220,20%,15%)]">
                    Daily Schedule
                  </CardTitle>
                  <CardDescription className="text-xs text-[hsl(220,10%,50%)]">
                    Automated morning briefing
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {scheduleLoading ? (
                    <div className="space-y-3">
                      <Skeleton className="h-4 w-full" />
                      <Skeleton className="h-4 w-3/4" />
                      <Skeleton className="h-8 w-full" />
                    </div>
                  ) : scheduleError ? (
                    <div className="flex items-center gap-2 p-3 rounded-sm bg-[hsl(0,80%,97%)] border border-[hsl(0,70%,85%)] text-[hsl(0,70%,40%)] text-xs">
                      <FiAlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>{scheduleError}</span>
                    </div>
                  ) : scheduleData ? (
                    <>
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs text-[hsl(220,10%,50%)]">Status</span>
                          <Badge
                            variant="outline"
                            className={cn(
                              'text-[10px] font-medium rounded-sm',
                              scheduleData.is_active
                                ? 'border-[hsl(160,65%,40%)] text-[hsl(160,65%,30%)] bg-[hsl(160,50%,95%)]'
                                : 'border-[hsl(35,80%,50%)] text-[hsl(35,80%,35%)] bg-[hsl(35,80%,95%)]'
                            )}
                          >
                            {scheduleData.is_active ? 'Active' : 'Paused'}
                          </Badge>
                        </div>
                        <Separator className="bg-[hsl(220,15%,92%)]" />

                        <div className="flex items-center justify-between">
                          <span className="text-xs text-[hsl(220,10%,50%)]">Frequency</span>
                          <span className="text-xs font-medium text-[hsl(220,20%,15%)]">
                            {cronToHuman(scheduleData.cron_expression)}
                          </span>
                        </div>

                        <div className="flex items-center justify-between">
                          <span className="text-xs text-[hsl(220,10%,50%)]">Timezone</span>
                          <span className="text-xs font-medium text-[hsl(220,20%,15%)]">
                            {scheduleData.timezone}
                          </span>
                        </div>

                        {scheduleData.next_run_time && (
                          <div className="flex items-center justify-between">
                            <span className="text-xs text-[hsl(220,10%,50%)]">Next Run</span>
                            <span className="text-xs font-medium text-[hsl(220,20%,15%)]">
                              {formatDate(scheduleData.next_run_time)}
                            </span>
                          </div>
                        )}

                        {scheduleData.last_run_at && (
                          <div className="flex items-center justify-between">
                            <span className="text-xs text-[hsl(220,10%,50%)]">Last Run</span>
                            <span className="text-xs font-medium text-[hsl(220,20%,15%)]">
                              {formatRelativeTime(scheduleData.last_run_at)}
                            </span>
                          </div>
                        )}
                      </div>

                      <Separator className="bg-[hsl(220,15%,92%)]" />

                      <div className="flex items-center justify-between">
                        <Label htmlFor="schedule-toggle" className="text-xs text-[hsl(220,10%,50%)] cursor-pointer">
                          {scheduleData.is_active ? 'Pause Schedule' : 'Resume Schedule'}
                        </Label>
                        <Switch
                          id="schedule-toggle"
                          checked={scheduleData.is_active}
                          onCheckedChange={handleToggleSchedule}
                          disabled={togglingSchedule}
                        />
                      </div>
                      {togglingSchedule && (
                        <div className="flex items-center gap-1.5 text-xs text-[hsl(220,10%,50%)]">
                          <Spinner className="w-3 h-3" />
                          Updating...
                        </div>
                      )}
                    </>
                  ) : (
                    <p className="text-xs text-[hsl(220,10%,50%)]">No schedule configured.</p>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Row 2: Latest Report */}
            <Card className="rounded-sm shadow-none border-[hsl(220,15%,88%)]">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-base font-semibold tracking-tight text-[hsl(220,20%,15%)]">
                      Latest Analysis Report
                    </CardTitle>
                    <CardDescription className="text-xs text-[hsl(220,10%,50%)]">
                      {lastAnalysis
                        ? `Generated ${formatDate(lastAnalysis.date)} | ${lastAnalysis.portfolio.join(', ')}`
                        : 'Run an analysis to see results here'}
                    </CardDescription>
                  </div>
                  {lastAnalysis && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setShowFullReport(!showFullReport)}
                      className="rounded-sm shadow-none text-xs border-[hsl(220,15%,88%)]"
                    >
                      {showFullReport ? (
                        <>
                          <FiChevronUp className="w-3.5 h-3.5 mr-1" />
                          Collapse
                        </>
                      ) : (
                        <>
                          <FiChevronDown className="w-3.5 h-3.5 mr-1" />
                          Expand
                        </>
                      )}
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                {!lastAnalysis && !analysisResult ? (
                  <div className="text-center py-12">
                    <FiFileText className="w-10 h-10 mx-auto mb-3 text-[hsl(220,10%,80%)]" />
                    <p className="text-sm text-[hsl(220,10%,50%)] mb-1">No analysis reports yet</p>
                    <p className="text-xs text-[hsl(220,10%,65%)]">
                      Click &quot;Run Analysis&quot; to generate your first portfolio briefing.
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Preview - always show a snippet */}
                    {!showFullReport && lastAnalysis && (
                      <div className="text-sm text-[hsl(220,20%,30%)] leading-relaxed">
                        <div
                          className="line-clamp-4 prose-sm max-w-none"
                          dangerouslySetInnerHTML={{
                            __html: renderMarkdown(
                              lastAnalysis.report.substring(0, 500) + (lastAnalysis.report.length > 500 ? '...' : '')
                            ),
                          }}
                        />
                        <button
                          onClick={() => setShowFullReport(true)}
                          className="mt-2 text-xs text-[hsl(220,75%,50%)] hover:text-[hsl(220,75%,40%)] font-medium"
                        >
                          Read full report...
                        </button>
                      </div>
                    )}

                    {/* Full Report */}
                    {showFullReport && (lastAnalysis || analysisResult) && (
                      <ScrollArea className="max-h-[600px]">
                        <div
                          className="prose-sm max-w-none text-[hsl(220,20%,25%)]"
                          dangerouslySetInnerHTML={{
                            __html: renderMarkdown(analysisResult || lastAnalysis?.report || ''),
                          }}
                        />
                      </ScrollArea>
                    )}
                  </>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* ============================================================= */}
          {/* TAB: History                                                   */}
          {/* ============================================================= */}
          <TabsContent value="history" className="space-y-6">
            {/* Date Range Filter */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold tracking-tight text-[hsl(220,20%,15%)]">
                  Analysis History
                </h2>
                <p className="text-xs text-[hsl(220,10%,50%)]">
                  {filteredHistory.length} report{filteredHistory.length !== 1 ? 's' : ''} in the
                  last {historyDays} days
                </p>
              </div>
              <div className="flex items-center gap-2">
                {[7, 30, 90].map((d) => (
                  <Button
                    key={d}
                    size="sm"
                    variant={historyDays === d ? 'default' : 'outline'}
                    onClick={() => setHistoryDays(d)}
                    className={cn(
                      'rounded-sm shadow-none text-xs h-8',
                      historyDays === d
                        ? 'bg-[hsl(220,75%,50%)] text-white hover:bg-[hsl(220,75%,44%)]'
                        : 'border-[hsl(220,15%,88%)] text-[hsl(220,10%,50%)]'
                    )}
                  >
                    {d}d
                  </Button>
                ))}
              </div>
            </div>

            {/* Report Cards */}
            <div className="space-y-3">
              {filteredHistory.length === 0 ? (
                <Card className="rounded-sm shadow-none border-[hsl(220,15%,88%)]">
                  <CardContent className="py-12 text-center">
                    <FiCalendar className="w-10 h-10 mx-auto mb-3 text-[hsl(220,10%,80%)]" />
                    <p className="text-sm text-[hsl(220,10%,50%)] mb-1">No reports in this period</p>
                    <p className="text-xs text-[hsl(220,10%,65%)]">
                      Run an analysis from the Dashboard tab to populate history.
                    </p>
                  </CardContent>
                </Card>
              ) : (
                Array.isArray(filteredHistory) &&
                filteredHistory.map((entry) => (
                  <Card key={entry.id} className="rounded-sm shadow-none border-[hsl(220,15%,88%)]">
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="flex items-center justify-center w-8 h-8 rounded-sm bg-[hsl(220,60%,97%)]">
                            <FiFileText className="w-4 h-4 text-[hsl(220,75%,50%)]" />
                          </div>
                          <div>
                            <CardTitle className="text-sm font-semibold text-[hsl(220,20%,15%)]">
                              {formatDate(entry.date)}
                            </CardTitle>
                            <CardDescription className="text-[10px] text-[hsl(220,10%,50%)]">
                              {Array.isArray(entry.portfolio) ? entry.portfolio.join(', ') : 'N/A'}
                            </CardDescription>
                          </div>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            setExpandedHistoryId(
                              expandedHistoryId === entry.id ? null : entry.id
                            )
                          }
                          className="rounded-sm h-8 text-xs text-[hsl(220,10%,50%)]"
                        >
                          {expandedHistoryId === entry.id ? (
                            <>
                              <FiChevronUp className="w-3.5 h-3.5 mr-1" />
                              Collapse
                            </>
                          ) : (
                            <>
                              <FiChevronDown className="w-3.5 h-3.5 mr-1" />
                              Expand
                            </>
                          )}
                        </Button>
                      </div>
                    </CardHeader>

                    {/* Preview */}
                    {expandedHistoryId !== entry.id && (
                      <CardContent className="pt-0 pb-3">
                        <p className="text-xs text-[hsl(220,10%,50%)] line-clamp-2">
                          {entry.report.replace(/[#*\-_]/g, '').substring(0, 200)}...
                        </p>
                      </CardContent>
                    )}

                    {/* Full Report */}
                    {expandedHistoryId === entry.id && (
                      <CardContent className="pt-0">
                        <Separator className="mb-3 bg-[hsl(220,15%,92%)]" />
                        <ScrollArea className="max-h-[500px]">
                          <div
                            className="prose-sm max-w-none text-[hsl(220,20%,25%)]"
                            dangerouslySetInnerHTML={{
                              __html: renderMarkdown(entry.report),
                            }}
                          />
                        </ScrollArea>
                      </CardContent>
                    )}
                  </Card>
                ))
              )}
            </div>

            {/* Execution Logs */}
            <Card className="rounded-sm shadow-none border-[hsl(220,15%,88%)]">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-base font-semibold tracking-tight text-[hsl(220,20%,15%)]">
                      Execution Logs
                    </CardTitle>
                    <CardDescription className="text-xs text-[hsl(220,10%,50%)]">
                      Scheduled run history from the automation engine
                    </CardDescription>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={fetchLogs}
                    disabled={logsLoading}
                    className="rounded-sm shadow-none text-xs border-[hsl(220,15%,88%)]"
                  >
                    {logsLoading ? (
                      <Spinner className="w-3.5 h-3.5 mr-1" />
                    ) : (
                      <FiRefreshCw className="w-3.5 h-3.5 mr-1" />
                    )}
                    Refresh
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {logsLoading && executionLogs.length === 0 ? (
                  <div className="space-y-2">
                    {[1, 2, 3].map((i) => (
                      <Skeleton key={i} className="h-10 w-full" />
                    ))}
                  </div>
                ) : logsError ? (
                  <div className="flex items-center gap-2 p-3 rounded-sm bg-[hsl(0,80%,97%)] border border-[hsl(0,70%,85%)] text-[hsl(0,70%,40%)] text-xs">
                    <FiAlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>{logsError}</span>
                  </div>
                ) : !Array.isArray(executionLogs) || executionLogs.length === 0 ? (
                  <div className="text-center py-8">
                    <FiClock className="w-8 h-8 mx-auto mb-2 text-[hsl(220,10%,80%)]" />
                    <p className="text-sm text-[hsl(220,10%,50%)]">No execution logs available</p>
                    <p className="text-xs text-[hsl(220,10%,65%)] mt-1">
                      Logs will appear after the schedule runs at least once.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow className="border-[hsl(220,15%,88%)]">
                          <TableHead className="text-[10px] font-semibold uppercase tracking-wider text-[hsl(220,10%,50%)]">
                            Status
                          </TableHead>
                          <TableHead className="text-[10px] font-semibold uppercase tracking-wider text-[hsl(220,10%,50%)]">
                            Executed At
                          </TableHead>
                          <TableHead className="text-[10px] font-semibold uppercase tracking-wider text-[hsl(220,10%,50%)]">
                            Attempt
                          </TableHead>
                          <TableHead className="text-[10px] font-semibold uppercase tracking-wider text-[hsl(220,10%,50%)]">
                            Details
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {executionLogs.map((log) => (
                          <TableRow key={log.id} className="border-[hsl(220,15%,92%)]">
                            <TableCell className="py-2.5">
                              <Badge
                                variant="outline"
                                className={cn(
                                  'text-[10px] font-medium rounded-sm',
                                  log.success
                                    ? 'border-[hsl(160,65%,40%)] text-[hsl(160,65%,30%)] bg-[hsl(160,50%,95%)]'
                                    : 'border-[hsl(0,70%,50%)] text-[hsl(0,70%,40%)] bg-[hsl(0,70%,97%)]'
                                )}
                              >
                                {log.success ? (
                                  <><FiCheck className="w-3 h-3 mr-0.5" /> Success</>
                                ) : (
                                  <><FiX className="w-3 h-3 mr-0.5" /> Failed</>
                                )}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-xs text-[hsl(220,20%,25%)] py-2.5">
                              {formatDate(log.executed_at)}
                            </TableCell>
                            <TableCell className="text-xs text-[hsl(220,10%,50%)] py-2.5">
                              {log.attempt}/{log.max_attempts}
                            </TableCell>
                            <TableCell className="text-xs text-[hsl(220,10%,50%)] py-2.5 max-w-[200px] truncate">
                              {log.error_message || (log.response_status ? `HTTP ${log.response_status}` : '--')}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* ============================================================= */}
          {/* TAB: Settings                                                  */}
          {/* ============================================================= */}
          <TabsContent value="settings" className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Portfolio Configuration */}
              <Card className="rounded-sm shadow-none border-[hsl(220,15%,88%)]">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base font-semibold tracking-tight text-[hsl(220,20%,15%)]">
                    Portfolio Configuration
                  </CardTitle>
                  <CardDescription className="text-xs text-[hsl(220,10%,50%)]">
                    Manage the stock symbols in your portfolio
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {/* Add symbol input */}
                  <div className="flex items-center gap-2">
                    <Input
                      placeholder="Enter stock symbol (e.g., NVDA)"
                      value={newSymbol}
                      onChange={(e) => setNewSymbol(e.target.value.toUpperCase())}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') addSymbol()
                      }}
                      className="rounded-sm shadow-none text-sm border-[hsl(220,15%,88%)] h-9"
                    />
                    <Button
                      size="sm"
                      onClick={addSymbol}
                      disabled={!newSymbol.trim()}
                      className="rounded-sm bg-[hsl(220,75%,50%)] hover:bg-[hsl(220,75%,44%)] text-white shadow-none h-9 px-3"
                    >
                      <FiPlus className="w-4 h-4" />
                    </Button>
                  </div>

                  {/* Symbols list */}
                  <div className="flex flex-wrap gap-2">
                    {Array.isArray(portfolio) &&
                      portfolio.map((sym) => (
                        <Badge
                          key={sym}
                          variant="outline"
                          className="rounded-sm text-xs font-medium border-[hsl(220,15%,88%)] bg-[hsl(220,15%,99%)] text-[hsl(220,20%,25%)] pr-1 pl-2.5 py-1"
                        >
                          <FiDollarSign className="w-3 h-3 mr-0.5 text-[hsl(220,75%,50%)]" />
                          {sym}
                          <button
                            onClick={() => removeSymbol(sym)}
                            className="ml-1.5 p-0.5 rounded hover:bg-[hsl(0,70%,95%)] text-[hsl(220,10%,60%)] hover:text-[hsl(0,70%,50%)] transition-colors"
                          >
                            <FiX className="w-3 h-3" />
                          </button>
                        </Badge>
                      ))}
                  </div>

                  {portfolio.length === 0 && (
                    <p className="text-xs text-[hsl(220,10%,50%)] italic">
                      No symbols added. Type a ticker above and press Enter.
                    </p>
                  )}

                  <Separator className="bg-[hsl(220,15%,92%)]" />

                  <div className="flex items-center justify-between">
                    <span className="text-xs text-[hsl(220,10%,50%)]">
                      {portfolio.length} symbol{portfolio.length !== 1 ? 's' : ''} tracked
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-xs text-[hsl(220,10%,50%)] rounded-sm h-7"
                      onClick={() => {
                        setPortfolio(DEFAULT_PORTFOLIO)
                        lsSet(LS_KEY_PORTFOLIO, DEFAULT_PORTFOLIO)
                      }}
                    >
                      <FiRefreshCw className="w-3 h-3 mr-1" />
                      Reset to defaults
                    </Button>
                  </div>
                </CardContent>
              </Card>

              {/* Email & Notifications */}
              <Card className="rounded-sm shadow-none border-[hsl(220,15%,88%)]">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base font-semibold tracking-tight text-[hsl(220,20%,15%)]">
                    Notifications
                  </CardTitle>
                  <CardDescription className="text-xs text-[hsl(220,10%,50%)]">
                    Configure email delivery for daily reports
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="email" className="text-xs font-medium text-[hsl(220,20%,25%)]">
                      Email Address
                    </Label>
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <FiMail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(220,10%,60%)]" />
                        <Input
                          id="email"
                          type="email"
                          placeholder="you@example.com"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          className="rounded-sm shadow-none text-sm border-[hsl(220,15%,88%)] h-9 pl-9"
                        />
                      </div>
                    </div>
                  </div>

                  <Separator className="bg-[hsl(220,15%,92%)]" />

                  <div className="flex items-center justify-between">
                    <div>
                      <Label htmlFor="daily-toggle" className="text-sm font-medium text-[hsl(220,20%,25%)] cursor-pointer">
                        Daily Email Report
                      </Label>
                      <p className="text-[10px] text-[hsl(220,10%,50%)]">
                        Receive analysis results via email
                      </p>
                    </div>
                    <Switch
                      id="daily-toggle"
                      checked={dailyEnabled}
                      onCheckedChange={setDailyEnabled}
                    />
                  </div>
                </CardContent>
              </Card>

              {/* Schedule Configuration */}
              <Card className="rounded-sm shadow-none border-[hsl(220,15%,88%)]">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base font-semibold tracking-tight text-[hsl(220,20%,15%)]">
                    Schedule Configuration
                  </CardTitle>
                  <CardDescription className="text-xs text-[hsl(220,10%,50%)]">
                    Set the preferred time for daily analysis
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-medium text-[hsl(220,20%,25%)]">Hour</Label>
                      <Select value={scheduleHour} onValueChange={setScheduleHour}>
                        <SelectTrigger className="rounded-sm shadow-none text-sm border-[hsl(220,15%,88%)] h-9">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="rounded-sm">
                          {HOURS.map((h) => (
                            <SelectItem key={h} value={h} className="text-sm">
                              {h}:00 {parseInt(h) < 12 ? 'AM' : 'PM'}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-medium text-[hsl(220,20%,25%)]">Minute</Label>
                      <Select value={scheduleMinute} onValueChange={setScheduleMinute}>
                        <SelectTrigger className="rounded-sm shadow-none text-sm border-[hsl(220,15%,88%)] h-9">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="rounded-sm">
                          {MINUTES.map((m) => (
                            <SelectItem key={m} value={m} className="text-sm">
                              :{m}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-[hsl(220,20%,25%)]">Timezone</Label>
                    <Select value={timezone} onValueChange={setTimezone}>
                      <SelectTrigger className="rounded-sm shadow-none text-sm border-[hsl(220,15%,88%)] h-9">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="rounded-sm">
                        {TIMEZONES.map((tz) => (
                          <SelectItem key={tz.value} value={tz.value} className="text-sm">
                            <div className="flex items-center gap-2">
                              <FiGlobe className="w-3.5 h-3.5 text-[hsl(220,10%,60%)]" />
                              {tz.label}
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <Separator className="bg-[hsl(220,15%,92%)]" />

                  <div className="flex items-center gap-2 p-3 rounded-sm bg-[hsl(220,60%,97%)] border border-[hsl(220,60%,90%)]">
                    <FiInfo className="w-4 h-4 text-[hsl(220,75%,50%)] shrink-0" />
                    <p className="text-xs text-[hsl(220,20%,35%)]">
                      Current schedule: <span className="font-medium">{scheduleHour}:{scheduleMinute}</span>{' '}
                      {TIMEZONES.find((tz) => tz.value === timezone)?.label || timezone}
                    </p>
                  </div>
                </CardContent>
              </Card>

              {/* Current Schedule Info */}
              <Card className="rounded-sm shadow-none border-[hsl(220,15%,88%)]">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base font-semibold tracking-tight text-[hsl(220,20%,15%)]">
                    Active Schedule Details
                  </CardTitle>
                  <CardDescription className="text-xs text-[hsl(220,10%,50%)]">
                    Information from the automation engine
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {scheduleLoading ? (
                    <div className="space-y-2">
                      <Skeleton className="h-4 w-full" />
                      <Skeleton className="h-4 w-2/3" />
                    </div>
                  ) : scheduleData ? (
                    <>
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[hsl(220,10%,50%)]">Schedule ID</span>
                          <code className="bg-[hsl(220,10%,94%)] text-[hsl(220,20%,30%)] px-2 py-0.5 rounded text-[10px] font-mono">
                            {SCHEDULE_ID}
                          </code>
                        </div>
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[hsl(220,10%,50%)]">Cron Expression</span>
                          <code className="bg-[hsl(220,10%,94%)] text-[hsl(220,20%,30%)] px-2 py-0.5 rounded text-[10px] font-mono">
                            {scheduleData.cron_expression}
                          </code>
                        </div>
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[hsl(220,10%,50%)]">Human Readable</span>
                          <span className="font-medium text-[hsl(220,20%,15%)]">
                            {cronToHuman(scheduleData.cron_expression)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[hsl(220,10%,50%)]">Status</span>
                          <Badge
                            variant="outline"
                            className={cn(
                              'text-[10px] rounded-sm',
                              scheduleData.is_active
                                ? 'border-[hsl(160,65%,40%)] text-[hsl(160,65%,30%)] bg-[hsl(160,50%,95%)]'
                                : 'border-[hsl(35,80%,50%)] text-[hsl(35,80%,35%)] bg-[hsl(35,80%,95%)]'
                            )}
                          >
                            {scheduleData.is_active ? 'Active' : 'Paused'}
                          </Badge>
                        </div>
                        {scheduleData.next_run_time && (
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-[hsl(220,10%,50%)]">Next Run</span>
                            <span className="font-medium text-[hsl(220,20%,15%)]">
                              {formatDate(scheduleData.next_run_time)}
                            </span>
                          </div>
                        )}
                        {scheduleData.last_run_at && (
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-[hsl(220,10%,50%)]">Last Run</span>
                            <span className="font-medium text-[hsl(220,20%,15%)]">
                              {formatDate(scheduleData.last_run_at)}
                            </span>
                          </div>
                        )}
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[hsl(220,10%,50%)]">Max Retries</span>
                          <span className="font-medium text-[hsl(220,20%,15%)]">
                            {scheduleData.max_retries}
                          </span>
                        </div>
                      </div>
                    </>
                  ) : (
                    <p className="text-xs text-[hsl(220,10%,50%)] italic">Schedule data unavailable.</p>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Save Button */}
            <div className="flex items-center gap-4">
              <Button
                onClick={saveSettings}
                className="rounded-sm bg-[hsl(220,75%,50%)] hover:bg-[hsl(220,75%,44%)] text-white font-medium shadow-none"
              >
                <FiSave className="w-4 h-4 mr-1.5" />
                Save Settings
              </Button>
              {settingsSaved && (
                <div className="flex items-center gap-1.5 text-sm text-[hsl(160,65%,35%)]">
                  <FiCheck className="w-4 h-4" />
                  Settings saved successfully
                </div>
              )}
            </div>
          </TabsContent>
        </Tabs>
      </main>

      {/* Footer */}
      <footer className="border-t border-[hsl(220,15%,88%)] bg-white mt-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <p className="text-xs text-[hsl(220,10%,60%)]">
            Stock Analysis Agent — Powered by Lyzr AI
          </p>
          <div className="flex items-center gap-4 text-xs text-[hsl(220,10%,60%)]">
            <span className="flex items-center gap-1">
              <FiClock className="w-3 h-3" />
              {scheduleData ? cronToHuman(scheduleData.cron_expression) : 'Loading...'}
            </span>
            <span className="flex items-center gap-1">
              <FiActivity className="w-3 h-3" />
              {portfolio.length} stocks
            </span>
          </div>
        </div>
      </footer>
    </div>
  )
}
