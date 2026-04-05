import { useEffect, useState }          from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Alert, Box, Button, Card, CardContent, CircularProgress,
  Divider, FormControl, InputLabel, MenuItem,
  Select, TextField, Typography,
} from '@mui/material'
import ArrowBackIcon  from '@mui/icons-material/ArrowBack'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import { api }         from '../api/client'

function fmt(n) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency', currency: 'USD', minimumFractionDigits: 2,
  }).format(n ?? 0)
}

export default function Transfer() {
  const navigate          = useNavigate()
  const [searchParams]    = useSearchParams()
  const defaultFrom       = searchParams.get('from') ?? ''

  const [accounts,  setAccounts]  = useState([])
  const [loading,   setLoading]   = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [result,    setResult]    = useState(null)
  const [error,     setError]     = useState(null)

  const [fromAcc,  setFromAcc]  = useState(defaultFrom)
  const [toAcc,    setToAcc]    = useState('')
  const [amount,   setAmount]   = useState('')
  const [note,     setNote]     = useState('')

  useEffect(() => {
    api.get('/portal-api/accounts')
      .then(d  => { setAccounts(d.accounts ?? []); setLoading(false) })
      .catch(e => { setError(e.message); setLoading(false) })
  }, [])

  const handleSubmit = async e => {
    e.preventDefault()
    if (!fromAcc)        return setError('Select a source account')
    if (!toAcc.trim())   return setError('Enter a destination account')
    const amt = parseFloat(amount)
    if (!amt || amt <= 0) return setError('Enter a valid amount')

    setError(null)
    setSubmitting(true)
    try {
      const resp = await api.post(`/portal-api/accounts/${fromAcc}/transfer`, {
        to_account: toAcc.trim(),
        amount:     amt,
        note:       note.trim() || undefined,
      })
      setResult(resp)
    } catch (e) {
      setError(e.message)
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) return <Box display="flex" justifyContent="center" mt={8}><CircularProgress /></Box>

  if (result) {
    return (
      <Box maxWidth={520} mx="auto" mt={4}>
        <Card>
          <CardContent sx={{ p: 4, textAlign: 'center' }}>
            <CheckCircleIcon color="success" sx={{ fontSize: 64, mb: 2 }} />
            <Typography variant="h5" fontWeight={700} gutterBottom>
              Transfer Submitted
            </Typography>
            <Typography variant="body2" color="text.secondary" mb={3}>
              Your transfer has been submitted and is pending settlement.
            </Typography>

            <Box bgcolor="#1c2128" borderRadius={2} p={2} textAlign="left" mb={3} sx={{ border: '1px solid rgba(240,246,252,0.08)' }}>
              {[
                ['Transfer ID',    result.transfer_id],
                ['From Account',   result.from_account],
                ['To Account',     result.to_account],
                ['Amount',         fmt(result.amount)],
                ['Status',         result.status],
                ['Est. Settlement',result.estimated_settlement],
                ['Submitted At',   result.submitted_at],
              ].map(([label, value]) => (
                <Box key={label} display="flex" justifyContent="space-between" py={0.5}>
                  <Typography variant="caption" color="text.secondary">{label}</Typography>
                  <Typography variant="caption" fontWeight={600}>{value}</Typography>
                </Box>
              ))}
            </Box>

            <Button variant="contained" onClick={() => navigate('/accounts')}>
              Back to Accounts
            </Button>
          </CardContent>
        </Card>
      </Box>
    )
  }

  return (
    <Box maxWidth={520} mx="auto">
      <Button
        startIcon={<ArrowBackIcon />}
        onClick={() => navigate('/accounts')}
        variant="text"
        sx={{ mb: 2 }}
      >
        Back to Accounts
      </Button>

      <Card>
        <CardContent sx={{ p: 4 }}>
          <Typography variant="h5" fontWeight={700} gutterBottom>
            Transfer Funds
          </Typography>
          <Typography variant="body2" color="text.secondary" mb={3}>
            Transfers typically settle within 2 business days.
            Premium feature — enforced by OPA policy at the APIM gateway.
          </Typography>

          <Divider sx={{ mb: 3 }} />

          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

          <Box component="form" onSubmit={handleSubmit} display="flex" flexDirection="column" gap={2.5}>
            {/* Source account */}
            <FormControl fullWidth required>
              <InputLabel>From Account</InputLabel>
              <Select
                value={fromAcc}
                label="From Account"
                onChange={e => setFromAcc(e.target.value)}
              >
                {accounts.map(a => (
                  <MenuItem key={a.id} value={a.id}>
                    {a.name} ({a.id}) — {fmt(a.value)}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            {/* Destination */}
            <TextField
              label="To Account"
              placeholder="e.g. ACC002001 or external account number"
              value={toAcc}
              onChange={e => setToAcc(e.target.value)}
              required
              fullWidth
              helperText="Enter an ABC account ID or external account number"
            />

            {/* Amount */}
            <TextField
              label="Amount (USD)"
              type="number"
              inputProps={{ min: 0.01, step: 0.01 }}
              value={amount}
              onChange={e => setAmount(e.target.value)}
              required
              fullWidth
            />

            {/* Note */}
            <TextField
              label="Note (optional)"
              value={note}
              onChange={e => setNote(e.target.value)}
              fullWidth
              multiline
              rows={2}
            />

            <Button
              type="submit"
              variant="contained"
              size="large"
              disabled={submitting}
              sx={{ mt: 1 }}
            >
              {submitting ? <CircularProgress size={22} color="inherit" /> : 'Submit Transfer'}
            </Button>
          </Box>
        </CardContent>
      </Card>
    </Box>
  )
}
