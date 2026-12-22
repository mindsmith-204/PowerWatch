import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  ChevronRight,
  ClipboardList,
  Clock3,
  FilterX,
  Plus,
  RefreshCw,
  Search,
  Siren,
  Timer,
  X,
} from 'lucide-react';
import type { Community, IncidentStatus, Outage, OutagesResponse } from '../types';
import { api, ApiError } from '../lib/api';
import { formatDateTime, formatDuration, formatRelative } from '../lib/format';
import { useToast } from '../components/Toast';
import {
  EmptyState,
  ErrorState,
  LoadingBlock,
  StatusBadge,
} from '../components/ui';
import IncidentDrawer from '../components/IncidentDrawer';

type StatusFilter = '' | IncidentStatus;

const STATUS_FILTERS: { value: StatusFilter; label: string; hint: string; tone: string }[] = [
  { value: '', label: 'All incidents', hint: 'Every tracked report', tone: 'navy' },
  { value: 'Reported', label: 'Reported', hint: 'Awaiting triage', tone: 'orange' },
  {
    value: 'Under investigation',
    label: 'Under investigation',
    hint: 'Being looked into',
    tone: 'blue',
  },
  { value: 'Resolved', label: 'Resolved', hint: 'Duration recorded', tone: 'green' },
];

function IncidentsSkeleton() {
  return (
    <div aria-busy="true">
      <div className="card-body">
        {[0, 1, 2, 3, 4, 5].map((row) => (
          <div className="skeleton-row" key={row}>
            <LoadingBlock width={140} height={14} />
            <LoadingBlock width="34%" height={14} />
            <LoadingBlock width={92} height={24} radius={999} />
            <LoadingBlock width={110} height={14} />
            <LoadingBlock width={72} height={14} />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function IncidentsPage() {
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialCommunity = searchParams.get('community') ?? '';
  const [status, setStatus] = useState<StatusFilter>('');
  const [communityId, setCommunityId] = useState(initialCommunity);
  const [days, setDays] = useState('30');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const [communities, setCommunities] = useState<Community[]>([]);
  const [data, setData] = useState<OutagesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedIncident, setSelectedIncident] = useState<Outage | null>(null);
  const requestId = useRef(0);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 280);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    api
      .getCommunities()
      .then((response) => setCommunities(response.items))
      .catch(() => {
        /* Filter dropdown is optional; the table still works without it. */
      });
  }, []);

  // Deep links: /incidents?community=3 or /incidents?incident=12
  useEffect(() => {
    const communityParam = searchParams.get('community');
    if (communityParam && /^\d+$/.test(communityParam)) setCommunityId(communityParam);

    const incidentParam = searchParams.get('incident');
    if (incidentParam && /^\d+$/.test(incidentParam)) {
      api
        .getOutage(Number(incidentParam))
        .then((response) => setSelectedIncident(response.item))
        .catch(() => {
          /* Ignore a stale/invalid deep link. */
        });
    }
  }, [searchParams]);

  const fetchIncidents = useCallback(
    async (mode: 'load' | 'refresh' | 'silent' = 'load') => {
      const currentRequest = ++requestId.current;
      if (mode === 'load') setLoading(true);
      if (mode === 'refresh') setRefreshing(true);
      setError(null);
      try {
        const response = await api.getOutages({
          status: status || undefined,
          communityId: communityId ? Number(communityId) : null,
          days: days ? Number(days) : null,
          q: debouncedSearch || undefined,
          limit: 300,
        });
        if (currentRequest !== requestId.current) return;
        setData(response);
      } catch (err) {
        if (currentRequest !== requestId.current) return;
        const message = err instanceof ApiError ? err.message : 'Could not load incidents.';
        if (mode === 'silent') toast.error(message);
        else setError(message);
      } finally {
        if (currentRequest === requestId.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [status, communityId, days, debouncedSearch, toast],
  );

  useEffect(() => {
    void fetchIncidents('load');
  }, [fetchIncidents]);

  const hasActiveFilters =
    status !== '' || communityId !== '' || days !== '30' || search.trim() !== '' || debouncedSearch !== '';

  const clearFilters = () => {
    setStatus('');
    setCommunityId('');
    setDays('30');
    setSearch('');
    setDebouncedSearch('');
  };

  const closeDrawer = () => {
    setSelectedIncident(null);
    if (searchParams.has('incident')) {
      const next = new URLSearchParams(searchParams);
      next.delete('incident');
      setSearchParams(next, { replace: true });
    }
  };

  const handleIncidentUpdated = (updated: Outage) => {
    setSelectedIncident(updated);
    void fetchIncidents('silent');
  };

  const counts = data?.counts ?? { All: 0, Reported: 0, 'Under investigation': 0, Resolved: 0 };
  const filterCount = useMemo(() => {
    if (!data) return 0;
    return data.total;
  }, [data]);

  return (
    <>
      <div className="page-header">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-dot" />
            Operations · Incident tracking
          </div>
          <h1 className="page-title">Incident tracker</h1>
          <p className="page-subtitle">
            Triage every reported outage, move it through investigation, and record when it is
            resolved so duration and recurring problems stay accurate.
          </p>
        </div>
        <div className="page-header-actions">
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => void fetchIncidents('refresh')}
            disabled={loading || refreshing}
          >
            <RefreshCw size={15} className={refreshing ? 'spin' : ''} />
            Refresh
          </button>
          <button
            type="button"
            className="btn btn-accent btn-sm"
            onClick={() => navigate('/report-outage')}
          >
            <Plus size={16} strokeWidth={2.5} />
            New report
          </button>
        </div>
      </div>

      {error && !data ? (
        <ErrorState message={error} onRetry={() => void fetchIncidents('load')} />
      ) : (
        <>
          <div className="tracker-tabs" role="tablist" aria-label="Filter incidents by status">
            {STATUS_FILTERS.map((item) => {
              const count =
                item.value === ''
                  ? counts.All
                  : counts[item.value as keyof OutagesResponse['counts']] ?? 0;
              const active = status === item.value;
              return (
                <button
                  key={item.label}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`status-tab status-tab-${item.tone} ${active ? 'status-tab-active' : ''}`}
                  onClick={() => setStatus(item.value)}
                >
                  <span className="status-tab-dot" aria-hidden="true" />
                  <span className="status-tab-copy">
                    <span className="status-tab-label">{item.label}</span>
                    <span className="status-tab-hint">{item.hint}</span>
                  </span>
                  <span className="status-tab-count">{data ? count : '—'}</span>
                </button>
              );
            })}
          </div>

          <section className="card table-card">
            <div className="tracker-toolbar">
              <div className="search-wrap">
                <Search size={16} aria-hidden="true" />
                <input
                  type="search"
                  className="input search-input"
                  placeholder="Search description, community or reporter…"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  aria-label="Search incidents"
                />
                {search && (
                  <button
                    type="button"
                    className="search-clear"
                    onClick={() => setSearch('')}
                    aria-label="Clear search"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
              <div className="toolbar-selects">
                <select
                  className="select select-sm"
                  value={communityId}
                  onChange={(event) => setCommunityId(event.target.value)}
                  aria-label="Filter by community"
                >
                  <option value="">All communities</option>
                  {communities.map((community) => (
                    <option key={community.id} value={community.id}>
                      {community.name}
                    </option>
                  ))}
                </select>
                <select
                  className="select select-sm"
                  value={days}
                  onChange={(event) => setDays(event.target.value)}
                  aria-label="Filter by time period"
                >
                  <option value="7">Last 7 days</option>
                  <option value="30">Last 30 days</option>
                  <option value="90">Last 90 days</option>
                  <option value="">All time</option>
                </select>
                {hasActiveFilters && (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={clearFilters}>
                    <FilterX size={15} />
                    Clear
                  </button>
                )}
              </div>
            </div>

            {loading && !data ? (
              <IncidentsSkeleton />
            ) : data && data.items.length === 0 ? (
              <EmptyState
                title="No incidents match these filters"
                message="Try a different status, community or time period. New community outage reports will appear here automatically."
                icon={<ClipboardList size={22} />}
                action={
                  hasActiveFilters ? (
                    <button type="button" className="btn btn-outline btn-sm" onClick={clearFilters}>
                      Clear filters
                    </button>
                  ) : undefined
                }
              />
            ) : (
              <>
                <div className={`table-wrap ${refreshing || (loading && data) ? 'table-refreshing' : ''}`}>
                  <table className="data-table tracker-table">
                    <thead>
                      <tr>
                        <th>Incident</th>
                        <th>Report summary</th>
                        <th>Status</th>
                        <th>Started</th>
                        <th>Reported</th>
                        <th className="align-right">Duration</th>
                        <th aria-label="Open details" />
                      </tr>
                    </thead>
                    <tbody>
                      {data?.items.map((incident) => (
                        <tr
                          key={incident.id}
                          className="clickable-row"
                          tabIndex={0}
                          role="button"
                          onClick={() => setSelectedIncident(incident)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              setSelectedIncident(incident);
                            }
                          }}
                        >
                          <td>
                            <div className="incident-cell">
                              <span className="incident-ref">
                                #PW-{String(incident.id).padStart(4, '0')}
                              </span>
                              <strong>{incident.communityName}</strong>
                              <small>
                                {incident.reporterName ?? 'Anonymous reporter'}
                              </small>
                            </div>
                          </td>
                          <td>
                            <span className="incident-summary">{incident.description}</span>
                          </td>
                          <td>
                            <StatusBadge status={incident.status} short />
                          </td>
                          <td>
                            <div className="date-cell">
                              <span>{formatDateTime(incident.startedAt)}</span>
                              <small>{formatRelative(incident.startedAt)}</small>
                            </div>
                          </td>
                          <td>
                            <div className="date-cell">
                              <span>{formatDateTime(incident.reportedAt)}</span>
                              <small>{formatRelative(incident.reportedAt)}</small>
                            </div>
                          </td>
                          <td className="align-right">
                            <div className="duration-cell">
                              {incident.resolvedAt ? (
                                <>
                                  <span className="duration-main">
                                    {formatDuration(incident.durationMinutes)}
                                  </span>
                                  <small className="duration-tag duration-tag-resolved">
                                    <Timer size={11} /> Resolved
                                  </small>
                                </>
                              ) : (
                                <>
                                  <span className="duration-main">
                                    {formatDuration(incident.elapsedMinutes)}
                                  </span>
                                  <small className="duration-tag duration-tag-open">
                                    <Clock3 size={11} /> Ongoing
                                  </small>
                                </>
                              )}
                            </div>
                          </td>
                          <td className="chevron-cell">
                            <ChevronRight size={17} aria-hidden="true" />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="table-footer">
                  <span>
                    Showing <strong>{formatCount(filterCount)}</strong>{' '}
                    {filterCount === 1 ? 'incident' : 'incidents'}
                    {status ? ` with status “${status}”` : ''}
                    {debouncedSearch ? ` matching “${debouncedSearch}”` : ''}.
                  </span>
                  <span className="table-footer-hint">
                    <ArrowRight size={14} /> Click any row to view the timeline and update status
                  </span>
                </div>
              </>
            )}
          </section>
        </>
      )}

      <IncidentDrawer
        incident={selectedIncident}
        onClose={closeDrawer}
        onUpdated={handleIncidentUpdated}
      />
    </>
  );
}

function formatCount(value: number): string {
  return new Intl.NumberFormat('en-GB').format(value);
}
