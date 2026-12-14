import { Routes, Route, Navigate } from 'react-router-dom';
import ProtectedRoute from './ProtectedRoute';
import MainLayout from '../components/layout/MainLayout';

import Login from '../pages/auth/Login';
import Register from '../pages/auth/Register';
import ForgotPassword from '../pages/auth/ForgotPassword';
import ResetPassword from '../pages/auth/ResetPassword';
import Unauthorized from '../pages/auth/Unauthorized';
import AccessDenied from '../pages/auth/AccessDenied';

import Dashboard from '../pages/dashboard/Dashboard';
import StockAnalytics from '../pages/dashboard/StockAnalytics';
import CompanyIntelligence from '../pages/dashboard/CompanyIntelligence';
import TechnologyNews from '../pages/dashboard/TechnologyNews';
import TechnologyGrowth from '../pages/dashboard/TechnologyGrowth';
import AIInsights from '../pages/dashboard/AIInsights';
import GarmentConnectWorkspace from '../pages/dashboard/GarmentConnectWorkspace';
import Reports from '../pages/dashboard/Reports';

import UserManagement from '../pages/users/UserManagement';
import UserDetails from '../pages/users/UserDetails';
import Settings from '../pages/settings/Settings';

export default function AppRoutes() {
  return (
    <Routes>
      {/* Public Authentication Routes */}
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/unauthorized" element={<Unauthorized />} />
      <Route path="/access-denied" element={<AccessDenied />} />

      {/* Protected Application Routes */}
      <Route element={<ProtectedRoute />}>
        <Route element={<MainLayout />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/stocks" element={<StockAnalytics />} />
          <Route path="/companies" element={<CompanyIntelligence />} />
          <Route path="/news" element={<TechnologyNews />} />
          <Route path="/tech-growth" element={<TechnologyGrowth />} />
          <Route path="/garment-connect" element={<GarmentConnectWorkspace />} />
          <Route path="/ai-insights" element={<AIInsights />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="/settings" element={<Settings />} />

          {/* Role-restricted Demonstration Routes */}
          <Route element={<ProtectedRoute allowedRoles={['Admin', 'Manager']} />}>
            <Route path="/users" element={<UserManagement />} />
            <Route path="/users/:id" element={<UserDetails />} />
          </Route>
        </Route>
      </Route>

      {/* Default & Fallback */}
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
