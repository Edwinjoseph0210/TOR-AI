import { useEffect, useState } from 'react';
import AppShell from '../components/AppShell';
import StatCard from '../components/StatCard';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';

const classroomDefaults = { name: '', user_id: '' };
const assignDefaults = { teacher_id: '', classroom_id: '', subject: '' };
const studentDefaults = { name: '', classroom_id: '', user_id: '' };

export default function AdminDashboard() {
  const { token } = useAuth();

  const [pendingUsers, setPendingUsers] = useState([]);
  const [classrooms, setClassrooms] = useState([]);

  const [classroomForm, setClassroomForm] = useState(classroomDefaults);
  const [assignForm, setAssignForm] = useState(assignDefaults);
  const [studentForm, setStudentForm] = useState(studentDefaults);
  const [studentPhoto, setStudentPhoto] = useState(null);
  const [selectedClassroomForStudents, setSelectedClassroomForStudents] = useState('');
  const [classStudents, setClassStudents] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadData() {
    setLoading(true);
    setError('');
    try {
      const [pending, classroomsData] = await Promise.all([
        api.users.pending(token),
        api.classrooms.list(token)
      ]);
      setPendingUsers(Array.isArray(pending) ? pending : []);
      setClassrooms(Array.isArray(classroomsData) ? classroomsData : []);
    } catch (err) {
      setError(err.message || 'Could not load admin data');
    } finally {
      setLoading(false);
    }
  }

  async function verifyUser(userId) {
    setMessage('');
    try {
      await api.users.verify(userId, token);
      setMessage('User verified successfully.');
      await loadData();
    } catch (err) {
      setError(err.message || 'Verification failed');
    }
  }

  async function deleteUser(userId) {
    setMessage('');
    try {
      await api.users.remove(userId, token);
      setMessage('User deleted successfully.');
      await loadData();
    } catch (err) {
      setError(err.message || 'Delete failed');
    }
  }

  function updateClassroomForm(event) {
    const { name, value } = event.target;
    setClassroomForm((prev) => ({ ...prev, [name]: value }));
  }

  function updateAssignForm(event) {
    const { name, value } = event.target;
    setAssignForm((prev) => ({ ...prev, [name]: value }));
  }

  async function submitClassroom(event) {
    event.preventDefault();
    setError('');
    setMessage('');

    try {
      await api.classrooms.create({
        name: classroomForm.name,
        user_id: Number(classroomForm.user_id)
      }, token);
      setMessage('Classroom created.');
      setClassroomForm(classroomDefaults);
      await loadData();
    } catch (err) {
      setError(err.message || 'Classroom creation failed');
    }
  }

  async function submitAssignment(event) {
    event.preventDefault();
    setError('');
    setMessage('');

    try {
      await api.classrooms.assignTeacher({
        teacher_id: Number(assignForm.teacher_id),
        classroom_id: Number(assignForm.classroom_id),
        subject: assignForm.subject
      }, token);
      setMessage('Teacher assigned to classroom.');
      setAssignForm(assignDefaults);
    } catch (err) {
      setError(err.message || 'Assign teacher failed');
    }
  }

  function updateStudentForm(event) {
    const { name, value } = event.target;
    setStudentForm((prev) => ({ ...prev, [name]: value }));
  }

  async function submitStudent(event) {
    event.preventDefault();
    setError('');
    setMessage('');

    try {
      const classroomId = Number(studentForm.classroom_id);
      const userId = studentForm.user_id ? Number(studentForm.user_id) : undefined;

      if (studentPhoto) {
        await api.students.createWithPhoto({
          name: studentForm.name,
          classroom_id: classroomId,
          user_id: userId,
          photo: studentPhoto
        }, token);
      } else {
        await api.students.create({
          name: studentForm.name,
          classroom_id: classroomId,
          user_id: userId
        }, token);
      }

      setMessage('Student added and roll numbers re-assigned alphabetically.');
      setStudentForm(studentDefaults);
      setStudentPhoto(null);

      if (selectedClassroomForStudents && Number(selectedClassroomForStudents) === classroomId) {
        await loadClassStudents(selectedClassroomForStudents);
      }
    } catch (err) {
      setError(err.message || 'Student creation failed');
    }
  }

  async function loadClassStudents(classroomIdValue) {
    setError('');
    const classroomId = Number(classroomIdValue);
    if (!classroomId) {
      setClassStudents([]);
      return;
    }

    try {
      const result = await api.students.listByClassroom(classroomId, token);
      setClassStudents(Array.isArray(result) ? result : []);
    } catch (err) {
      setError(err.message || 'Could not load students for classroom');
      setClassStudents([]);
    }
  }

  return (
    <AppShell title="Admin Hub" subtitle="Manage verification, classrooms, and assignments.">
      <section className="stats-grid">
        <StatCard label="Pending Users" value={pendingUsers.length} accent="coral" />
        <StatCard label="Classrooms" value={classrooms.length} accent="mint" />
        <StatCard label="Live Sessions" value="--" accent="aqua" />
      </section>

      {error ? <div className="alert error">{error}</div> : null}
      {message ? <div className="alert success">{message}</div> : null}

      <section className="panel-grid">
        <article className="panel">
          <div className="panel-head">
            <h2>Pending Users</h2>
            <button type="button" className="secondary-btn" onClick={loadData} disabled={loading}>
              Refresh
            </button>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pendingUsers.map((user) => (
                  <tr key={user.id}>
                    <td>{user.id}</td>
                    <td>{user.name}</td>
                    <td>{user.email}</td>
                    <td>{user.role}</td>
                    <td className="table-actions">
                      <button type="button" className="chip-btn" onClick={() => verifyUser(user.id)}>Verify</button>
                      <button type="button" className="chip-btn danger" onClick={() => deleteUser(user.id)}>Delete</button>
                    </td>
                  </tr>
                ))}
                {!pendingUsers.length ? (
                  <tr>
                    <td colSpan={5}>No pending users.</td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </article>

        <article className="panel">
          <h2>Create Classroom</h2>
          <form onSubmit={submitClassroom} className="form-grid">
            <label>
              Classroom Name
              <input name="name" value={classroomForm.name} onChange={updateClassroomForm} required />
            </label>
            <label>
              Classroom User ID
              <input name="user_id" value={classroomForm.user_id} onChange={updateClassroomForm} required />
            </label>
            <button type="submit" className="primary-btn">Create Classroom</button>
          </form>

          <h2>Assign Teacher</h2>
          <form onSubmit={submitAssignment} className="form-grid compact-top">
            <label>
              Teacher ID
              <input name="teacher_id" value={assignForm.teacher_id} onChange={updateAssignForm} required />
            </label>
            <label>
              Classroom ID
              <input name="classroom_id" value={assignForm.classroom_id} onChange={updateAssignForm} required />
            </label>
            <label>
              Subject
              <input name="subject" value={assignForm.subject} onChange={updateAssignForm} required />
            </label>
            <button type="submit" className="primary-btn">Assign Teacher</button>
          </form>

          <h2>Add Student</h2>
          <form onSubmit={submitStudent} className="form-grid compact-top">
            <label>
              Student Name
              <input name="name" value={studentForm.name} onChange={updateStudentForm} required />
            </label>
            <label>
              Classroom ID
              <input name="classroom_id" value={studentForm.classroom_id} onChange={updateStudentForm} required />
            </label>
            <label>
              Linked Student User ID (optional)
              <input name="user_id" value={studentForm.user_id} onChange={updateStudentForm} />
            </label>
            <label>
              Student Photo (optional)
              <input type="file" accept="image/*" onChange={(event) => setStudentPhoto(event.target.files?.[0] || null)} />
            </label>
            <button type="submit" className="primary-btn">Add Student</button>
          </form>
        </article>
      </section>

      <section className="panel compact-top">
        <div className="panel-head">
          <h2>Classroom Student Roster</h2>
          <div style={{ minWidth: 220 }}>
            <label>
              Classroom
              <select
                value={selectedClassroomForStudents}
                onChange={(event) => {
                  setSelectedClassroomForStudents(event.target.value);
                  loadClassStudents(event.target.value);
                }}
              >
                <option value="">Select classroom</option>
                {classrooms.map((classroom) => (
                  <option key={classroom.id} value={classroom.id}>
                    {classroom.id} - {classroom.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Roll No</th>
                <th>Name</th>
                <th>Student ID</th>
                <th>User ID</th>
                <th>Photo</th>
              </tr>
            </thead>
            <tbody>
              {classStudents.map((student) => (
                <tr key={student.id}>
                  <td>{student.roll_number ?? '--'}</td>
                  <td>{student.name}</td>
                  <td>{student.id}</td>
                  <td>{student.user_id ?? '--'}</td>
                  <td>{student.photo_path || '--'}</td>
                </tr>
              ))}
              {!classStudents.length ? (
                <tr>
                  <td colSpan={5}>No students in selected classroom.</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </AppShell>
  );
}
