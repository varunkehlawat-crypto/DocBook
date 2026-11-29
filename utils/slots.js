const WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

const DEFAULT_WEEKLY_AVAILABILITY = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
].map((day) => ({
  day,
  startTime: '09:00',
  endTime: '14:00',
  slotDuration: 30,
}));

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

function parseTimeToMinutes(timeStr) {
  const match = TIME_REGEX.exec(timeStr);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function formatMinutesToTime(totalMinutes) {
  const hours = String(Math.floor(totalMinutes / 60)).padStart(2, '0');
  const mins = String(totalMinutes % 60).padStart(2, '0');
  return `${hours}:${mins}`;
}

function getWeekdayFromDate(dateStr) {
  if (!DATE_REGEX.test(dateStr)) return null;
  const [year, month, day] = dateStr.split('-').map(Number);
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  if (
    utcDate.getUTCFullYear() !== year ||
    utcDate.getUTCMonth() !== month - 1 ||
    utcDate.getUTCDate() !== day
  ) {
    return null;
  }
  return WEEKDAYS[utcDate.getUTCDay()];
}

function getTodayDateString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function generateTimeSlotsForDay(weeklyAvailability, dayName) {
  const dayConfig = (weeklyAvailability || []).find((entry) => entry.day === dayName);
  if (!dayConfig) return [];

  const startMin = parseTimeToMinutes(dayConfig.startTime);
  const endMin = parseTimeToMinutes(dayConfig.endTime);
  const duration = Number(dayConfig.slotDuration) || 30;

  if (startMin === null || endMin === null || duration <= 0 || startMin >= endMin) {
    return [];
  }

  const slots = [];
  for (let current = startMin; current + duration <= endMin; current += duration) {
    slots.push(formatMinutesToTime(current));
  }
  return slots;
}

module.exports = {
  WEEKDAYS,
  DEFAULT_WEEKLY_AVAILABILITY,
  DATE_REGEX,
  TIME_REGEX,
  parseTimeToMinutes,
  getWeekdayFromDate,
  getTodayDateString,
  generateTimeSlotsForDay,
};
