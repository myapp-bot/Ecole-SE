import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
} from 'firebase/auth';
import { auth } from './firebase';
import { todayIso } from './constants';
import type { HabitItem } from './goalExtras';
import type { SpiritualGoal } from './types';

export const GOOGLE_CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events';

const calendarProvider = new GoogleAuthProvider();
calendarProvider.addScope(GOOGLE_CALENDAR_SCOPE);
calendarProvider.setCustomParameters({ prompt: 'consent' });

// Cached strictly in module memory — never persisted in localStorage/sessionStorage
let cachedCalendarToken: string | null = null;

onAuthStateChanged(auth, (user) => {
  if (!user) {
    cachedCalendarToken = null;
  }
});

export function hasGoogleCalendarSession(): boolean {
  return Boolean(cachedCalendarToken);
}

export async function connectGoogleCalendar(): Promise<string> {
  const result = await signInWithPopup(auth, calendarProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('Impossible d’obtenir l’autorisation Google Calendar.');
  }
  cachedCalendarToken = credential.accessToken;
  return cachedCalendarToken;
}

async function ensureCalendarToken(interactive = true): Promise<string> {
  if (cachedCalendarToken) return cachedCalendarToken;
  if (!interactive) {
    throw new Error('Connexion Google Calendar requise.');
  }
  return connectGoogleCalendar();
}

const WEEKDAY_CODES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'] as const;

const HEX_TO_GCAL_COLOR_ID: Record<string, string> = {
  '#2563EB': '9',  // Bleu / Blueberry
  '#1E3A5F': '9',
  '#0D9488': '7',  // Turquoise / Peacock
  '#16A34A': '10', // Sauge / Basil
  '#D97706': '5',  // Ambre / Banana
  '#9A4D0D': '6',  // Mandarine / Tangerine
  '#DC2626': '11', // Rouge / Tomato
  '#7C3AED': '3',  // Violet / Grape
  '#DB2777': '4',  // Rose / Flamingo
  '#475569': '8',  // Ardoise / Graphite
};

function resolveGcalColorId(color?: string): string | undefined {
  if (!color) return undefined;
  return HEX_TO_GCAL_COLOR_ID[color.toUpperCase()] || HEX_TO_GCAL_COLOR_ID[color];
}

function addMinutesToTime(timeStr: string, durationMin: number): {
  endDateOffsetDays: number;
  endTime: string;
} {
  const [hhRaw, mmRaw] = timeStr.split(':').map((n) => Number(n));
  const hh = Number.isFinite(hhRaw) ? hhRaw : 8;
  const mm = Number.isFinite(mmRaw) ? mmRaw : 0;
  const total = hh * 60 + mm + Math.max(5, Math.min(480, durationMin || 30));
  const days = Math.floor(total / 1440);
  const rem = total % 1440;
  const eh = String(Math.floor(rem / 60)).padStart(2, '0');
  const em = String(rem % 60).padStart(2, '0');
  return { endDateOffsetDays: days, endTime: `${eh}:${em}` };
}

function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function getBrowserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function buildHabitRRule(habit: HabitItem): string[] | undefined {
  const mode = habit.scheduleMode === 'once' || habit.frequency === 'once' ? 'once' : 'recurring';
  if (mode === 'once') return undefined;

  switch (habit.frequency) {
    case 'daily':
      return ['RRULE:FREQ=DAILY'];
    case 'weekdays':
      return ['RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR'];
    case 'weekly': {
      const start = habit.startDate || todayIso();
      const [y, m, d] = start.split('-').map(Number);
      const dayIdx = new Date(y, (m || 1) - 1, d || 1).getDay();
      return [`RRULE:FREQ=WEEKLY;BYDAY=${WEEKDAY_CODES[dayIdx]}`];
    }
    case 'specific_days': {
      const days = (habit.specificDays || []).filter((n) => n >= 0 && n <= 6);
      if (days.length === 0) return ['RRULE:FREQ=WEEKLY'];
      const codes = days.map((d) => WEEKDAY_CODES[d]);
      return [`RRULE:FREQ=WEEKLY;BYDAY=${codes.join(',')}`];
    }
    case 'monthly': {
      const day = Math.max(1, Math.min(31, habit.monthDay || 1));
      return [`RRULE:FREQ=MONTHLY;BYMONTHDAY=${day}`];
    }
    case 'periodic': {
      const interval = Math.max(2, Math.min(90, habit.intervalDays || 3));
      return [`RRULE:FREQ=DAILY;INTERVAL=${interval}`];
    }
    case 'annual':
      return ['RRULE:FREQ=YEARLY'];
    default:
      return ['RRULE:FREQ=DAILY'];
  }
}

function buildHabitCalendarEventBody(habit: HabitItem) {
  const timeZone = getBrowserTimeZone();
  const baseDate =
    habit.scheduleMode === 'once' || habit.frequency === 'once'
      ? habit.onceDate || habit.startDate || todayIso()
      : habit.startDate || todayIso();
  const timeStr = habit.scheduledTime || habit.reminderTime || '';
  const duration = Math.max(5, Math.min(480, habit.durationMinutes || 30));
  const colorId = resolveGcalColorId(habit.color);
  const recurrence = buildHabitRRule(habit);

  const descLines = [
    habit.notes?.trim() || '',
    habit.tags && habit.tags.length > 0 ? `Étiquettes : ${habit.tags.join(', ')}` : '',
    `Priorité : ${habit.priority === 'high' ? 'Élevée' : habit.priority === 'low' ? 'Basse' : 'Normale'}`,
    'École du Saint-Esprit — Habitude',
  ].filter(Boolean);

  const basePayload: Record<string, unknown> = {
    summary: habit.title,
    description: descLines.join('\n'),
    ...(colorId ? { colorId } : {}),
    ...(recurrence ? { recurrence } : {}),
    reminders: {
      useDefault: false,
      overrides: habit.reminderEnabled !== false ? [{ method: 'popup', minutes: 10 }] : [],
    },
  };

  if (timeStr) {
    const { endDateOffsetDays, endTime } = addMinutesToTime(timeStr, duration);
    const endDate = endDateOffsetDays > 0 ? addDaysIso(baseDate, endDateOffsetDays) : baseDate;
    basePayload.start = { dateTime: `${baseDate}T${timeStr}:00`, timeZone };
    basePayload.end = { dateTime: `${endDate}T${endTime}:00`, timeZone };
  } else {
    basePayload.start = { date: baseDate };
    basePayload.end = { date: addDaysIso(baseDate, 1) };
  }

  return basePayload;
}

function buildGoalCalendarEventBody(goal: SpiritualGoal) {
  const timeZone = getBrowserTimeZone();
  const startIso = goal.startDate || goal.deadline || todayIso();
  const endIso = goal.deadline && goal.deadline >= startIso ? goal.deadline : startIso;
  const colorId = '6';

  const descLines = [
    goal.description?.trim() || '',
    `Progression : ${goal.currentValue} / ${goal.targetValue} ${goal.unit || ''}`.trim(),
    'École du Saint-Esprit — Objectif spirituel',
  ].filter(Boolean);

  if (goal.reminderTime) {
    const { endDateOffsetDays, endTime } = addMinutesToTime(goal.reminderTime, 30);
    const endDate = endDateOffsetDays > 0 ? addDaysIso(endIso, endDateOffsetDays) : endIso;
    return {
      summary: `Objectif : ${goal.title}`,
      description: descLines.join('\n'),
      colorId,
      start: { dateTime: `${startIso}T${goal.reminderTime}:00`, timeZone },
      end: { dateTime: `${endDate}T${endTime}:00`, timeZone },
      reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 15 }] },
    };
  }

  return {
    summary: `Objectif : ${goal.title}`,
    description: descLines.join('\n'),
    colorId,
    start: { date: startIso },
    end: { date: addDaysIso(endIso, 1) },
    reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 60 }] },
  };
}

async function callCalendarApi(
  path: string,
  method: 'POST' | 'PATCH' | 'DELETE',
  body?: Record<string, unknown>
): Promise<Record<string, unknown> | null> {
  let token = await ensureCalendarToken(true);

  const runFetch = async (bearer: string) =>
    fetch(`https://www.googleapis.com/calendar/v3${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${bearer}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });

  let res = await runFetch(token);
  if (res.status === 401) {
    cachedCalendarToken = null;
    token = await connectGoogleCalendar();
    res = await runFetch(token);
  }
  if (method === 'DELETE' && (res.status === 204 || res.status === 404 || res.status === 410)) {
    return null;
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Erreur Google Calendar (${res.status}) : ${errText.slice(0, 140) || res.statusText}`);
  }
  if (res.status === 204) return null;
  return (await res.json()) as Record<string, unknown>;
}

export async function upsertHabitCalendarEvent(habit: HabitItem): Promise<string> {
  const payload = buildHabitCalendarEventBody(habit);
  if (habit.googleCalendarEventId) {
    try {
      const updated = await callCalendarApi(
        `/calendars/primary/events/${encodeURIComponent(habit.googleCalendarEventId)}`,
        'PATCH',
        payload
      );
      return String(updated?.id || habit.googleCalendarEventId);
    } catch {
      // If event was deleted remotely, fall back to creating a fresh event
    }
  }
  const created = await callCalendarApi('/calendars/primary/events', 'POST', payload);
  return String(created?.id || '');
}

export async function upsertGoalCalendarEvent(goal: SpiritualGoal): Promise<string> {
  const payload = buildGoalCalendarEventBody(goal);
  if (goal.googleCalendarEventId) {
    try {
      const updated = await callCalendarApi(
        `/calendars/primary/events/${encodeURIComponent(goal.googleCalendarEventId)}`,
        'PATCH',
        payload
      );
      return String(updated?.id || goal.googleCalendarEventId);
    } catch {
      // Fallback to creating a fresh event
    }
  }
  const created = await callCalendarApi('/calendars/primary/events', 'POST', payload);
  return String(created?.id || '');
}

export async function deleteGoogleCalendarEvent(eventId: string): Promise<void> {
  if (!eventId.trim()) return;
  await callCalendarApi(`/calendars/primary/events/${encodeURIComponent(eventId)}`, 'DELETE');
}

function escapeIcsText(val: string): string {
  return val
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function formatIcsDateTime(isoDate: string, timeStr?: string): string {
  const compact = isoDate.replace(/-/g, '');
  if (!timeStr) return compact;
  const [hh, mm] = timeStr.split(':');
  return `${compact}T${String(hh || '08').padStart(2, '0')}${String(mm || '00').padStart(2, '0')}00`;
}

function triggerIcsDownload(filename: string, icsContent: string): void {
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadHabitIcs(habit: HabitItem): void {
  const baseDate =
    habit.scheduleMode === 'once' || habit.frequency === 'once'
      ? habit.onceDate || habit.startDate || todayIso()
      : habit.startDate || todayIso();
  const timeStr = habit.scheduledTime || habit.reminderTime || '';
  const duration = Math.max(5, Math.min(480, habit.durationMinutes || 30));
  const rrules = buildHabitRRule(habit);

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Ecole du Saint-Esprit//Habitudes//FR',
    'BEGIN:VEVENT',
    `UID:${habit.id}@ecoledusaintesprit`,
    `SUMMARY:${escapeIcsText(habit.title)}`,
  ];

  if (timeStr) {
    const { endDateOffsetDays, endTime } = addMinutesToTime(timeStr, duration);
    const endDate = endDateOffsetDays > 0 ? addDaysIso(baseDate, endDateOffsetDays) : baseDate;
    lines.push(`DTSTART:${formatIcsDateTime(baseDate, timeStr)}`);
    lines.push(`DTEND:${formatIcsDateTime(endDate, endTime)}`);
  } else {
    lines.push(`DTSTART;VALUE=DATE:${formatIcsDateTime(baseDate)}`);
    lines.push(`DTEND;VALUE=DATE:${formatIcsDateTime(addDaysIso(baseDate, 1))}`);
  }
  if (rrules?.[0]) lines.push(rrules[0]);
  if (habit.notes?.trim()) lines.push(`DESCRIPTION:${escapeIcsText(habit.notes.trim())}`);
  lines.push('END:VEVENT', 'END:VCALENDAR');

  const safeSlug = habit.title.replace(/[^a-z0-9-_]+/gi, '-').toLowerCase() || 'habitude';
  triggerIcsDownload(`${safeSlug}.ics`, lines.join('\r\n'));
}

export function downloadGoalIcs(goal: SpiritualGoal): void {
  const startIso = goal.startDate || goal.deadline || todayIso();
  const endIso = goal.deadline && goal.deadline >= startIso ? goal.deadline : startIso;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Ecole du Saint-Esprit//Objectifs//FR',
    'BEGIN:VEVENT',
    `UID:${goal.id}@ecoledusaintesprit`,
    `SUMMARY:${escapeIcsText(`Objectif : ${goal.title}`)}`,
  ];

  if (goal.reminderTime) {
    const { endDateOffsetDays, endTime } = addMinutesToTime(goal.reminderTime, 30);
    const endDate = endDateOffsetDays > 0 ? addDaysIso(endIso, endDateOffsetDays) : endIso;
    lines.push(`DTSTART:${formatIcsDateTime(startIso, goal.reminderTime)}`);
    lines.push(`DTEND:${formatIcsDateTime(endDate, endTime)}`);
  } else {
    lines.push(`DTSTART;VALUE=DATE:${formatIcsDateTime(startIso)}`);
    lines.push(`DTEND;VALUE=DATE:${formatIcsDateTime(addDaysIso(endIso, 1))}`);
  }
  if (goal.description?.trim()) {
    lines.push(`DESCRIPTION:${escapeIcsText(goal.description.trim())}`);
  }
  lines.push('END:VEVENT', 'END:VCALENDAR');

  const safeSlug = goal.title.replace(/[^a-z0-9-_]+/gi, '-').toLowerCase() || 'objectif';
  triggerIcsDownload(`${safeSlug}.ics`, lines.join('\r\n'));
}
