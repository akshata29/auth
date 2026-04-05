import { Outlet, Navigate } from 'react-router-dom'
import { Box, CircularProgress } from '@mui/material'
import { useAuth } from '../context/AuthContext'

/**
 * ProtectedRoute — wraps all authenticated sections of the app.
 *
 * Shows a full-screen spinner while the session check is in flight.
 * If there is no active session redirects to /login (LoginPage then
 * triggers the OIDC Auth Code + PKCE flow via oauth2-proxy).
 */
export default function ProtectedRoute() {
  const { user, loading } = useAuth()

  if (loading) {
    return (
      <Box
        display="flex"
        justifyContent="center"
        alignItems="center"
        minHeight="100vh"
        bgcolor="background.default"
      >
        <CircularProgress size={48} />
      </Box>
    )
  }

  return user ? <Outlet /> : <Navigate to="/login" replace />
}
