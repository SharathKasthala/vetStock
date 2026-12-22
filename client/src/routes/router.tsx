import { createBrowserRouter } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { LoginPage } from '@/features/auth/LoginPage';
import { MedicinesListPage } from '@/features/medicines/MedicinesListPage';
import { MedicineFormPage } from '@/features/medicines/MedicineFormPage';
import { CustomersListPage } from '@/features/customers/CustomersListPage';
import { CustomerFormPage } from '@/features/customers/CustomerFormPage';
import { CustomerDetailPage } from '@/features/customers/CustomerDetailPage';
import { SuppliersListPage } from '@/features/suppliers/SuppliersListPage';
import { SupplierFormPage } from '@/features/suppliers/SupplierFormPage';
import { SupplierDetailPage } from '@/features/suppliers/SupplierDetailPage';
import { ComingSoonPage } from '@/features/system/ComingSoonPage';
import { SystemStatusPage } from '@/features/system/SystemStatusPage';
import { ProtectedRoute } from './ProtectedRoute';
import { PurchasesListPage } from '@/features/purchases/PurchasesListPage';
import { PurchaseFormPage } from '@/features/purchases/PurchaseFormPage';
import { PurchaseDetailPage } from '@/features/purchases/PurchaseDetailPage';
import { StockListPage } from '@/features/inventory/StockListPage';
import { StockBatchesPage } from '@/features/inventory/StockBatchesPage';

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
          { path: '/inventory', element: <StockListPage /> },
          { path: '/inventory/:id', element: <StockBatchesPage /> },
          { path: '/medicines', element: <MedicinesListPage /> },
          { path: '/customers', element: <CustomersListPage /> },
          { path: '/customers/new', element: <CustomerFormPage /> },
          { path: '/customers/:id', element: <CustomerDetailPage /> },
          { path: '/customers/:id/edit', element: <CustomerFormPage /> },

          // Owner only
          {
            element: <ProtectedRoute roles={['owner']} />,
            children: [
              { path: '/purchases', element: <PurchasesListPage /> },
              { path: '/purchases/new', element: <PurchaseFormPage /> },
              { path: '/purchases/:id', element: <PurchaseDetailPage /> },
              { path: '/purchases/:id/edit', element: <PurchaseFormPage /> },
              { path: '/medicines/new', element: <MedicineFormPage /> },
              { path: '/medicines/:id/edit', element: <MedicineFormPage /> },
              { path: '/suppliers', element: <SuppliersListPage /> },
              { path: '/suppliers/new', element: <SupplierFormPage /> },
              { path: '/suppliers/:id', element: <SupplierDetailPage /> },
              { path: '/suppliers/:id/edit', element: <SupplierFormPage /> },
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