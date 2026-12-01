import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { MainLayout } from '../layouts/MainLayout';
import { LoginPage } from '../pages/Login/LoginPage';
import { DashboardPage } from '../pages/Dashboard/DashboardPage';
import { EnquiriesPage } from '../pages/Enquiries/EnquiriesPage';
import { AdmissionsPage } from '../pages/Admissions/AdmissionsPage';
import { GuestsPage } from '../pages/Guests/GuestsPage';
import { BookingsPage } from '../pages/Bookings/BookingsPage';
import { RoomsPage } from '../pages/Rooms/RoomsPage';
import { AttendancePage } from '../pages/Attendance/AttendancePage';
import { FeeReceiptsPage } from '../pages/FeeReceipts/FeeReceiptsPage';
import { AccountsPage } from '../pages/Accounts/AccountsPage';
import { OthersPage } from '../pages/Others/OthersPage';
import { SettingsPage } from '../pages/Settings/SettingsPage';
import { LoadingState } from '../components/LoadingState';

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
  );
};
