import type { IncidentStatus, ScoreLabel, VoltageStatus } from '../types';

export const APP_TIMEZONE = 'Africa/Accra';

const dateTimeFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: APP_TIMEZONE,
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const dateFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: APP_TIMEZONE,
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

const shortDateFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: APP_TIMEZONE,
  day: 'numeric',
  month: 'short',
});

const timeFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: APP_TIMEZONE,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const longDateFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: APP_TIMEZONE,
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

function validDate(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Full date & time in Ghana time (UTC+0), e.g. "22 Dec 2026, 14:05". */
export function formatDateTime(iso: string | null | undefined): string {
  const date = validDate(iso);
  return date ? dateTimeFormatter.format(date) : '—';
}

export function formatDate(iso: string | null | undefined): string {
  const date = validDate(iso);
  return date ? dateFormatter.format(date) : '—';
}

export function formatLongDate(iso: string | null | undefined): string {
  const date = validDate(iso);
  return date ? longDateFormatter.format(date) : '—';
}

/** Short date for chart axes, e.g. "22 Dec". */
export function formatShortDate(iso: string | null | undefined): string {
  const date = validDate(iso);
  return date ? shortDateFormatter.format(date) : '—';
}

export function formatTime(iso: string | null | undefined): string {
  const date = validDate(iso);
  return date ? timeFormatter.format(date) : '—';
}

/** Today in Ghana time formatted for a datetime-local input. Ghana is UTC+0 all year. */
export function nowInputValue(): string {
  return new Date().toISOString().slice(0, 16);
}

export function minutesAgoInputValue(minutes: number): string {
  return new Date(Date.now() - minutes * 60_000).toISOString().slice(0, 16);
}

/** Converts a datetime-local value (interpreted as Ghana time) to a UTC ISO string. */
export function inputToIso(value: string): string | null {
  if (!value) return null;
  const normalized = value.length === 16 ? `${value}:00.000Z` : `${value}Z`;
  const ms = Date.parse(normalized);
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
}

export function formatRelative(iso: string | null | undefined): string {
  const date = validDate(iso);
  if (!date) return '—';
  const diffMs = Date.now() - date.getTime();
  if (diffMs < 45_000) return 'just now';
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return formatShortDate(iso);
}

export function formatDuration(minutes: number | null | undefined): string {
  if (minutes == null || Number.isNaN(minutes)) return '—';
  if (minutes < 1) return '<1 min';
  if (minutes < 60) return `${Math.round(minutes)} min`;
  if (minutes < 1440) {
    const hours = Math.floor(minutes / 60);
    const mins = Math.round(minutes % 60);
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  }
  const days = Math.floor(minutes / 1440);
  const hours = Math.round((minutes % 1440) / 60);
  return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
}

export function formatNumber(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return '—';
  return new Intl.NumberFormat('en-GB').format(value);
}

export function formatPercent(fraction: number | null | undefined, digits = 0): string {
  if (fraction == null || Number.isNaN(fraction)) return '—';
  return `${(fraction * 100).toFixed(digits)}%`;
}

export function formatVoltage(voltage: number | null | undefined): string {
  if (voltage == null || Number.isNaN(voltage)) return '—';
  return `${Number(voltage).toFixed(1)} V`;
}

export function formatDeviation(pct: number | null | undefined): string {
  if (pct == null || Number.isNaN(pct)) return '—';
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(1)}%`;
}

export function scoreTone(label: ScoreLabel | string): 'good' | 'fair' | 'risk' | 'critical' {
  switch (label) {
    case 'Good':
      return 'good';
    case 'Fair':
      return 'fair';
    case 'At risk':
      return 'risk';
    case 'Critical':
      return 'critical';
    default:
      return 'fair';
  }
}

export function scoreToneFromScore(score: number): 'good' | 'fair' | 'risk' | 'critical' {
  if (score >= 85) return 'good';
  if (score >= 70) return 'fair';
  if (score >= 50) return 'risk';
  return 'critical';
}

export function statusSlug(status: IncidentStatus): 'reported' | 'investigating' | 'resolved' {
  if (status === 'Under investigation') return 'investigating';
  if (status === 'Resolved') return 'resolved';
  return 'reported';
}

export function statusShortLabel(status: IncidentStatus): string {
  if (status === 'Under investigation') return 'Investigating';
  return status;
}

export function voltageStatusLabel(status: VoltageStatus): string {
  if (status === 'low') return 'Low voltage';
  if (status === 'high') return 'High voltage';
  return 'Normal';
}

export function voltageStatusShort(status: VoltageStatus): string {
  if (status === 'low') return 'Low';
  if (status === 'high') return 'High';
  return 'Normal';
}

export function sourceShortLabel(source: 'manual' | 'sensor'): string {
  return source === 'sensor' ? 'Verified sensor' : 'Community report';
}

export function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (character) => {
    switch (character) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      case "'":
        return '&#39;';
      default:
        return character;
    }
  });
}

export function toDateInputValue(iso: string | null | undefined): string {
  const date = validDate(iso);
  return date ? date.toISOString().slice(0, 10) : '';
}
