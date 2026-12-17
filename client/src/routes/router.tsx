import { createBrowserRouter } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { LoginPage } from '@/features/auth/LoginPage';
import { MedicinesListPage } from '@/features/medicines/MedicinesListPage';
import { MedicineFormPage } from '@/features/medicines/MedicineFormPage';
import { ComingSoonPage } from '@/features/system/ComingSoonPage';
import { SystemStatusPage } from '@/features/system/SystemStatusPage';
import { ProtectedRoute } from './ProtectedRoute';

/**
 * Page routes. Each module replaces its ComingSoonPage when it is built.
 *
 * - /login is public.
 * - Everything else needs a login.
 * - Pages inside the owner group are blocked for billing staff.
 */
export const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <AppLayout />,
        children: [
          // Owner + billing staff
          { path: '/', element: <ComingSoonPage title="Dashboard" /> },
          { path: '/billing', element: <ComingSoonPage title="Billing" /> },
          { path: '/payments', element: <ComingSoonPage title="Payments" /> },
          { path: '/inventory', element: <ComingSoonPage title="Inventory" /> },
          { path: '/medicines', element: <MedicinesListPage /> },
          { path: '/customers', element: <ComingSoonPage title="Customers" /> },

          // Owner only
          {
            element: <ProtectedRoute roles={['owner']} />,
            children: [
              { path: '/purchases', element: <ComingSoonPage title="Purchases" /> },
              { path: '/medicines/new', element: <MedicineFormPage /> },
              { path: '/medicines/:id/edit', element: <MedicineFormPage /> },
              { path: '/suppliers', element: <ComingSoonPage title="Suppliers" /> },
              { path: '/users', element: <ComingSoonPage title="Users" /> },
              { path: '/settings', element: <ComingSoonPage title="Settings" /> },
              { path: '/system', element: <SystemStatusPage /> },
            ],
          },

          { path: '*', element: <ComingSoonPage title="Page not found" /> },
        ],
      },
    ],
  },
]);