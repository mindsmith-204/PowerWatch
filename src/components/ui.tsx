import type { ReactNode } from 'react';
import { AlertCircle, Inbox, Radio, RefreshCw, Users } from 'lucide-react';
import type { IncidentStatus, ScoreLabel, VoltageStatus } from '../types';
import {
  scoreTone,
  scoreToneFromScore,
  statusShortLabel,
  statusSlug,
  voltageStatusLabel,
  voltageStatusShort,
} from '../lib/format';

export function StatusBadge({
  status,
  short = false,
}: {
  status: IncidentStatus;
  short?: boolean;
}) {
  return (
    <span className={`badge status-badge status-${statusSlug(status)}`}>
      <span className="badge-dot" aria-hidden="true" />
      {short ? statusShortLabel(status) : status}
    </span>
  );
}

export function VoltageBadge({
  status,
  short = false,
  className = '',
}: {
  status: VoltageStatus;
  short?: boolean;
  className?: string;
}) {
  return (
    <span className={`badge voltage-badge voltage-${status} ${className}`}>
      <span className="badge-dot" aria-hidden="true" />
      {short ? voltageStatusShort(status) : voltageStatusLabel(status)}
    </span>
  );
}

export function ScorePill({
  score,
  label,
  size = 'md',
}: {
  score?: number;
  label: ScoreLabel | string;
  size?: 'sm' | 'md';
}) {
  const tone = score != null ? scoreToneFromScore(score) : scoreTone(label);
  return (
    <span className={`score-pill tone-${tone} score-pill-${size}`}>
      {score != null && <span className="score-pill-number">{score}</span>}
      <span>{label}</span>
    </span>
  );
}

export function SourceBadge({ source }: { source: 'manual' | 'sensor' }) {
  const Icon = source === 'sensor' ? Radio : Users;
  return (
    <span className={`source-badge source-${source}`}>
      <Icon size={13} aria-hidden="true" />
      {source === 'sensor' ? 'Verified sensor' : 'Community report'}
    </span>
  );
}

export function LoadingBlock({ height = 16, width = '100%', radius = 8 }: { height?: number | string; width?: number | string; radius?: number }) {
  return (
    <span
      className="skeleton"
      style={{ height, width, borderRadius: radius, display: 'block' }}
      aria-hidden="true"
    />
  );
}

export function ErrorState({
  message,
  onRetry,
  title = 'We could not load this view',
}: {
  message: string;
  onRetry?: () => void;
  title?: string;
}) {
  return (
    <div className="error-state" role="alert">
      <div className="error-state-icon">
        <AlertCircle size={22} />
      </div>
      <div>
        <h3>{title}</h3>
        <p>{message}</p>
        {onRetry && (
          <button type="button" className="btn btn-outline btn-sm" onClick={onRetry}>
            <RefreshCw size={15} />
            Try again
          </button>
        )}
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  message,
  icon,
  action,
}: {
  title: string;
  message: string;
  icon?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <div className="empty-state-icon">{icon ?? <Inbox size={22} />}</div>
      <h3>{title}</h3>
      <p>{message}</p>
      {action}
    </div>
  );
}
