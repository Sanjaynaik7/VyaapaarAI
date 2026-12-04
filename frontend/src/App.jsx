import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';

import WelcomePage from './pages/WelcomePage';
import HomePage from './pages/customer/HomePage';
import StoreDirectoryPage from './pages/customer/StoreDirectoryPage';
import StorefrontPage from './pages/customer/StorefrontPage';
import QuotationViewPage from './pages/customer/QuotationViewPage';
import OrderTrackingPage from './pages/customer/OrderTrackingPage';
import CustomerLoginPage from './pages/customer/CustomerLoginPage';
import CustomerRegisterPage from './pages/customer/CustomerRegisterPage';
import CustomerDashboardPage from './pages/customer/CustomerDashboardPage';

import OwnerLoginPage from './pages/owner/OwnerLoginPage';
import OwnerRegisterPage from './pages/owner/OwnerRegisterPage';
import OwnerLayout from './components/OwnerLayout';
import OwnerDashboardPage from './pages/owner/OwnerDashboardPage';
import OwnerInventoryPage from './pages/owner/OwnerInventoryPage';
import OwnerInventoryInsightsPage from './pages/owner/OwnerInventoryInsightsPage';
import OwnerAdvisorPage from './pages/owner/OwnerAdvisorPage';
import OwnerQueryDeskPage from './pages/owner/OwnerQueryDeskPage';
import OwnerEnquiriesPage from './pages/owner/OwnerEnquiriesPage';
import OwnerQuotationsPage from './pages/owner/OwnerQuotationsPage';
import OwnerOrdersPage from './pages/owner/OwnerOrdersPage';
import OwnerApprovalPage from './pages/owner/OwnerApprovalPage';
import OwnerAIActivityPage from './pages/owner/OwnerAIActivityPage';
import OwnerAnalyticsPage from './pages/owner/OwnerAnalyticsPage';
import OwnerSettingsPage from './pages/owner/OwnerSettingsPage';

function ProtectedOwnerRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
        Loading VyapaarAI...
      </div>
    );
  }
  if (!user || !['owner', 'staff'].includes(user.role)) {
    return <Navigate to="/owner/login" replace />;
  }
  return children;
}

function ProtectedCustomerRoute({ children }) {
  const { customerUser, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
        Loading VyapaarAI...
      </div>
    );
  }
  if (!customerUser || customerUser.role !== 'customer') {
    return <Navigate to="/customer/login" replace />;
  }
  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Welcome Portal */}
          <Route path="/" element={<WelcomePage />} />

          {/* Customer Interfaces */}
          <Route path="/discover" element={<HomePage />} />
          <Route path="/stores" element={<StoreDirectoryPage />} />
          <Route path="/categories/:slug" element={<StoreDirectoryPage />} />
          <Route path="/store/:businessId" element={<StorefrontPage />} />
          <Route path="/quote/:accessToken" element={<QuotationViewPage />} />
          <Route path="/track/:trackingToken" element={<OrderTrackingPage />} />
          <Route path="/customer/login" element={<CustomerLoginPage />} />
          <Route path="/customer/register" element={<CustomerRegisterPage />} />
          <Route
            path="/customer/dashboard"
            element={
              <ProtectedCustomerRoute>
                <CustomerDashboardPage />
              </ProtectedCustomerRoute>
            }
          />

          {/* Business Owner Auth */}
          <Route path="/owner/login" element={<OwnerLoginPage />} />
          <Route path="/owner/register" element={<OwnerRegisterPage />} />

          {/* Protected Owner Dashboard */}
          <Route
            path="/owner"
            element={
              <ProtectedOwnerRoute>
                <OwnerLayout />
              </ProtectedOwnerRoute>
            }
          >
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<OwnerDashboardPage />} />
            <Route path="inventory" element={<OwnerInventoryPage />} />
            <Route path="inventory-insights" element={<OwnerInventoryInsightsPage />} />
            <Route path="advisor" element={<OwnerAdvisorPage />} />
            <Route path="query-desk" element={<OwnerQueryDeskPage />} />
            <Route path="enquiries" element={<OwnerEnquiriesPage />} />
            <Route path="quotations" element={<OwnerQuotationsPage />} />
            <Route path="orders" element={<OwnerOrdersPage />} />
            <Route path="approvals" element={<OwnerApprovalPage />} />
            <Route path="ai-activity" element={<OwnerAIActivityPage />} />
            <Route path="analytics" element={<OwnerAnalyticsPage />} />
            <Route path="settings" element={<OwnerSettingsPage />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
