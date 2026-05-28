function hoursUntil(timestamp) {
  return (timestamp - Date.now()) / (1000 * 60 * 60);
}

function minutesUntil(timestamp) {
  return (timestamp - Date.now()) / (1000 * 60);
}

function isWithinWindow(timestamp, minHours, maxHours) {
  const hours = hoursUntil(timestamp);
  return hours >= minHours && hours <= maxHours;
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function formatDuration(ms) {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  if (hours > 0) return `${hours}h ${minutes % 60}m`;
  if (minutes > 0) return `${minutes}m ${seconds % 60}s`;
  return `${seconds}s`;
}

function todayStart() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function isSameDay(ts1, ts2) {
  const d1 = new Date(ts1);
  const d2 = new Date(ts2);
  return (
    d1.getFullYear() === d2.getFullYear() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getDate() === d2.getDate()
  );
}

module.exports = {
  hoursUntil,
  minutesUntil,
  isWithinWindow,
  sleep,
  formatDuration,
  todayStart,
  isSameDay,
};
