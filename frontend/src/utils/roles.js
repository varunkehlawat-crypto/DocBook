export function getHomePathForRole(role) {
  if (role === 'doctor') return '/doctor';
  if (role === 'admin') return '/admin';
  return '/patient';
}
