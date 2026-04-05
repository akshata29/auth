import { useEffect, useState }  from 'react'
import { useNavigate }           from 'react-router-dom'
import {
  Alert, Box, Card, CardActionArea, CardContent,
  Chip, CircularProgress, Grid, Typography,
} from '@mui/material'
import TrendingUpIcon   from '@mui/icons-material/TrendingUp'
import TrendingDownIcon from '@mui/icons-material/TrendingDown'
import { api } from '../api/client'

const TYPE_COLOR = {
  IRA:  '#1a237e',
  BROK: '#f57f17',
  '401K': '#2e7d32',
  HSA:  '#0288d1',
}

function fmt(n) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency', currency: 'USD', maximumFractionDigits: 0,
  }).format(n)
}

function AccountCard({ account, onClick }) {
  const gain   = account.gain    ?? 0
  const gainUp = gain >= 0

  return (
    <Card sx={{ height: '100%' }}>
      <CardActionArea onClick={onClick} sx={{ height: '100%' }}>
        <CardContent sx={{ p: 3 }}>
          {/* Type badge + name */}
          <Box display="flex" justifyContent="space-between" alignItems="flex-start" mb={1.5}>
            <Chip
              label={account.type}
              size="small"
              sx={{ bgcolor: TYPE_COLOR[account.type] ?? '#666', color: '#fff', fontWeight: 700, border: 'none' }}
            />
            <Chip
              label={account.status}
              size="small"
              color="success"
              variant="outlined"
            />
          </Box>

          <Typography variant="h6" fontWeight={700} gutterBottom>
            {account.name}
          </Typography>
          <Typography variant="caption" color="text.secondary" display="block" mb={2}>
            {account.institution} · #{account.id}
          </Typography>

          {/* Value */}
          <Typography variant="h4" fontWeight={700} color="primary.main" mb={1}>
            {fmt(account.value)}
          </Typography>

          {/* Gain / YTD */}
          <Box display="flex" gap={2}>
            <Box>
              <Typography variant="caption" color="text.secondary">Total Gain</Typography>
              <Box display="flex" alignItems="center" gap={0.5}>
                {gainUp
                  ? <TrendingUpIcon fontSize="small" color="success" />
                  : <TrendingDownIcon fontSize="small" color="error" />}
                <Typography
                  variant="body2"
                  fontWeight={600}
                  color={gainUp ? 'success.main' : 'error.main'}
                >
                  {gainUp ? '+' : ''}{fmt(gain)}
                </Typography>
              </Box>
            </Box>
            <Box>
              <Typography variant="caption" color="text.secondary">YTD Return</Typography>
              <Typography
                variant="body2"
                fontWeight={600}
                color={(account.ytd_return ?? 0) >= 0 ? 'success.main' : 'error.main'}
              >
                {(account.ytd_return ?? 0) >= 0 ? '+' : ''}{account.ytd_return?.toFixed(1)}%
              </Typography>
            </Box>
          </Box>

          <Typography
            variant="caption"
            color="text.disabled"
            display="block"
            mt={1.5}
          >
            Opened {account.opened}
          </Typography>
        </CardContent>
      </CardActionArea>
    </Card>
  )
}

export default function Accounts() {
  const [data,    setData]    = useState(null)
  const [loading, setLoading] = useState(true)
  const [error,   setError]   = useState(null)
  const navigate = useNavigate()

  useEffect(() => {
    api.get('/portal-api/accounts')
      .then(d  => { setData(d); setLoading(false) })
      .catch(e => { setError(e.message); setLoading(false) })
  }, [])

  if (loading) return <Box display="flex" justifyContent="center" mt={8}><CircularProgress /></Box>
  if (error)   return <Alert severity="error">{error}</Alert>

  return (
    <Box>
      <Box mb={3} display="flex" justifyContent="space-between" alignItems="flex-end">
        <Box>
          <Typography variant="h4" gutterBottom>My Accounts</Typography>
          <Typography variant="body1" color="text.secondary">
            {data.count} account{data.count !== 1 ? 's' : ''} ·&nbsp;
            Total value:{' '}
            <strong>
              {new Intl.NumberFormat('en-US', {
                style: 'currency', currency: 'USD', maximumFractionDigits: 0,
              }).format(data.total_value)}
            </strong>
          </Typography>
        </Box>
      </Box>

      <Grid container spacing={2}>
        {data.accounts.map(account => (
          <Grid item xs={12} sm={6} md={4} key={account.id}>
            <AccountCard
              account={account}
              onClick={() => navigate(`/accounts/${account.id}`)}
            />
          </Grid>
        ))}
      </Grid>
    </Box>
  )
}
