const campusDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Almaty' });
export const today = () => campusDate.format(new Date());

function calendarDate(date) {
  return new Date(`${date}T12:00:00`);
}

export function shiftDate(date, days) {
  const value = calendarDate(date);
  value.setDate(value.getDate() + days);
  return value.toLocaleDateString('sv-SE');
}

export function weekOf(date) {
  const weekDay = calendarDate(date).getDay();
  return shiftDate(date, -((weekDay + 6) % 7));
}

export function formatDate(date, options) {
  return calendarDate(date).toLocaleDateString('ru-RU', options);
}

export function ended(lesson) {
  return new Date(`${lesson.date}T${lesson.end}:00+05:00`).getTime() <= Date.now();
}
