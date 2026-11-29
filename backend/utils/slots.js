const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

const DEFAULT_WEEKLY_AVAILABILITY = WEEKDAYS.map((day) => {
  const weekend = day === 'Saturday' || day === 'Sunday';
  return {
    day,
    startTime: '09:00',
    endTime: weekend ? '13:00' : '17:00',
    slotDuration: 30,
    isActive: !weekend,
  };
});

const pad = (value) => String(value).padStart(2, '0');

function parseTimeToMinutes(timeStr) {
  const match = TIME_REGEX.exec(timeStr || '');
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function formatMinutesToTime(totalMinutes) {
  return `${pad(Math.floor(totalMinutes / 60))}:${pad(totalMinutes % 60)}`;
}

function formatDate(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function getTodayDateString() {
  return formatDate(new Date());
}

function getCurrentTimeString() {
  const now = new Date();
  return `${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

function addDays(dateStr, days) {
  const [year, month, day] = dateStr.split('-').map(Number);
  return formatDate(new Date(year, month - 1, day + days));
}

function getWeekdayFromDate(dateStr) {
  if (typeof dateStr !== 'string' || !DATE_REGEX.test(dateStr)) return null;
  const [year, month, day] = dateStr.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return WEEKDAYS[date.getUTCDay()];
}

function generateTimeSlotsForDay(weeklyAvailability, dayName) {
  const config = (weeklyAvailability || []).find((entry) => entry.day === dayName);
  if (!config || config.isActive === false) return [];

  const start = parseTimeToMinutes(config.startTime);
  const end = parseTimeToMinutes(config.endTime);
  const duration = Number(config.slotDuration) || 30;
  if (start === null || end === null || duration <= 0 || start >= end) return [];

  const slots = [];
  for (let current = start; current + duration <= end; current += duration) {
    slots.push(formatMinutesToTime(current));
  }
  return slots;
}

// Returns a human readable reason when a date/slot cannot be booked, otherwise null.
function getSlotError(weeklyAvailability, date, timeSlot) {
  const day = getWeekdayFromDate(date);
  if (!day) return 'Date must be a valid YYYY-MM-DD date';
  if (!TIME_REGEX.test(timeSlot || '')) return 'Time slot must be in HH:MM format';

  const today = getTodayDateString();
  if (date < today) return 'Appointments cannot be booked in the past';
  if (date === today && timeSlot <= getCurrentTimeString()) {
    return 'This time slot has already passed';
  }

  if (!generateTimeSlotsForDay(weeklyAvailability, day).includes(timeSlot)) {
    return `The doctor is not available at ${timeSlot} on ${day}`;
  }
  return null;
}

function normalizeAvailability(list) {
  if (!Array.isArray(list)) return { error: 'weeklyAvailability must be an array' };

  const seen = new Set();
  const items = [];

  for (const raw of list) {
    const day = raw && raw.day;
    if (!WEEKDAYS.includes(day)) return { error: `Invalid weekday: ${day}` };
    if (seen.has(day)) return { error: `${day} is listed more than once` };
    seen.add(day);

    const start = parseTimeToMinutes(raw.startTime);
    const end = parseTimeToMinutes(raw.endTime);
    const slotDuration = Number(raw.slotDuration ?? 30);

    if (start === null || end === null) {
      return { error: `${day}: times must be in HH:MM format` };
    }
    if (end <= start) return { error: `${day}: end time must be after start time` };
    if (!Number.isInteger(slotDuration) || slotDuration < 10 || slotDuration > 120) {
      return { error: `${day}: slot duration must be between 10 and 120 minutes` };
    }
    if (end - start < slotDuration) {
      return { error: `${day}: working hours are shorter than one slot` };
    }

    items.push({
      day,
      startTime: raw.startTime,
      endTime: raw.endTime,
      slotDuration,
      isActive: raw.isActive !== false,
    });
  }

  items.sort((a, b) => WEEKDAYS.indexOf(a.day) - WEEKDAYS.indexOf(b.day));
  return { items };
}

module.exports = {
  WEEKDAYS,
  DATE_REGEX,
  TIME_REGEX,
  DEFAULT_WEEKLY_AVAILABILITY,
  parseTimeToMinutes,
  formatDate,
  addDays,
  getTodayDateString,
  getCurrentTimeString,
  getWeekdayFromDate,
  generateTimeSlotsForDay,
  getSlotError,
  normalizeAvailability,
};
