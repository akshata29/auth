import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import ProtectedRoute  from './components/ProtectedRoute'
import Layout          from './components/Layout'
import LoginPage       from './pages/LoginPage'
import Dashboard       from './pages/Dashboard'
import Accounts        from './pages/Accounts'
import AccountDetail   from './pages/AccountDetail'
import Transfer        from './pages/Transfer'
import Reports         from './pages/Reports'
import Admin           from './pages/Admin'
import ArchitecturePage from './pages/ArchitecturePage'
import WorkflowPage    from './pages/WorkflowPage'
import DemoPage        from './pages/DemoPage'
import SettingsPage    from './pages/SettingsPage'

export default function App() {
  return (
    <AuthProvider>
      {/* basename="/portal" strips the /portal prefix from all route matching */}
      <BrowserRouter basename="/portal">
        <Routes>
          {/* Public — login landing */}
          <Route path="/login" element={<LoginPage />} />

          {/* All routes below require an active session */}
          <Route element={<ProtectedRoute />}>
            <Route element={<Layout />}>
              <Route index element={<Navigate to="/dashboard" replace />} />
              <Route path="/dashboard"             element={<Dashboard />} />
              <Route path="/accounts"              element={<Accounts />} />
              <Route path="/accounts/:id"          element={<AccountDetail />} />
              <Route path="/transfer"              element={<Transfer />} />
              <Route path="/reports"               element={<Reports />} />
              <Route path="/admin"                 element={<Admin />} />
              <Route path="/architecture"          element={<ArchitecturePage />} />
              <Route path="/workflow"              element={<WorkflowPage />} />
              <Route path="/demo"                  element={<DemoPage />} />
              <Route path="/settings"              element={<SettingsPage />} />
            </Route>
          </Route>

          {/* Catch-all */}
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
