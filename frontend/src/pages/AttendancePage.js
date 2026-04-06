import { useEffect, useMemo, useRef, useState } from 'react';
import AppShell from '../components/AppShell';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';

const statusOptions = ['unmarked', 'present', 'absent', 'late', 'excused'];

export default function AttendancePage() {
  const { token } = useAuth();

  const [sessionIdInput, setSessionIdInput] = useState('');
  const [sheet, setSheet] = useState(null);
  const [classroomIdInput, setClassroomIdInput] = useState('');
  const [classroomSummary, setClassroomSummary] = useState([]);
  const [logs, setLogs] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [minConfidence, setMinConfidence] = useState('0.70');
  const [faceNotes, setFaceNotes] = useState('');
  const [cameraOn, setCameraOn] = useState(false);
  const [recognizing, setRecognizing] = useState(false);
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const sessionId = useMemo(() => Number(sessionIdInput), [sessionIdInput]);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, []);

  async function loadAttendance() {
    if (!sessionIdInput || Number.isNaN(sessionId)) {
      setError('Enter a valid session ID.');
      return;
    }

    setBusy(true);
    setError('');
    setMessage('');

    try {
      const result = await api.attendance.getSession(sessionId, token);
      setSheet(result);
      setMessage('Attendance sheet loaded.');
    } catch (err) {
      setError(err.message || 'Failed to load attendance');
    } finally {
      setBusy(false);
    }
  }

  async function initializeAttendance() {
    if (!sessionIdInput || Number.isNaN(sessionId)) {
      setError('Enter a valid session ID.');
      return;
    }

    setBusy(true);
    setError('');
    setMessage('');

    try {
      const result = await api.attendance.initialize(sessionId, token);
      setSheet(result);
      setMessage('Attendance initialized for this session.');
    } catch (err) {
      setError(err.message || 'Initialization failed');
    } finally {
      setBusy(false);
    }
  }

  async function markStudent(studentId, status) {
    if (!sheet) {
      return;
    }

    setBusy(true);
    setError('');
    setMessage('');

    try {
      const result = await api.attendance.markStudent(sheet.session_id, studentId, { status }, token);
      setSheet(result);
      setMessage(`Marked student ${studentId} as ${status}.`);
    } catch (err) {
      setError(err.message || 'Marking failed');
    } finally {
      setBusy(false);
    }
  }

  async function bulkMark(status) {
    if (!sheet) {
      return;
    }

    setBusy(true);
    setError('');
    setMessage('');

    try {
      const studentIds = sheet.students.map((item) => item.student_id);
      const result = await api.attendance.bulkMark(
        sheet.session_id,
        { student_ids: studentIds, status },
        token
      );
      setSheet(result);
      setMessage(`Marked all students as ${status}.`);
    } catch (err) {
      setError(err.message || 'Bulk update failed');
    } finally {
      setBusy(false);
    }
  }

  async function loadClassroomSummary() {
    if (!classroomIdInput) {
      setError('Enter classroom ID to load summary and logs.');
      return;
    }

    setBusy(true);
    setError('');
    setMessage('');
    try {
      const classroomId = Number(classroomIdInput);
      const [summaryResult, logsResult] = await Promise.all([
        api.attendance.classroomSummary(classroomId, token),
        api.attendance.logs({ classroomId, limit: 200 }, token)
      ]);
      setClassroomSummary(Array.isArray(summaryResult) ? summaryResult : []);
      setLogs(Array.isArray(logsResult) ? logsResult : []);
      setMessage('Classroom summary and logs loaded.');
    } catch (err) {
      setError(err.message || 'Failed to load summary');
    } finally {
      setBusy(false);
    }
  }

  async function faceCheckin() {
    if (!sessionIdInput || Number.isNaN(sessionId)) {
      setError('Enter a valid session ID before face check-in.');
      return;
    }
    if (!videoRef.current || !cameraOn) {
      setError('Start camera first for live face recognition.');
      return;
    }

    setBusy(true);
    setRecognizing(true);
    setError('');
    setMessage('');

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

      const result = await api.attendance.faceCheckinFromFrame(
        sessionId,
        {
          frameBlob,
          minConfidence: Number(minConfidence),
          notes: faceNotes
        },
        token
      );
      const refreshed = await api.attendance.getSession(sessionId, token);
      setSheet(refreshed);
      setMessage(`Face check-in matched ${result.matched_student_name} (${Math.round(result.confidence * 100)}%). Marked present.`);
    } catch (err) {
      setError(err.message || 'Face check-in failed');
    } finally {
      setBusy(false);
      setRecognizing(false);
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
      setMessage('Camera started. Position face and click Recognize & Mark.');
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

  return (
    <AppShell title="Attendance" subtitle="Mark and track attendance for each teaching session.">
      {error ? <div className="alert error">{error}</div> : null}
      {message ? <div className="alert success">{message}</div> : null}

      <section className="panel-grid two-col">
        <article className="panel">
          <h2>Session Attendance Sheet</h2>
          <div className="form-grid">
            <label>
              Session ID
              <input
                value={sessionIdInput}
                onChange={(event) => setSessionIdInput(event.target.value)}
                placeholder="e.g. 6"
              />
            </label>
            <div className="button-row">
              <button type="button" className="primary-btn" onClick={loadAttendance} disabled={busy}>
                Load Sheet
              </button>
              <button type="button" className="secondary-btn" onClick={initializeAttendance} disabled={busy}>
                Initialize
              </button>
            </div>
          </div>
        </article>

        <article className="panel">
          <h2>Bulk Actions</h2>
          <p className="muted">Apply quick status to all students in the loaded session.</p>
          <div className="button-row">
            <button type="button" className="primary-btn" onClick={() => bulkMark('present')} disabled={!sheet || busy}>
              Mark All Present
            </button>
            <button type="button" className="secondary-btn" onClick={() => bulkMark('absent')} disabled={!sheet || busy}>
              Mark All Absent
            </button>
          </div>
          {sheet ? (
            <p className="muted">
              Marked {sheet.marked_count} of {sheet.total_students}
            </p>
          ) : null}

          <label>
            Classroom ID
            <input
              value={classroomIdInput}
              onChange={(event) => setClassroomIdInput(event.target.value)}
              placeholder="e.g. 1"
            />
          </label>
          <button type="button" className="secondary-btn" onClick={loadClassroomSummary} disabled={busy}>
            Load Classroom Summary
          </button>

          <h3>Face Check-In (Before Session)</h3>
          <p className="muted">Live camera recognition against saved class face folder.</p>
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            style={{ width: '100%', maxHeight: '240px', borderRadius: '10px', background: '#0c1224' }}
          />
          <div className="button-row">
            <button type="button" className="secondary-btn" onClick={startCamera} disabled={busy || cameraOn}>
              Start Camera
            </button>
            <button type="button" className="secondary-btn" onClick={stopCamera} disabled={busy || !cameraOn}>
              Stop Camera
            </button>
          </div>
          <label>
            Min Confidence (0-1)
            <input
              value={minConfidence}
              onChange={(event) => setMinConfidence(event.target.value)}
              placeholder="0.70"
            />
          </label>
          <label>
            Note (optional)
            <input
              value={faceNotes}
              onChange={(event) => setFaceNotes(event.target.value)}
              placeholder="e.g. first hour face check"
            />
          </label>
          <button type="button" className="primary-btn" onClick={faceCheckin} disabled={busy || !cameraOn}>
            {recognizing ? 'Recognizing...' : 'Recognize & Mark'}
          </button>
        </article>
      </section>

      <section className="panel compact-top">
        <div className="panel-head">
          <h2>Students</h2>
          {sheet ? <span className="identity-pill">Session #{sheet.session_id}</span> : null}
        </div>

        {!sheet ? (
          <p className="muted">Load a session attendance sheet to start marking students.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Student ID</th>
                  <th>Name</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {sheet.students.map((student) => (
                  <tr key={student.student_id}>
                    <td>{student.student_id}</td>
                    <td>{student.student_name}</td>
                    <td>{student.status}</td>
                    <td>
                      <div className="table-actions">
                        {statusOptions.map((status) => (
                          <button
                            key={status}
                            type="button"
                            className={status === 'present' ? 'primary-btn' : 'secondary-btn'}
                            disabled={busy || student.status === status}
                            onClick={() => markStudent(student.student_id, status)}
                          >
                            {status}
                          </button>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel compact-top">
        <h2>Classroom Attendance Summary</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Roll No</th>
                <th>Name</th>
                <th>Attendance %</th>
                <th>Present</th>
                <th>Absent</th>
                <th>Late</th>
                <th>Excused</th>
              </tr>
            </thead>
            <tbody>
              {classroomSummary.map((row) => (
                <tr key={row.student_id}>
                  <td>{row.roll_number ?? '--'}</td>
                  <td>{row.student_name}</td>
                  <td>{row.attendance_percentage}%</td>
                  <td>{row.present_count}</td>
                  <td>{row.absent_count}</td>
                  <td>{row.late_count}</td>
                  <td>{row.excused_count}</td>
                </tr>
              ))}
              {!classroomSummary.length ? (
                <tr>
                  <td colSpan={7}>No summary loaded.</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel compact-top">
        <h2>Attendance Audit Logs</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>Session</th>
                <th>Student</th>
                <th>From</th>
                <th>To</th>
                <th>Source</th>
                <th>Actor</th>
                <th>Reason</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr key={log.id}>
                  <td>{new Date(log.created_at).toLocaleString()}</td>
                  <td>{log.session_id}</td>
                  <td>{log.student_id}</td>
                  <td>{log.previous_status || '--'}</td>
                  <td>{log.new_status}</td>
                  <td>{log.source}</td>
                  <td>{log.actor_role || '--'}#{log.actor_user_id || '--'}</td>
                  <td>{log.reason || '--'}</td>
                </tr>
              ))}
              {!logs.length ? (
                <tr>
                  <td colSpan={8}>No logs loaded.</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </AppShell>
  );
}
