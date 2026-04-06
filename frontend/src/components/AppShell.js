import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const roleLinks = {
  admin: [
    { to: '/dashboard', label: 'Admin Hub' },
    { to: '/session-room', label: 'Session Room' },
    { to: '/attendance', label: 'Attendance' }
  ],
  teacher: [
    { to: '/dashboard', label: 'Teacher Studio' },
    { to: '/session-room', label: 'Session Room' },
    { to: '/attendance', label: 'Attendance' }
  ],
  classroom: [
    { to: '/dashboard', label: 'Classroom Live' },
    { to: '/session-room', label: 'Session Room' },
    { to: '/attendance', label: 'Attendance' }
  ],
  student: [
    { to: '/dashboard', label: 'My Attendance' }
  ]
};

export default function AppShell({ title, subtitle, children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const links = user?.role ? roleLinks[user.role] : [];

  function onLogout() {
    logout();
    navigate('/login');
  }

  return (
    <div className="app-frame">
      <aside className="sidebar">
        <div>
          <Link to="/dashboard" className="brand">TOR AI</Link>
          <p className="brand-caption">Adaptive teaching control center</p>
          <nav className="menu">
            {links.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => `menu-link ${isActive ? 'active' : ''}`}
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>
        <button type="button" className="secondary-btn" onClick={onLogout}>Log Out</button>
      </aside>

      <main className="main-pane">
        <header className="page-header">
          <div>
            <h1>{title}</h1>
            {subtitle ? <p>{subtitle}</p> : null}
          </div>
          <div className="identity-pill">
            <span className="dot" />
            {user?.email} • {user?.role}
          </div>
        </header>
        {children}
      </main>
    </div>
  );
}
