import { useEffect, useState } from 'react';
import { api } from '../api/client';
import { formatDisplayDate, toISODate } from '../utils/dates';

export default function SlotPickerModal({ isOpen, mode = 'book', doctor, appointment, onClose, onConfirm }) {
  const [date, setDate] = useState(toISODate());
  const [slotData, setSlotData] = useState({ day: '', slots: [] });
  const [selectedTime, setSelectedTime] = useState('');
  const [reason, setReason] = useState('');
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const doctorId = doctor?._id;

  useEffect(() => {
    if (!isOpen) return;
    setDate(appointment?.date && appointment.date >= toISODate() ? appointment.date : toISODate());
    setReason('');
    setSelectedTime('');
    setError('');
  }, [isOpen, doctorId, appointment]);

  useEffect(() => {
    if (!isOpen || !doctorId || !date) return undefined;

    const controller = new AbortController();
    setLoadingSlots(true);
    setSelectedTime('');

    api
      .get(`/doctors/${doctorId}/slots?date=${date}`, { signal: controller.signal })
      .then((data) => setSlotData({ day: data.day, slots: data.slots || [] }))
      .catch((err) => {
        if (err.name === 'AbortError') return;
        setSlotData({ day: '', slots: [] });
        setError(err.message || 'Unable to load time slots');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingSlots(false);
      });

    return () => controller.abort();
  }, [isOpen, doctorId, date, reloadKey]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => e.key === 'Escape' && !submitting && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, submitting, onClose]);

  if (!isOpen || !doctor) return null;

  const isCurrentSlot = (time) =>
    mode === 'reschedule' && appointment?.date === date && appointment?.timeSlot === time;

  async function handleConfirm() {
    if (!selectedTime) {
      setError('Please pick a time slot');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await onConfirm({ date, timeSlot: selectedTime, reason: reason.trim() });
      onClose();
    } catch (err) {
      setError(err.message || 'Could not complete the request');
      if (err.status === 409) setReloadKey((k) => k + 1);
    } finally {
      setSubmitting(false);
    }
  }

  const openCount = slotData.slots.filter((s) => !s.isBooked && !s.isPast).length;

  return (
    <div className="glass-modal-backdrop" onClick={() => !submitting && onClose()} role="presentation">
      <div
        className="glass-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="slot-modal-title"
      >
        <div className="modal-header">
          <div>
            <span className="eyebrow">
              {mode === 'reschedule' ? 'Reschedule Appointment' : 'Book Appointment'}
            </span>
            <h2 id="slot-modal-title">{doctor.user?.name || 'Doctor'}</h2>
            <p className="muted-text">
              {doctor.specialisation}
              {doctor.consultationFee ? ` · ₹${doctor.consultationFee}` : ''}
            </p>
            {mode === 'reschedule' && appointment && (
              <small className="field-hint">
                Currently {formatDisplayDate(appointment.date)} at {appointment.timeSlot}
              </small>
            )}
          </div>
          <button type="button" className="btn-icon-close" onClick={onClose} aria-label="Close">
            &times;
          </button>
        </div>

        <div className="form-field">
          <label htmlFor="slot-date-input">Select Date</label>
          <input
            id="slot-date-input"
            type="date"
            className="glass-input"
            value={date}
            min={toISODate()}
            onChange={(e) => setDate(e.target.value)}
          />
          {slotData.day && (
            <small className="field-hint">
              {slotData.day} · {openCount} open slot{openCount === 1 ? '' : 's'}
            </small>
          )}
        </div>

        <div className="slots-section">
          <div className="slots-header">
            <span>Available Time Slots</span>
            <span className="slot-legend">
              <span className="legend-dot available" /> Open
              <span className="legend-dot booked" /> Unavailable
            </span>
          </div>

          {loadingSlots ? (
            <div className="empty-state-box">Loading time slots...</div>
          ) : slotData.slots.length === 0 ? (
            <div className="empty-state-box">
              The doctor is not available on {slotData.day || 'this day'}. Choose another date.
            </div>
          ) : (
            <div className="slots-grid">
              {slotData.slots.map((slot) => {
                const unavailable = slot.isBooked || slot.isPast;
                const current = isCurrentSlot(slot.time);
                return (
                  <button
                    key={slot.time}
                    type="button"
                    disabled={unavailable || submitting}
                    className={`slot-chip ${unavailable ? 'is-booked' : ''} ${
                      selectedTime === slot.time ? 'is-selected' : ''
                    }`}
                    onClick={() => {
                      setSelectedTime(slot.time);
                      setError('');
                    }}
                  >
                    <span>{slot.time}</span>
                    {current ? (
                      <small>Current</small>
                    ) : slot.isBooked ? (
                      <small>Booked</small>
                    ) : slot.isPast ? (
                      <small>Passed</small>
                    ) : null}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {mode === 'book' && (
          <div className="form-field">
            <label htmlFor="slot-reason">Reason for visit (optional)</label>
            <input
              id="slot-reason"
              type="text"
              className="glass-input"
              maxLength={300}
              placeholder="e.g. Follow-up, skin rash, knee pain"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
        )}

        {error && (
          <div className="alert-banner alert-error" role="alert">
            {error}
          </div>
        )}

        <div className="modal-actions">
          <button type="button" className="btn-glass-secondary" onClick={onClose} disabled={submitting}>
            Close
          </button>
          <button
            type="button"
            className="btn-primary"
            disabled={!selectedTime || submitting}
            onClick={handleConfirm}
          >
            {submitting
              ? 'Confirming...'
              : mode === 'reschedule'
                ? 'Confirm Reschedule'
                : 'Confirm Booking'}
          </button>
        </div>
      </div>
    </div>
  );
}
