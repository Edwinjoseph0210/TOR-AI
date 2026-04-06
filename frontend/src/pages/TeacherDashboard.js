import { useState } from 'react';
import AppShell from '../components/AppShell';
import StatCard from '../components/StatCard';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';

const initialSessionForm = {
  classroom_id: '',
  content_id: '',
  start_time: '',
  duration: '',
  school_hour: '1st hour',
  school_hour_custom: ''
};

const schoolHourOptions = [
  '1st hour',
  '2nd hour',
  '3rd hour',
  '4th hour',
  '5th hour',
  '6th hour',
  '7th hour',
  '8th hour',
  'custom'
];

export default function TeacherDashboard() {
  const { token } = useAuth();
  const [file, setFile] = useState(null);
  const [uploadedContentId, setUploadedContentId] = useState('');
  const [sessionForm, setSessionForm] = useState(initialSessionForm);
  const [lastSessionId, setLastSessionId] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  function updateSessionForm(event) {
    const { name, value } = event.target;
    setSessionForm((prev) => ({ ...prev, [name]: value }));
  }

  async function uploadContent(event) {
    event.preventDefault();
    if (!file) {
      setError('Select a PDF file first.');
      return;
    }

    setBusy(true);
    setError('');
    setMessage('');

    try {
      const result = await api.content.upload(file, token);
      setUploadedContentId(result.content_id);
      setSessionForm((prev) => ({ ...prev, content_id: String(result.content_id) }));
      setMessage(`Content uploaded with ID ${result.content_id}.`);
    } catch (err) {
      setError(err.message || 'Upload failed');
    } finally {
      setBusy(false);
    }
  }

  async function createSession(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');

    try {
      const payload = {
        classroom_id: Number(sessionForm.classroom_id),
        content_id: Number(sessionForm.content_id),
        start_time: new Date(sessionForm.start_time).toISOString(),
        duration: Number(sessionForm.duration),
        school_hour: sessionForm.school_hour,
        school_hour_custom: sessionForm.school_hour === 'custom' ? sessionForm.school_hour_custom.trim() : ''
      };
      const created = await api.sessions.create(payload, token);
      setLastSessionId(created.id);
      setMessage(`Session created with ID ${created.id}. You can open Session Room to start teaching.`);
      setSessionForm(initialSessionForm);
    } catch (err) {
      setError(err.message || 'Session creation failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell title="Teacher Studio" subtitle="Upload content, schedule sessions, and launch AI lessons.">
      <section className="stats-grid">
        <StatCard label="Last Uploaded Content" value={uploadedContentId || '--'} accent="mint" />
        <StatCard label="Last Session" value={lastSessionId || '--'} accent="aqua" />
        <StatCard label="Status" value={busy ? 'Busy' : 'Ready'} accent="coral" />
      </section>

      {error ? <div className="alert error">{error}</div> : null}
      {message ? <div className="alert success">{message}</div> : null}

      <section className="panel-grid two-col">
        <article className="panel">
          <h2>Upload PDF Content</h2>
          <form className="form-grid" onSubmit={uploadContent}>
            <label>
              Choose PDF
              <input
                type="file"
                accept="application/pdf"
                onChange={(event) => setFile(event.target.files?.[0] || null)}
              />
            </label>
            <button type="submit" className="primary-btn" disabled={busy}>Upload</button>
          </form>
        </article>

        <article className="panel">
          <h2>Create Session</h2>
          <form className="form-grid" onSubmit={createSession}>
            <label>
              Classroom ID
              <input name="classroom_id" value={sessionForm.classroom_id} onChange={updateSessionForm} required />
            </label>
            <label>
              Content ID
              <input name="content_id" value={sessionForm.content_id} onChange={updateSessionForm} required />
            </label>
            <label>
              Start Time
              <input
                type="datetime-local"
                name="start_time"
                value={sessionForm.start_time}
                onChange={updateSessionForm}
                required
              />
            </label>
            <label>
              Duration (minutes)
              <input name="duration" value={sessionForm.duration} onChange={updateSessionForm} required />
            </label>
            <label>
              School Hour
              <select name="school_hour" value={sessionForm.school_hour} onChange={updateSessionForm} required>
                {schoolHourOptions.map((option) => (
                  <option key={option} value={option}>{option}</option>
                ))}
              </select>
            </label>
            {sessionForm.school_hour === 'custom' ? (
              <label>
                Custom Hour Label
                <input
                  name="school_hour_custom"
                  value={sessionForm.school_hour_custom}
                  onChange={updateSessionForm}
                  placeholder="e.g. Assembly, Lab, Sports"
                  required
                />
              </label>
            ) : null}
            <button type="submit" className="primary-btn" disabled={busy}>Create Session</button>
          </form>
        </article>
      </section>
    </AppShell>
  );
}
