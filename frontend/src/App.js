import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import './App.css';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import LoginPage from './pages/LoginPage';
import CredentialsPage from './pages/CredentialsPage';
import RegisterPage from './pages/RegisterPage';
import DashboardRouter from './pages/DashboardRouter';
import SessionRoom from './pages/SessionRoom';
import AttendancePage from './pages/AttendancePage';

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/credentials" element={<CredentialsPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route
            path="/dashboard"
            element={(
              <ProtectedRoute>
                <DashboardRouter />
              </ProtectedRoute>
            )}
          />
          <Route
            path="/session-room"
            element={(
              <ProtectedRoute roles={['admin', 'teacher', 'classroom', 'student']}>
                <SessionRoom />
              </ProtectedRoute>
            )}
          />
          <Route
            path="/attendance"
            element={(
              <ProtectedRoute roles={['admin', 'teacher', 'classroom']}>
                <AttendancePage />
              </ProtectedRoute>
            )}
          />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
