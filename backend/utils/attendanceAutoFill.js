import Attendance from '../models/Attendance.js';

const IST_OFFSET_MINUTES = 330;

export const getPreviousISTDateString = (dateString) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateString || '');
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const previousDate = new Date(Date.UTC(year, month, day));
  previousDate.setUTCDate(previousDate.getUTCDate() - 1);

  return [
    previousDate.getUTCFullYear(),
    String(previousDate.getUTCMonth() + 1).padStart(2, '0'),
    String(previousDate.getUTCDate()).padStart(2, '0')
  ].join('-');
};

export const getNextISTNoon = (now = new Date()) => {
  const dateParts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(now);

  const year = Number(dateParts.find((part) => part.type === 'year')?.value);
  const month = Number(dateParts.find((part) => part.type === 'month')?.value);
  const day = Number(dateParts.find((part) => part.type === 'day')?.value);

  const noonISTMinutes = 12 * 60;
  const noonUTCMinutes = noonISTMinutes - IST_OFFSET_MINUTES;
  const noonToday = new Date(
    Date.UTC(
      year,
      month - 1,
      day,
      Math.floor(noonUTCMinutes / 60),
      noonUTCMinutes % 60,
      0
    )
  );

  if (now.getTime() >= noonToday.getTime()) {
    noonToday.setUTCDate(noonToday.getUTCDate() + 1);
  }

  return noonToday;
};

export const autoFillTodayAttendanceFromYesterday = async (now = new Date()) => {
  const dateParts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(now);
  const today = [
    dateParts.find((part) => part.type === 'year')?.value,
    dateParts.find((part) => part.type === 'month')?.value,
    dateParts.find((part) => part.type === 'day')?.value
  ].join('-');

  const existingToday = await Attendance.findOne({ date: today }).select('_id').lean();
  if (existingToday) {
    return { status: 'already-marked', date: today };
  }

  const yesterday = getPreviousISTDateString(today);
  const yesterdayAttendance = await Attendance.findOne({ date: yesterday }).lean();
  if (!yesterdayAttendance) {
    return { status: 'no-previous-attendance', date: today, previousDate: yesterday };
  }

  const result = await Attendance.updateOne(
    { date: today },
    {
      $setOnInsert: {
        date: today,
        students: yesterdayAttendance.students || [],
        markedBy: 'system-auto-12pm',
        firstSavedAt: now
      }
    },
    { upsert: true }
  );

  const copied = result.upsertedCount === 1 || result.upsertedId != null;
  return copied
    ? { status: 'copied', date: today, previousDate: yesterday }
    : { status: 'already-marked', date: today };
};

export const startAttendanceAutoFillScheduler = () => {
  let timer;

  const scheduleNextRun = () => {
    const delay = Math.max(0, getNextISTNoon(new Date()).getTime() - Date.now());
    timer = setTimeout(async () => {
      try {
        const result = await autoFillTodayAttendanceFromYesterday(new Date());
        console.log(`12 PM attendance auto-fill: ${result.status} for ${result.date}`);
      } catch (error) {
        console.error('12 PM attendance auto-fill failed:', error.message);
      }
      scheduleNextRun();
    }, delay);
  };

  scheduleNextRun();
  return () => clearTimeout(timer);
};
