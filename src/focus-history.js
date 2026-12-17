function dayOf(timestamp, cutoff) {
  const date = new Date(timestamp);
  if (date.getHours() * 60 + date.getMinutes() < cutoff) date.setDate(date.getDate() - 1);
  return date;
}

function dayKey(date) {
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

function addFocus(total, record) {
  total.count += 1;
  total.minutes += record.minutes;
}

function summarizeFocus(records, workspace, now = Date.now()) {
  const [hours, minutes] = workspace.dayStart.split(':').map(Number);
  const cutoff = hours * 60 + minutes;
  const latest = dayOf(now, cutoff);
  const days = new Map();
  const dateLabel = new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric' });
  for (let offset = 6; offset >= 0; offset -= 1) {
    const date = new Date(latest.getFullYear(), latest.getMonth(), latest.getDate() - offset);
    days.set(dayKey(date), { label: dateLabel.format(date), count: 0, minutes: 0 });
  }
  const todayKey = dayKey(latest);
  const week = { count: 0, minutes: 0 };
  const names = new Map(workspace.activities.map(({ id, name }) => [id, name]));
  const activities = new Map();
  for (const record of records) {
    const key = dayKey(dayOf(record.endedAt, cutoff));
    if (!days.has(key)) continue;
    addFocus(days.get(key), record);
    addFocus(week, record);
    if (!activities.has(record.activityId)) {
      activities.set(record.activityId, {
        name: names.get(record.activityId) ?? record.activityName,
        today: { count: 0, minutes: 0 }, week: { count: 0, minutes: 0 },
      });
    }
    const activity = activities.get(record.activityId);
    addFocus(activity.week, record);
    if (key === todayKey) addFocus(activity.today, record);
  }
  return { today: days.get(todayKey), week, days: [...days.values()], activities: [...activities.values()] };
}

module.exports = { summarizeFocus };
