import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getRoleHome } from '../utils/roleRoutes';
import './CredentialsPage.css';

export default function CredentialsPage() {
  const navigate = useNavigate();
  const { login } = useAuth();
  
  const [credentials, setCredentials] = useState([]);
  const [loginError, setLoginError] = useState('');
  const [loginLoading, setLoginLoading] = useState('');
  const [copiedId, setCopiedId] = useState(null);

  useEffect(() => {
    // Load student credentials
    fetch('/student_credentials.json')
      .then(res => res.json())
      .then(data => setCredentials(data.students || []))
      .catch(err => console.error('Failed to load credentials:', err));
  }, []);

  async function handleQuickLogin(credential) {
    setLoginError('');
    setLoginLoading(credential.user_id);

    try {
      const user = await login({
        email: credential.email,
        password: credential.password
      });
      navigate(getRoleHome(user.role), { replace: true });
    } catch (err) {
      setLoginError(err.message || `Failed to login as ${credential.name}`);
      setLoginLoading('');
    }
  }

  function copyToClipboard(text, id) {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  }

  function handleBackToLogin() {
    navigate('/login', { replace: true });
  }

  return (
    <div className="credentials-page">
      <div className="credentials-container">
        <button className="back-btn" onClick={handleBackToLogin}>
          ← Back to Login
        </button>

        <div className="credentials-header">
          <h1>🎓 Class 12 Student Accounts</h1>
          <p>Quick login credentials for facial recognition testing</p>
        </div>

        {loginError && (
          <div className="alert alert-error">
            {loginError}
          </div>
        )}

        <div className="students-grid">
          {credentials.map((student) => (
            <div key={student.user_id} className="student-card">
              <div className="roll-badge">{student.roll_number}</div>
              
              <div className="student-content">
                <h3>{student.name}</h3>
                
                <div className="credential-item">
                  <label>Email:</label>
                  <div className="credential-value">
                    <code>{student.email}</code>
                    <button 
                      className="copy-btn"
                      onClick={() => copyToClipboard(student.email, `email-${student.user_id}`)}
                      title="Copy email"
                    >
                      {copiedId === `email-${student.user_id}` ? '✓' : '📋'}
                    </button>
                  </div>
                </div>

                <div className="credential-item">
                  <label>Password:</label>
                  <div className="credential-value">
                    <code>{student.password}</code>
                    <button 
                      className="copy-btn"
                      onClick={() => copyToClipboard(student.password, `pwd-${student.user_id}`)}
                      title="Copy password"
                    >
                      {copiedId === `pwd-${student.user_id}` ? '✓' : '📋'}
                    </button>
                  </div>
                </div>
              </div>

              <button 
                className={`login-btn ${loginLoading === student.user_id ? 'loading' : ''}`}
                onClick={() => handleQuickLogin(student)}
                disabled={loginLoading !== '' && loginLoading !== student.user_id}
              >
                {loginLoading === student.user_id ? 'Logging in...' : 'Quick Login'}
              </button>
            </div>
          ))}
        </div>

        <div className="credentials-footer">
          <p>💡 <strong>Tip:</strong> Click any student card to instantly login or copy credentials</p>
          <p>📸 <strong>Next:</strong> Test facial recognition marking after login</p>
        </div>
      </div>
    </div>
  );
}
