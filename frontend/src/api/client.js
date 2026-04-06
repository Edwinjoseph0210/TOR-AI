const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://127.0.0.1:8000';

async function request(path, options = {}, token) {
  const headers = {
    ...(options.headers || {})
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  if (options.body && !(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers
  });

  let payload;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    payload = await response.json();
  } else {
    payload = await response.text();
  }

  if (!response.ok) {
    const detail = payload?.detail || payload || 'Request failed';
    throw new Error(detail);
  }

  return payload;
}

export const api = {
  auth: {
    register: (data) => request('/users/register', {
      method: 'POST',
      body: JSON.stringify(data)
    }),
    login: (data) => request('/users/login', {
      method: 'POST',
      body: JSON.stringify(data)
    }),
    me: (token) => request('/users/me', { method: 'GET' }, token)
  },
  users: {
    pending: (token) => request('/users/pending-users', { method: 'GET' }, token),
    verify: (userId, token) => request(`/users/verify/${userId}`, { method: 'PUT' }, token),
    remove: (userId, token) => request(`/users/${userId}`, { method: 'DELETE' }, token)
  },
  classrooms: {
    list: (token) => request('/classrooms/', { method: 'GET' }, token),
    create: ({ name, user_id }, token) =>
      request(`/classrooms/?name=${encodeURIComponent(name)}&user_id=${user_id}`, {
        method: 'POST'
      }, token),
    assignTeacher: ({ teacher_id, classroom_id, subject }, token) =>
      request(
        `/classrooms/assign-teacher?teacher_id=${teacher_id}&classroom_id=${classroom_id}&subject=${encodeURIComponent(subject)}`,
        { method: 'POST' },
        token
      ),
    dashboard: (token) => request('/classrooms/my-dashboard', { method: 'GET' }, token)
  },
  content: {
    upload: (file, token) => {
      const formData = new FormData();
      formData.append('file', file);
      return request('/content/upload', {
        method: 'POST',
        body: formData
      }, token);
    }
  },
  sessions: {
    create: (data, token) => request('/sessions/', {
      method: 'POST',
      body: JSON.stringify(data)
    }, token)
  },
  students: {
    create: (data, token) => request('/students/', {
      method: 'POST',
      body: JSON.stringify(data)
    }, token),
    createWithPhoto: ({ name, classroom_id, user_id, photo }, token) => {
      const formData = new FormData();
      formData.append('name', name);
      formData.append('classroom_id', String(classroom_id));
      if (user_id) {
        formData.append('user_id', String(user_id));
      }
      formData.append('photo', photo);
      return request('/students/with-photo', {
        method: 'POST',
        body: formData
      }, token);
    },
    listByClassroom: (classroomId, token) => request(`/students/classroom/${classroomId}`, {
      method: 'GET'
    }, token),
    me: (token) => request('/students/me', { method: 'GET' }, token)
  },
  attendance: {
    initialize: (sessionId, token) => request(`/attendance/session/${sessionId}/initialize`, {
      method: 'POST'
    }, token),
    getSession: (sessionId, token) => request(`/attendance/session/${sessionId}`, {
      method: 'GET'
    }, token),
    markStudent: (sessionId, studentId, data, token) => request(`/attendance/session/${sessionId}/student/${studentId}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    }, token),
    bulkMark: (sessionId, data, token) => request(`/attendance/session/${sessionId}/bulk`, {
      method: 'PUT',
      body: JSON.stringify(data)
    }, token),
    faceCheckin: (sessionId, { image, minConfidence = 0.7, notes = '' }, token) => {
      const formData = new FormData();
      formData.append('image', image);
      formData.append('min_confidence', String(minConfidence));
      if (notes) {
        formData.append('notes', notes);
      }
      return request(`/attendance/session/${sessionId}/face-checkin`, {
        method: 'POST',
        body: formData
      }, token);
    },
    faceCheckinFromFrame: (sessionId, { frameBlob, minConfidence = 0.7, notes = '' }, token) => {
      const formData = new FormData();
      formData.append('image', frameBlob, 'camera-frame.jpg');
      formData.append('min_confidence', String(minConfidence));
      if (notes) {
        formData.append('notes', notes);
      }
      return request(`/attendance/session/${sessionId}/face-checkin`, {
        method: 'POST',
        body: formData
      }, token);
    },
    mySummary: (token) => request('/attendance/student/me/summary', {
      method: 'GET'
    }, token),
    activeSession: (token) => request('/attendance/student/me/active-session', {
      method: 'GET'
    }, token),
    studentSessions: (token) => request('/attendance/student/me/sessions', {
      method: 'GET'
    }, token),
    studentFaceCheckin: ({ frameBlob, minConfidence = 0.7, notes = '' }, token) => {
      const formData = new FormData();
      formData.append('image', frameBlob, 'student-login-frame.jpg');
      formData.append('min_confidence', String(minConfidence));
      if (notes) {
        formData.append('notes', notes);
      }
      return request('/attendance/student/me/face-checkin', {
        method: 'POST',
        body: formData
      }, token);
    },
    studentFaceCheckinForSession: (sessionId, { frameBlob, minConfidence = 0.7, notes = '' }, token) => {
      const formData = new FormData();
      formData.append('image', frameBlob, 'student-session-frame.jpg');
      formData.append('min_confidence', String(minConfidence));
      if (notes) {
        formData.append('notes', notes);
      }
      return request(`/attendance/student/me/session/${sessionId}/face-checkin`, {
        method: 'POST',
        body: formData
      }, token);
    },
    classroomSummary: (classroomId, token) => request(`/attendance/classroom/${classroomId}/summary`, {
      method: 'GET'
    }, token),
    logs: ({ classroomId, sessionId, studentId, limit = 100 }, token) => {
      const params = new URLSearchParams();
      if (classroomId) params.set('classroom_id', String(classroomId));
      if (sessionId) params.set('session_id', String(sessionId));
      if (studentId) params.set('student_id', String(studentId));
      params.set('limit', String(limit));
      return request(`/attendance/logs?${params.toString()}`, { method: 'GET' }, token);
    }
  },
  ai: {
    start: (sessionId, token) => request(`/ai/start/${sessionId}`, { method: 'POST' }, token),
    ask: (sessionId, question, token) =>
      request(`/ai/ask/${sessionId}?question=${encodeURIComponent(question)}`, { method: 'POST' }, token),
    continue: (sessionId, token) => request(`/ai/continue/${sessionId}`, { method: 'POST' }, token)
  },
  voice: {
    askVoice: (audioFile, token) => {
      const formData = new FormData();
      formData.append('file', audioFile);
      return request('/voice/ask-voice', {
        method: 'POST',
        body: formData
      }, token);
    }
  }
};

export { API_BASE_URL };
