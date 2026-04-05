import { useState } from 'react'
import { Outlet, useNavigate, useLocation }           from 'react-router-dom'
import { useAuth }                                     from '../context/AuthContext'
import {
  AppBar, Box, Drawer, Toolbar, Typography, List,
  ListItem, ListItemButton, ListItemIcon, ListItemText,
  Avatar, Chip, Divider, IconButton, Tooltip,
} from '@mui/material'
import DashboardIcon           from '@mui/icons-material/Dashboard'
import AccountBalanceIcon      from '@mui/icons-material/AccountBalance'
import SwapHorizIcon           from '@mui/icons-material/SwapHoriz'
import BarChartIcon            from '@mui/icons-material/BarChart'
import AdminPanelSettingsIcon  from '@mui/icons-material/AdminPanelSettings'
import LogoutIcon              from '@mui/icons-material/Logout'
import SecurityIcon            from '@mui/icons-material/Security'
import AccountTreeIcon         from '@mui/icons-material/AccountTree'
import SchemaIcon          from '@mui/icons-material/Schema'
import PlayCircleOutlinedIcon from '@mui/icons-material/PlayCircleOutlined'
import TuneIcon            from '@mui/icons-material/Tune'
const DRAWER_W = 240

const NAV = [
  { label: 'Dashboard', icon: <DashboardIcon />,          path: '/dashboard', tiers: ['basic','premium','admin'] },
  { label: 'Accounts',  icon: <AccountBalanceIcon />,     path: '/accounts',  tiers: ['basic','premium','admin'] },
  { label: 'Transfer',  icon: <SwapHorizIcon />,          path: '/transfer',  tiers: ['premium','admin'] },
  { label: 'Reports',   icon: <BarChartIcon />,           path: '/reports',   tiers: ['premium','admin'] },
  { label: 'Admin',        icon: <AdminPanelSettingsIcon />,    path: '/admin',        tiers: ['admin'] },
  { label: 'Architecture',  icon: <AccountTreeIcon />,          path: '/architecture',  tiers: ['basic','premium','admin'] },
  { label: 'Workflow',      icon: <SchemaIcon />,                path: '/workflow',      tiers: ['basic','premium','admin'] },
  { label: 'Demo',          icon: <PlayCircleOutlinedIcon />,    path: '/demo',          tiers: ['basic','premium','admin'] },
  { label: 'Settings',      icon: <TuneIcon />,                  path: '/settings',      tiers: ['basic','premium','admin'] },
]

const TIER_COLOR = { basic: 'default', premium: 'warning', admin: 'error' }
const TIER_LABEL = { basic: 'BASIC',   premium: 'PREMIUM', admin: 'ADMIN' }

export default function Layout() {
  const { user }   = useAuth()
  const navigate   = useNavigate()
  const { pathname } = useLocation()

  const tier    = user?.user_tier  ?? 'basic'
  const userId  = user?.user_id    ?? ''
  const initials = userId.split('.').map(s => s[0]?.toUpperCase() ?? '').join('')

  const navItems = NAV.filter(n => n.tiers.includes(tier))

  return (
    <Box sx={{ display: 'flex' }}>
      {/* ── Top AppBar ─────────────────────────────────────────────────── */}
      <AppBar
        position="fixed"
        elevation={0}
        sx={{
          zIndex: theme => theme.zIndex.drawer + 1,
          bgcolor: 'rgba(13,17,23,0.85)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
          borderBottom: '1px solid rgba(240,246,252,0.08)',
          boxShadow: '0 1px 0 rgba(240,246,252,0.05)',
        }}
      >
        <Toolbar>
          <SecurityIcon sx={{ mr: 1, opacity: 0.8 }} />
          <Typography variant="h6" fontWeight={700} sx={{ flexGrow: 1 }}>
            ABC&nbsp;<span style={{ fontWeight: 300 }}>Wealth Portal</span>
          </Typography>

          <Chip
            label={TIER_LABEL[tier] ?? tier.toUpperCase()}
            color={TIER_COLOR[tier] ?? 'default'}
            size="small"
            sx={{ mr: 2, fontWeight: 700, letterSpacing: 0.5 }}
          />

          <Typography variant="body2" sx={{ mr: 1, opacity: 0.85 }}>
            {userId}
          </Typography>

          <Tooltip title="Sign out">
            <IconButton
              color="inherit"
              onClick={() => {
                const base = 'http://abc.authstack.local';
                const portalLogin = base + '/portal/login';
                const websealLogout =
                  base + '/auth/realms/webseal-sim/protocol/openid-connect/logout' +
                  '?client_id=keycloak-abc-sp&post_logout_redirect_uri=' +
                  encodeURIComponent(portalLogin);
                const abcLogout =
                  '/auth/realms/abc-realm/protocol/openid-connect/logout' +
                  '?client_id=oauth2-proxy&post_logout_redirect_uri=' +
                  encodeURIComponent(websealLogout);
                window.location.href = '/oauth2/sign_out?rd=' + encodeURIComponent(abcLogout);
              }}
            >
              <LogoutIcon />
            </IconButton>
          </Tooltip>
        </Toolbar>
      </AppBar>

      {/* ── Left Drawer ─────────────────────────────────────────────────── */}
      <Drawer
        variant="permanent"
        sx={{
          width: DRAWER_W,
          flexShrink: 0,
          '& .MuiDrawer-paper': {
            width: DRAWER_W,
            boxSizing: 'border-box',
            bgcolor: '#13181f',
            borderRight: '1px solid rgba(240,246,252,0.07)',
            backgroundImage: 'linear-gradient(180deg, rgba(121,134,203,0.04) 0%, transparent 35%)',
          },
        }}
      >
        <Toolbar />

        {/* User card */}
        <Box sx={{ px: 2, py: 2.5, textAlign: 'center' }}>
          <Avatar
            sx={{
              mx: 'auto', mb: 1.5, width: 56, height: 56,
              bgcolor: 'primary.dark',
              fontSize: 19, fontWeight: 700,
              border: '2px solid rgba(121,134,203,0.35)',
              boxShadow: '0 0 0 4px rgba(121,134,203,0.1)',
            }}
          >
            {initials}
          </Avatar>
          <Typography variant="subtitle2" fontWeight={600}>{userId}</Typography>
          <Typography variant="caption" color="text.secondary" noWrap>
            {user?.user_email}
          </Typography>
          <Box mt={0.5}>
            <Chip
              label={TIER_LABEL[tier] ?? tier}
              color={TIER_COLOR[tier] ?? 'default'}
              size="small"
              sx={{ fontSize: 10 }}
            />
          </Box>
        </Box>

        <Divider />

        {/* Navigation */}
        <List dense>
          {navItems.map(item => (
            <ListItem key={item.path} disablePadding>
              <ListItemButton
                selected={pathname === item.path || pathname.startsWith(item.path + '/')}
                onClick={() => navigate(item.path)}
                sx={{
                  mx: 1, my: 0.3, borderRadius: 1.5,
                  position: 'relative',
                  '&.Mui-selected': {
                    bgcolor: 'rgba(121,134,203,0.15)',
                    color: 'primary.light',
                    '& .MuiListItemIcon-root': { color: 'primary.light' },
                    '&::before': {
                      content: '""',
                      position: 'absolute',
                      left: 0,
                      top: '20%',
                      height: '60%',
                      width: 3,
                      borderRadius: '0 3px 3px 0',
                      bgcolor: 'primary.light',
                    },
                    '&:hover': { bgcolor: 'rgba(121,134,203,0.22)' },
                  },
                  '&:hover': { bgcolor: 'rgba(240,246,252,0.05)' },
                }}
              >
                <ListItemIcon sx={{ minWidth: 38 }}>{item.icon}</ListItemIcon>
                <ListItemText primary={item.label} />
              </ListItemButton>
            </ListItem>
          ))}
        </List>

        {/* Spacer + demo footnote */}
        <Box sx={{ mt: 'auto', p: 2 }}>
          <Divider sx={{ mb: 1 }} />
          <Typography variant="caption" color="rgba(139,148,158,0.7)" display="block">
            ABC Security Architecture Demo
          </Typography>
          <Typography variant="caption" color="rgba(139,148,158,0.7)">
            Gateway: {user?.gateway ?? '—'}
          </Typography>
        </Box>
      </Drawer>

      {/* ── Main content ─────────────────────────────────────────────────── */}
      <Box
        component="main"
        sx={{
          flexGrow: 1,
          p: 3.5,
          mt: 8,
          minHeight: '100vh',
          bgcolor: 'background.default',
          maxWidth: '100%',
          overflowX: 'hidden',
        }}
      >
        <Outlet />
      </Box>
    </Box>
  )
}
