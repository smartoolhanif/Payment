import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AdminLayout } from './layouts/AdminLayout';
import { DashboardLayout } from './layouts/DashboardLayout';
import { PublicLayout } from './layouts/PublicLayout';
import { AdminAffiliatesPage } from './pages/admin/AdminAffiliatesPage';
import { AdminAnalyticsPage } from './pages/admin/AdminAnalyticsPage';
import { AdminAnnouncementsPage } from './pages/admin/AdminAnnouncementsPage';
import { AdminAuditLogPage } from './pages/admin/AdminAuditLogPage';
import { AdminBackupsPage } from './pages/admin/AdminBackupsPage';
import { AdminBlockedTrxPage } from './pages/admin/AdminBlockedTrxPage';
import { AdminBlocklistPage } from './pages/admin/AdminBlocklistPage';
import { AdminBlogsPage } from './pages/admin/AdminBlogsPage';
import { AdminCampaignsPage } from './pages/admin/AdminCampaignsPage';
import { AdminContentCmsPage } from './pages/admin/AdminContentCmsPage';
import { AdminCouponsPage } from './pages/admin/AdminCouponsPage';
import { AdminCronJobsPage } from './pages/admin/AdminCronJobsPage';
import { AdminDevicesMonitorPage } from './pages/admin/AdminDevicesMonitorPage';
import { AdminEmailTemplatesPage } from './pages/admin/AdminEmailTemplatesPage';
import { AdminFaqsPage } from './pages/admin/AdminFaqsPage';
import { AdminFraudCenterPage } from './pages/admin/AdminFraudCenterPage';
import { AdminGlobalDataPage } from './pages/admin/AdminGlobalDataPage';
import { AdminLiveChatPage } from './pages/admin/AdminLiveChatPage';
import { AdminLoginHistoryPage } from './pages/admin/AdminLoginHistoryPage';
import { AdminNotificationsPage } from './pages/admin/AdminNotificationsPage';
import { AdminOverviewPage } from './pages/admin/AdminOverviewPage';
import { AdminParserRulesPage } from './pages/admin/AdminParserRulesPage';
import { AdminPlanOrdersPage } from './pages/admin/AdminPlanOrdersPage';
import { AdminPlansPage } from './pages/admin/AdminPlansPage';
import { AdminPlatformGatewayPage } from './pages/admin/AdminPlatformGatewayPage';
import { AdminPlatformInvoicesPage } from './pages/admin/AdminPlatformInvoicesPage';
import { AdminReleasePage } from './pages/admin/AdminReleasePage';
import { AdminRolesPage } from './pages/admin/AdminRolesPage';
import { AdminSeoToolsPage } from './pages/admin/AdminSeoToolsPage';
import { AdminSettingsPage } from './pages/admin/AdminSettingsPage';
import { AdminSubscriptionsPage } from './pages/admin/AdminSubscriptionsPage';
import { AdminSystemHealthPage } from './pages/admin/AdminSystemHealthPage';
import { AdminTicketsPage } from './pages/admin/AdminTicketsPage';
import { AdminUserDetailPage } from './pages/admin/AdminUserDetailPage';
import { AdminUsersPage } from './pages/admin/AdminUsersPage';
import { AdminWebhooksMonitorPage } from './pages/admin/AdminWebhooksMonitorPage';
import { userHasPermission } from './config/permissions';
import { BlockedTrxPage } from './pages/app/BlockedTrxPage';
import { BrandsPage } from './pages/app/BrandsPage';
import { DashboardPage } from './pages/app/DashboardPage';
import { DevicesPage } from './pages/app/DevicesPage';
import { PaymentLinksPage } from './pages/app/PaymentLinksPage';
import { PaymentsPage } from './pages/app/PaymentsPage';
import { PremiumPlansPage } from './pages/app/PremiumPlansPage';
import { SettingsPage } from './pages/app/SettingsPage';
import { SmsInboxPage } from './pages/app/SmsInboxPage';
import { SmsTesterPage } from './pages/app/SmsTesterPage';
import { WalletsPage } from './pages/app/WalletsPage';
import { BlogDetailPage } from './pages/BlogDetailPage';
import { BlogListPage } from './pages/BlogListPage';
import { DocsPage } from './pages/DocsPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { HostedPaymentPage } from './pages/HostedPaymentPage';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { PlansPage } from './pages/PlansPage';
import { PrivacyPage } from './pages/PrivacyPage';
import { RegisterPage } from './pages/RegisterPage';
import { TermsPage } from './pages/TermsPage';
import { useAppStore } from './store/useAppStore';

function RequireAuth({ children }: { children: React.ReactElement }) {
  const user = useAppStore((s) => s.user);
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

function RequireAdmin({ children }: { children: React.ReactElement }) {
  const user = useAppStore((s) => s.user);
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'admin' && user.role !== 'super_admin') {
    return <Navigate to="/app" replace />;
  }
  return children;
}

function RequirePermission({ permission, children }: { permission: string; children: React.ReactElement }) {
  const user = useAppStore((s) => s.user);
  if (!userHasPermission(user, permission)) {
    return (
      <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-2">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">Access Restricted</h2>
        <p className="text-sm text-slate-500">Your role does not include permission <code className="font-mono text-xs">{permission}</code>.</p>
      </div>
    );
  }
  return children;
}

export default function App() {
  return (
    <BrowserRouter>
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 3200,
          style: {
            borderRadius: '14px',
            fontSize: '13px',
            fontWeight: 600,
          },
        }}
      />
      <Routes>
        {/* Public site */}
        <Route element={<PublicLayout />}>
          <Route path="/" element={<LandingPage />} />
          <Route path="/plans" element={<PlansPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/docs" element={<DocsPage />} />
          <Route path="/blog" element={<BlogListPage />} />
          <Route path="/blog/:slug" element={<BlogDetailPage />} />
        </Route>

        {/* Hosted payment page (Section 7) */}
        <Route path="/pay/demo" element={<HostedPaymentPage demo />} />
        <Route path="/pay" element={<HostedPaymentPage />} />
        <Route path="/l/:slug" element={<HostedPaymentPage />} />

        {/* Merchant dashboard shell */}
        <Route
          path="/app"
          element={
            <RequireAuth>
              <DashboardLayout />
            </RequireAuth>
          }
        >
          <Route index element={<DashboardPage />} />
          <Route path="payments" element={<PaymentsPage />} />
          <Route path="links" element={<PaymentLinksPage />} />
          <Route path="sms" element={<SmsInboxPage />} />
          <Route path="brands" element={<BrandsPage />} />
          <Route path="devices" element={<DevicesPage />} />
          <Route path="wallets" element={<WalletsPage />} />
          <Route path="plans" element={<PremiumPlansPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="sms-tester" element={<SmsTesterPage />} />
          <Route path="blocked-trx" element={<BlockedTrxPage />} />
        </Route>

        {/* Admin panel shell */}
        <Route
          path="/admin"
          element={
            <RequireAdmin>
              <AdminLayout />
            </RequireAdmin>
          }
        >
          <Route index element={<RequirePermission permission="dashboard.view"><AdminOverviewPage /></RequirePermission>} />
          <Route path="analytics" element={<RequirePermission permission="analytics.view"><AdminAnalyticsPage /></RequirePermission>} />
          <Route path="health" element={<RequirePermission permission="health.view"><AdminSystemHealthPage /></RequirePermission>} />
          <Route path="users" element={<RequirePermission permission="users.view"><AdminUsersPage /></RequirePermission>} />
          <Route path="users/:id" element={<RequirePermission permission="users.view"><AdminUserDetailPage /></RequirePermission>} />
          <Route path="subscriptions" element={<RequirePermission permission="plans.view"><AdminSubscriptionsPage /></RequirePermission>} />
          <Route path="plans" element={<RequirePermission permission="plans.view"><AdminPlansPage /></RequirePermission>} />
          <Route path="plan-orders" element={<RequirePermission permission="orders.review"><AdminPlanOrdersPage /></RequirePermission>} />
          <Route path="coupons" element={<RequirePermission permission="coupons.manage"><AdminCouponsPage /></RequirePermission>} />
          <Route path="affiliates" element={<RequirePermission permission="affiliates.manage"><AdminAffiliatesPage /></RequirePermission>} />
          <Route path="gateway" element={<RequirePermission permission="gateway.view"><AdminPlatformGatewayPage /></RequirePermission>} />
          <Route path="invoices" element={<RequirePermission permission="orders.review"><AdminPlatformInvoicesPage /></RequirePermission>} />
          <Route path="sms" element={<RequirePermission permission="payments.view"><AdminGlobalDataPage /></RequirePermission>} />
          <Route path="parser" element={<RequirePermission permission="parser.manage"><AdminParserRulesPage /></RequirePermission>} />
          <Route path="blocked" element={<RequirePermission permission="blocked.manage"><AdminBlockedTrxPage /></RequirePermission>} />
          <Route path="devices" element={<RequirePermission permission="devices.view"><AdminDevicesMonitorPage /></RequirePermission>} />
          <Route path="releases" element={<RequirePermission permission="releases.manage"><AdminReleasePage /></RequirePermission>} />
          <Route path="fraud" element={<RequirePermission permission="fraud.manage"><AdminFraudCenterPage /></RequirePermission>} />
          <Route path="blocklist" element={<RequirePermission permission="blocklist.manage"><AdminBlocklistPage /></RequirePermission>} />
          <Route path="roles" element={<RequirePermission permission="roles.view"><AdminRolesPage /></RequirePermission>} />
          <Route path="audit" element={<RequirePermission permission="audit.view"><AdminAuditLogPage /></RequirePermission>} />
          <Route path="login-history" element={<RequirePermission permission="login_history.view"><AdminLoginHistoryPage /></RequirePermission>} />
          <Route path="seo" element={<RequirePermission permission="seo.view"><AdminSeoToolsPage /></RequirePermission>} />
          <Route path="blogs" element={<RequirePermission permission="content.edit"><AdminBlogsPage /></RequirePermission>} />
          <Route path="content" element={<RequirePermission permission="content.edit"><AdminContentCmsPage /></RequirePermission>} />
          <Route path="announcements" element={<RequirePermission permission="campaigns.manage"><AdminAnnouncementsPage /></RequirePermission>} />
          <Route path="campaigns" element={<RequirePermission permission="campaigns.manage"><AdminCampaignsPage /></RequirePermission>} />
          <Route path="notifications" element={<RequirePermission permission="campaigns.manage"><AdminNotificationsPage /></RequirePermission>} />
          <Route path="tickets" element={<RequirePermission permission="tickets.manage"><AdminTicketsPage /></RequirePermission>} />
          <Route path="live-chat" element={<RequirePermission permission="tickets.manage"><AdminLiveChatPage /></RequirePermission>} />
          <Route path="faqs" element={<RequirePermission permission="content.edit"><AdminFaqsPage /></RequirePermission>} />
          <Route path="templates" element={<RequirePermission permission="templates.manage"><AdminEmailTemplatesPage /></RequirePermission>} />
          <Route path="settings" element={<RequirePermission permission="settings.view"><AdminSettingsPage /></RequirePermission>} />
          <Route path="cron" element={<RequirePermission permission="cron.manage"><AdminCronJobsPage /></RequirePermission>} />
          <Route path="backups" element={<RequirePermission permission="backups.manage"><AdminBackupsPage /></RequirePermission>} />
          <Route path="webhooks" element={<RequirePermission permission="webhooks.manage"><AdminWebhooksMonitorPage /></RequirePermission>} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
