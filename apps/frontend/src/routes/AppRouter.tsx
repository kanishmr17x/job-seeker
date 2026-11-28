import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { MainLayout } from '../layouts/MainLayout';
import { AboutPage } from '../pages/AboutPage';
import { AccountSettingsPage } from '../pages/AccountSettingsPage';
import { AdminDashboardPage } from '../pages/AdminDashboardPage';
import { CandidateDashboardPage } from '../pages/CandidateDashboardPage';
import { CandidateProfilePage } from '../pages/CandidateProfilePage';
import { HomePage } from '../pages/HomePage';
import { LoginPage } from '../pages/LoginPage';
import { NotFoundPage } from '../pages/NotFoundPage';
import { RecruiterDashboardPage } from '../pages/RecruiterDashboardPage';
import { RegisterPage } from '../pages/RegisterPage';
import { ProtectedRoute } from './ProtectedRoute';
import { PublicOnlyRoute } from './PublicOnlyRoute';
import { RoleRoute } from './RoleRoute';

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<MainLayout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/about" element={<AboutPage />} />

          <Route element={<PublicOnlyRoute />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Route>

        <Route element={<ProtectedRoute />}>
          <Route element={<DashboardLayout />}>
            <Route element={<RoleRoute allowedRoles={['job_seeker']} />}>
              <Route path="/dashboard" element={<CandidateDashboardPage />} />
              <Route path="/dashboard/profile" element={<CandidateProfilePage />} />
              <Route path="/dashboard/settings" element={<AccountSettingsPage />} />
            </Route>

            <Route element={<RoleRoute allowedRoles={['recruiter']} />}>
              <Route path="/recruiter" element={<RecruiterDashboardPage />} />
              <Route path="/recruiter/settings" element={<AccountSettingsPage />} />
            </Route>

            <Route element={<RoleRoute allowedRoles={['admin']} />}>
              <Route path="/admin" element={<AdminDashboardPage />} />
              <Route path="/admin/settings" element={<AccountSettingsPage />} />
            </Route>
          </Route>
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
