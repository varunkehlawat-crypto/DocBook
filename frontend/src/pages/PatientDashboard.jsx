import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api/client';
import Banner from '../components/Banner';
import SlotPickerModal from '../components/SlotPickerModal';
import { formatDisplayDate } from '../utils/dates';

export default function PatientDashboard() {
  const [doctors, setDoctors] = useState([]);
  const [specialisations, setSpecialisations] = useState([]);
  const [selectedSpec, setSelectedSpec] = useState('All');
  const [search, setSearch] = useState('');
  const [appointments, setAppointments] = useState([]);
  const [loadingDoctors, setLoadingDoctors] = useState(true);
  const [loadingAppts, setLoadingAppts] = useState(true);
  const [banner, setBanner] = useState({ type: '', text: '' });

  const [modalState, setModalState] = useState({
    isOpen: false,
    mode: 'book',
    doctor: null,
    appointment: null,
  });

  const loadDoctors = useCallback(async (spec, queryText) => {
    setLoadingDoctors(true);
    try {
      const params = new URLSearchParams();
      if (spec && spec !== 'All') params.set('specialisation', spec);
      if (queryText.trim()) params.set('search', queryText.trim());
      const qs = params.toString();
      const data = await api.get(`/doctors${qs ? `?${qs}` : ''}`);
      setDoctors(data.doctors || []);
    } catch (err) {
      setBanner({ type: 'error', text: err.message || 'Failed to load doctors.' });
    } finally {
      setLoadingDoctors(false);
    }
  }, []);

  const loadSpecialisations = useCallback(async () => {
    try {
      const data = await api.get('/doctors/specialisations');
      setSpecialisations(data.specialisations || []);
    } catch {
      // Non-critical if specialisations fail; filter remains 'All'
    }
  }, []);

  const loadAppointments = useCallback(async () => {
    setLoadingAppts(true);
    try {
      const data = await api.get('/appointments/my');
      setAppointments(data.appointments || []);
    } catch (err) {
      setBanner({ type: 'error', text: err.message || 'Failed to load appointments.' });
    } finally {
      setLoadingAppts(false);
    }
  }, []);

  useEffect(() => {
    loadSpecialisations();
    loadAppointments();
  }, [loadSpecialisations, loadAppointments]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadDoctors(selectedSpec, search);
    }, 200);
    return () => clearTimeout(timer);
  }, [selectedSpec, search, loadDoctors]);

  function openBookModal(doctor) {
    setModalState({
      isOpen: true,
      mode: 'book',
      doctor,
      appointment: null,
    });
  }

  function openRescheduleModal(appt) {
    setModalState({
      isOpen: true,
      mode: 'reschedule',
      doctor: appt.doctor,
      appointment: appt,
    });
  }

  function closeModal() {
    setModalState((prev) => ({ ...prev, isOpen: false }));
  }

  async function handleModalConfirm({ date, timeSlot, reason }) {
    if (modalState.mode === 'book') {
      await api.post('/appointments', {
        doctorId: modalState.doctor._id,
        date,
        timeSlot,
        reason,
      });
      setBanner({
        type: 'success',
        text: `Appointment booked with ${modalState.doctor.user?.name || 'doctor'} on ${formatDisplayDate(date)} at ${timeSlot}.`,
      });
    } else {
      await api.patch(`/appointments/${modalState.appointment._id}/reschedule`, {
        date,
        timeSlot,
      });
      setBanner({
        type: 'success',
        text: `Appointment rescheduled to ${formatDisplayDate(date)} at ${timeSlot}.`,
      });
    }
    await loadAppointments();
  }

  async function handleCancelAppointment(appointmentId) {
    setBanner({ type: '', text: '' });
    try {
      await api.patch(`/appointments/${appointmentId}/cancel`);
      setBanner({ type: 'success', text: 'Appointment cancelled.' });
      await loadAppointments();
    } catch (err) {
      setBanner({ type: 'error', text: err.message || 'Failed to cancel appointment.' });
    }
  }

  const filterChips = useMemo(() => ['All', ...specialisations], [specialisations]);

  return (
    <main className="page-container">
      <section className="page-header">
        <div>
          <span className="eyebrow">Patient Portal</span>
          <h1>Find a Specialist &amp; Book Your Visit</h1>
        </div>
      </section>

      <Banner banner={banner} onDismiss={() => setBanner({ type: '', text: '' })} />

      <section className="glass-card section-panel">
        <div className="section-top">
          <div>
            <h2>Available Doctors</h2>
            <p className="muted-text">Search by name or filter by specialisation to book an open slot.</p>
          </div>

          <div className="search-filter-row">
            <input
              type="search"
              className="glass-input search-input"
              placeholder="Search doctor or specialty..."
              aria-label="Search doctors by name or specialisation"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="filter-bar" role="group" aria-label="Filter by specialisation">
          {filterChips.map((spec) => (
            <button
              key={spec}
              type="button"
              className={`filter-pill ${selectedSpec === spec ? 'is-active' : ''}`}
              onClick={() => setSelectedSpec(spec)}
            >
              {spec}
            </button>
          ))}
        </div>

        {loadingDoctors ? (
          <div className="empty-state-box">Loading doctors...</div>
        ) : doctors.length === 0 ? (
          <div className="empty-state-box">
            No doctors found{selectedSpec !== 'All' ? ` in ${selectedSpec}` : ''}
            {search.trim() ? ` matching "${search.trim()}"` : ''}.
          </div>
        ) : (
          <div className="doctors-grid">
            {doctors.map((doctor) => {
              const activeDays = (doctor.weeklyAvailability || []).filter(
                (d) => d.isActive !== false
              );
              return (
                <article key={doctor._id} className="glass-subcard doctor-card">
                  <div className="doctor-card-top">
                    <div className="avatar-badge" aria-hidden="true">
                      {(doctor.user?.name || 'D').replace(/^Dr\.\s*/i, '').charAt(0)}
                    </div>
                    <div>
                      <h3>{doctor.user?.name || 'Doctor'}</h3>
                      <span className="spec-tag">{doctor.specialisation}</span>
                    </div>
                  </div>

                  <div className="doctor-meta">
                    {doctor.experienceYears > 0 && <span>{doctor.experienceYears} yrs exp</span>}
                    {doctor.consultationFee > 0 && <span>₹{doctor.consultationFee} fee</span>}
                  </div>

                  {doctor.bio && <p className="doctor-bio">{doctor.bio}</p>}

                  <div className="schedule-preview">
                    <small className="muted-text">
                      {activeDays.length
                        ? `Open: ${activeDays.map((d) => d.day.slice(0, 3)).join(', ')}`
                        : 'No weekly hours configured'}
                    </small>
                  </div>

                  <button
                    type="button"
                    className="btn-primary btn-full"
                    onClick={() => openBookModal(doctor)}
                  >
                    Select Date &amp; Book
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="glass-card section-panel">
        <div className="section-top">
          <div>
            <h2>My Appointments</h2>
            <p className="muted-text">Manage upcoming bookings, reschedule, or cancel.</p>
          </div>
        </div>

        {loadingAppts ? (
          <div className="empty-state-box">Loading your appointments...</div>
        ) : appointments.length === 0 ? (
          <div className="empty-state-box">
            You have no appointments yet. Pick a doctor above to schedule one.
          </div>
        ) : (
          <div className="appointments-list">
            {appointments.map((appt) => (
              <div key={appt._id} className="glass-subcard appointment-row">
                <div className="appointment-info">
                  <div className="appointment-title">
                    <strong>{appt.doctor?.user?.name || 'Doctor'}</strong>
                    <span className="spec-tag">{appt.doctor?.specialisation || 'Clinic'}</span>
                    <span className={`status-pill status-${appt.status}`}>{appt.status}</span>
                  </div>
                  <div className="appointment-meta">
                    <span>Date: {formatDisplayDate(appt.date)}</span>
                    <span>Time: {appt.timeSlot}</span>
                    {appt.doctor?.consultationFee > 0 && <span>Fee: ₹{appt.doctor.consultationFee}</span>}
                  </div>
                  {appt.reason && <p className="reason-text">Reason: {appt.reason}</p>}
                </div>

                {appt.status === 'booked' && (
                  <div className="appointment-actions">
                    <button
                      type="button"
                      className="btn-glass-secondary"
                      onClick={() => openRescheduleModal(appt)}
                    >
                      Reschedule
                    </button>
                    <button
                      type="button"
                      className="btn-danger-ghost"
                      onClick={() => handleCancelAppointment(appt._id)}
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

      <SlotPickerModal
        isOpen={modalState.isOpen}
        mode={modalState.mode}
        doctor={modalState.doctor}
        appointment={modalState.appointment}
        onClose={closeModal}
        onConfirm={handleModalConfirm}
      />
    </main>
  );
}
