import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  Info,
  Loader2,
  MapPin,
  Radio,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import type { Community, Settings } from '../types';
import { api, ApiError, EXPORT_URL } from '../lib/api';
import { formatNumber } from '../lib/format';
import { useToast } from '../components/Toast';
import { ErrorState, LoadingBlock } from '../components/ui';

interface FormState {
  voltageNominal: string;
  voltageLow: string;
  voltageHigh: string;
  recurringThreshold: string;
  recurringWindowDays: string;
}

const FORM_KEYS: (keyof FormState)[] = [
  'voltageNominal',
  'voltageLow',
  'voltageHigh',
  'recurringThreshold',
  'recurringWindowDays',
];

function toForm(settings: Settings): FormState {
  return {
    voltageNominal: String(settings.voltageNominal),
    voltageLow: String(settings.voltageLow),
    voltageHigh: String(settings.voltageHigh),
    recurringThreshold: String(settings.recurringThreshold),
    recurringWindowDays: String(settings.recurringWindowDays),
  };
}

function toDraft(form: FormState): Settings {
  return {
    voltageNominal: Number(form.voltageNominal),
    voltageLow: Number(form.voltageLow),
    voltageHigh: Number(form.voltageHigh),
    recurringThreshold: Number(form.recurringThreshold),
    recurringWindowDays: Number(form.recurringWindowDays),
  };
}

function validateSettings(values: Settings, form: FormState): Record<string, string> {
  const errors: Record<string, string> = {};
  if (form.voltageNominal.trim() === '' || !Number.isFinite(values.voltageNominal)) {
    errors.voltageNominal = 'Enter a nominal voltage.';
  } else if (values.voltageNominal < 100 || values.voltageNominal > 300) {
    errors.voltageNominal = 'Nominal voltage must be between 100 V and 300 V.';
  }
  if (form.voltageLow.trim() === '' || !Number.isFinite(values.voltageLow)) {
    errors.voltageLow = 'Enter a lower limit.';
  } else if (values.voltageLow < 50 || values.voltageLow > 399) {
    errors.voltageLow = 'Lower limit must be between 50 V and 399 V.';
  }
  if (form.voltageHigh.trim() === '' || !Number.isFinite(values.voltageHigh)) {
    errors.voltageHigh = 'Enter an upper limit.';
  } else if (values.voltageHigh < 51 || values.voltageHigh > 400) {
    errors.voltageHigh = 'Upper limit must be between 51 V and 400 V.';
  }
  if (!errors.voltageLow && !errors.voltageNominal && !(values.voltageLow < values.voltageNominal)) {
    errors.voltageLow = 'Lower limit must be below the nominal voltage.';
  }
  if (!errors.voltageHigh && !errors.voltageNominal && !(values.voltageHigh > values.voltageNominal)) {
    errors.voltageHigh = 'Upper limit must be above the nominal voltage.';
  }
  if (!errors.voltageLow && !errors.voltageHigh && !(values.voltageLow < values.voltageHigh)) {
    errors.voltageLow = 'Lower limit must be below the upper limit.';
  }
  if (
    form.recurringThreshold.trim() === '' ||
    !Number.isInteger(values.recurringThreshold) ||
    values.recurringThreshold < 1 ||
    values.recurringThreshold > 20
  ) {
    errors.recurringThreshold = 'Enter a whole number from 1 to 20.';
  }
  if (
    form.recurringWindowDays.trim() === '' ||
    !Number.isInteger(values.recurringWindowDays) ||
    values.recurringWindowDays < 1 ||
    values.recurringWindowDays > 180
  ) {
    errors.recurringWindowDays = 'Enter a whole number from 1 to 180 days.';
  }
  return errors;
}

function BandPreview({ low, nominal, high }: { low: number; nominal: number; high: number }) {
  const valid = low < nominal && nominal < high;
  const domainMin = Math.min(150, low - 20);
  const domainMax = Math.max(290, high + 20);
  const span = Math.max(1, domainMax - domainMin);
  const left = ((low - domainMin) / span) * 100;
  const width = ((high - low) / span) * 100;
  const nominalLeft = ((nominal - domainMin) / span) * 100;
  return (
    <div className="band-preview">
      <div className="band-track">
        {valid && (
          <>
            <span className="band-low" style={{ width: `${Math.max(0, left)}%` }} />
            <span
              className="band-normal"
              style={{ left: `${left}%`, width: `${Math.max(0, width)}%` }}
            />
            <span className="band-high" style={{ left: `${left + width}%`, right: 0 }} />
            <span className="band-nominal-pin" style={{ left: `${nominalLeft}%` }}>
              <span>{nominal} V</span>
            </span>
          </>
        )}
      </div>
      <div className="band-legend">
        <span>
          <i className="band-dot band-dot-low" /> Low · below {low || '—'} V
        </span>
        <span>
          <i className="band-dot band-dot-normal" /> Normal band · {low || '—'}–{high || '—'} V
        </span>
        <span>
          <i className="band-dot band-dot-high" /> High · above {high || '—'} V
        </span>
      </div>
    </div>
  );
}

function SettingsSkeleton() {
  return (
    <div className="settings-grid" aria-busy="true">
      <div className="settings-main">
        <div className="card">
          <div className="card-body">
            <LoadingBlock width={190} height={20} />
            <div className="skeleton-gap" />
            <LoadingBlock height={70} radius={12} />
            <div className="skeleton-gap" />
            <LoadingBlock height={120} radius={12} />
            <div className="skeleton-gap" />
            <LoadingBlock height={90} radius={12} />
          </div>
        </div>
        <div className="card">
          <div className="card-body">
            <LoadingBlock width={180} height={20} />
            <div className="skeleton-gap" />
            <LoadingBlock height={76} radius={12} />
            <div className="skeleton-gap" />
            <LoadingBlock height={100} radius={12} />
          </div>
        </div>
      </div>
      <div className="settings-side">
        <div className="card">
          <div className="card-body">
            <LoadingBlock width={150} height={18} />
            <div className="skeleton-gap" />
            <LoadingBlock height={220} radius={12} />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function SettingsPage() {
  const toast = useToast();
  const [original, setOriginal] = useState<Settings | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);

  const [communities, setCommunities] = useState<Community[]>([]);
  const [communitiesError, setCommunitiesError] = useState<string | null>(null);

  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);

  const loadSettings = useCallback(() => {
    setLoading(true);
    setLoadError(null);
    api
      .getSettings()
      .then((response) => {
        setOriginal(response.settings);
        setForm(toForm(response.settings));
        setFieldErrors({});
        setFormError(null);
      })
      .catch((err) => {
        setLoadError(err instanceof ApiError ? err.message : 'Could not load settings.');
      })
      .finally(() => setLoading(false));
  }, []);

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
    loadSettings();
    loadCommunities();
  }, [loadSettings, loadCommunities]);

  const draft = useMemo(() => (form ? toDraft(form) : null), [form]);
  const dirty = useMemo(() => {
    if (!original || !draft) return false;
    return FORM_KEYS.some((key) => draft[key] !== original[key]);
  }, [original, draft]);

  if (loading && !form) {
    return (
      <>
        <div className="page-header">
          <div>
            <div className="eyebrow">
              <span className="eyebrow-dot" />
              Configuration · Platform rules
            </div>
            <h1 className="page-title">Settings</h1>
            <p className="page-subtitle">
              Tune the thresholds that drive voltage flags and recurring-problem detection.
            </p>
          </div>
        </div>
        <SettingsSkeleton />
      </>
    );
  }

  if (loadError && !form) {
    return (
      <>
        <div className="page-header">
          <div>
            <div className="eyebrow">
              <span className="eyebrow-dot" />
              Configuration · Platform rules
            </div>
            <h1 className="page-title">Settings</h1>
          </div>
        </div>
        <ErrorState message={loadError} onRetry={loadSettings} />
      </>
    );
  }

  if (!form || !original || !draft) return null;

  const updateField = (key: keyof FormState, value: string) => {
    setForm((current) => (current ? { ...current, [key]: value } : current));
    setSavedFlash(false);
    if (fieldErrors[key]) {
      setFieldErrors(({ [key]: _removed, ...rest }) => rest);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const errors = validateSettings(draft, form);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setFormError('Please fix the highlighted settings before saving.');
      return;
    }
    setSaving(true);
    setFieldErrors({});
    setFormError(null);
    try {
      const response = await api.updateSettings(draft);
      setOriginal(response.settings);
      setForm(toForm(response.settings));
      setSavedFlash(true);
      toast.success('Settings saved. Voltage flags and recurring-problem detection updated.');
      window.setTimeout(() => setSavedFlash(false), 3500);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.fields) setFieldErrors(err.fields);
        setFormError(err.message);
        toast.error(err.message);
      } else {
        setFormError('Could not save settings. Please try again.');
        toast.error('Could not save settings. Please try again.');
      }
    } finally {
      setSaving(false);
    }
  };

  const discardChanges = () => {
    if (!original) return;
    setForm(toForm(original));
    setFieldErrors({});
    setFormError(null);
    setSavedFlash(false);
  };

  const applyDefaultVoltage = () => {
    updateField('voltageNominal', '230');
    updateField('voltageLow', '207');
    updateField('voltageHigh', '253');
  };

  const applyDefaultRecurring = () => {
    updateField('recurringThreshold', '3');
    updateField('recurringWindowDays', '30');
  };

  const handleResetDemo = async () => {
    setResetting(true);
    try {
      await api.resetDemo();
      toast.success('Demo data reset. All pages now use the original simulated dataset.');
      setConfirmReset(false);
      loadSettings();
      loadCommunities();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not reset demo data.');
    } finally {
      setResetting(false);
    }
  };

  const previewLow = Number.isFinite(draft.voltageLow) ? draft.voltageLow : original.voltageLow;
  const previewNominal = Number.isFinite(draft.voltageNominal)
    ? draft.voltageNominal
    : original.voltageNominal;
  const previewHigh = Number.isFinite(draft.voltageHigh) ? draft.voltageHigh : original.voltageHigh;
  const sensorCount = communities.filter((community) => community.hasSensor).length;
  const population = communities.reduce((sum, community) => sum + community.population, 0);

  return (
    <>
      <div className="page-header">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-dot" />
            Configuration · Platform rules
          </div>
          <h1 className="page-title">Settings</h1>
          <p className="page-subtitle">
            Tune the thresholds that drive voltage flags and recurring-problem detection. Changes
            apply immediately across the dashboard, map and monitors.
          </p>
        </div>
        <div className="header-trust">
          <span className="trust-chip">
            <ShieldCheck size={14} /> Recalculated on save
          </span>
        </div>
      </div>

      <form className="settings-grid" onSubmit={handleSubmit} noValidate>
        <div className="settings-main">
          {formError && (
            <div className="alert alert-danger" role="alert">
              {formError}
            </div>
          )}

          <section className="card settings-card">
            <div className="settings-card-head">
              <div className="settings-card-icon icon-amber">
                <SlidersHorizontal size={19} />
              </div>
              <div>
                <h2>Voltage thresholds</h2>
                <p>
                  Readings below the lower limit or above the upper limit are flagged for
                  investigation automatically.
                </p>
              </div>
              <button type="button" className="text-button" onClick={applyDefaultVoltage}>
                Use 230 V ±10%
              </button>
            </div>
            <div className="card-body">
              <div className="settings-fields settings-fields-three">
                <div className="field">
                  <label className="label" htmlFor="setting-nominal">
                    Nominal voltage (V)
                  </label>
                  <div className="input-suffix-wrap">
                    <input
                      id="setting-nominal"
                      type="number"
                      step="0.1"
                      className={`input input-has-suffix ${
                        fieldErrors.voltageNominal ? 'input-error' : ''
                      }`}
                      value={form.voltageNominal}
                      onChange={(event) => updateField('voltageNominal', event.target.value)}
                    />
                    <span className="input-suffix">V</span>
                  </div>
                  {fieldErrors.voltageNominal ? (
                    <span className="error-text">{fieldErrors.voltageNominal}</span>
                  ) : (
                    <span className="hint">Standard supply voltage used as the reference.</span>
                  )}
                </div>

                <div className="field">
                  <label className="label" htmlFor="setting-low">
                    Lower limit (V)
                  </label>
                  <div className="input-suffix-wrap">
                    <input
                      id="setting-low"
                      type="number"
                      step="0.1"
                      className={`input input-has-suffix ${
                        fieldErrors.voltageLow ? 'input-error' : ''
                      }`}
                      value={form.voltageLow}
                      onChange={(event) => updateField('voltageLow', event.target.value)}
                    />
                    <span className="input-suffix">V</span>
                  </div>
                  {fieldErrors.voltageLow ? (
                    <span className="error-text">{fieldErrors.voltageLow}</span>
                  ) : (
                    <span className="hint">Below this value is flagged as low voltage.</span>
                  )}
                </div>

                <div className="field">
                  <label className="label" htmlFor="setting-high">
                    Upper limit (V)
                  </label>
                  <div className="input-suffix-wrap">
                    <input
                      id="setting-high"
                      type="number"
                      step="0.1"
                      className={`input input-has-suffix ${
                        fieldErrors.voltageHigh ? 'input-error' : ''
                      }`}
                      value={form.voltageHigh}
                      onChange={(event) => updateField('voltageHigh', event.target.value)}
                    />
                    <span className="input-suffix">V</span>
                  </div>
                  {fieldErrors.voltageHigh ? (
                    <span className="error-text">{fieldErrors.voltageHigh}</span>
                  ) : (
                    <span className="hint">Above this value is flagged as high voltage.</span>
                  )}
                </div>
              </div>

              <div className="settings-preview">
                <div className="settings-preview-head">
                  <span className="mini-label">Live flag preview</span>
                  <span className="settings-preview-value">
                    Normal: {previewLow}–{previewHigh} V
                  </span>
                </div>
                <BandPreview low={previewLow} nominal={previewNominal} high={previewHigh} />
              </div>

              <div className="callout callout-info callout-compact">
                <Info size={17} aria-hidden="true" />
                <p>
                  Existing readings are re-evaluated whenever you save. The default band is 230 V
                  ±10% (207–253 V). Flagged readings are always shown distinctly from verified sensor
                  measurements.
                </p>
              </div>
            </div>
          </section>

          <section className="card settings-card">
            <div className="settings-card-head">
              <div className="settings-card-icon icon-rose">
                <Activity size={19} />
              </div>
              <div>
                <h2>Recurring problem detection</h2>
                <p>
                  Control when a community is labelled as experiencing recurring electricity
                  problems.
                </p>
              </div>
              <button type="button" className="text-button" onClick={applyDefaultRecurring}>
                Reset to 3 in 30 days
              </button>
            </div>
            <div className="card-body">
              <div className="settings-fields settings-fields-two">
                <div className="field">
                  <label className="label" htmlFor="setting-threshold">
                    Minimum outage reports
                  </label>
                  <div className="input-suffix-wrap">
                    <input
                      id="setting-threshold"
                      type="number"
                      step="1"
                      min="1"
                      max="20"
                      className={`input input-has-suffix ${
                        fieldErrors.recurringThreshold ? 'input-error' : ''
                      }`}
                      value={form.recurringThreshold}
                      onChange={(event) => updateField('recurringThreshold', event.target.value)}
                    />
                    <span className="input-suffix">reports</span>
                  </div>
                  {fieldErrors.recurringThreshold ? (
                    <span className="error-text">{fieldErrors.recurringThreshold}</span>
                  ) : (
                    <span className="hint">A community is flagged at or above this count.</span>
                  )}
                </div>

                <div className="field">
                  <label className="label" htmlFor="setting-window">
                    Rolling window
                  </label>
                  <div className="input-suffix-wrap">
                    <input
                      id="setting-window"
                      type="number"
                      step="1"
                      min="1"
                      max="180"
                      className={`input input-has-suffix ${
                        fieldErrors.recurringWindowDays ? 'input-error' : ''
                      }`}
                      value={form.recurringWindowDays}
                      onChange={(event) => updateField('recurringWindowDays', event.target.value)}
                    />
                    <span className="input-suffix">days</span>
                  </div>
                  {fieldErrors.recurringWindowDays ? (
                    <span className="error-text">{fieldErrors.recurringWindowDays}</span>
                  ) : (
                    <span className="hint">Reports within this many days are counted together.</span>
                  )}
                </div>
              </div>

              <div className="rule-preview">
                <span className="rule-preview-icon">
                  <AlertTriangle size={18} />
                </span>
                <p>
                  A community is flagged as a <strong>recurring problem</strong> when it has at least{' '}
                  <strong>{form.recurringThreshold || '—'} outage reports</strong> within a rolling{' '}
                  <strong>{form.recurringWindowDays || '—'}-day window</strong>. Flagged communities
                  appear in the dashboard watchlist and pulse on the reliability map.
                </p>
              </div>

              <div className="callout callout-info callout-compact">
                <Info size={17} aria-hidden="true" />
                <p>
                  The current window is independent from the 7, 30 or 90-day period selector on the
                  dashboard and map; the period selector controls how much history is summarised
                  there.
                </p>
              </div>
            </div>
          </section>

          <div className={`settings-savebar ${dirty ? 'settings-savebar-dirty' : ''}`}>
            <div className="settings-savebar-status">
              {dirty ? (
                <>
                  <span className="unsaved-dot" aria-hidden="true" />
                  <span>You have unsaved changes</span>
                </>
              ) : savedFlash ? (
                <>
                  <CheckCircle2 size={16} className="text-success" />
                  <span>Settings saved and applied</span>
                </>
              ) : (
                <>
                  <CheckCircle2 size={16} className="text-success" />
                  <span>All settings are up to date</span>
                </>
              )}
            </div>
            <div className="settings-savebar-actions">
              <button
                type="button"
                className="btn btn-outline"
                onClick={discardChanges}
                disabled={!dirty || saving}
              >
                <RotateCcw size={16} />
                Discard
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={!dirty || saving}
              >
                {saving ? <Loader2 size={16} className="spin" /> : <Save size={16} />}
                {saving ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          </div>
        </div>

        <aside className="settings-side">
          <section className="card settings-side-card">
            <div className="card-header card-header-row">
              <div>
                <h2 className="card-title">Pilot coverage</h2>
                <p className="card-subtitle">Kumasi Metropolitan · Ashanti Region</p>
              </div>
              <span className="header-count-chip">{communities.length} communities</span>
            </div>
            <div className="card-body">
              <div className="coverage-summary">
                <div>
                  <span className="mini-label">Communities</span>
                  <strong>{communities.length}</strong>
                </div>
                <div>
                  <span className="mini-label">Sensor stations</span>
                  <strong>{sensorCount}</strong>
                </div>
                <div>
                  <span className="mini-label">Population covered</span>
                  <strong>~{formatNumber(population)}</strong>
                </div>
              </div>

              {communitiesError ? (
                <div className="alert alert-danger">
                  {communitiesError}{' '}
                  <button type="button" className="text-button" onClick={loadCommunities}>
                    Retry
                  </button>
                </div>
              ) : (
                <ul className="coverage-list">
                  {communities.map((community) => (
                    <li key={community.id}>
                      <span className="coverage-name">
                        <MapPin size={13} />
                        {community.name}
                      </span>
                      {community.hasSensor ? (
                        <span className="coverage-sensor" title={`Sensor ${community.sensorDeviceId}`}>
                          <Radio size={12} /> {community.sensorDeviceId}
                        </span>
                      ) : (
                        <span className="coverage-nosensor">Reports only</span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <section className="card settings-side-card">
            <div className="card-header">
              <h2 className="card-title">How the reliability score works</h2>
              <p className="card-subtitle">0–100 composite score shown on the map and dashboard</p>
            </div>
            <div className="card-body">
              <ul className="formula-list">
                <li>
                  <span className="formula-dot tone-bg-risk" />
                  <div>
                    <strong>Outage frequency</strong>
                    <small>Up to −40 points · 4 points per report in the period</small>
                  </div>
                </li>
                <li>
                  <span className="formula-dot tone-bg-fair" />
                  <div>
                    <strong>Outage duration</strong>
                    <small>Up to −25 points · based on average resolved duration</small>
                  </div>
                </li>
                <li>
                  <span className="formula-dot tone-bg-blue" />
                  <div>
                    <strong>Voltage quality</strong>
                    <small>Up to −20 points · based on abnormal reading rate</small>
                  </div>
                </li>
                <li>
                  <span className="formula-dot tone-bg-navy" />
                  <div>
                    <strong>Open incidents</strong>
                    <small>Up to −15 points · 4 points per unresolved incident</small>
                  </div>
                </li>
              </ul>
              <p className="fine-print">
                Scores update automatically as reports are added, resolved or re-evaluated against
                your voltage thresholds.
              </p>
            </div>
          </section>

          <section className="card settings-side-card">
            <div className="card-header">
              <h2 className="card-title">Demo data</h2>
              <p className="card-subtitle">Prototype dataset for the Kumasi pilot</p>
            </div>
            <div className="card-body">
              <div className="callout callout-amber callout-compact">
                <ShieldCheck size={17} aria-hidden="true" />
                <p>
                  All outage reports, community voltage readings and sensor measurements are
                  simulated sample data for demonstrating PowerWatch 1.0.
                </p>
              </div>

              <div className="demo-actions">
                <a className="btn btn-outline btn-block" href={EXPORT_URL} download>
                  <Download size={16} />
                  Export dataset (JSON)
                </a>
                {!confirmReset ? (
                  <button
                    type="button"
                    className="btn btn-danger-outline btn-block"
                    onClick={() => setConfirmReset(true)}
                  >
                    <Database size={16} />
                    Reset demo data
                  </button>
                ) : (
                  <div className="reset-confirm">
                    <p>
                      <strong>Reset all demo data?</strong> This permanently removes any reports or
                      readings you added and restores the original simulated dataset.
                    </p>
                    <div className="reset-confirm-actions">
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => setConfirmReset(false)}
                        disabled={resetting}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() => void handleResetDemo()}
                        disabled={resetting}
                      >
                        {resetting ? (
                          <Loader2 size={15} className="spin" />
                        ) : (
                          <RefreshCw size={15} />
                        )}
                        {resetting ? 'Resetting…' : 'Yes, reset data'}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="demo-footnote">
                <Users size={14} />
                <span>Reports feed the map, incident tracker and dashboard charts.</span>
              </div>
            </div>
          </section>
        </aside>
      </form>
    </>
  );
}
