export function getRoleHome(role) {
  if (role === 'admin') {
    return '/dashboard';
  }
  if (role === 'teacher') {
    return '/dashboard';
  }
  if (role === 'classroom') {
    return '/dashboard';
  }
  if (role === 'student') {
    return '/dashboard';
  }
  return '/login';
}
