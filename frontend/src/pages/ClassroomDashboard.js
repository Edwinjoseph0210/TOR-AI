import { useEffect, useState } from 'react';
import AppShell from '../components/AppShell';
import StatCard from '../components/StatCard';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';

export default function ClassroomDashboard() {
  const { token } = useAuth();
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    loadDashboard();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadDashboard() {
    setLoading(true);
    setError('');
    try {
      const result = await api.classrooms.dashboard(token);
      setDashboard(result);
    } catch (err) {
      setError(err.message || 'Failed to load classroom dashboard');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AppShell title="Classroom Live" subtitle="Track teachers, sessions, and lesson flow in one place.">
      {loading ? <div className="panel">Loading dashboard...</div> : null}
      {error ? <div className="alert error">{error}</div> : null}

      {dashboard ? (
        <>
          <section className="stats-grid">
            <StatCard label="Classroom" value={dashboard.classroom?.name || '--'} accent="aqua" />
            <StatCard label="Assigned Teachers" value={dashboard.teachers?.length || 0} accent="mint" />
            <StatCard label="Sessions" value={dashboard.sessions?.length || 0} accent="coral" />
          </section>

          <section className="panel-grid two-col">
            <article className="panel">
              <h2>Teacher Assignments</h2>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Teacher ID</th>
                      <th>Classroom ID</th>
                      <th>Subject</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(dashboard.teachers || []).map((teacher) => (
                      <tr key={`${teacher.teacher_id}-${teacher.classroom_id}-${teacher.subject}`}>
                        <td>{teacher.teacher_id}</td>
                        <td>{teacher.classroom_id}</td>
                        <td>{teacher.subject}</td>
                      </tr>
                    ))}
                    {!dashboard.teachers?.length ? (
                      <tr>
                        <td colSpan={3}>No teachers assigned yet.</td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </article>

            <article className="panel">
              <h2>Upcoming Sessions</h2>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Session ID</th>
                      <th>Content ID</th>
                      <th>School Hour</th>
                      <th>Start Time</th>
                      <th>Duration</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(dashboard.sessions || []).map((session) => (
                      <tr key={session.id}>
                        <td>{session.id}</td>
                        <td>{session.content_id}</td>
                        <td>{session.school_hour || '--'}{session.school_hour === 'custom' && session.school_hour_custom ? ` (${session.school_hour_custom})` : ''}</td>
                        <td>{new Date(session.start_time).toLocaleString()}</td>
                        <td>{session.duration} min</td>
                      </tr>
                    ))}
                    {!dashboard.sessions?.length ? (
                      <tr>
                        <td colSpan={5}>No sessions available.</td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </article>
          </section>
        </>
      ) : null}
    </AppShell>
  );
}
