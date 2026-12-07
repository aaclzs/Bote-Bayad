import { createBrowserRouter } from 'react-router-dom'

import { AlertsPage } from '@/features/alerts/AlertsPage'
import { AnalyticsPage } from '@/features/analytics/AnalyticsPage'
import { AccountPage } from '@/features/auth/AccountPage'
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage'
import { LoginPage } from '@/features/auth/LoginPage'
import { RedirectIfSignedIn, RequireAuth } from '@/features/auth/RequireAuth'
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage'
import { ExportPage } from '@/features/export/ExportPage'
import { SystemHealthPage } from '@/features/health/SystemHealthPage'
import { HelpPage } from '@/features/help/HelpPage'
import { MaintenancePage } from '@/features/maintenance/MaintenancePage'
import { OverviewPage } from '@/features/overview/OverviewPage'
import { SettingsPage } from '@/features/settings/SettingsPage'
import { SimulatorPage } from '@/features/simulator/SimulatorPage'
import { TransactionsPage } from '@/features/transactions/TransactionsPage'

import { AppShell } from './AppShell'
import { NotFoundPage } from './NotFoundPage'

export const router = createBrowserRouter([
  {
    path: '/login',
    element: (
      <RedirectIfSignedIn>
        <LoginPage />
      </RedirectIfSignedIn>
    ),
  },
  {
    path: '/forgot-password',
    element: (
      <RedirectIfSignedIn>
        <ForgotPasswordPage />
      </RedirectIfSignedIn>
    ),
  },
  {
    path: '/reset-password',
    element: (
      <RedirectIfSignedIn>
        <ResetPasswordPage />
      </RedirectIfSignedIn>
    ),
  },
  {
    path: '/',
    element: (
      <RequireAuth>
        <AppShell />
      </RequireAuth>
    ),
    children: [
      { index: true, element: <OverviewPage /> },
      { path: 'transactions', element: <TransactionsPage /> },
      { path: 'alerts', element: <AlertsPage /> },
      { path: 'analytics', element: <AnalyticsPage /> },
      { path: 'health', element: <SystemHealthPage /> },
      { path: 'maintenance', element: <MaintenancePage /> },
      { path: 'export', element: <ExportPage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: 'help', element: <HelpPage /> },
      { path: 'account', element: <AccountPage /> },
      { path: '_simulator', element: <SimulatorPage /> },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
])
