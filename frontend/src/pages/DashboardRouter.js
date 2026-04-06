import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import AdminDashboard from './AdminDashboard';
import TeacherDashboard from './TeacherDashboard';
import ClassroomDashboard from './ClassroomDashboard';
import StudentDashboard from './StudentDashboard';

export default function DashboardRouter() {
  const { user } = useAuth();

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (user.role === 'admin') {
    return <AdminDashboard />;
  }

  if (user.role === 'teacher') {
    return <TeacherDashboard />;
  }

  if (user.role === 'classroom') {
    return <ClassroomDashboard />;
  }

  if (user.role === 'student') {
    return <StudentDashboard />;
  }

  return <Navigate to="/login" replace />;
}
