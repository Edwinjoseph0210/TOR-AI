import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getRoleHome } from '../utils/roleRoutes';

const demoLogins = [
  {
    id: 'admin',
    title: 'Admin',
    hint: 'Manage users and classrooms',
    email: 'admin.demo@example.com',
    password: 'demo123'
  },
  {
    id: 'teacher',
    title: 'Teacher',
    hint: 'Upload content and create sessions',
    email: 'teacher.demo@example.com',
    password: 'demo123'
  },
  {
    id: 'student',
    hint: 'Join classroom and test learner flow',
    title: 'Student',
    email: 'student.demo@example.com',
    password: 'demo123'
  }
];

export default function LoginPage() {
  const navigate = useNavigate();
  const { login } = useAuth();

  const [form, setForm] = useState({ email: '', password: '' });
  const [activeRole, setActiveRole] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  function updateField(event) {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  function applyDemoLogin(demo) {
    setActiveRole(demo.id);
    setForm({
      email: demo.email,
      password: demo.password
    });
    setError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const user = await login(form);
      navigate(getRoleHome(user.role), { replace: true });
    } catch (err) {
      setError(err.message || 'Login failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-art" />
      <form className="auth-card" onSubmit={handleSubmit}>
        <h1>Welcome Back</h1>
        <p>Sign in to access your teaching workspace.</p>

        <div className="role-options" aria-label="Choose login role">
          {demoLogins.map((demo) => (
            <button
              key={demo.id}
              type="button"
              className={`role-option ${activeRole === demo.id ? 'active' : ''}`}
              onClick={() => applyDemoLogin(demo)}
            >
              <strong>{demo.title}</strong>
              <span>{demo.hint}</span>
            </button>
          ))}
        </div>

        <p className="demo-help">Click a role above to autofill demo credentials.</p>

        <label htmlFor="email">Email</label>
        <input id="email" name="email" type="email" value={form.email} onChange={updateField} required />

        <label htmlFor="password">Password</label>
        <input id="password" name="password" type="password" value={form.password} onChange={updateField} required />

        {error ? <div className="alert error">{error}</div> : null}

        <button type="submit" className="primary-btn" disabled={submitting}>
          {submitting ? 'Signing In...' : 'Sign In'}
        </button>

        <p className="auth-footnote">
          New here? <Link to="/register">Create account</Link>
        </p>

        <div className="student-credentials-link">
          <Link to="/credentials">🎓 View Class 12 Student Logins</Link>
        </div>
      </form>
    </div>
  );
}
