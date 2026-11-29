import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getHomePathForRole } from '../utils/roles';

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/auth', { replace: true });
  }

  return (
    <header className="glass-navbar">
      <div className="navbar-inner">
        <Link to={user ? getHomePathForRole(user.role) : '/auth'} className="brand-link">
          <span className="brand-mark" aria-hidden="true">
            +
          </span>
          <span className="brand-text">
            <strong>DocBook</strong>
            <small>Clinic &amp; Slot Scheduling</small>
          </span>
        </Link>

        {user && (
          <div className="navbar-actions">
            <div className="user-pill">
              <span className="user-name">{user.name}</span>
              <span className={`role-badge role-${user.role}`}>{user.role}</span>
            </div>
            <button type="button" className="btn-glass-secondary" onClick={handleLogout}>
              Logout
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
