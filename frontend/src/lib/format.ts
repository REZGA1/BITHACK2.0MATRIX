import { LOCALES, type Lang } from '@/i18n/translations';

function currentLang(): Lang {
  if (typeof document === 'undefined') {
    return 'fr';
  }
  const lang = document.documentElement.lang;
  return lang === 'en' || lang === 'ar' ? lang : 'fr';
}

function currentLocale(): string {
  return LOCALES[currentLang()];
}

const dateFormatterCache = new Map<string, Intl.DateTimeFormat>();

function cachedDateTimeFormat(
  key: string,
  options: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormat {
  const cacheKey = `${currentLocale()}:${key}`;
  let formatter = dateFormatterCache.get(cacheKey);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(currentLocale(), options);
    dateFormatterCache.set(cacheKey, formatter);
  }
  return formatter;
}

export function formatDate(value: string | Date): string {
  return cachedDateTimeFormat('long', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(new Date(value));
}

export function formatShortDate(value: string | Date): string {
  return cachedDateTimeFormat('short', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  }).format(new Date(value));
}

export function formatTime(value: string | Date): string {
  return cachedDateTimeFormat('time', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

export function formatDateTime(value: string | Date): string {
  return cachedDateTimeFormat('datetime', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

const FILE_UNITS: Record<Lang, { byte: string; kilo: string; mega: string }> = {
  fr: { byte: 'o', kilo: 'Ko', mega: 'Mo' },
  en: { byte: 'B', kilo: 'KB', mega: 'MB' },
  ar: { byte: 'ب', kilo: 'ك.ب', mega: 'م.ب' },
};

export function formatFileSize(bytes: number): string {
  const units = FILE_UNITS[currentLang()];
  if (bytes < 1024) {
    return `${bytes} ${units.byte}`;
  }
  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} ${units.kilo}`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} ${units.mega}`;
}

export function startOfWeek(value: Date = new Date()): Date {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  // M1: the teaching week starts on Sunday.
  date.setDate(date.getDate() - date.getDay());
  return date;
}

export function addDays(value: Date, days: number): Date {
  const date = new Date(value);
  date.setDate(date.getDate() + days);
  return date;
}

export function weekDays(weekStart: Date): Date[] {
  // Sunday to Thursday: Friday and Saturday are not teaching days.
  return Array.from({ length: 5 }, (_, index) => addDays(weekStart, index));
}

export function nextTeachingDay(value: Date, direction: 1 | -1): Date {
  const date = addDays(value, direction);
  while (date.getDay() === 5 || date.getDay() === 6) {
    date.setDate(date.getDate() + direction);
  }
  return date;
}

export function isTeachingDate(value: string | Date): boolean {
  const date = typeof value === 'string' ? new Date(`${value}T12:00:00`) : value;
  const day = date.getDay();
  return day !== 5 && day !== 6;
}

export function dateInputValue(value: Date): string {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function toIsoFromLocal(date: string, time: string): string {
  return new Date(`${date}T${time}:00`).toISOString();
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat(currentLocale()).format(value);
}
