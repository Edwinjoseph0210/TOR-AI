import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AppShell from '../components/AppShell';
import StatCard from '../components/StatCard';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';

export default function StudentDashboard() {
  const navigate = useNavigate();
  const { token } = useAuth();
  const [profile, setProfile] = useState(null);
  const [summary, setSummary] = useState(null);
  const [activeSession, setActiveSession] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [selectedSession, setSelectedSession] = useState(null);
  const [cameraOn, setCameraOn] = useState(false);
  const [checkinBusy, setCheckinBusy] = useState(false);
  const [minConfidence, setMinConfidence] = useState('0.70');
  const [checkinNote, setCheckinNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, []);

  async function loadData() {
    setLoading(true);
    setError('');
    try {
      const [myProfile, mySummary] = await Promise.all([
        api.students.me(token),
        api.attendance.mySummary(token)
      ]);
      setProfile(myProfile);
      setSummary(mySummary);
      const [active, listedSessions] = await Promise.all([
        api.attendance.activeSession(token),
        api.attendance.studentSessions(token)
      ]);
      setActiveSession(active || null);
      setSessions(Array.isArray(listedSessions) ? listedSessions : []);
    } catch (err) {
      setError(err.message || 'Could not load student attendance');
    } finally {
      setLoading(false);
    }
  }

  async function startCamera() {
    if (cameraOn) {
      return;
    }
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCameraOn(true);
    } catch (err) {
      setError('Unable to access camera. Please allow camera permission.');
    }
  }

  function stopCamera() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraOn(false);
  }

  async function markAttendanceFromLogin() {
    const targetSession = selectedSession || activeSession;
    if (!targetSession) {
      setError('Select a session first.');
      return;
    }
    if (!cameraOn || !videoRef.current) {
      setError('Start camera first to mark attendance.');
      return;
    }

    setCheckinBusy(true);
    setError('');
    try {
      const canvas = document.createElement('canvas');
      canvas.width = videoRef.current.videoWidth || 640;
      canvas.height = videoRef.current.videoHeight || 480;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);

      const frameBlob = await new Promise((resolve) => {
        canvas.toBlob((blob) => resolve(blob), 'image/jpeg', 0.92);
      });
      if (!frameBlob) {
        throw new Error('Could not capture frame from camera.');
      }

      const result = await api.attendance.studentFaceCheckinForSession(
        targetSession.session_id,
        {
          frameBlob,
          minConfidence: Number(minConfidence),
          notes: checkinNote
        },
        token
      );

      await loadData();
      setCheckinNote('');
      setError('');
      alert(`Attendance marked for session ${result.session_id} (${Math.round(result.confidence * 100)}% match). Entering class now.`);
      navigate(`/session-room?sessionId=${result.session_id}`);
    } catch (err) {
      setError(err.message || 'Face check-in failed');
    } finally {
      setCheckinBusy(false);
    }
  }

  async function selectSessionAndOpenCamera(sessionItem) {
    setSelectedSession(sessionItem);
    setCheckinNote('');
    await startCamera();
  }

  return (
    <AppShell title="My Attendance" subtitle="Track your session history and attendance performance.">
      {loading ? <div className="panel">Loading attendance...</div> : null}
      {error ? <div className="alert error">{error}</div> : null}

      {summary ? (
        <>
          <section className="panel compact-top">
            <h2>Scheduled Sessions</h2>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Session ID</th>
                    <th>School Hour</th>
                    <th>Start Time</th>
                    <th>Join Window</th>
                    <th>Duration</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {sessions.map((item) => (
                    <tr key={item.session_id}>
                      <td>{item.session_id}</td>
                      <td>{item.school_hour || '--'}{item.school_hour === 'custom' && item.school_hour_custom ? ` (${item.school_hour_custom})` : ''}</td>
                      <td>{item.start_time ? new Date(item.start_time).toLocaleString() : '--'}</td>
                      <td>
                        {item.start_time ? new Date(item.start_time).toLocaleTimeString() : '--'}
                        {' - '}
                        {item.join_window_end ? new Date(item.join_window_end).toLocaleTimeString() : '--'}
                      </td>
                      <td>{item.duration} min</td>
                      <td>{item.my_status}</td>
                      <td>
                        {item.join_allowed_now ? (
                          <button
                            type="button"
                            className="primary-btn"
                            onClick={() => selectSessionAndOpenCamera(item)}
                            disabled={checkinBusy}
                          >
                            Join Session
                          </button>
                        ) : (
                          <span className="muted">Join closed</span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {!sessions.length ? (
                    <tr>
                      <td colSpan={7}>No sessions scheduled for your classroom yet.</td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>

            <h2>Session Login Check-In</h2>
            {!activeSession ? (
              <p className="muted">Pick a scheduled session above, then complete camera check-in to enter class.</p>
            ) : (
              <>
                <p>
                  <strong>Selected Session:</strong> {(selectedSession || activeSession).session_id}
                </p>
                <p>
                  <strong>Hour:</strong> {(selectedSession || activeSession).school_hour || '--'}
                  {(selectedSession || activeSession).school_hour === 'custom' && (selectedSession || activeSession).school_hour_custom
                    ? ` (${(selectedSession || activeSession).school_hour_custom})`
                    : ''}
                </p>
                <p><strong>Current Attendance Status:</strong> {(selectedSession || activeSession).my_status}</p>

                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  style={{ width: '100%', maxHeight: '260px', borderRadius: '10px', background: '#0c1224' }}
                />

                <div className="button-row">
                  <button type="button" className="secondary-btn" onClick={startCamera} disabled={cameraOn || checkinBusy}>
                    Start Camera
                  </button>
                  <button type="button" className="secondary-btn" onClick={stopCamera} disabled={!cameraOn || checkinBusy}>
                    Stop Camera
                  </button>
                </div>

                <label>
                  Min Confidence (0-1)
                  <input value={minConfidence} onChange={(event) => setMinConfidence(event.target.value)} />
                </label>
                <label>
                  Note (optional)
                  <input value={checkinNote} onChange={(event) => setCheckinNote(event.target.value)} placeholder="e.g. login check-in" />
                </label>

                <button
                  type="button"
                  className="primary-btn"
                  onClick={markAttendanceFromLogin}
                  disabled={!cameraOn || checkinBusy}
                >
                  {checkinBusy ? 'Recognizing...' : 'Mark Attendance Now'}
                </button>
              </>
            )}
          </section>

          <section className="stats-grid">
            <StatCard label="Attendance %" value={`${summary.attendance_percentage}%`} accent="mint" />
            <StatCard label="Present Sessions" value={summary.present_count} accent="aqua" />
            <StatCard label="Total Sessions" value={summary.total_sessions} accent="coral" />
          </section>

          <section className="panel-grid two-col">
            <article className="panel">
              <h2>Profile</h2>
              <p><strong>Name:</strong> {profile?.name || summary.student_name}</p>
              <p><strong>Roll Number:</strong> {profile?.roll_number ?? '--'}</p>
              <p><strong>Classroom ID:</strong> {profile?.classroom_id ?? '--'}</p>
            </article>

            <article className="panel">
              <h2>Status Counts</h2>
              <p><strong>Present:</strong> {summary.present_count}</p>
              <p><strong>Absent:</strong> {summary.absent_count}</p>
              <p><strong>Late:</strong> {summary.late_count}</p>
              <p><strong>Excused:</strong> {summary.excused_count}</p>
            </article>
          </section>

          <section className="panel compact-top">
            <h2>Session History</h2>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Session ID</th>
                    <th>Classroom ID</th>
                    <th>School Hour</th>
                    <th>Session Time</th>
                    <th>Duration</th>
                    <th>Content</th>
                    <th>Status</th>
                    <th>Marked At</th>
                  </tr>
                </thead>
                <tbody>
                  {(summary.history || []).map((item) => (
                    <tr key={`${item.session_id}-${item.marked_at || 'na'}`}>
                      <td>{item.session_id}</td>
                      <td>{item.classroom_id}</td>
                      <td>{item.school_hour || '--'}{item.school_hour === 'custom' && item.school_hour_custom ? ` (${item.school_hour_custom})` : ''}</td>
                      <td>{item.session_start_time ? new Date(item.session_start_time).toLocaleString() : '--'}</td>
                      <td>{item.session_duration_minutes ? `${item.session_duration_minutes} min` : '--'}</td>
                      <td>{item.content_label || (item.content_id ? `Content #${item.content_id}` : '--')}</td>
                      <td>{item.status}</td>
                      <td>{item.marked_at ? new Date(item.marked_at).toLocaleString() : '--'}</td>
                    </tr>
                  ))}
                  {!summary.history?.length ? (
                    <tr>
                      <td colSpan={8}>No attendance history available yet.</td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : null}
    </AppShell>
  );
}
