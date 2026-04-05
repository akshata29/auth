import { useEffect, useState } from 'react'
import { useNavigate }         from 'react-router-dom'
import {
  Box, Card, CardContent, Chip, CircularProgress,
  Grid, Typography, Alert,
} from '@mui/material'
import TrendingUpIcon   from '@mui/icons-material/TrendingUp'
import TrendingDownIcon from '@mui/icons-material/TrendingDown'
import AccountCircleIcon from '@mui/icons-material/AccountCircle'
import {
  PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer,
} from 'recharts'
import { api } from '../api/client'

const PIE_COLORS = ['#1a237e', '#f57f17', '#2e7d32', '#c62828', '#0288d1']

const TIER_COLOR = { basic: 'default', premium: 'warning', admin: 'error' }

function fmt(n) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency', currency: 'USD', maximumFractionDigits: 0,
  }).format(n)
}

function StatCard({ label, value, sub, up }) {
  return (
    <Card>
      <CardContent sx={{ p: 2.5 }}>
        <Typography variant="caption" color="text.secondary" fontWeight={600}>
          {label}
        </Typography>
        <Typography variant="h5" fontWeight={700} mt={0.5}>
          {value}
        </Typography>
        {sub != null && (
          <Box display="flex" alignItems="center" gap={0.5} mt={0.5}>
            {up ? (
              <TrendingUpIcon fontSize="small" color="success" />
            ) : (
              <TrendingDownIcon fontSize="small" color="error" />
            )}
            <Typography variant="body2" color={up ? 'success.main' : 'error.main'} fontWeight={600}>
              {sub}
            </Typography>
          </Box>
        )}
      </CardContent>
    </Card>
  )
}

export default function Dashboard() {
  const [data,    setData]    = useState(null)
  const [loading, setLoading] = useState(true)
  const [error,   setError]   = useState(null)
  const navigate = useNavigate()

  useEffect(() => {
    api.get('/portal-api/dashboard')
      .then(d  => { setData(d); setLoading(false) })
      .catch(e => { setError(e.message); setLoading(false) })
  }, [])

  if (loading) return <Box display="flex" justifyContent="center" mt={8} sx={{ bgcolor: 'background.default', minHeight: '100vh' }}><CircularProgress /></Box>
  if (error)   return <Alert severity="error">{error}</Alert>

  const gain = data.total_gain ?? 0
  const gainUp = gain >= 0

  return (
    <Box>
      {/* ── Welcome header ──────────────────────────────────────────── */}
      <Box display="flex" alignItems="center" justifyContent="space-between" mb={3}>
        <Box>
          <Typography variant="h4" gutterBottom>
            Welcome back, {data.display_name}
          </Typography>
          <Typography variant="body1" color="text.secondary">
            Here's your portfolio overview for today.
          </Typography>
        </Box>
        <Chip
          icon={<AccountCircleIcon />}
          label={data.tier?.toUpperCase()}
          color={TIER_COLOR[data.tier] ?? 'default'}
          variant="outlined"
          sx={{ fontWeight: 700 }}
        />
      </Box>

      {/* ── Stat cards ──────────────────────────────────────────────── */}
      <Grid container spacing={2} mb={3}>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            label="Total Portfolio Value"
            value={fmt(data.total_value)}
            sub={`${gainUp ? '+' : ''}${fmt(gain)} all-time`}
            up={gainUp}
          />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            label="Total Gain / Loss"
            value={`${gainUp ? '+' : ''}${fmt(gain)}`}
            sub={`${gainUp ? '+' : ''}${data.total_gain_pct?.toFixed(2)}%`}
            up={gainUp}
          />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            label="YTD Return"
            value={`${data.ytd_return_pct >= 0 ? '+' : ''}${data.ytd_return_pct?.toFixed(2)}%`}
            sub="Year to date"
            up={data.ytd_return_pct >= 0}
          />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard label="Accounts" value={data.account_count} />
        </Grid>
      </Grid>

      {/* ── Breakdown chart ─────────────────────────────────────────── */}
      <Grid container spacing={3}>
        <Grid item xs={12} md={5}>
          <Card sx={{ height: 340 }}>
            <CardContent>
              <Typography variant="h6" mb={1}>
                Allocation by Account Type
              </Typography>
              <ResponsiveContainer width="100%" height={260}>
                <PieChart style={{ background: 'transparent' }}>
                  <Pie
                    data={data.breakdown}
                    dataKey="value"
                    nameKey="label"
                    cx="50%"
                    cy="50%"
                    outerRadius={90}
                    label={({ label, pct }) => `${label.split(' ')[0]} ${pct}%`}
                    labelLine={false}
                  >
                    {data.breakdown.map((_, i) => (
                      <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={v => fmt(v)}
                    contentStyle={{ backgroundColor: '#1c2128', border: '1px solid rgba(240,246,252,0.1)', borderRadius: 8 }}
                    labelStyle={{ color: '#e6edf3' }}
                  />
                  <Legend wrapperStyle={{ color: '#8b949e' }} />
                </PieChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </Grid>

        {/* ── Breakdown table ─────────────────────────────────────────── */}
        <Grid item xs={12} md={7}>
          <Card sx={{ height: 340, overflow: 'auto' }}>
            <CardContent>
              <Typography variant="h6" mb={2}>
                Portfolio Breakdown
              </Typography>
              {data.breakdown.map((row, i) => (
                <Box
                  key={row.type}
                  display="flex"
                  justifyContent="space-between"
                  alignItems="center"
                  py={1.5}
                  borderBottom={i < data.breakdown.length - 1 ? 1 : 0}
                  borderColor="rgba(240,246,252,0.08)"
                >
                  <Box display="flex" alignItems="center" gap={1.5}>
                    <Box
                      sx={{
                        width: 12, height: 12, borderRadius: '50%',
                        bgcolor: PIE_COLORS[i % PIE_COLORS.length],
                        flexShrink: 0,
                      }}
                    />
                    <Box>
                      <Typography variant="body2" fontWeight={600}>{row.label}</Typography>
                      <Typography variant="caption" color="text.secondary">{row.type}</Typography>
                    </Box>
                  </Box>
                  <Box textAlign="right">
                    <Typography variant="body2" fontWeight={700}>{fmt(row.value)}</Typography>
                    <Typography variant="caption" color="text.secondary">{row.pct}%</Typography>
                  </Box>
                </Box>
              ))}
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* ── Accounts quick-link ─────────────────────────────────────── */}
      <Box mt={3}>
        <Typography
          variant="body2"
          color="primary"
          sx={{ cursor: 'pointer', fontWeight: 600 }}
          onClick={() => navigate('/accounts')}
        >
          View all accounts →
        </Typography>
      </Box>
    </Box>
  )
}
