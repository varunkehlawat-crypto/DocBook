import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import Banner from '../components/Banner';
import { WEEKDAYS, formatDisplayDate, toISODate } from '../utils/dates';

function buildEditableDays(weeklyAvailability) {
  const byDay = new Map((weeklyAvailability || []).map((item) => [item.day, item]));
  return WEEKDAYS.map((day) => {
    const existing = byDay.get(day);
    return existing
      ? {
          day,
          enabled: existing.isActive !== false,
          startTime: existing.startTime || '09:00',
          endTime: existing.endTime || '17:00',
          slotDuration: existing.slotDuration || 30,
        }
      : {
          day,
          enabled: false,
          startTime: '09:00',
          endTime: '17:00',
          slotDuration: 30,
        };
  });
}

function validateProfileForm(profileForm, daysForm) {
  const errors = {};
  if (!profileForm.specialisation.trim()) {
    errors.specialisation = 'Specialisation is required';
  }
  const exp = Number(profileForm.experienceYears);
  if (Number.isNaN(exp) || exp < 0 || exp > 60) {
    errors.experienceYears = 'Experience must be between 0 and 60 years';
  }
  const fee = Number(profileForm.consultationFee);
  if (Number.isNaN(fee) || fee < 0) {
    errors.consultationFee = 'Consultation fee cannot be negative';
  }
  for (const row of daysForm) {
    if (row.enabled && row.endTime <= row.startTime) {
      errors.weeklyAvailability = `${row.day}: end time must be after start time`;
      break;
    }
  }
  return errors;
}

export default function DoctorDashboard() {
  const [activeTab, setActiveTab] = useState('today');
  const [todayDate, setTodayDate] = useState(toISODate);
  const [todayAppts, setTodayAppts] = useState([]);
  const [upcomingAppts, setUpcomingAppts] = useState([]);
  const [pastAppts, setPastAppts] = useState([]);

  const [profileForm, setProfileForm] = useState({
    specialisation: '',
    experienceYears: 0,
    consultationFee: 0,
    bio: '',
  });
  const [daysForm, setDaysForm] = useState(() => buildEditableDays([]));
  const [fieldErrors, setFieldErrors] = useState({});

  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [banner, setBanner] = useState({ type: '', text: '' });

  const loadDashboard = useCallback(async () => {
    const data = await api.get('/doctors/me/dashboard');
    setTodayDate(data.todayDate || toISODate());
    setTodayAppts(data.today || []);
    setUpcomingAppts(data.upcoming || []);
    setPastAppts(data.past || []);
  }, []);

  const loadDoctorData = useCallback(async () => {
    setLoading(true);
    try {
      const [dashData, profileData] = await Promise.all([
        api.get('/doctors/me/dashboard'),
        api.get('/doctors/me'),
      ]);
      setTodayDate(dashData.todayDate || toISODate());
      setTodayAppts(dashData.today || []);
      setUpcomingAppts(dashData.upcoming || []);
      setPastAppts(dashData.past || []);

      if (profileData.profile) {
        const p = profileData.profile;
        setProfileForm({
          specialisation: p.specialisation || '',
          experienceYears: p.experienceYears ?? 0,
          consultationFee: p.consultationFee ?? 0,
          bio: p.bio || '',
        });
        setDaysForm(buildEditableDays(p.weeklyAvailability));
      }
    } catch (err) {
      setBanner({ type: 'error', text: err.message || 'Failed to load doctor dashboard.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDoctorData();
  }, [loadDoctorData]);

  async function handleStatusUpdate(id, status) {
    setBanner({ type: '', text: '' });
    try {
      await api.patch(`/appointments/${id}/status`, { status });
      setBanner({
        type: 'success',
        text:
          status === 'completed' ? 'Appointment marked as completed.' : 'Appointment cancelled.',
      });
      await loadDashboard();
    } catch (err) {
      setBanner({ type: 'error', text: err.message || 'Failed to update appointment.' });
    }
  }

  function updateProfileField(field, value) {
    setProfileForm((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
  }

  function updateDayRow(dayName, field, value) {
    setDaysForm((prev) =>
      prev.map((row) => (row.day === dayName ? { ...row, [field]: value } : row))
    );
    if (fieldErrors.weeklyAvailability) {
      setFieldErrors((prev) => ({ ...prev, weeklyAvailability: undefined }));
    }
  }

  async function handleSaveAvailability(e) {
    e.preventDefault();
    setBanner({ type: '', text: '' });

    const nextErrors = validateProfileForm(profileForm, daysForm);
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setSavingProfile(true);
    const weeklyAvailability = daysForm.map((row) => ({
      day: row.day,
      startTime: row.startTime,
      endTime: row.endTime,
      slotDuration: Number(row.slotDuration),
      isActive: row.enabled,
    }));

    try {
      const data = await api.put('/doctors/me', {
        specialisation: profileForm.specialisation.trim(),
        experienceYears: Number(profileForm.experienceYears),
        consultationFee: Number(profileForm.consultationFee),
        bio: profileForm.bio.trim(),
        weeklyAvailability,
      });
      const updated = data.profile;
      setProfileForm({
        specialisation: updated.specialisation || '',
        experienceYears: updated.experienceYears ?? 0,
        consultationFee: updated.consultationFee ?? 0,
        bio: updated.bio || '',
      });
      setDaysForm(buildEditableDays(updated.weeklyAvailability));
      setFieldErrors({});
      setBanner({ type: 'success', text: 'Profile and weekly availability updated.' });
    } catch (err) {
      setFieldErrors(err.fieldErrors || {});
      setBanner({ type: 'error', text: err.message || 'Failed to update schedule.' });
    } finally {
      setSavingProfile(false);
    }
  }

  const displayedAppointments =
    activeTab === 'today' ? todayAppts : activeTab === 'upcoming' ? upcomingAppts : pastAppts;

  return (
    <main className="page-container">
      <section className="page-header">
        <div>
          <span className="eyebrow">Doctor Workspace</span>
          <h1>Appointments &amp; Weekly Availability</h1>
        </div>
      </section>

      <Banner banner={banner} onDismiss={() => setBanner({ type: '', text: '' })} />

      <div className="doctor-layout">
        <section className="glass-card section-panel">
          <div className="section-top">
            <div>
              <h2>Patient Queue</h2>
              <p className="muted-text">Review today&apos;s visits, upcoming bookings, and history.</p>
            </div>

            <div className="segmented-toggle" role="tablist" aria-label="Appointment schedule filter">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'today'}
                className={activeTab === 'today' ? 'is-active' : ''}
                onClick={() => setActiveTab('today')}
              >
                Today ({todayAppts.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'upcoming'}
                className={activeTab === 'upcoming' ? 'is-active' : ''}
                onClick={() => setActiveTab('upcoming')}
              >
                Upcoming ({upcomingAppts.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'past'}
                className={activeTab === 'past' ? 'is-active' : ''}
                onClick={() => setActiveTab('past')}
              >
                Past ({pastAppts.length})
              </button>
            </div>
          </div>

          {loading ? (
            <div className="empty-state-box">Loading appointments...</div>
          ) : displayedAppointments.length === 0 ? (
            <div className="empty-state-box">No appointments in {activeTab}.</div>
          ) : (
            <div className="appointments-list">
              {displayedAppointments.map((appt) => (
                <div key={appt._id} className="glass-subcard appointment-row">
                  <div className="appointment-info">
                    <div className="appointment-title">
                      <strong>{appt.patient?.name || 'Patient'}</strong>
                      <span className={`status-pill status-${appt.status}`}>{appt.status}</span>
                    </div>
                    <div className="appointment-meta">
                      <span>{appt.patient?.email}</span>
                      <span>Date: {formatDisplayDate(appt.date)}</span>
                      <span>Slot: {appt.timeSlot}</span>
                    </div>
                    {appt.reason && <p className="reason-text">Reason: {appt.reason}</p>}
                  </div>

                  {appt.status === 'booked' && (
                    <div className="appointment-actions">
                      {appt.date <= todayDate && (
                        <button
                          type="button"
                          className="btn-primary"
                          onClick={() => handleStatusUpdate(appt._id, 'completed')}
                        >
                          Mark Completed
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn-danger-ghost"
                        onClick={() => handleStatusUpdate(appt._id, 'cancelled')}
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="glass-card section-panel">
          <div className="section-top">
            <div>
              <h2>Profile &amp; Weekly Availability</h2>
              <p className="muted-text">Update your clinic details and active consultation hours.</p>
            </div>
          </div>

          <form onSubmit={handleSaveAvailability} className="availability-form" noValidate>
            <div className="profile-fields-grid">
              <div className="form-field">
                <label htmlFor="doc-specialisation">Specialisation</label>
                <input
                  id="doc-specialisation"
                  type="text"
                  className="glass-input"
                  value={profileForm.specialisation}
                  onChange={(e) => updateProfileField('specialisation', e.target.value)}
                  required
                />
                {fieldErrors.specialisation && (
                  <small className="field-error">{fieldErrors.specialisation}</small>
                )}
              </div>

              <div className="form-field">
                <label htmlFor="doc-experience">Experience (Years)</label>
                <input
                  id="doc-experience"
                  type="number"
                  min={0}
                  max={60}
                  className="glass-input"
                  value={profileForm.experienceYears}
                  onChange={(e) => updateProfileField('experienceYears', e.target.value)}
                />
                {fieldErrors.experienceYears && (
                  <small className="field-error">{fieldErrors.experienceYears}</small>
                )}
              </div>

              <div className="form-field">
                <label htmlFor="doc-fee">Consultation Fee (₹)</label>
                <input
                  id="doc-fee"
                  type="number"
                  min={0}
                  className="glass-input"
                  value={profileForm.consultationFee}
                  onChange={(e) => updateProfileField('consultationFee', e.target.value)}
                />
                {fieldErrors.consultationFee && (
                  <small className="field-error">{fieldErrors.consultationFee}</small>
                )}
              </div>
            </div>

            <div className="form-field">
              <label htmlFor="doc-bio">Short Bio</label>
              <textarea
                id="doc-bio"
                rows={2}
                maxLength={500}
                className="glass-input"
                placeholder="Brief background or focus areas..."
                value={profileForm.bio}
                onChange={(e) => updateProfileField('bio', e.target.value)}
              />
            </div>

            {fieldErrors.weeklyAvailability && (
              <div className="alert-banner alert-error" role="alert">
                {fieldErrors.weeklyAvailability}
              </div>
            )}

            <div className="availability-rows">
              {daysForm.map((row) => (
                <div
                  key={row.day}
                  className={`glass-subcard availability-row ${!row.enabled ? 'is-disabled' : ''}`}
                >
                  <label className="day-toggle">
                    <input
                      type="checkbox"
                      checked={row.enabled}
                      onChange={(e) => updateDayRow(row.day, 'enabled', e.target.checked)}
                    />
                    <span>{row.day}</span>
                  </label>

                  <div className="day-inputs">
                    <input
                      type="time"
                      className="glass-input"
                      aria-label={`${row.day} start time`}
                      value={row.startTime}
                      disabled={!row.enabled}
                      onChange={(e) => updateDayRow(row.day, 'startTime', e.target.value)}
                    />
                    <span className="muted-text">to</span>
                    <input
                      type="time"
                      className="glass-input"
                      aria-label={`${row.day} end time`}
                      value={row.endTime}
                      disabled={!row.enabled}
                      onChange={(e) => updateDayRow(row.day, 'endTime', e.target.value)}
                    />
                    <select
                      className="glass-select"
                      aria-label={`${row.day} slot duration`}
                      value={row.slotDuration}
                      disabled={!row.enabled}
                      onChange={(e) => updateDayRow(row.day, 'slotDuration', Number(e.target.value))}
                    >
                      <option value={15}>15 min</option>
                      <option value={20}>20 min</option>
                      <option value={30}>30 min</option>
                      <option value={45}>45 min</option>
                      <option value={60}>60 min</option>
                    </select>
                  </div>
                </div>
              ))}
            </div>

            <button type="submit" className="btn-primary" disabled={savingProfile}>
              {savingProfile ? 'Saving Schedule...' : 'Save Weekly Availability'}
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
