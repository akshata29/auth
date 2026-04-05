import { useEffect, useState }       from 'react'
import { useParams, useNavigate }    from 'react-router-dom'
import {
  Alert, Box, Button, Card, CardContent, Chip,
  CircularProgress, Divider, Table, TableBody,
  TableCell, TableContainer, TableHead, TableRow,
  Typography, Paper,
} from '@mui/material'
import ArrowBackIcon    from '@mui/icons-material/ArrowBack'
import SwapHorizIcon    from '@mui/icons-material/SwapHoriz'
import TrendingUpIcon   from '@mui/icons-material/TrendingUp'
import TrendingDownIcon from '@mui/icons-material/TrendingDown'
import { api }          from '../api/client'
import { useAuth }      from '../context/AuthContext'

const TYPE_COLOR = {
  IRA: '#1a237e', BROK: '#f57f17', '401K': '#2e7d32', HSA: '#0288d1',
}
const TX_CHIP = {
  BUY:        { color: 'primary',   label: 'BUY' },
  SELL:       { color: 'error',     label: 'SELL' },
  DIVIDEND:   { color: 'success',   label: 'DIV' },
  DEPOSIT:    { color: 'info',      label: 'DEP' },
  WITHDRAWAL: { color: 'warning',   label: 'WDR' },
}

function fmt(n) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency', currency: 'USD', minimumFractionDigits: 2,
  }).format(n ?? 0)
}

export default function AccountDetail() {
  const { id }     = useParams()
  const navigate   = useNavigate()
  const { user }   = useAuth()
  const [data,    setData]    = useState(null)
  const [loading, setLoading] = useState(true)
  const [error,   setError]   = useState(null)

  const canTransfer = ['premium', 'admin'].includes(user?.user_tier)

  useEffect(() => {
    api.get(`/portal-api/accounts/${id}`)
      .then(d  => { setData(d); setLoading(false) })
      .catch(e => { setError(e.message); setLoading(false) })
  }, [id])

  if (loading) return <Box display="flex" justifyContent="center" mt={8}><CircularProgress /></Box>
  if (error)   return <Alert severity="error">{error}</Alert>

  const gain   = data.gain ?? 0
  const gainUp = gain >= 0

  return (
    <Box>
      {/* ── Back + action bar ───────────────────────────────────────── */}
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Button
          startIcon={<ArrowBackIcon />}
          onClick={() => navigate('/accounts')}
          variant="text"
        >
          All Accounts
        </Button>

        {canTransfer && (
          <Button
            variant="contained"
            startIcon={<SwapHorizIcon />}
            onClick={() => navigate(`/transfer?from=${id}`)}
          >
            Transfer Funds
          </Button>
        )}
      </Box>

      {/* ── Account header card ─────────────────────────────────────── */}
      <Card sx={{ mb: 3 }}>
        <CardContent sx={{ p: 3 }}>
          <Box display="flex" justifyContent="space-between" flexWrap="wrap" gap={2}>
            <Box>
              <Box display="flex" alignItems="center" gap={1} mb={0.5}>
                <Chip
                  label={data.type}
                  size="small"
                  sx={{ bgcolor: TYPE_COLOR[data.type] ?? '#666', color: '#fff', fontWeight: 700 }}
                />
                <Chip label={data.status} size="small" color="success" variant="outlined" />
              </Box>
              <Typography variant="h4" fontWeight={700}>{data.name}</Typography>
              <Typography variant="body2" color="text.secondary">
                {data.institution} · Account #{data.id} · Opened {data.opened}
              </Typography>
            </Box>

            <Box textAlign={{ xs: 'left', sm: 'right' }}>
              <Typography variant="h3" fontWeight={700} color="primary.main">
                {fmt(data.value)}
              </Typography>
              <Box display="flex" alignItems="center" gap={1} justifyContent={{ xs: 'flex-start', sm: 'flex-end' }}>
                {gainUp
                  ? <TrendingUpIcon color="success" />
                  : <TrendingDownIcon color="error" />}
                <Typography
                  variant="body1"
                  fontWeight={600}
                  color={gainUp ? 'success.main' : 'error.main'}
                >
                  {gainUp ? '+' : ''}{fmt(gain)} ({gainUp ? '+' : ''}{data.gain_pct?.toFixed(2)}%)
                </Typography>
              </Box>
            </Box>
          </Box>

          <Divider sx={{ my: 2 }} />

          <Box display="flex" gap={4} flexWrap="wrap">
            <Box>
              <Typography variant="caption" color="text.secondary">Cost Basis</Typography>
              <Typography variant="body1" fontWeight={600}>{fmt(data.cost_basis)}</Typography>
            </Box>
            <Box>
              <Typography variant="caption" color="text.secondary">YTD Return</Typography>
              <Typography
                variant="body1"
                fontWeight={600}
                color={(data.ytd_return ?? 0) >= 0 ? 'success.main' : 'error.main'}
              >
                {(data.ytd_return ?? 0) >= 0 ? '+' : ''}{data.ytd_return?.toFixed(1)}%
              </Typography>
            </Box>
          </Box>
        </CardContent>
      </Card>

      {/* ── Transaction table ───────────────────────────────────────── */}
      <Typography variant="h6" fontWeight={600} mb={1.5}>
        Transaction History
      </Typography>

      <TableContainer component={Paper} elevation={0} sx={{ border: '1px solid rgba(240,246,252,0.08)' }}>
        <Table size="small">
          <TableHead>
            <TableRow sx={{ bgcolor: '#1c2128' }}>
              <TableCell><strong>Date</strong></TableCell>
              <TableCell><strong>Type</strong></TableCell>
              <TableCell><strong>Description</strong></TableCell>
              <TableCell align="right"><strong>Shares</strong></TableCell>
              <TableCell align="right"><strong>Price</strong></TableCell>
              <TableCell align="right"><strong>Amount</strong></TableCell>
              <TableCell align="right"><strong>Balance</strong></TableCell>
              <TableCell><strong>Status</strong></TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {data.transactions?.map(tx => {
              const chip = TX_CHIP[tx.type] ?? { color: 'default', label: tx.type }
              return (
                  <TableRow key={tx.id} hover sx={{ '&:hover': { bgcolor: 'rgba(240,246,252,0.04)' } }}>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{tx.date}</TableCell>
                  <TableCell>
                    <Chip label={chip.label} color={chip.color} size="small" />
                  </TableCell>
                  <TableCell>{tx.description}</TableCell>
                  <TableCell align="right">
                    {tx.shares != null ? tx.shares.toFixed(2) : '—'}
                  </TableCell>
                  <TableCell align="right">
                    {tx.price != null ? fmt(tx.price) : '—'}
                  </TableCell>
                  <TableCell align="right" sx={{ fontWeight: 600 }}>
                    {fmt(tx.amount)}
                  </TableCell>
                  <TableCell align="right">{fmt(tx.balance)}</TableCell>
                  <TableCell>
                    <Chip label={tx.status} size="small" color="default" variant="outlined" />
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
