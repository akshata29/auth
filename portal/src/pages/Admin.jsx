import { useEffect, useState } from 'react'
import {
  Alert, Box, Card, CardContent, Chip, CircularProgress,
  Tab, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, Tabs, Typography, Paper,
} from '@mui/material'
import { api } from '../api/client'

const TIER_COLOR = { basic: 'default', premium: 'warning', admin: 'error' }
const RESULT_COLOR = { SUCCESS: 'success', DENIED: 'error', FAILED: 'error' }

export default function Admin() {
  const [tab,     setTab]     = useState(0)
  const [users,   setUsers]   = useState(null)
  const [audit,   setAudit]   = useState(null)
  const [loading, setLoading] = useState(true)
  const [error,   setError]   = useState(null)

  useEffect(() => {
    Promise.all([
      api.get('/portal-api/admin/users'),
      api.get('/portal-api/admin/audit'),
    ])
      .then(([u, a]) => { setUsers(u); setAudit(a); setLoading(false) })
      .catch(e => { setError(e.message); setLoading(false) })
  }, [])

  if (loading) return <Box display="flex" justifyContent="center" mt={8}><CircularProgress /></Box>
  if (error)   return <Alert severity="error">{error}</Alert>

  return (
    <Box>
      <Typography variant="h4" gutterBottom>Admin Panel</Typography>
      <Typography variant="body1" color="text.secondary" mb={3}>
        Admin-tier access only — enforced by OPA policy at the APIM gateway layer.
      </Typography>

      {/* ── KPI cards ───────────────────────────────────────────────── */}
      <Box display="flex" gap={2} mb={3} flexWrap="wrap">
        <Card sx={{ minWidth: 160 }}>
          <CardContent sx={{ p: 2 }}>
            <Typography variant="caption" color="text.secondary">Total Users</Typography>
            <Typography variant="h5" fontWeight={700}>{users.total}</Typography>
          </CardContent>
        </Card>
        <Card sx={{ minWidth: 160 }}>
          <CardContent sx={{ p: 2 }}>
            <Typography variant="caption" color="text.secondary">Audit Events</Typography>
            <Typography variant="h5" fontWeight={700}>{audit.total}</Typography>
          </CardContent>
        </Card>
        <Card sx={{ minWidth: 160 }}>
          <CardContent sx={{ p: 2 }}>
            <Typography variant="caption" color="text.secondary">Denied Events</Typography>
            <Typography variant="h5" fontWeight={700} color="error.main">
              {audit.events?.filter(e => e.result !== 'SUCCESS').length ?? 0}
            </Typography>
          </CardContent>
        </Card>
      </Box>

      {/* ── Tabs ────────────────────────────────────────────────────── */}
      <Card>
        <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ borderBottom: 1, borderColor: 'divider' }}>
          <Tab label="Users" />
          <Tab label="Audit Log" />
        </Tabs>

        {/* Users table */}
        {tab === 0 && (
          <TableContainer component={Paper} elevation={0}>
            <Table size="small">
              <TableHead>
                <TableRow sx={{ bgcolor: '#1c2128' }}>
                  <TableCell><strong>User ID</strong></TableCell>
                  <TableCell><strong>Display Name</strong></TableCell>
                  <TableCell><strong>Tier</strong></TableCell>
                  <TableCell align="right"><strong>Accounts</strong></TableCell>
                  <TableCell><strong>Last Login</strong></TableCell>
                  <TableCell><strong>Status</strong></TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {users.users?.map(u => (
                  <TableRow key={u.user_id} hover>
                    <TableCell sx={{ fontFamily: 'monospace' }}>{u.user_id}</TableCell>
                    <TableCell fontWeight={600}>{u.display_name}</TableCell>
                    <TableCell>
                      <Chip
                        label={u.tier.toUpperCase()}
                        color={TIER_COLOR[u.tier] ?? 'default'}
                        size="small"
                      />
                    </TableCell>
                    <TableCell align="right">{u.account_count}</TableCell>
                    <TableCell sx={{ fontSize: 12 }}>{u.last_login}</TableCell>
                    <TableCell>
                      <Chip label={u.status} color="success" size="small" variant="outlined" />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}

        {/* Audit log table */}
        {tab === 1 && (
          <TableContainer component={Paper} elevation={0}>
            <Table size="small">
              <TableHead>
                <TableRow sx={{ bgcolor: '#1c2128' }}>
                  <TableCell><strong>Time</strong></TableCell>
                  <TableCell><strong>User</strong></TableCell>
                  <TableCell><strong>Action</strong></TableCell>
                  <TableCell><strong>Resource</strong></TableCell>
                  <TableCell><strong>Result</strong></TableCell>
                  <TableCell><strong>IP</strong></TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {audit.events?.map(ev => (
                  <TableRow
                    key={ev.event_id}
                    hover
                    sx={ev.result !== 'SUCCESS' ? { bgcolor: 'rgba(239,83,80,0.08)' } : {}}
                  >
                    <TableCell sx={{ fontSize: 12, whiteSpace: 'nowrap' }}>{ev.timestamp}</TableCell>
                    <TableCell sx={{ fontFamily: 'monospace', fontSize: 12 }}>{ev.user_id}</TableCell>
                    <TableCell>
                      <Typography variant="caption" fontWeight={600}>{ev.action}</Typography>
                    </TableCell>
                    <TableCell sx={{ fontFamily: 'monospace', fontSize: 12 }}>{ev.resource}</TableCell>
                    <TableCell>
                      <Chip
                        label={ev.result}
                        color={RESULT_COLOR[ev.result] ?? 'default'}
                        size="small"
                        variant={ev.result === 'SUCCESS' ? 'outlined' : 'filled'}
                      />
                    </TableCell>
                    <TableCell sx={{ fontFamily: 'monospace', fontSize: 12 }}>{ev.ip}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>
    </Box>
  )
}
