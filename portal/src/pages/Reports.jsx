import { useEffect, useState } from 'react'
import {
  Alert, Box, Card, CardContent, CircularProgress, Grid,
  Table, TableBody, TableCell, TableContainer, TableHead,
  TableRow, Typography, Paper,
} from '@mui/material'
import {
  LineChart, Line, XAxis, YAxis, Tooltip,
  CartesianGrid, ResponsiveContainer, Legend,
} from 'recharts'
import { api } from '../api/client'

function fmt(n) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency', currency: 'USD', maximumFractionDigits: 0,
  }).format(n ?? 0)
}

function fmtSmall(n) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency', currency: 'USD', minimumFractionDigits: 2,
  }).format(n ?? 0)
}

export default function Reports() {
  const [summary, setSummary]   = useState(null)
  const [perf,    setPerf]      = useState(null)
  const [loading, setLoading]   = useState(true)
  const [error,   setError]     = useState(null)

  useEffect(() => {
    Promise.all([
      api.get('/portal-api/reports/summary'),
      api.get('/portal-api/reports/performance'),
    ])
      .then(([s, p]) => { setSummary(s); setPerf(p); setLoading(false) })
      .catch(e => { setError(e.message); setLoading(false) })
  }, [])

  if (loading) return <Box display="flex" justifyContent="center" mt={8}><CircularProgress /></Box>
  if (error)   return <Alert severity="error">{error}</Alert>

  return (
    <Box>
      <Typography variant="h4" gutterBottom>Portfolio Reports</Typography>
      <Typography variant="body1" color="text.secondary" mb={3}>
        Premium feature — full portfolio analytics and performance history.
      </Typography>

      {/* ── KPI row ─────────────────────────────────────────────────── */}
      <Grid container spacing={2} mb={3}>
        {[
          { label: 'Total Value',      value: fmt(summary.total_value) },
          { label: 'Total Cost Basis', value: fmt(summary.total_cost) },
          { label: 'Total Gain',       value: `+${fmt(summary.total_gain)}` },
          { label: 'Total Gain %',     value: `+${summary.total_gain_pct?.toFixed(2)}%` },
          { label: 'YTD Return',       value: `+${summary.ytd_return_pct?.toFixed(2)}%` },
        ].map(k => (
          <Grid item xs={6} sm={4} md={2} key={k.label}>
            <Card>
              <CardContent sx={{ p: 2 }}>
                <Typography variant="caption" color="text.secondary" display="block">
                  {k.label}
                </Typography>
                <Typography variant="h6" fontWeight={700}>{k.value}</Typography>
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>

      {/* ── Performance Chart ─────────────────────────────────────── */}
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Typography variant="h6" mb={2}>Portfolio Value — 12 Month History</Typography>
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={perf.data_points} margin={{ left: 16 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(240,246,252,0.08)" />
              <XAxis
                dataKey="month"
                tick={{ fontSize: 11 }}
                tickLine={false}
                interval="preserveStartEnd"
              />
              <YAxis
                tickFormatter={v =>
                  `$${(v / 1000000 >= 1 ? (v / 1000000).toFixed(1) + 'M' : (v / 1000).toFixed(0) + 'K')}`
                }
                tick={{ fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                width={72}
              />
              <Tooltip
                formatter={(v, name) => [fmt(v), 'Portfolio Value']}
                contentStyle={{ backgroundColor: '#1c2128', border: '1px solid rgba(240,246,252,0.1)', borderRadius: 8 }}
                labelStyle={{ color: '#e6edf3', fontWeight: 600 }}
                itemStyle={{ color: '#8b949e' }}
              />
              <Line
                type="monotone"
                dataKey="value"
                stroke="#1a237e"
                strokeWidth={2.5}
                dot={false}
                activeDot={{ r: 5 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* ── Account performance table ──────────────────────────────── */}
      <Typography variant="h6" fontWeight={600} mb={1.5}>
        Account Performance Detail
      </Typography>

      <TableContainer
        component={Paper}
        elevation={0}
        sx={{ border: '1px solid rgba(240,246,252,0.08)' }}
      >
        <Table size="small">
          <TableHead>
            <TableRow sx={{ bgcolor: '#1c2128' }}>
              <TableCell><strong>Account</strong></TableCell>
              <TableCell><strong>Type</strong></TableCell>
              <TableCell align="right"><strong>Current Value</strong></TableCell>
              <TableCell align="right"><strong>Cost Basis</strong></TableCell>
              <TableCell align="right"><strong>Gain / Loss</strong></TableCell>
              <TableCell align="right"><strong>Gain %</strong></TableCell>
              <TableCell align="right"><strong>YTD %</strong></TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {summary.accounts?.map(a => {
              const up = (a.gain ?? 0) >= 0
              return (
                <TableRow key={a.id} hover>
                  <TableCell>
                    <Typography variant="body2" fontWeight={600}>{a.name}</Typography>
                    <Typography variant="caption" color="text.secondary">{a.id}</Typography>
                  </TableCell>
                  <TableCell>{a.type}</TableCell>
                  <TableCell align="right" sx={{ fontWeight: 600 }}>
                    {fmtSmall(a.value)}
                  </TableCell>
                  <TableCell align="right">{fmtSmall(a.cost)}</TableCell>
                  <TableCell align="right" sx={{ color: up ? 'success.main' : 'error.main', fontWeight: 600 }}>
                    {up ? '+' : ''}{fmtSmall(a.gain)}
                  </TableCell>
                  <TableCell align="right" sx={{ color: up ? 'success.main' : 'error.main' }}>
                    {up ? '+' : ''}{a.gain_pct?.toFixed(2)}%
                  </TableCell>
                  <TableCell
                    align="right"
                    sx={{ color: (a.ytd_return ?? 0) >= 0 ? 'success.main' : 'error.main' }}
                  >
                    {(a.ytd_return ?? 0) >= 0 ? '+' : ''}{a.ytd_return?.toFixed(1)}%
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  )
}
