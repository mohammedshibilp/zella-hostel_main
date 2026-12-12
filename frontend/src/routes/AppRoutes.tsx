import React, { Suspense, lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { MainLayout } from '../layouts/MainLayout';
import { LoginPage } from '../pages/Login/LoginPage';
import { LoadingState } from '../components/LoadingState';

const DashboardPage = lazy(() =>
  import('../pages/Dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const EnquiriesPage = lazy(() =>
  import('../pages/Enquiries/EnquiriesPage').then((m) => ({ default: m.EnquiriesPage }))
);
const AdmissionsPage = lazy(() =>
  import('../pages/Admissions/AdmissionsPage').then((m) => ({ default: m.AdmissionsPage }))
);
const GuestsPage = lazy(() =>
  import('../pages/Guests/GuestsPage').then((m) => ({ default: m.GuestsPage }))
);
const BookingsPage = lazy(() =>
  import('../pages/Bookings/BookingsPage').then((m) => ({ default: m.BookingsPage }))
);
const RoomsPage = lazy(() =>
  import('../pages/Rooms/RoomsPage').then((m) => ({ default: m.RoomsPage }))
);
const AttendancePage = lazy(() =>
  import('../pages/Attendance/AttendancePage').then((m) => ({ default: m.AttendancePage }))
);
const FeeReceiptsPage = lazy(() =>
  import('../pages/FeeReceipts/FeeReceiptsPage').then((m) => ({ default: m.FeeReceiptsPage }))
);
const AccountsPage = lazy(() =>
  import('../pages/Accounts/AccountsPage').then((m) => ({ default: m.AccountsPage }))
);
const OthersPage = lazy(() =>
  import('../pages/Others/OthersPage').then((m) => ({ default: m.OthersPage }))
);
const SettingsPage = lazy(() =>
  import('../pages/Settings/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);

const ProtectedRoute: React.FC<{ children: React.ReactNode; adminOnly?: boolean }> = ({
  children,
  adminOnly = false,
}) => {
  const { isAuthenticated, isLoading, isAdmin } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8F9FB]">
        <LoadingState message="Authenticating session..." />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (adminOnly && !isAdmin) {
    return <Navigate to="/fee-receipts" replace />;
  }

  return <>{children}</>;
};

const DeveloperRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isDeveloperUnlocked } = useAuth();
  if (!isDeveloperUnlocked) {
    return <Navigate to="/fee-receipts" replace />;
  }
  return <>{children}</>;
};

export const AppRoutes: React.FC = () => {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#F8F9FB]">
          <LoadingState message="Loading module..." />
        </div>
      }
    >
      <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route
        path="/"
        element={
          <ProtectedRoute>
            <MainLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="/fee-receipts" replace />} />
        <Route
          path="dashboard"
          element={
            <DeveloperRoute>
              <DashboardPage />
            </DeveloperRoute>
          }
        />
        <Route
          path="enquiries"
          element={
            <DeveloperRoute>
              <EnquiriesPage />
            </DeveloperRoute>
          }
        />
        <Route
          path="admissions"
          element={
            <DeveloperRoute>
              <AdmissionsPage />
            </DeveloperRoute>
          }
        />
        <Route
          path="guests"
          element={
            <DeveloperRoute>
              <GuestsPage />
            </DeveloperRoute>
          }
        />
        <Route
          path="rent-list"
          element={
            <DeveloperRoute>
              <GuestsPage />
            </DeveloperRoute>
          }
        />
        <Route
          path="bookings"
          element={
            <DeveloperRoute>
              <BookingsPage />
            </DeveloperRoute>
          }
        />
        <Route
          path="rooms"
          element={
            <DeveloperRoute>
              <RoomsPage />
            </DeveloperRoute>
          }
        />
        <Route
          path="attendance"
          element={
            <DeveloperRoute>
              <AttendancePage />
            </DeveloperRoute>
          }
        />
        <Route path="fee-receipts" element={<FeeReceiptsPage />} />
        <Route path="receipt" element={<FeeReceiptsPage />} />
        <Route
          path="accounts"
          element={
            <DeveloperRoute>
              <AccountsPage />
            </DeveloperRoute>
          }
        />
        <Route
          path="others"
          element={
            <DeveloperRoute>
              <OthersPage />
            </DeveloperRoute>
          }
        />
        <Route
          path="settings"
          element={
            <DeveloperRoute>
              <SettingsPage />
            </DeveloperRoute>
          }
        />
      </Route>

      <Route path="*" element={<Navigate to="/fee-receipts" replace />} />
      </Routes>
    </Suspense>
  );
};
