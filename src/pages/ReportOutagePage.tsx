import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Clock3,
  FileText,
  Loader2,
  MapPin,
  Send,
  ShieldCheck,
  Siren,
  UserRound,
  Zap,
} from 'lucide-react';
import type { Community, Outage } from '../types';
import { api, ApiError } from '../lib/api';
import {
  formatDateTime,
  formatDuration,
  formatRelative,
  inputToIso,
  minutesAgoInputValue,
  nowInputValue,
} from '../lib/format';
import { useToast } from '../components/Toast';
import { ErrorState, LoadingBlock, StatusBadge } from '../components/ui';

const MAX_DESCRIPTION = 600;

export default function ReportOutagePage() {
  const toast = useToast();
  const navigate = useNavigate();

  const [communities, setCommunities] = useState<Community[]>([]);
  const [communitiesError, setCommunitiesError] = useState<string | null>(null);
  const [communitiesLoading, setCommunitiesLoading] = useState(true);

  const [recent, setRecent] = useState<Outage[]>([]);

  const [communityId, setCommunityId] = useState('');
  const [startedAt, setStartedAt] = useState(minutesAgoInputValue(30));
  const [isRestored, setIsRestored] = useState(false);
  const [description, setDescription] = useState('');
  const [reporterName, setReporterName] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState<Outage | null>(null);
  const [maxTime] = useState(nowInputValue());

  const loadCommunities = useCallback(() => {
    setCommunitiesLoading(true);
    setCommunitiesError(null);
    api
      .getCommunities()
      .then((response) => setCommunities(response.items))
      .catch((err) => {
        setCommunitiesError(err instanceof ApiError ? err.message : 'Could not load communities.');
      })
      .finally(() => setCommunitiesLoading(false));
  }, []);

  const loadRecent = useCallback(() => {
    api
      .getOutages({ limit: 5 })
      .then((response) => setRecent(response.items))
      .catch(() => {
        /* The side list is supplementary; keep the form usable if it fails. */
      });
  }, []);

  useEffect(() => {
    loadCommunities();
    loadRecent();
  }, [loadCommunities, loadRecent]);

  const resetForm = () => {
    setSubmitted(null);
    setCommunityId('');
    setStartedAt(minutesAgoInputValue(30));
    setIsRestored(false);
    setDescription('');
    setReporterName('');
    setFieldErrors({});
    setFormError(null);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const errors: Record<string, string> = {};
    const isoStarted = inputToIso(startedAt);

    if (!communityId) errors.communityId = 'Select your community or location.';
    if (!startedAt) {
      errors.startedAt = 'Enter the date and time the interruption started.';
    } else if (!isoStarted) {
      errors.startedAt = 'Enter a valid date and time.';
    } else if (Date.parse(isoStarted) > Date.now() + 15 * 60 * 1000) {
      errors.startedAt = 'The interruption start time cannot be in the future.';
    }
    const trimmedDescription = description.trim();
    if (trimmedDescription.length < 10) {
      errors.description = 'Add a brief description (at least 10 characters).';
    } else if (trimmedDescription.length > MAX_DESCRIPTION) {
      errors.description = `Description must be ${MAX_DESCRIPTION} characters or fewer.`;
    }
    if (reporterName.trim().length > 80) {
      errors.reporterName = 'Name must be 80 characters or fewer.';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setFormError('Please fix the highlighted fields before submitting.');
      return;
    }

    setSubmitting(true);
    setFieldErrors({});
    setFormError(null);
    try {
      const response = await api.createOutage({
        communityId: Number(communityId),
        startedAt: isoStarted as string,
        isRestored,
        description: trimmedDescription,
        reporterName: reporterName.trim() || undefined,
      });
      setSubmitted(response.item);
      toast.success(
        isRestored
          ? 'Outage report submitted and recorded as resolved.'
          : 'Outage report submitted. It is now in the incident tracker.',
      );
      loadRecent();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.fields) setFieldErrors(err.fields);
        setFormError(err.message);
        toast.error(err.message);
      } else {
        setFormError('Could not submit the report. Please try again.');
        toast.error('Could not submit the report. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const selectedCommunity = communities.find((item) => item.id === Number(communityId));

  return (
    <>
      <div className="page-header">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-dot" />
            Community reporting
          </div>
          <h1 className="page-title">Report an electricity outage</h1>
          <p className="page-subtitle">
            Tell us where the lights went out and when. Every report becomes a tracked incident and
            appears on the community reliability map.
          </p>
        </div>
        <div className="header-trust">
          <span className="trust-chip">
            <Clock3 size={14} /> Takes under a minute
          </span>
          <span className="trust-chip">
            <ShieldCheck size={14} /> No account needed
          </span>
        </div>
      </div>

      {communitiesError ? (
        <ErrorState
          title="Could not load the community list"
          message={communitiesError}
          onRetry={loadCommunities}
        />
      ) : (
        <div className="report-grid">
          <section className="card report-form-card">
            {submitted ? (
              <div className="success-panel" role="status">
                <div className="success-mark">
                  <CheckCircle2 size={34} />
                </div>
                <span className="eyebrow success-eyebrow">Report received</span>
                <h2>Thank you for reporting</h2>
                <p className="success-lead">
                  Your community report for <strong>{submitted.communityName}</strong> has been
                  recorded as incident{' '}
                  <strong>#PW-{String(submitted.id).padStart(4, '0')}</strong>.
                </p>

                <div className="success-summary">
                  <div className="success-summary-row">
                    <span>Status</span>
                    <StatusBadge status={submitted.status} />
                  </div>
                  <div className="success-summary-row">
                    <span>Community</span>
                    <strong>{submitted.communityName}</strong>
                  </div>
                  <div className="success-summary-row">
                    <span>Interruption started</span>
                    <strong>{formatDateTime(submitted.startedAt)}</strong>
                  </div>
                  <div className="success-summary-row">
                    <span>Reported at</span>
                    <strong>{formatDateTime(submitted.reportedAt)}</strong>
                  </div>
                  <div className="success-summary-row">
                    <span>{submitted.isRestored ? 'Outage duration' : 'Outage so far'}</span>
                    <strong>
                      {submitted.isRestored
                        ? formatDuration(submitted.durationMinutes)
                        : `${formatDuration(submitted.elapsedMinutes)} and counting`}
                    </strong>
                  </div>
                </div>

                <p className="success-note">
                  {submitted.isRestored
                    ? 'Because you indicated electricity has been restored, the incident was automatically marked Resolved and the outage duration was recorded.'
                    : 'The incident is now marked Reported. Its status can be updated to Under investigation and later Resolved in the incident tracker, recording the resolution time automatically.'}
                </p>

                <div className="success-actions">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => navigate(`/incidents?incident=${submitted.id}`)}
                  >
                    Track this incident <ArrowRight size={16} />
                  </button>
                  <button type="button" className="btn btn-outline" onClick={resetForm}>
                    Report another outage
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate>
                <div className="form-card-head">
                  <div>
                    <h2>Outage details</h2>
                    <p>All fields marked required must be completed.</p>
                  </div>
                  <span className="source-badge source-manual">
                    <UserRound size={13} /> Community report
                  </span>
                </div>

                {formError && (
                  <div className="alert alert-danger" role="alert">
                    {formError}
                  </div>
                )}

                <div className="form-grid">
                  <div className="field field-full">
                    <label className="label" htmlFor="outage-community">
                      Community or location <span className="required">*</span>
                    </label>
                    {communitiesLoading ? (
                      <LoadingBlock height={46} radius={12} />
                    ) : (
                      <div className="input-with-icon">
                        <MapPin size={17} aria-hidden="true" />
                        <select
                          id="outage-community"
                          className={`select ${fieldErrors.communityId ? 'input-error' : ''}`}
                          value={communityId}
                          onChange={(event) => {
                            setCommunityId(event.target.value);
                            if (fieldErrors.communityId) {
                              setFieldErrors(({ communityId: _removed, ...rest }) => rest);
                            }
                          }}
                          aria-invalid={Boolean(fieldErrors.communityId)}
                        >
                          <option value="">Select your community</option>
                          {communities.map((community) => (
                            <option key={community.id} value={community.id}>
                              {community.name} — {community.district}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    {fieldErrors.communityId ? (
                      <span className="error-text">{fieldErrors.communityId}</span>
                    ) : (
                      <span className="hint">
                        Pilot area: Kumasi Metropolitan · {communities.length || 10} communities
                      </span>
                    )}
                  </div>

                  <div className="field field-full">
                    <label className="label" htmlFor="outage-started">
                      When did the interruption start? <span className="required">*</span>
                    </label>
                    <div className="input-with-icon">
                      <Clock3 size={17} aria-hidden="true" />
                      <input
                        id="outage-started"
                        type="datetime-local"
                        className={`input ${fieldErrors.startedAt ? 'input-error' : ''}`}
                        value={startedAt}
                        max={maxTime}
                        onChange={(event) => {
                          setStartedAt(event.target.value);
                          if (fieldErrors.startedAt) {
                            setFieldErrors(({ startedAt: _removed, ...rest }) => rest);
                          }
                        }}
                        aria-invalid={Boolean(fieldErrors.startedAt)}
                      />
                    </div>
                    {fieldErrors.startedAt ? (
                      <span className="error-text">{fieldErrors.startedAt}</span>
                    ) : (
                      <span className="hint">
                        Use the time the power went off, not the time you are reporting. Ghana time
                        (GMT).
                      </span>
                    )}
                  </div>

                  <div className="field field-full">
                    <span className="label" id="restored-label">
                      Has electricity been restored? <span className="required">*</span>
                    </span>
                    <div className="choice-grid" role="radiogroup" aria-labelledby="restored-label">
                      <button
                        type="button"
                        role="radio"
                        aria-checked={!isRestored}
                        className={`choice-card ${!isRestored ? 'choice-selected' : ''}`}
                        onClick={() => setIsRestored(false)}
                      >
                        <span className="choice-icon choice-icon-out">
                          <Zap size={18} />
                        </span>
                        <span className="choice-copy">
                          <strong>No, still out</strong>
                          <small>Logged as Reported and stays open for tracking</small>
                        </span>
                      </button>
                      <button
                        type="button"
                        role="radio"
                        aria-checked={isRestored}
                        className={`choice-card ${isRestored ? 'choice-selected' : ''}`}
                        onClick={() => setIsRestored(true)}
                      >
                        <span className="choice-icon choice-icon-ok">
                          <CheckCircle2 size={18} />
                        </span>
                        <span className="choice-copy">
                          <strong>Yes, restored</strong>
                          <small>Logged as Resolved using the current time</small>
                        </span>
                      </button>
                    </div>
                    {fieldErrors.isRestored && (
                      <span className="error-text">{fieldErrors.isRestored}</span>
                    )}
                  </div>

                  <div className="field field-full">
                    <div className="label-row">
                      <label className="label" htmlFor="outage-description">
                        Brief description of the incident <span className="required">*</span>
                      </label>
                      <span className="char-count">
                        {description.length}/{MAX_DESCRIPTION}
                      </span>
                    </div>
                    <div className="textarea-with-icon">
                      <FileText size={17} aria-hidden="true" />
                      <textarea
                        id="outage-description"
                        className={`textarea ${fieldErrors.description ? 'input-error' : ''}`}
                        rows={4}
                        maxLength={MAX_DESCRIPTION}
                        value={description}
                        onChange={(event) => {
                          setDescription(event.target.value);
                          if (fieldErrors.description) {
                            setFieldErrors(({ description: _removed, ...rest }) => rest);
                          }
                        }}
                        placeholder="e.g., Transformer tripped after a loud bang; the whole area is dark and street lights are off."
                        aria-invalid={Boolean(fieldErrors.description)}
                      />
                    </div>
                    {fieldErrors.description ? (
                      <span className="error-text">{fieldErrors.description}</span>
                    ) : (
                      <span className="hint">
                        What happened, and what is affected? Avoid including personal or sensitive
                        details.
                      </span>
                    )}
                  </div>

                  <div className="field field-full">
                    <label className="label" htmlFor="outage-reporter">
                      Your name <em>optional</em>
                    </label>
                    <div className="input-with-icon">
                      <UserRound size={17} aria-hidden="true" />
                      <input
                        id="outage-reporter"
                        type="text"
                        className={`input ${fieldErrors.reporterName ? 'input-error' : ''}`}
                        value={reporterName}
                        maxLength={80}
                        onChange={(event) => setReporterName(event.target.value)}
                        placeholder="e.g., Ama B."
                        autoComplete="name"
                      />
                    </div>
                    {fieldErrors.reporterName ? (
                      <span className="error-text">{fieldErrors.reporterName}</span>
                    ) : (
                      <span className="hint">Shown with the report. Leave blank to remain anonymous.</span>
                    )}
                  </div>
                </div>

                <div className="safety-strip">
                  <ShieldCheck size={18} aria-hidden="true" />
                  <p>
                    <strong>Stay safe.</strong> Report from a safe distance and never touch exposed
                    wiring, fallen cables, or damaged electrical equipment.
                  </p>
                </div>

                <div className="form-actions">
                  <button type="submit" className="btn btn-accent btn-lg" disabled={submitting}>
                    {submitting ? (
                      <Loader2 size={18} className="spin" />
                    ) : (
                      <Send size={17} />
                    )}
                    {submitting ? 'Submitting report…' : 'Submit outage report'}
                  </button>
                  <p className="form-actions-note">
                    Community reports are clearly labelled as unverified on the map and are separate
                    from verified sensor measurements.
                  </p>
                </div>
              </form>
            )}
          </section>

          <aside className="report-side">
            <section className="card side-card">
              <div className="card-header">
                <h2 className="card-title">What happens next</h2>
              </div>
              <div className="card-body">
                <ol className="steps-list">
                  <li>
                    <span className="step-number">1</span>
                    <div>
                      <strong>Your report is recorded</strong>
                      <p>
                        It appears on the reliability map as a community report for{' '}
                        {selectedCommunity?.name ?? 'your community'}.
                      </p>
                    </div>
                  </li>
                  <li>
                    <span className="step-number">2</span>
                    <div>
                      <strong>Incident tracking begins</strong>
                      <p>
                        The incident starts as <em>Reported</em> and can move to{' '}
                        <em>Under investigation</em> and <em>Resolved</em>.
                      </p>
                    </div>
                  </li>
                  <li>
                    <span className="step-number">3</span>
                    <div>
                      <strong>Duration is calculated</strong>
                      <p>
                        Reporting and resolution times are stored so outage duration and recurring
                        problems can be analysed.
                      </p>
                    </div>
                  </li>
                </ol>
              </div>
            </section>

            <section className="card side-card">
              <div className="card-header card-header-row">
                <h2 className="card-title">Recent community reports</h2>
                <button
                  type="button"
                  className="text-button"
                  onClick={() => navigate('/incidents')}
                >
                  View all
                </button>
              </div>
              <div className="card-body side-card-body">
                {recent.length === 0 ? (
                  <p className="muted-small">No community reports yet. Yours can be the first.</p>
                ) : (
                  <ul className="mini-report-list">
                    {recent.map((item) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          className="mini-report"
                          onClick={() => navigate(`/incidents?incident=${item.id}`)}
                        >
                          <span className="mini-report-top">
                            <strong>{item.communityName}</strong>
                            <StatusBadge status={item.status} short />
                          </span>
                          <span className="mini-report-desc">{item.description}</span>
                          <span className="mini-report-time">
                            <Clock3 size={12} /> {formatRelative(item.reportedAt)}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>

            <section className="safety-card">
              <div className="safety-card-icon">
                <Siren size={20} />
              </div>
              <div>
                <h3>Reporting an emergency?</h3>
                <p>
                  PowerWatch is a community reliability tool and is not an emergency service. If
                  someone is in danger, keep away and contact the local electricity utility or
                  emergency services.
                </p>
              </div>
            </section>
          </aside>
        </div>
      )}
    </>
  );
}
