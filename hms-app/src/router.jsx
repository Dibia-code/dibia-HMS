import { lazy } from 'react'
import { createBrowserRouter } from 'react-router-dom'
import { PERM } from '@/auth/permissions'
import { RequireAuth, RequireTenant, RequirePerms, RequireModule, TenantIndexRedirect } from '@/auth/guards'
import { AppShell } from '@/components'
import RouteError from '@/components/RouteError'
import DispensingPage from '@/features/dispensing/DispensingPage'
import PrescriptionPage from '@/features/dispensing/PrescriptionPage'
const Rounds = import.meta.env.VITE_HMS_DEMO_MODE === 'true' ? lazy(() => import('@/features/demo/Rounds')) : null
const Login = lazy(() => import('@/pages/Login'))
const PasswordReset = lazy(() => import('@/pages/PasswordReset'))
const ChangePassword = lazy(() => import('@/pages/ChangePassword'))
const Register = lazy(() => import('@/pages/Register'))
const NotFound = lazy(() => import('@/pages/NotFound'))
const LandingPage = lazy(() => import('@/features/landing/LandingPage'))
const Departments = lazy(() => import('@/features/departments/Departments'))
const Referrals = lazy(() => import('@/features/departments/Referrals'))
const DashboardPage = lazy(() => import('@/features/dashboard/DashboardPage'))
const StaffPage = lazy(() => import('@/features/staff/StaffPage'))
const PosPage = lazy(() => import('@/features/pos/PosPage'))
const InventoryPage = lazy(() => import('@/features/inventory/InventoryPage'))
const HomePage = lazy(() => import('@/features/home/HomePage'))
const SubmitReportPage = lazy(() => import('@/features/report/SubmitReportPage'))
const CustomersPage = lazy(() => import('@/features/customers/CustomersPage'))
const ExpensesPage = lazy(() => import('@/features/expenses/ExpensesPage'))
const PurchasingPage = lazy(() => import('@/features/purchasing/PurchasingPage'))
const ReportsPage = lazy(() => import('@/features/reports/ReportsPage'))
const CeoPage = lazy(() => import('@/features/ceo/CeoPage'))
const BranchesPage = lazy(() => import('@/features/branches/BranchesPage'))
const WarehousePage = lazy(() => import('@/features/warehouse/WarehousePage'))
const StocktakingPage = lazy(() => import('@/features/stocktaking/StocktakingPage'))
const SubscriptionPage = lazy(() => import('@/features/subscription/SubscriptionPage'))
const SettingsPage = lazy(() => import('@/features/settings/SettingsPage'))
const RefundPage = lazy(() => import('@/features/refund/RefundPage'))
const ReceptionPage = lazy(() => import('@/features/reception/ReceptionPage'))
const QueuePage = lazy(() => import('@/features/queue/QueuePage'))
const HmoPage = lazy(() => import('@/features/hmo/HmoPage'))
const AuditPage = lazy(() => import('@/features/audit/AuditPage'))
const WardSettings = lazy(() => import('@/features/settings/WardSettings'))
const WardPage = lazy(() => import('@/features/ward/WardPage'))
const ClinicalInbox = lazy(() => import('@/features/doctor/ClinicalInbox'))
const DiagnosticsPage = lazy(() => import('@/features/diagnostics/DiagnosticsPage'))
const TheatrePage = lazy(() => import('@/features/theatre/TheatrePage'))
const DoctorPage = lazy(() => import('@/features/doctor/DoctorPage'))
const DevicesPage = lazy(() => import('@/features/devices/DevicesPage'))
const DeviceJoin = lazy(() => import('@/pages/DeviceJoin'))
const CashierPage = lazy(() => import('@/features/cashier/CashierPage'))
const BillsPage = lazy(() => import('@/features/cashier/BillsPage'))
const ApprovalPending = lazy(() => import('@/pages/ApprovalPending'))
const PrivacyPolicy = lazy(() => import('@/pages/PrivacyPolicy'))
const Terms = lazy(() => import('@/pages/Terms'))
import FeedbackLayerHms from './feedback/FeedbackLayerHms'

// A tenant route protected by a permission (any-of). Wraps the element in the
// RequirePerms gate so access is decided by the union of the user's roles (§2).
const guarded = (path, element, anyOf, moduleCode) => ({
  path,
  ...(moduleCode ? { element: <RequireModule code={moduleCode} />, children: [{ element: <RequirePerms anyOf={anyOf} />, children: [{ index: true, element }] }] } : { element: <RequirePerms anyOf={anyOf} />, children: [{ index: true, element }] }),
})

// Routing tree — tenant + auth routes follow FRONTEND_SPEC §2. `/` also serves
// the public marketing landing, whose CTAs route into /login and /register.
export const router = createBrowserRouter([{ element: <FeedbackLayerHms />, children: [
  { path: '/', element: <LandingPage /> },
  { path: '/demo', element: <Login /> },
  ...(Rounds ? [{ path: '/demo/rounds', element: <Rounds /> }] : []),
  { path: '/login', element: <Login /> },
  { path: '/reset-password', element: <PasswordReset /> },
  { path: '/change-password', element: <ChangePassword /> },
  { path: '/register', element: <Register /> },
  { path: '/approval-pending', element: <ApprovalPending /> },
  { path: '/privacy', element: <PrivacyPolicy /> },
  { path: '/terms', element: <Terms /> },
  { path: '/device/join', element: <DeviceJoin /> },

  {
    element: <RequireAuth />, // gate 1: authentication
    children: [
      {
        path: '/:hospitalSlug',
        element: <RequireTenant />, // gate 2: tenant ownership
        children: [
          {
            element: <AppShell />, // sidebar + topbar layout
            errorElement: <RouteError />,
            children: [
              { index: true, element: <TenantIndexRedirect /> },

              // gate 3 (per route): permission union check
              { path: 'mortuary', element: <Departments mortuary /> },
              { path: 'departments', element: <Departments /> },
              { path: 'referrals', element: <Referrals /> },
              guarded('dashboard', <DashboardPage />, PERM.DASHBOARD_VIEW),
              guarded('reception', <ReceptionPage />, PERM.PATIENTS_MANAGE, 'reception'),
              guarded('queue', <QueuePage />, PERM.QUEUE_VIEW, 'queue'),
              guarded('cashier', <CashierPage />, PERM.BILLING_COLLECT, 'cashier'),
              guarded('bills', <BillsPage />, PERM.BILLING_VIEW, 'cashier'),
              guarded('hmo', <HmoPage />, PERM.HMO_MANAGE, 'billing'),
              guarded('audit', <AuditPage />, PERM.AUDIT_VIEW),
              guarded('ward-settings', <WardSettings />, [PERM.SETTINGS_MANAGE, PERM.QUEUE_VIEW]),
              guarded('doctor', <DoctorPage key="consultations" />, PERM.CLINICAL_WORKSPACE, 'emr'),
              guarded('ward-rounds', <DoctorPage key="ward-rounds" ward />, PERM.CLINICAL_WORKSPACE, 'inpatient'),
              guarded('nursing', <WardPage />, [PERM.CLINICAL_WORKSPACE, PERM.WARD_SUPPORT], 'inpatient'),
              guarded('laboratory', <ClinicalInbox key="laboratory" laboratory />, PERM.QUEUE_VIEW, 'laboratory'),
              { path: 'diagnostics', element: <DiagnosticsPage /> },
              guarded('theatre', <TheatrePage />, [PERM.CLINICAL_WORKSPACE, PERM.BILLING_COLLECT]),
              guarded('devices', <DevicesPage />, PERM.SETTINGS_MANAGE),
              guarded('dispensing', <DispensingPage />, PERM.DISPENSE, 'pharmacy'),
              guarded('dispensing/:id', <PrescriptionPage />, PERM.DISPENSE, 'pharmacy'),
              guarded('pos', <PosPage />, PERM.POS_SELL, 'pharmacy'),
              guarded('inventory', <InventoryPage />, PERM.INVENTORY_VIEW, 'inventory'),
              guarded('purchasing', <PurchasingPage />, PERM.PURCHASING_MANAGE, 'inventory'),
              guarded('branches', <BranchesPage />, PERM.BRANCHES_MANAGE),
              guarded('warehouse', <WarehousePage />, PERM.WAREHOUSE_MANAGE, 'inventory'),
              guarded('staff', <StaffPage />, PERM.STAFF_MANAGE),
              guarded('stocktaking', <StocktakingPage />, [PERM.STOCKTAKING_MANAGE, PERM.STOCKTAKING_APPROVE], 'inventory'),
              guarded('expenses', <ExpensesPage />, PERM.EXPENSES_MANAGE, 'billing'),
              guarded('customers', <CustomersPage />, PERM.CUSTOMERS_VIEW, 'inventory'),
              guarded('reports', <ReportsPage />, PERM.REPORTS_VIEW, 'reports'),
              guarded('settings', <SettingsPage />, [PERM.SETTINGS_DEVICES, PERM.SETTINGS_MANAGE]),
              guarded('subscription', <SubscriptionPage />, PERM.SUBSCRIPTION_MANAGE),
              guarded('ceo', <CeoPage />, PERM.CEO_VIEW),
              guarded('refund', <RefundPage />, PERM.POS_REFUND, 'pharmacy'),

              // staff routes
              guarded('home', <HomePage />, PERM.POS_SELL, 'pharmacy'),
              guarded('report', <SubmitReportPage />, PERM.REPORT_SUBMIT),
            ],
          },
        ],
      },
    ],
  },

  { path: '*', element: <NotFound /> },
]}])

