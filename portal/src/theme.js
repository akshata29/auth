import { createTheme } from '@mui/material/styles'

const theme = createTheme({
  palette: {
    mode: 'dark',
    primary:    { main: '#7986cb', light: '#aab6fb', dark: '#49599a' },
    secondary:  { main: '#ffb300' },
    success:    { main: '#66bb6a' },
    error:      { main: '#ef5350' },
    warning:    { main: '#ffa726' },
    info:       { main: '#29b6f6' },
    background: { default: '#0d1117', paper: '#161b22' },
    text:       { primary: '#e6edf3', secondary: '#8b949e' },
    divider:    'rgba(240,246,252,0.08)',
  },
  typography: {
    fontFamily: '"Inter", "Roboto", "Helvetica", "Arial", sans-serif',
    h4: { fontWeight: 700, letterSpacing: '-0.5px' },
    h5: { fontWeight: 600, letterSpacing: '-0.3px' },
    h6: { fontWeight: 600, letterSpacing: '-0.2px' },
    subtitle2: { letterSpacing: '0.1px' },
    caption:   { letterSpacing: '0.2px' },
  },
  shape: { borderRadius: 10 },
  transitions: {
    duration: { shortest: 100, shorter: 150, standard: 220 },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        // Modern thin scrollbar — works in Chrome/Edge/Safari
        '*': {
          scrollbarWidth: 'thin',
          scrollbarColor: 'rgba(121,134,203,0.35) transparent',
        },
        '*::-webkit-scrollbar': { width: 6, height: 6 },
        '*::-webkit-scrollbar-track': { background: 'transparent' },
        '*::-webkit-scrollbar-thumb': {
          background: 'rgba(121,134,203,0.35)',
          borderRadius: 99,
        },
        '*::-webkit-scrollbar-thumb:hover': {
          background: 'rgba(121,134,203,0.6)',
        },
        // Smooth scroll globally
        html: { scrollBehavior: 'smooth' },
      },
    },
    MuiCard: {
      styleOverrides: {
        root: {
          boxShadow: '0 2px 8px rgba(0,0,0,0.35)',
          borderRadius: 12,
          backgroundImage: 'none',
          border: '1px solid rgba(240,246,252,0.07)',
          transition: 'box-shadow 200ms ease, border-color 200ms ease',
          '&:hover': {
            boxShadow: '0 4px 16px rgba(0,0,0,0.45)',
            borderColor: 'rgba(240,246,252,0.13)',
          },
        },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: { fontWeight: 700, letterSpacing: '0.4px' },
      },
    },
    MuiTableContainer: {
      styleOverrides: {
        root: { backgroundImage: 'none' },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: { backgroundImage: 'none' },
      },
    },
    MuiTableHead: {
      styleOverrides: {
        root: {
          '& .MuiTableRow-root': {
            backgroundColor: '#1c2128',
          },
        },
      },
    },
    MuiTableRow: {
      styleOverrides: {
        root: {
          transition: 'background-color 150ms ease',
          '&:hover': { backgroundColor: 'rgba(240,246,252,0.04)' },
        },
      },
    },
    MuiDrawer: {
      styleOverrides: {
        paper: { backgroundImage: 'none' },
      },
    },
    MuiTab: {
      styleOverrides: {
        root: { textTransform: 'none', fontWeight: 600, letterSpacing: '0.1px' },
      },
    },
    MuiAlert: {
      styleOverrides: {
        root: { backgroundImage: 'none', borderRadius: 10 },
      },
    },
    MuiButton: {
      styleOverrides: {
        root: { textTransform: 'none', fontWeight: 600, letterSpacing: '0.2px' },
      },
    },
    MuiTooltip: {
      styleOverrides: {
        tooltip: {
          fontSize: '0.75rem',
          fontWeight: 500,
          background: 'rgba(30,36,48,0.97)',
          border: '1px solid rgba(240,246,252,0.12)',
          borderRadius: 6,
          backdropFilter: 'blur(8px)',
        },
      },
    },
    MuiListItemButton: {
      styleOverrides: {
        root: {
          borderRadius: 8,
          transition: 'background-color 150ms ease, color 150ms ease',
        },
      },
    },
    MuiDivider: {
      styleOverrides: {
        root: { borderColor: 'rgba(240,246,252,0.08)' },
      },
    },
  },
})

export default theme
