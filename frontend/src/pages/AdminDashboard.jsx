import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import Banner from '../components/Banner';
import { MONTHS, formatDisplayDate } from '../utils/dates';

const EMPTY_OVERALL = {
  total: 0,
  booked: 0,
  completed: 0,
  cancelled: 0,
  cancellationRate: 0,
};

export default function AdminDashboard() {
  const now = new Date();
  const [activeTab, setActiveTab] = useState('report');
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());

  const [report, setReport] = useState([]);
  const [overall, setOverall] = useState(EMPTY_OVERALL);
  const [overview, setOverview] = useState(null);
  const [doctors, setDoctors] = useState([]);
  const [patients, setPatients] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');

  const [loadingReport, setLoadingReport] = useState(true);
  const [loadingDirectory, setLoadingDirectory] = useState(false);
  const [banner, setBanner] = useState({ type: '', text: '' });

  const loadOverview = useCallback(async () => {
    try {
      const data = await api.get('/admin/overview');
      setOverview(data);
    } catch (err) {
      setBanner({ type: 'error', text: err.message || 'Failed to load clinic overview.' });
    }
  }, []);

  const loadMonthlyReport = useCallback(async (selectedMonth, selectedYear) => {
    setLoadingReport(true);
    try {
      const data = await api.get(
        `/admin/reports/monthly?month=${selectedMonth}&year=${selectedYear}`
      );
      setReport(data.perDoctor || []);
      setOverall(data.overall || EMPTY_OVERALL);
    } catch (err) {
      setBanner({ type: 'error', text: err.message || 'Failed to load monthly report.' });
    } finally {
      setLoadingReport(false);
    }
  }, []);

  const loadDirectoryTab = useCallback(async (tab, status) => {
    if (tab === 'report') return;
    setLoadingDirectory(true);
    try {
      if (tab === 'doctors') {
        const data = await api.get('/admin/doctors');
        setDoctors(data.doctors || []);
      } else if (tab === 'patients') {
        const data = await api.get('/admin/patients');
        setPatients(data.patients || []);
      } else if (tab === 'appointments') {
        const qs = status ? `?status=${encodeURIComponent(status)}` : '';
        const data = await api.get(`/admin/appointments${qs}`);
        setAppointments(data.appointments || []);
      }
    } catch (err) {
      setBanner({ type: 'error', text: err.message || `Failed to load ${tab}.` });
    } finally {
      setLoadingDirectory(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    loadMonthlyReport(month, year);
  }, [month, year, loadMonthlyReport]);

  useEffect(() => {
    loadDirectoryTab(activeTab, statusFilter);
  }, [activeTab, statusFilter, loadDirectoryTab]);

  const currentYear = now.getFullYear();
  const yearOptions = [currentYear - 1, currentYear, currentYear + 1];

  return (
    <main className="page-container">
      <section className="page-header">
        <div>
          <span className="eyebrow">Admin Analytics</span>
          <h1>Clinic Overview &amp; Monthly Report</h1>
        </div>

        <div className="admin-controls">
          <div className="month-picker-wrap">
            <label htmlFor="admin-month-select">Month</label>
            <select
              id="admin-month-select"
              className="glass-select"
              value={month}
              onChange={(e) => setMonth(Number(e.target.value))}
            >
              {MONTHS.map((label, idx) => (
                <option key={label} value={idx + 1}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div className="month-picker-wrap">
            <label htmlFor="admin-year-select">Year</label>
            <select
              id="admin-year-select"
              className="glass-select"
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      <Banner banner={banner} onDismiss={() => setBanner({ type: '', text: '' })} />

      {overview && (
        <section className="kpi-grid" aria-label="Clinic totals">
          <article className="glass-card kpi-card">
            <span className="kpi-label">Registered Doctors</span>
            <strong className="kpi-value">{overview.totals.doctors}</strong>
            <small className="muted-text">Active profiles</small>
          </article>
          <article className="glass-card kpi-card">
            <span className="kpi-label">Registered Patients</span>
            <strong className="kpi-value">{overview.totals.patients}</strong>
            <small className="muted-text">Clinic patients</small>
          </article>
          <article className="glass-card kpi-card">
            <span className="kpi-label">Today&apos;s Booked</span>
            <strong className="kpi-value kpi-emerald">{overview.todayBooked}</strong>
            <small className="muted-text">Upcoming: {overview.upcomingBooked}</small>
          </article>
          <article className="glass-card kpi-card">
            <span className="kpi-label">All-Time Appointments</span>
            <strong className="kpi-value">{overview.totals.appointments.total}</strong>
            <small className="muted-text">
              Completed: {overview.totals.appointments.completed}
            </small>
          </article>
        </section>
      )}

      <div className="segmented-toggle admin-subtabs" role="tablist" aria-label="Admin sections">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'report'}
          className={activeTab === 'report' ? 'is-active' : ''}
          onClick={() => setActiveTab('report')}
        >
          Monthly Report
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'doctors'}
          className={activeTab === 'doctors' ? 'is-active' : ''}
          onClick={() => setActiveTab('doctors')}
        >
          Doctors
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'patients'}
          className={activeTab === 'patients' ? 'is-active' : ''}
          onClick={() => setActiveTab('patients')}
        >
          Patients
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'appointments'}
          className={activeTab === 'appointments' ? 'is-active' : ''}
          onClick={() => setActiveTab('appointments')}
        >
          Appointments
        </button>
      </div>

      {activeTab === 'report' && (
        <>
          <section className="kpi-grid" aria-label="Monthly report summary">
            <article className="glass-card kpi-card">
              <span className="kpi-label">Monthly Appointments</span>
              <strong className="kpi-value">{overall.total}</strong>
              <small className="muted-text">
                {MONTHS[month - 1]} {year} · Booked: {overall.booked}
              </small>
            </article>

            <article className="glass-card kpi-card">
              <span className="kpi-label">Completed Visits</span>
              <strong className="kpi-value kpi-emerald">{overall.completed}</strong>
              <small className="muted-text">Finished consultations</small>
            </article>

            <article className="glass-card kpi-card">
              <span className="kpi-label">Cancelled Visits</span>
              <strong className="kpi-value kpi-rose">{overall.cancelled}</strong>
              <small className="muted-text">Released slots</small>
            </article>

            <article className="glass-card kpi-card">
              <span className="kpi-label">Cancellation Rate</span>
              <strong className="kpi-value">{overall.cancellationRate}%</strong>
              <small className="muted-text">Overall clinic rate</small>
            </article>
          </section>

          <section className="glass-card section-panel">
            <div className="section-top">
              <div>
                <h2>
                  Appointments per Doctor ({MONTHS[month - 1]} {year})
                </h2>
                <p className="muted-text">
                  Aggregated across appointments, doctor profiles, and user records.
                </p>
              </div>
            </div>

            {loadingReport ? (
              <div className="empty-state-box">Running monthly aggregation...</div>
            ) : report.length === 0 ? (
              <div className="empty-state-box">
                No appointment records found for {MONTHS[month - 1]} {year}.
              </div>
            ) : (
              <div className="table-scroll">
                <table className="glass-table">
                  <thead>
                    <tr>
                      <th>Doctor Name</th>
                      <th>Specialisation</th>
                      <th>Total</th>
                      <th>Booked</th>
                      <th>Completed</th>
                      <th>Cancelled</th>
                      <th>Cancellation Rate %</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.map((row) => (
                      <tr key={row.doctorId}>
                        <td>
                          <strong>{row.doctorName}</strong>
                        </td>
                        <td>
                          <span className="spec-tag">{row.specialisation}</span>
                        </td>
                        <td>{row.total}</td>
                        <td>
                          <span className="status-pill status-booked">{row.booked}</span>
                        </td>
                        <td>
                          <span className="status-pill status-completed">{row.completed}</span>
                        </td>
                        <td>
                          <span className="status-pill status-cancelled">{row.cancelled}</span>
                        </td>
                        <td>
                          <strong>{row.cancellationRate}%</strong>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {activeTab === 'doctors' && (
        <section className="glass-card section-panel">
          <div className="section-top">
            <div>
              <h2>Doctors Directory</h2>
              <p className="muted-text">All registered specialists and cumulative appointment counts.</p>
            </div>
          </div>

          {loadingDirectory ? (
            <div className="empty-state-box">Loading doctors...</div>
          ) : doctors.length === 0 ? (
            <div className="empty-state-box">No doctors registered.</div>
          ) : (
            <div className="table-scroll">
              <table className="glass-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Specialisation</th>
                    <th>Fee</th>
                    <th>Total</th>
                    <th>Booked</th>
                    <th>Completed</th>
                    <th>Cancelled</th>
                  </tr>
                </thead>
                <tbody>
                  {doctors.map((doc) => (
                    <tr key={doc._id}>
                      <td>
                        <strong>{doc.user?.name}</strong>
                      </td>
                      <td>{doc.user?.email}</td>
                      <td>
                        <span className="spec-tag">{doc.specialisation}</span>
                      </td>
                      <td>{doc.consultationFee ? `₹${doc.consultationFee}` : '—'}</td>
                      <td>{doc.appointmentCounts?.total ?? 0}</td>
                      <td>{doc.appointmentCounts?.booked ?? 0}</td>
                      <td>{doc.appointmentCounts?.completed ?? 0}</td>
                      <td>{doc.appointmentCounts?.cancelled ?? 0}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {activeTab === 'patients' && (
        <section className="glass-card section-panel">
          <div className="section-top">
            <div>
              <h2>Patients Directory</h2>
              <p className="muted-text">Registered patients and total bookings.</p>
            </div>
          </div>

          {loadingDirectory ? (
            <div className="empty-state-box">Loading patients...</div>
          ) : patients.length === 0 ? (
            <div className="empty-state-box">No patients registered.</div>
          ) : (
            <div className="table-scroll">
              <table className="glass-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Total Appointments</th>
                  </tr>
                </thead>
                <tbody>
                  {patients.map((pat) => (
                    <tr key={pat._id}>
                      <td>
                        <strong>{pat.name}</strong>
                      </td>
                      <td>{pat.email}</td>
                      <td>{pat.appointmentCount ?? 0}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {activeTab === 'appointments' && (
        <section className="glass-card section-panel">
          <div className="section-top">
            <div>
              <h2>Clinic Appointments</h2>
              <p className="muted-text">Filter recent clinic bookings by status.</p>
            </div>

            <div className="filter-bar" role="group" aria-label="Filter appointments by status">
              {[
                { label: 'All', value: '' },
                { label: 'Booked', value: 'booked' },
                { label: 'Completed', value: 'completed' },
                { label: 'Cancelled', value: 'cancelled' },
              ].map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  className={`filter-pill ${statusFilter === opt.value ? 'is-active' : ''}`}
                  onClick={() => setStatusFilter(opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {loadingDirectory ? (
            <div className="empty-state-box">Loading appointments...</div>
          ) : appointments.length === 0 ? (
            <div className="empty-state-box">No appointments match the selected filter.</div>
          ) : (
            <div className="table-scroll">
              <table className="glass-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Slot</th>
                    <th>Patient</th>
                    <th>Doctor</th>
                    <th>Specialisation</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {appointments.map((appt) => (
                    <tr key={appt._id}>
                      <td>{formatDisplayDate(appt.date)}</td>
                      <td>{appt.timeSlot}</td>
                      <td>{appt.patient?.name || 'Patient'}</td>
                      <td>{appt.doctor?.user?.name || 'Doctor'}</td>
                      <td>
                        <span className="spec-tag">{appt.doctor?.specialisation || 'Clinic'}</span>
                      </td>
                      <td>
                        <span className={`status-pill status-${appt.status}`}>{appt.status}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
