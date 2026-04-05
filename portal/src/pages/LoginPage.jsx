import {
  Box, Button, Card, CardActionArea, CardContent,
  Chip, Container, Divider, Typography,
} from '@mui/material'
import LockOutlinedIcon   from '@mui/icons-material/LockOutlined'
import SecurityIcon       from '@mui/icons-material/Security'
import AccountBalanceIcon from '@mui/icons-material/AccountBalance'

const DEMO_USERS = [
  {
    username: 'abc.user1',
    password: 'Password1!',
    name:     'Alex Chen',
    tier:     'basic',
    accounts: 'ACC001001 · ACC001002 · ACC001003',
    note:     '20 req/min rate limit',
    color:    'default',
  },
  {
    username: 'abc.user2',
    password: 'Password2!',
    name:     'Jordan Rivera',
    tier:     'premium',
    accounts: 'ACC002001 · ACC002002',
    note:     'Transfer + Reports access',
    color:    'warning',
  },
  {
    username: 'abc.user3',
    password: 'Password3!',
    name:     'Morgan Patel',
    tier:     'premium',
    accounts: 'ACC003001 · ACC003002 · ACC003003',
    note:     'Largest portfolio',
    color:    'warning',
  },
  {
    username: 'abc.admin',
    password: 'AdminPass!',
    name:     'Admin User',
    tier:     'admin',
    accounts: 'ACC001001 · ACC001002 · ACC002001 · ACC003001',
    note:     'Unlimited — Admin panel access',
    color:    'error',
  },
]

/**
 * LoginPage — landing page shown when no session is active.
 *
 * Clicking any user card initiates the OIDC Auth Code + PKCE flow via
 * oauth2-proxy.  The user still enters credentials in Keycloak (which
 * federates to the webseal-sim realm).  The cards are informational —
 * they show what demo users exist and their tier characteristics.
 */
export default function LoginPage() {
  const handleLogin = () => {
    // Must go through Caddy (abc.authstack.local), not the raw Vite dev-server port.
    window.location.href =
      `http://abc.authstack.local/oauth2/sign_in?rd=${encodeURIComponent('/portal/dashboard')}`
  }

  return (
    <Box
      minHeight="100vh"
      bgcolor="#0d1117"
      display="flex"
      flexDirection="column"
    >
      {/* ── Header ──────────────────────────────────────────────────────── */}
      <Box
        component="header"
        sx={{
          px: 4, py: 2, display: 'flex', alignItems: 'center',
          borderBottom: '1px solid rgba(240,246,252,0.08)',
        }}
      >
        <SecurityIcon sx={{ color: '#fff', mr: 1 }} />
        <Typography variant="h6" fontWeight={700} color="#fff">
          ABC&nbsp;<span style={{ fontWeight: 300 }}>Wealth Portal</span>
        </Typography>
      </Box>

      <Container maxWidth="lg" sx={{ flex: 1, py: 8 }}>
        {/* ── Hero ────────────────────────────────────────────────────── */}
        <Box textAlign="center" mb={6}>
          <AccountBalanceIcon sx={{ fontSize: 64, color: 'secondary.main', mb: 2 }} />
          <Typography variant="h3" fontWeight={700} color="#fff" gutterBottom>
            Welcome to ABC Wealth Portal
          </Typography>
          <Typography variant="h6" color="rgba(255,255,255,0.7)" mb={4} maxWidth={560} mx="auto">
            A real-world React application secured end-to-end by OIDC, APIM, OPA,
            and BFF session management — no JWT ever reaches the browser.
          </Typography>

          <Button
            variant="contained"
            color="secondary"
            size="large"
            startIcon={<LockOutlinedIcon />}
            onClick={handleLogin}
            sx={{ px: 5, py: 1.5, fontSize: 16, fontWeight: 700, borderRadius: 2 }}
          >
            Sign In with ABC SSO
          </Button>
        </Box>

        <Divider sx={{ borderColor: 'rgba(240,246,252,0.1)', mb: 5 }} />

        {/* ── Demo user cards ─────────────────────────────────────────── */}
        <Typography variant="overline" color="rgba(230,237,243,0.4)" display="block" mb={2}>
          Demo users — enter these credentials in Keycloak after clicking Sign In
        </Typography>

        <Box
          display="grid"
          gridTemplateColumns="repeat(auto-fill, minmax(260px, 1fr))"
          gap={2}
        >
          {DEMO_USERS.map(u => (
            <Card key={u.username} elevation={0}>
              <CardActionArea onClick={handleLogin}>
                <CardContent sx={{ p: 2.5 }}>
                  <Box display="flex" justifyContent="space-between" alignItems="flex-start" mb={1}>
                    <Typography variant="subtitle1" fontWeight={700}>
                      {u.name}
                    </Typography>
                    <Chip
                      label={u.tier.toUpperCase()}
                      color={u.color}
                      size="small"
                    />
                  </Box>

                  <Box
                    sx={{
                      bgcolor: '#1c2128', borderRadius: 1, p: 1.5, mb: 1.5,
                      fontFamily: 'monospace', fontSize: 13,
                      border: '1px solid rgba(240,246,252,0.08)',
                    }}
                  >
                    <Box>
                      <Typography component="span" variant="caption" color="text.secondary">
                        username:{' '}
                      </Typography>
                      <Typography component="span" variant="caption" fontWeight={600}>
                        {u.username}
                      </Typography>
                    </Box>
                    <Box>
                      <Typography component="span" variant="caption" color="text.secondary">
                        password:{' '}
                      </Typography>
                      <Typography component="span" variant="caption" fontWeight={600}>
                        {u.password}
                      </Typography>
                    </Box>
                  </Box>

                  <Typography variant="caption" color="text.secondary" display="block">
                    {u.accounts}
                  </Typography>
                  <Typography variant="caption" color="text.disabled">
                    {u.note}
                  </Typography>
                </CardContent>
              </CardActionArea>
            </Card>
          ))}
        </Box>

        {/* ── Auth flow footnote ──────────────────────────────────────── */}
        <Box
          mt={5} p={2.5}
          sx={{
            borderRadius: 2,
            bgcolor: 'rgba(240,246,252,0.04)',
            border: '1px solid rgba(240,246,252,0.08)',
          }}
        >
          <Typography variant="caption" color="rgba(230,237,243,0.5)" display="block">
            <strong style={{ color: 'rgba(230,237,243,0.8)' }}>Auth flow: </strong>
            Browser → Caddy → oauth2-proxy (OIDC Auth Code + PKCE) → Keycloak SP (abc-realm)
            → federate → Keycloak webseal-sim → authenticate → JWT stored in Valkey →
            httpOnly cookie set → browser never sees a raw JWT.
          </Typography>
        </Box>
      </Container>
    </Box>
  )
}
