import { useEffect, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Clock3,
  FileText,
  Loader2,
  MapPin,
  RotateCcw,
  Search,
  Timer,
  UserRound,
  X,
} from 'lucide-react';
import type { IncidentStatus, Outage } from '../types';
import { api, ApiError } from '../lib/api';
import { formatDateTime, formatDuration, formatRelative } from '../lib/format';
import { useToast } from './Toast';
import { StatusBadge } from './ui';

interface IncidentDrawerProps {
  incident: Outage | null;
  onClose: () => void;
  onUpdated: (incident: Outage) => void;
}

export default function IncidentDrawer({ incident, onClose, onUpdated }: IncidentDrawerProps) {
  const toast = useToast();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<IncidentStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  const incidentId = incident?.id ?? null;

  useEffect(() => {
    setNote('');
    setError(null);
    setBusy(null);
  }, [incidentId]);

  useEffect(() => {
    if (incidentId == null) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [incidentId, onClose]);

  if (!incident) return null;

  const handleUpdate = async (status: IncidentStatus) => {
    setBusy(status);
    setError(null);
    try {
      const response = await api.updateOutageStatus(
        incident.id,
        status,
        note.trim() || undefined,
      );
      setNote('');
      onUpdated(response.item);
      if (status === 'Under investigation') {
        toast.success(`Incident #PW-${String(incident.id).padStart(4, '0')} is now under investigation.`);
      } else if (status === 'Resolved') {
        toast.success(
          `Incident marked resolved after ${formatDuration(response.item.durationMinutes)}.`,
        );
      } else {
        toast.info(`Incident #PW-${String(incident.id).padStart(4, '0')} reopened.`);
      }
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Could not update the incident.';
      setError(message);
      toast.error(message);
    } finally {
      setBusy(null);
    }
  };

  const showInvestigation =
    incident.status === 'Under investigation' || Boolean(incident.investigationNote);
  const resolved = incident.status === 'Resolved';
  const durationLabel = resolved
    ? formatDuration(incident.durationMinutes)
    : `${formatDuration(incident.elapsedMinutes)} ongoing`;

  return (
    <div className="drawer-layer" role="presentation">
      <button
        type="button"
        className="drawer-backdrop"
        aria-label="Close incident details"
        onClick={onClose}
      />
      <aside
        className="incident-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="incident-drawer-title"
      >
        <div className="drawer-header">
          <div className="drawer-header-top">
            <span className="drawer-ref">Incident #PW-{String(incident.id).padStart(4, '0')}</span>
            <button type="button" className="icon-button" onClick={onClose} aria-label="Close incident details">
              <X size={18} />
            </button>
          </div>
          <h2 id="incident-drawer-title">{incident.communityName}</h2>
          <div className="drawer-header-meta">
            <span className="drawer-location">
              <MapPin size={14} />
              {incident.district ?? 'Kumasi Metropolitan'}, Ashanti Region
            </span>
            <StatusBadge status={incident.status} />
          </div>
        </div>

        <div className="drawer-body">
          <section className="drawer-section">
            <h3 className="drawer-section-title">
              <FileText size={15} />
              Incident description
            </h3>
            <p className="drawer-description">{incident.description}</p>
          </section>

          <section className="drawer-meta-grid" aria-label="Incident facts">
            <div className="drawer-meta-item">
              <span className="drawer-meta-label">
                <CalendarClock size={13} /> Started
              </span>
              <strong>{formatDateTime(incident.startedAt)}</strong>
              <small>{formatRelative(incident.startedAt)}</small>
            </div>
            <div className="drawer-meta-item">
              <span className="drawer-meta-label">
                <Clock3 size={13} /> Reported
              </span>
              <strong>{formatDateTime(incident.reportedAt)}</strong>
              <small>{formatRelative(incident.reportedAt)}</small>
            </div>
            <div className="drawer-meta-item">
              <span className="drawer-meta-label">
                <Timer size={13} /> {resolved ? 'Outage duration' : 'Outage so far'}
              </span>
              <strong>{durationLabel}</strong>
              <small>{resolved ? 'Resolved → duration recorded' : 'Still unresolved'}</small>
            </div>
            <div className="drawer-meta-item">
              <span className="drawer-meta-label">
                <UserRound size={13} /> Reported by
              </span>
              <strong>{incident.reporterName ?? 'Anonymous reporter'}</strong>
              <small>Community report · unverified</small>
            </div>
          </section>

          <section className="drawer-section">
            <h3 className="drawer-section-title">
              <Clock3 size={15} />
              Incident timeline
            </h3>
            <ol className="incident-timeline">
              <li className="timeline-item timeline-done">
                <span className="timeline-dot" aria-hidden="true" />
                <div className="timeline-content">
                  <div className="timeline-head">
                    <strong>Report submitted</strong>
                    <span>{formatRelative(incident.reportedAt)}</span>
                  </div>
                  <p>
                    {formatDateTime(incident.reportedAt)} · Community report logged
                    {incident.reporterName ? ` by ${incident.reporterName}` : ' anonymously'}.
                  </p>
                </div>
              </li>

              {showInvestigation && (
                <li
                  className={`timeline-item ${
                    incident.status === 'Under investigation' ? 'timeline-current' : 'timeline-done'
                  }`}
                >
                  <span className="timeline-dot" aria-hidden="true" />
                  <div className="timeline-content">
                    <div className="timeline-head">
                      <strong>Under investigation</strong>
                      <span>
                        {incident.status === 'Under investigation' ? 'Current stage' : 'Completed'}
                      </span>
                    </div>
                    <p>
                      {incident.investigationNote || 'Investigation opened by the incident team.'}
                    </p>
                  </div>
                </li>
              )}

              {resolved ? (
                <li className="timeline-item timeline-done timeline-resolved">
                  <span className="timeline-dot" aria-hidden="true" />
                  <div className="timeline-content">
                    <div className="timeline-head">
                      <strong>Resolved</strong>
                      <span>{formatRelative(incident.resolvedAt)}</span>
                    </div>
                    <p>
                      {formatDateTime(incident.resolvedAt)} ·{' '}
                      {incident.resolutionNote || 'Marked as resolved.'}
                    </p>
                    <span className="timeline-duration-pill">
                      <Timer size={13} /> Outage lasted {formatDuration(incident.durationMinutes)}
                    </span>
                  </div>
                </li>
              ) : (
                <li className="timeline-item timeline-pending">
                  <span className="timeline-dot" aria-hidden="true" />
                  <div className="timeline-content">
                    <div className="timeline-head">
                      <strong>Resolution</strong>
                      <span>Pending</span>
                    </div>
                    <p>Resolution time will be recorded automatically when this incident is closed.</p>
                  </div>
                </li>
              )}
            </ol>
          </section>

          {error && (
            <div className="alert alert-danger" role="alert">
              {error}
            </div>
          )}

          {incident.status === 'Reported' && (
            <section className="drawer-action-card">
              <div className="drawer-action-head">
                <h3>Move this incident forward</h3>
                <p>Add an optional note, then choose the next status. Timestamps are captured automatically.</p>
              </div>
              <label className="field">
                <span className="label">
                  Update note <em>optional</em>
                </span>
                <textarea
                  className="textarea"
                  rows={3}
                  maxLength={300}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="e.g., Field team dispatched to inspect the transformer."
                />
              </label>
              <div className="drawer-action-buttons">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy !== null}
                  onClick={() => handleUpdate('Under investigation')}
                >
                  {busy === 'Under investigation' ? (
                    <Loader2 size={16} className="spin" />
                  ) : (
                    <Search size={16} />
                  )}
                  Start investigation
                </button>
                <button
                  type="button"
                  className="btn btn-success"
                  disabled={busy !== null}
                  onClick={() => handleUpdate('Resolved')}
                >
                  {busy === 'Resolved' ? (
                    <Loader2 size={16} className="spin" />
                  ) : (
                    <CheckCircle2 size={16} />
                  )}
                  Mark resolved
                </button>
              </div>
            </section>
          )}

          {incident.status === 'Under investigation' && (
            <section className="drawer-action-card">
              <div className="drawer-action-head">
                <h3>Close this incident</h3>
                <p>When electricity is back and the issue is addressed, mark it resolved to record the outage duration.</p>
              </div>
              <label className="field">
                <span className="label">
                  Resolution note <em>optional</em>
                </span>
                <textarea
                  className="textarea"
                  rows={3}
                  maxLength={300}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="e.g., Fuse replaced by the technical team; supply restored and stable."
                />
              </label>
              <div className="drawer-action-buttons">
                <button
                  type="button"
                  className="btn btn-success"
                  disabled={busy !== null}
                  onClick={() => handleUpdate('Resolved')}
                >
                  {busy === 'Resolved' ? (
                    <Loader2 size={16} className="spin" />
                  ) : (
                    <CheckCircle2 size={16} />
                  )}
                  Mark resolved
                </button>
              </div>
            </section>
          )}

          {incident.status === 'Resolved' && (
            <section className="drawer-action-card drawer-resolved-card">
              <div className="resolved-banner">
                <CheckCircle2 size={22} />
                <div>
                  <strong>Incident resolved in {formatDuration(incident.durationMinutes)}</strong>
                  <p>{incident.resolutionNote || 'Marked as resolved in the incident tracker.'}</p>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={busy !== null}
                onClick={() => handleUpdate('Reported')}
              >
                {busy === 'Reported' ? (
                  <Loader2 size={15} className="spin" />
                ) : (
                  <RotateCcw size={15} />
                )}
                Reopen incident
              </button>
              <p className="drawer-reopen-hint">
                Reopening clears the resolution timestamp so duration can be recalculated once closed again.
              </p>
            </section>
          )}
        </div>
      </aside>
    </div>
  );
}
