import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock3,
  Gauge,
  Loader2,
  MapPin,
  Plus,
  Radio,
  RefreshCw,
  Send,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  X,
  Zap,
} from 'lucide-react';
import type { Community, VoltageReading, VoltageResponse } from '../types';
import { api, ApiError } from '../lib/api';
import {
  formatDateTime,
  formatDeviation,
  formatNumber,
  formatPercent,
  formatRelative,
  formatVoltage,
  inputToIso,
  nowInputValue,
  voltageStatusLabel,
} from '../lib/format';
import { useToast } from '../components/Toast';
import {
  EmptyState,
  ErrorState,
  LoadingBlock,
  SourceBadge,
  VoltageBadge,
} from '../components/ui';

const PERIODS = [7, 30, 90];
const MAX_NOTES = 240;
const PAGE_SIZE = 25;

interface SubmittedReading {
  item: VoltageReading;
  message: string;
}

function RangeBar({ low, nominal, high }: { low: number; nominal: number; high: number }) {
  const domainMin = Math.min(150, low - 20);
  const domainMax = Math.max(290, high + 20);
  const span = Math.max(1, domainMax - domainMin);
  const left = ((low - domainMin) / span) * 100;
  const width = ((high - low) / span) * 100;
  const nominalLeft = ((nominal - domainMin) / span) * 100;
  return (
    <div className="range-bar" aria-hidden="true">
      <div className="range-track">
        <span className="range-safe" style={{ left: `${left}%`, width: `${width}%` }} />
        <span className="range-nominal" style={{ left: `${nominalLeft}%` }} />
      </div>
      <div className="range-labels">
        <span>{Math.round(domainMin)} V</span>
        <span className="range-label-nominal">Nominal {nominal} V</span>
        <span>{Math.round(domainMax)} V</span>
      </div>
    </div>
  );
}

function VoltageSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading voltage data">
      <div className="voltage-stats">
        {[0, 1, 2, 3].map((item) => (
          <div className="card voltage-stat-card" key={item}>
            <LoadingBlock width={42} height={42} radius={12} />
            <div className="voltage-stat-copy">
              <LoadingBlock width="60%" height={11} />
              <LoadingBlock width="45%" height={26} radius={8} />
              <LoadingBlock width="72%" height={11} />
            </div>
          </div>
        ))}
      </div>
      <div className="voltage-grid">
        <div className="voltage-left">
          <div className="card">
            <div className="card-body">
              <LoadingBlock width={190} height={18} />
              <div className="skeleton-gap" />
              <LoadingBlock height={44} radius={12} />
              <div className="skeleton-gap" />
              <LoadingBlock height={44} radius={12} />
              <div className="skeleton-gap" />
              <LoadingBlock height={44} radius={12} />
              <div className="skeleton-gap" />
              <LoadingBlock height={90} radius={12} />
            </div>
          </div>
        </div>
        <div className="voltage-right">
          <div className="card">
            <div className="card-body">
              <LoadingBlock width={170} height={18} />
              <div className="skeleton-gap" />
              {[0, 1, 2, 3, 4, 5, 6].map((row) => (
                <div className="skeleton-row" key={row}>
                  <LoadingBlock width="22%" height={14} />
                  <LoadingBlock width="26%" height={14} />
                  <LoadingBlock width={70} height={14} />
                  <LoadingBlock width="20%" height={22} radius={999} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function VoltagePage() {
  const toast = useToast();
  const navigate = useNavigate();

  const [communities, setCommunities] = useState<Community[]>([]);
  const [communitiesError, setCommunitiesError] = useState<string | null>(null);

  const [days, setDays] = useState(30);
  const [communityFilter, setCommunityFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'manual' | 'sensor'>('all');
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  const [limit, setLimit] = useState(PAGE_SIZE);

  const [data, setData] = useState<VoltageResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);

  // Manual reading form
  const [formCommunityId, setFormCommunityId] = useState('');
  const [voltageInput, setVoltageInput] = useState('');
  const [measuredAt, setMeasuredAt] = useState(nowInputValue());
  const [notes, setNotes] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [lastResult, setLastResult] = useState<SubmittedReading | null>(null);
  const [maxTime, setMaxTime] = useState(nowInputValue());

  // Simulated sensor feed
  const [sensorCommunityId, setSensorCommunityId] = useState('random');
  const [simulating, setSimulating] = useState(false);
  const [lastSimulated, setLastSimulated] = useState<SubmittedReading | null>(null);

  const loadCommunities = useCallback(() => {
    setCommunitiesError(null);
    api
      .getCommunities()
      .then((response) => setCommunities(response.items))
      .catch((err) => {
        setCommunitiesError(err instanceof ApiError ? err.message : 'Could not load communities.');
      });
  }, []);

  useEffect(() => {
    loadCommunities();
  }, [loadCommunities]);

  const fetchVoltage = useCallback(
    async (mode: 'load' | 'refresh' | 'silent' = 'load') => {
      const currentRequest = ++requestId.current;
      if (mode !== 'silent') setLoading(true);
      if (mode === 'refresh') setRefreshing(true);
      setError(null);
      try {
        const response = await api.getVoltage({
          days,
          communityId: communityFilter ? Number(communityFilter) : null,
          source: sourceFilter,
          flagged: flaggedOnly ? true : null,
          limit,
        });
        if (currentRequest !== requestId.current) return;
        setData(response);
      } catch (err) {
        if (currentRequest !== requestId.current) return;
        const message = err instanceof ApiError ? err.message : 'Could not load voltage readings.';
        if (mode === 'silent') toast.error(message);
        else setError(message);
      } finally {
        if (currentRequest === requestId.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [days, communityFilter, sourceFilter, flaggedOnly, limit, toast],
  );

  useEffect(() => {
    void fetchVoltage('load');
  }, [fetchVoltage]);

  const sensorCommunities = communities.filter((community) => community.hasSensor);

  const resetLogFilters = () => {
    setCommunityFilter('');
    setSourceFilter('all');
    setFlaggedOnly(false);
    setLimit(PAGE_SIZE);
  };

  const handleManualSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const errors: Record<string, string> = {};
    const voltageNumber = Number(voltageInput);
    const isoMeasured = inputToIso(measuredAt);

    if (!formCommunityId) errors.communityId = 'Select the community where you measured.';
    if (voltageInput.trim() === '' || !Number.isFinite(voltageNumber)) {
      errors.voltage = 'Enter the voltage reading in volts.';
    } else if (voltageNumber < 50 || voltageNumber > 400) {
      errors.voltage = 'Voltage must be between 50 V and 400 V.';
    }
    if (!measuredAt) {
      errors.measuredAt = 'Enter when the reading was taken.';
    } else if (!isoMeasured) {
      errors.measuredAt = 'Enter a valid date and time.';
    } else if (Date.parse(isoMeasured) > Date.now() + 15 * 60 * 1000) {
      errors.measuredAt = 'Measurement time cannot be in the future.';
    }
    if (notes.trim().length > MAX_NOTES) {
      errors.notes = `Notes must be ${MAX_NOTES} characters or fewer.`;
    }

    setMaxTime(nowInputValue());

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setFormError('Please fix the highlighted fields before submitting.');
      return;
    }

    setSubmitting(true);
    setFieldErrors({});
    setFormError(null);
    try {
      const response = await api.createVoltage({
        communityId: Number(formCommunityId),
        voltage: voltageNumber,
        measuredAt: isoMeasured as string,
        notes: notes.trim() || undefined,
      });
      setLastResult({ item: response.item, message: response.message });
      toast.success(response.message);
      setVoltageInput('');
      setNotes('');
      setMeasuredAt(nowInputValue());
      void fetchVoltage('silent');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.fields) setFieldErrors(err.fields);
        setFormError(err.message);
        toast.error(err.message);
      } else {
        setFormError('Could not submit the reading. Please try again.');
        toast.error('Could not submit the reading. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSimulate = async () => {
    setSimulating(true);
    try {
      const response = await api.simulateVoltage(
        sensorCommunityId === 'random' ? 'random' : Number(sensorCommunityId),
      );
      setLastSimulated({ item: response.item, message: response.message });
      toast.success(response.message);
      void fetchVoltage('silent');
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : 'Could not generate a simulated reading.';
      toast.error(message);
    } finally {
      setSimulating(false);
    }
  };

  const summary = data?.summary;
  const settings = data?.settings;

  const header = (
    <div className="page-header">
      <div>
        <div className="eyebrow">
          <span className="eyebrow-dot" />
          Voltage quality Â· Kumasi pilot
        </div>
        <h1 className="page-title">Voltage monitor</h1>
        <p className="page-subtitle">
          Capture readings from homes and businesses, flag values outside your limits, and clearly
          separate community reports from verified sensor measurements.
        </p>
      </div>
      <div className="page-header-actions">
        <div className="segmented" role="group" aria-label="Voltage analysis period">
          {PERIODS.map((period) => (
            <button
              key={period}
              type="button"
              className={days === period ? 'active' : ''}
              onClick={() => {
                setDays(period);
                setLimit(PAGE_SIZE);
              }}
              aria-pressed={days === period}
            >
              {period}d
            </button>
          ))}
        </div>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => void fetchVoltage('refresh')}
          disabled={loading || refreshing}
        >
          <RefreshCw size={15} className={refreshing ? 'spin' : ''} />
          Refresh
        </button>
      </div>
    </div>
  );

  return (
    <>
      {header}

      <div className="callout callout-amber">
        <ShieldCheck size={19} aria-hidden="true" />
        <p>
          <strong>Measure safely.</strong> Only submit readings from a plug-in energy monitor, smart
          meter display, or an inline meter installed by a qualified electrician. Never touch
          exposed wiring or damaged electrical equipment.
        </p>
      </div>

      {error && !data ? (
        <ErrorState message={error} onRetry={() => void fetchVoltage('load')} />
      ) : loading && !data ? (
        <VoltageSkeleton />
      ) : data && summary && settings ? (
        <>
          <div className="voltage-stats">
            <article className="card voltage-stat-card stat-navy">
              <span className="voltage-stat-icon">
                <Gauge size={20} />
              </span>
              <div className="voltage-stat-copy">
                <span className="voltage-stat-label">Readings analysed</span>
                <strong>{formatNumber(summary.total)}</strong>
                <small>
                  Avg {formatVoltage(summary.avgVoltage)} Â· last {days} days
                </small>
              </div>
            </article>
            <article className="card voltage-stat-card stat-coral">
              <span className="voltage-stat-icon">
                <AlertTriangle size={20} />
              </span>
              <div className="voltage-stat-copy">
                <span className="voltage-stat-label">Flagged for investigation</span>
                <strong>{formatNumber(summary.abnormal)}</strong>
                <small>
                  {formatPercent(summary.abnormalRate, 1)} of readings outside limits
                </small>
              </div>
            </article>
            <article className="card voltage-stat-card stat-indigo">
              <span className="voltage-stat-icon">
                <Zap size={20} />
              </span>
              <div className="voltage-stat-copy">
                <span className="voltage-stat-label">Low voltage</span>
                <strong>{formatNumber(summary.low)}</strong>
                <small>Below the {settings.voltageLow} V lower limit</small>
              </div>
            </article>
            <article className="card voltage-stat-card stat-rose">
              <span className="voltage-stat-icon">
                <Activity size={20} />
              </span>
              <div className="voltage-stat-copy">
                <span className="voltage-stat-label">High voltage</span>
                <strong>{formatNumber(summary.high)}</strong>
                <small>Above the {settings.voltageHigh} V upper limit</small>
              </div>
            </article>
          </div>

          <div className="voltage-grid">
            <div className="voltage-left">
              <section className="card">
                <div className="form-card-head">
                  <div>
                    <h2>Submit a voltage reading</h2>
                    <p>Recorded as a community report until independently verified.</p>
                  </div>
                  <span className="source-badge source-manual">
                    <Users size={13} /> Unverified
                  </span>
                </div>
                <form className="card-body voltage-form" onSubmit={handleManualSubmit} noValidate>
                  {formError && (
                    <div className="alert alert-danger" role="alert">
                      {formError}
                    </div>
                  )}
                  {lastResult && (
                    <div
                      className={`reading-result ${
                        lastResult.item.abnormal ? 'reading-result-flag' : 'reading-result-ok'
                      }`}
                      role="status"
                    >
                      {lastResult.item.abnormal ? (
                        <AlertTriangle size={18} />
                      ) : (
                        <CheckCircle2 size={18} />
                      )}
                      <div className="reading-result-copy">
                        <strong>
                          {formatVoltage(lastResult.item.voltage)} Â·{' '}
                          {voltageStatusLabel(lastResult.item.status)}
                        </strong>
                        <p>
                          {lastResult.item.communityName} Â·{' '}
                          {lastResult.item.abnormal
                            ? 'Flagged for further investigation.'
                            : 'Within configured limits.'}
                        </p>
                      </div>
                      <button
                        type="button"
                        className="icon-button"
                        onClick={() => setLastResult(null)}
                        aria-label="Dismiss result"
                      >
                        <X size={15} />
                      </button>
                    </div>
                  )}

                  <div className="field">
                    <label className="label" htmlFor="voltage-community">
                      Community or location <span className="required">*</span>
                    </label>
                    <div className="input-with-icon">
                      <MapPin size={17} aria-hidden="true" />
                      <select
                        id="voltage-community"
                        className={`select ${fieldErrors.communityId ? 'input-error' : ''}`}
                        value={formCommunityId}
                        onChange={(event) => {
                          setFormCommunityId(event.target.value);
                          if (fieldErrors.communityId) {
                            setFieldErrors(({ communityId: _removed, ...rest }) => rest);
                          }
                        }}
                      >
                        <option value="">Select your community</option>
                        {communities.map((community) => (
                          <option key={community.id} value={community.id}>
                            {community.name} â€” {community.district}
                          </option>
                        ))}
                      </select>
                    </div>
                    {communitiesError && (
                      <span className="error-text">
                        {communitiesError}{' '}
                        <button type="button" className="text-button" onClick={loadCommunities}>
                          Retry
                        </button>
                      </span>
                    )}
                    {fieldErrors.communityId && (
                      <span className="error-text">{fieldErrors.communityId}</span>
                    )}
                  </div>

                  <div className="field">
                    <label className="label" htmlFor="voltage-value">
                      Voltage reading <span className="required">*</span>
                    </label>
                    <div className="input-suffix-wrap">
                      <input
                        id="voltage-value"
                        type="number"
                        inputMode="decimal"
                        step="0.1"
                        min="50"
                        max="400"
                        className={`input input-has-suffix ${
                          fieldErrors.voltage ? 'input-error' : ''
                        }`}
                        value={voltageInput}
                        onChange={(event) => {
                          setVoltageInput(event.target.value);
                          if (fieldErrors.voltage) {
                            setFieldErrors(({ voltage: _removed, ...rest }) => rest);
                          }
                        }}
                        placeholder="e.g., 228.5"
                      />
                      <span className="input-suffix">V</span>
                    </div>
                    {fieldErrors.voltage ? (
                      <span className="error-text">{fieldErrors.voltage}</span>
                    ) : (
                      <span className="hint">
                        Normal band: {settings.voltageLow}â€“{settings.voltageHigh} V
                      </span>
                    )}
                  </div>

                  <div className="field">
                    <label className="label" htmlFor="voltage-measured">
                      Date &amp; time measured <span className="required">*</span>
                    </label>
                    <div className="input-with-icon">
                      <Clock3 size={17} aria-hidden="true" />
                      <input
                        id="voltage-measured"
                        type="datetime-local"
                        className={`input ${fieldErrors.measuredAt ? 'input-error' : ''}`}
                        value={measuredAt}
                        max={maxTime}
                        onChange={(event) => {
                          setMeasuredAt(event.target.value);
                          if (fieldErrors.measuredAt) {
                            setFieldErrors(({ measuredAt: _removed, ...rest }) => rest);
                          }
                        }}
                      />
                    </div>
                    {fieldErrors.measuredAt && (
                      <span className="error-text">{fieldErrors.measuredAt}</span>
                    )}
                  </div>

                  <div className="field">
                    <div className="label-row">
                      <label className="label" htmlFor="voltage-notes">
                        Notes <em>optional</em>
                      </label>
                      <span className="char-count">
                        {notes.length}/{MAX_NOTES}
                      </span>
                    </div>
                    <textarea
                      id="voltage-notes"
                      className={`textarea ${fieldErrors.notes ? 'input-error' : ''}`}
                      rows={2}
                      maxLength={MAX_NOTES}
                      value={notes}
                      onChange={(event) => {
                        setNotes(event.target.value);
                        if (fieldErrors.notes) {
                          setFieldErrors(({ notes: _removed, ...rest }) => rest);
                        }
                      }}
                      placeholder="e.g., Fridge compressor kept restarting when measured at wall socket."
                    />
                    {fieldErrors.notes && <span className="error-text">{fieldErrors.notes}</span>}
                  </div>

                  <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
                    {submitting ? (
                      <Loader2 size={17} className="spin" />
                    ) : (
                      <Send size={16} />
                    )}
                    {submitting ? 'Submitting readingâ€¦' : 'Submit reading'}
                  </button>
                </form>
              </section>

              <section className="card simulate-card">
                <div className="form-card-head">
                  <div>
                    <h2>Simulated sensor feed</h2>
                    <p>
                      Generate a verified measurement from a prototype IoT monitoring station.
                    </p>
                  </div>
                  <span className="source-badge source-sensor">
                    <Radio size={13} /> Verified Â· simulated
                  </span>
                </div>
                <div className="card-body">
                  <div className="simulate-row">
                    <select
                      className="select"
                      value={sensorCommunityId}
                      onChange={(event) => setSensorCommunityId(event.target.value)}
                      aria-label="Sensor station for simulated reading"
                    >
                      <option value="random">Random sensor station</option>
                      {sensorCommunities.map((community) => (
                        <option key={community.id} value={community.id}>
                          {community.name} â€” {community.sensorDeviceId}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="btn btn-simulate"
                      onClick={() => void handleSimulate()}
                      disabled={simulating || sensorCommunities.length === 0}
                    >
                      {simulating ? (
                        <Loader2 size={16} className="spin" />
                      ) : (
                        <Radio size={16} />
                      )}
                      {simulating ? 'Transmittingâ€¦' : 'Simulate reading'}
                    </button>
                  </div>
                  {lastSimulated && (
                    <div
                      className={`simulate-result ${
                        lastSimulated.item.abnormal ? 'simulate-result-flag' : ''
                      }`}
                    >
                      <div className="simulate-result-main">
                        <span className="simulate-result-value">
                          {formatVoltage(lastSimulated.item.voltage)}
                        </span>
                        <VoltageBadge status={lastSimulated.item.status} short />
                      </div>
                      <p>
                        {lastSimulated.item.communityName} Â· {lastSimulated.item.deviceId} Â· just now
                      </p>
                    </div>
                  )}
                  <p className="fine-print">
                    Each simulated reading is labelled as a verified sensor measurement from a
                    simulated IoT feed. It demonstrates how independently measured data is kept
                    distinct from community submissions.
                  </p>
                </div>
              </section>

              <section className="card threshold-card">
                <div className="card-header card-header-row">
                  <div>
                    <h2 className="card-title">Configured voltage limits</h2>
                    <p className="card-subtitle">Readings outside this band are flagged automatically</p>
                  </div>
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => navigate('/settings')}
                  >
                    <SlidersHorizontal size={14} /> Adjust limits
                  </button>
                </div>
                <div className="card-body">
                  <div className="threshold-grid">
                    <div>
                      <span className="mini-label">Lower limit</span>
                      <strong>{settings.voltageLow} V</strong>
                    </div>
                    <div className="threshold-nominal">
                      <span className="mini-label">Nominal</span>
                      <strong>{settings.voltageNominal} V</strong>
                    </div>
                    <div>
                      <span className="mini-label">Upper limit</span>
                      <strong>{settings.voltageHigh} V</strong>
                    </div>
                  </div>
                  <RangeBar
                    low={settings.voltageLow}
                    nominal={settings.voltageNominal}
                    high={settings.voltageHigh}
                  />
                </div>
              </section>
            </div>

            <div className="voltage-right">
              <section className="card log-card">
                <div className="card-header log-header">
                  <div>
                    <h2 className="card-title">Reading log</h2>
                    <p className="card-subtitle">
                      {communityFilter
                        ? `Community: ${
                            communities.find((item) => item.id === Number(communityFilter))?.name ??
                            'selected'
                          }`
                        : 'All pilot communities'}{' '}
                      Â· last {days} days
                    </p>
                  </div>
                  <span className="header-count-chip">
                    {formatNumber(data.total)} {data.total === 1 ? 'reading' : 'readings'}
                  </span>
                </div>
                <div className="log-toolbar">
                  <div className="segmented segmented-light" role="group" aria-label="Filter by reading source">
                    <button
                      type="button"
                      className={sourceFilter === 'all' ? 'active' : ''}
                      onClick={() => {
                        setSourceFilter('all');
                        setLimit(PAGE_SIZE);
                      }}
                    >
                      All sources
                    </button>
                    <button
                      type="button"
                      className={sourceFilter === 'manual' ? 'active' : ''}
                      onClick={() => {
                        setSourceFilter('manual');
                        setLimit(PAGE_SIZE);
                      }}
                    >
                      <Users size={13} /> Community
                    </button>
                    <button
                      type="button"
                      className={sourceFilter === 'sensor' ? 'active' : ''}
                      onClick={() => {
                        setSourceFilter('sensor');
                        setLimit(PAGE_SIZE);
                      }}
                    >
                      <Radio size={13} /> Verified sensors
                    </button>
                  </div>
                  <div className="log-toolbar-right">
                    <select
                      className="select select-sm"
                      value={communityFilter}
                      onChange={(event) => {
                        setCommunityFilter(event.target.value);
                        setLimit(PAGE_SIZE);
                      }}
                      aria-label="Filter readings by community"
                    >
                      <option value="">All communities</option>
                      {communities.map((community) => (
                        <option key={community.id} value={community.id}>
                          {community.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className={`toggle-chip ${flaggedOnly ? 'toggle-chip-active' : ''}`}
                      aria-pressed={flaggedOnly}
                      onClick={() => {
                        setFlaggedOnly((value) => !value);
                        setLimit(PAGE_SIZE);
                      }}
                    >
                      <AlertTriangle size={14} />
                      Flagged only
                    </button>
                  </div>
                </div>

                {data.items.length === 0 ? (
                  <EmptyState
                    title="No readings match these filters"
                    message="Try a different source, community or time period. You can also submit a reading or generate a simulated sensor measurement."
                    icon={<Zap size={22} />}
                    action={
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={resetLogFilters}
                      >
                        Clear log filters
                      </button>
                    }
                  />
                ) : (
                  <>
                    <div
                      className={`table-wrap ${loading ? 'table-refreshing' : ''}`}
                      aria-busy={loading}
                    >
                      <table className="data-table voltage-table">
                        <thead>
                          <tr>
                            <th>Measured</th>
                            <th>Community</th>
                            <th className="align-right">Reading</th>
                            <th>Source</th>
                            <th>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data.items.map((reading) => (
                            <tr
                              key={reading.id}
                              className={reading.abnormal ? 'row-abnormal' : ''}
                            >
                              <td>
                                <div className="date-cell">
                                  <span>{formatDateTime(reading.measuredAt)}</span>
                                  <small>{formatRelative(reading.measuredAt)}</small>
                                </div>
                              </td>
                              <td>
                                <div className="voltage-community-cell">
                                  <strong>{reading.communityName}</strong>
                                  {reading.notes ? (
                                    <small title={reading.notes}>{reading.notes}</small>
                                  ) : (
                                    <small>
                                      {reading.verified
                                        ? `Device ${reading.deviceId ?? 'â€”'}`
                                        : 'No notes added'}
                                    </small>
                                  )}
                                </div>
                              </td>
                              <td className="align-right">
                                <div className="voltage-value-cell">
                                  <strong>{formatVoltage(reading.voltage)}</strong>
                                  <small
                                    className={
                                      reading.deviationPct < 0
                                        ? 'deviation-negative'
                                        : reading.deviationPct > 0
                                          ? 'deviation-positive'
                                          : ''
                                    }
                                  >
                                    {formatDeviation(reading.deviationPct)} vs nominal
                                  </small>
                                </div>
                              </td>
                              <td>
                                <SourceBadge source={reading.source} />
                              </td>
                              <td>
                                <div className="status-cell-stack">
                                  <VoltageBadge status={reading.status} short />
                                  {reading.abnormal && <small>Flagged for review</small>}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div className="table-footer">
                      <span>
                        Showing latest <strong>{formatNumber(data.items.length)}</strong> of{' '}
                        <strong>{formatNumber(data.total)}</strong> matching readings
                      </span>
                      {data.total > data.items.length && limit < 300 ? (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => setLimit((value) => Math.min(300, value + PAGE_SIZE))}
                          disabled={loading}
                        >
                          {loading ? (
                            <Loader2 size={14} className="spin" />
                          ) : (
                            <Plus size={14} />
                          )}
                          Show more
                        </button>
                      ) : (
                        <span className="table-footer-hint">
                          <Settings2 size={14} /> Limits are configurable in Settings
                        </span>
                      )}
                    </div>
                  </>
                )}
              </section>
            </div>
          </div>
        </>
      ) : null}
    </>
  );
}
