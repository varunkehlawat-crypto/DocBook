import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getHomePathForRole } from '../utils/roles';

const DEMO_PASSWORD = '123456';
const DEMO_ACCOUNTS = [
  { label: 'Patient Demo', email: 'varun@docbook.com' },
  { label: 'Doctor Demo', email: 'aarav@docbook.com' },
  { label: 'Admin Demo', email: 'admin@docbook.com' },
];

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const EMPTY_FORM = {
  name: '',
  email: '',
  password: '',
  role: 'patient',
  specialisation: '',
};

function validate(form, mode) {
  const errors = {};
  if (mode === 'register') {
    if (form.name.trim().length < 2) errors.name = 'Please enter your full name';
    if (form.role === 'doctor' && !form.specialisation.trim()) {
      errors.specialisation = 'Specialisation is required for doctors';
    }
  }
  if (!form.email.trim()) errors.email = 'Email is required';
  else if (!EMAIL_REGEX.test(form.email.trim())) errors.email = 'Enter a valid email address';
  if (!form.password) errors.password = 'Password is required';
  else if (mode === 'register' && form.password.length < 6) {
    errors.password = 'Password must be at least 6 characters';
  }
  return errors;
}

export default function AuthPage() {
  const { user, login, register } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState('login');
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (user) {
    return <Navigate to={getHomePathForRole(user.role)} replace />;
  }

  function updateField(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
  }

  function switchMode(next) {
    setMode(next);
    setErrors({});
    setFormError('');
  }

  function fillDemoAccount(email) {
    switchMode('login');
    setForm({ ...EMPTY_FORM, email, password: DEMO_PASSWORD });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setFormError('');

    const nextErrors = validate(form, mode);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setSubmitting(true);
    try {
      let signedIn;
      if (mode === 'login') {
        signedIn = await login(form.email.trim(), form.password);
      } else {
        const payload = {
          name: form.name.trim(),
          email: form.email.trim(),
          password: form.password,
          role: form.role,
        };
        if (form.role === 'doctor') payload.specialisation = form.specialisation.trim();
        signedIn = await register(payload);
      }
      navigate(getHomePathForRole(signedIn.role), { replace: true });
    } catch (err) {
      setErrors(err.fieldErrors || {});
      setFormError(err.message || 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  }

  const fieldProps = (field) => ({
    id: `auth-${field}`,
    value: form[field],
    onChange: (e) => updateField(field, e.target.value),
    'aria-invalid': Boolean(errors[field]),
    'aria-describedby': errors[field] ? `auth-${field}-error` : undefined,
  });

  const fieldError = (field) =>
    errors[field] ? (
      <small id={`auth-${field}-error`} className="field-error">
        {errors[field]}
      </small>
    ) : null;

  return (
    <main className="auth-layout">
      <section className="glass-card auth-hero">
        <span className="eyebrow">DocBook Medical Portal</span>
        <h1>Book the right doctor, at the right time.</h1>
        <p className="muted-text">
          Search specialists, reserve conflict-free time slots, manage weekly clinic hours and
          review monthly clinic performance in one place.
        </p>

        <div className="hero-highlights">
          <div className="highlight-item">
            <strong>Patients</strong>
            <span>Search doctors, book, reschedule or cancel visits</span>
          </div>
          <div className="highlight-item">
            <strong>Doctors</strong>
            <span>Today &amp; upcoming queues plus weekly availability</span>
          </div>
          <div className="highlight-item">
            <strong>Admins</strong>
            <span>Clinic overview and monthly appointment reports</span>
          </div>
        </div>
      </section>

      <section className="glass-card auth-card">
        <div className="segmented-toggle" role="tablist" aria-label="Authentication mode">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            className={mode === 'login' ? 'is-active' : ''}
            onClick={() => switchMode('login')}
          >
            Sign In
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            className={mode === 'register' ? 'is-active' : ''}
            onClick={() => switchMode('register')}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="auth-form" noValidate>
          {mode === 'register' && (
            <>
              <div className="form-field">
                <label htmlFor="auth-name">Full Name</label>
                <input
                  type="text"
                  className="glass-input"
                  placeholder="e.g. Varun Patel"
                  autoComplete="name"
                  {...fieldProps('name')}
                />
                {fieldError('name')}
              </div>

              <div className="form-field">
                <label htmlFor="auth-role">I am a</label>
                <select className="glass-select" {...fieldProps('role')}>
                  <option value="patient">Patient</option>
                  <option value="doctor">Doctor</option>
                </select>
                {fieldError('role')}
              </div>

              {form.role === 'doctor' && (
                <div className="form-field">
                  <label htmlFor="auth-specialisation">Specialisation</label>
                  <input
                    type="text"
                    className="glass-input"
                    placeholder="e.g. Cardiology"
                    {...fieldProps('specialisation')}
                  />
                  {fieldError('specialisation')}
                </div>
              )}
            </>
          )}

          <div className="form-field">
            <label htmlFor="auth-email">Email Address</label>
            <input
              type="email"
              className="glass-input"
              placeholder="name@docbook.com"
              autoComplete="email"
              {...fieldProps('email')}
            />
            {fieldError('email')}
          </div>

          <div className="form-field">
            <label htmlFor="auth-password">Password</label>
            <input
              type="password"
              className="glass-input"
              placeholder={mode === 'register' ? 'At least 6 characters' : 'Enter password'}
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              {...fieldProps('password')}
            />
            {fieldError('password')}
          </div>

          {formError && (
            <div className="alert-banner alert-error" role="alert">
              {formError}
            </div>
          )}

          <button type="submit" className="btn-primary btn-full" disabled={submitting}>
            {submitting ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        <div className="demo-fill-section">
          <span className="demo-label">Demo accounts (password: {DEMO_PASSWORD})</span>
          <div className="demo-buttons">
            {DEMO_ACCOUNTS.map((acct) => (
              <button
                key={acct.email}
                type="button"
                className="btn-glass-chip"
                onClick={() => fillDemoAccount(acct.email)}
              >
                {acct.label}
              </button>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
