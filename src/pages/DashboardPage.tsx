import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { ChartOptions } from 'chart.js';
import { Bar, Doughnut, Line } from 'react-chartjs-2';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock3,
  MapPin,
  Radio,
  RefreshCw,
  Siren,
  Timer,
  TrendingUp,
} from 'lucide-react';
import type { DashboardData, Outage } from '../types';
import { api, ApiError } from '../lib/api';
import {
  formatDateTime,
  formatDuration,
  formatNumber,
  formatPercent,
  formatShortDate,
  formatTime,
  formatVoltage,
  formatRelative,
} from '../lib/format';
import { useToast } from '../components/Toast';
import {
  EmptyState,
  ErrorState,
  LoadingBlock,
  ScorePill,
  StatusBadge,
  VoltageBadge,
} from '../components/ui';
import IncidentDrawer from '../components/IncidentDrawer';
import { registerCharts } from '../lib/charts';

registerCharts();

// Registered here (not in main.tsx) so Chart.js is fetched only with the dashboard chunk.
const PERIODS = [7, 30, 90];
const STATUS_COLORS: Record<string, string> = {
  Reported: '#f97316',
  'Under investigation': '#3b82f6',
  Resolved: '#10b981',
};

function Sparkline({ values, color }: { values: number[]; color: string }) {
  if (!values.length) return null;
  const width = 92;
  const height = 34;
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const span = max - min || 1;
  const points = values
    .map((value, index) => {
      const x = (index / Math.max(1, values.length - 1)) * width;
      const y = height - 3 - ((value - min) / span) * (height - 8);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <svg
      className="sparkline"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
    >
      <polyline
        points={points}
        fill="none"
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function DashboardSkeleton() {
  return (
    <div className="dashboard-skeleton" aria-busy="true" aria-label="Loading dashboard">
      <div className="kpi-grid">
        {[0, 1, 2, 3].map((item) => (
          <div className="card kpi-card" key={item}>
            <LoadingBlock width={44} height={44} radius={13} />
            <LoadingBlock width="55%" height={12} />
            <LoadingBlock width="42%" height={34} radius={10} />
            <LoadingBlock width="78%" height={12} />
          </div>
        ))}
      </div>
      <div className="dash-grid">
        <div className="card dash-span-8">
          <div className="card-header">
            <LoadingBlock width={180} height={18} />
          </div>
          <div className="card-body">
            <LoadingBlock height={292} radius={12} />
          </div>
        </div>
        <div className="card dash-span-4">
          <div className="card-header">
            <LoadingBlock width={140} height={18} />
          </div>
          <div className="card-body">
            <LoadingBlock height={236} radius={12} />
          </div>
        </div>
        <div className="card dash-span-6">
          <div className="card-header">
            <LoadingBlock width={170} height={18} />
          </div>
          <div className="card-body">
            <LoadingBlock height={292} radius={12} />
          </div>
        </div>
        <div className="card dash-span-6">
          <div className="card-header">
            <LoadingBlock width={190} height={18} />
          </div>
          <div className="card-body">
            <LoadingBlock height={292} radius={12} />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const toast = useToast();
  const [days, setDays] = useState(30);
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedIncident, setSelectedIncident] = useState<Outage | null>(null);

  const load = useCallback(
    async (mode: 'initial' | 'refresh' | 'silent' = 'initial') => {
      if (mode === 'initial') setLoading(true);
      if (mode === 'refresh') setRefreshing(true);
      setError(null);
      try {
        const result = await api.getDashboard(days);
        setData(result);
      } catch (err) {
        const message =
          err instanceof ApiError ? err.message : 'Could not load the dashboard data.';
        if (mode === 'silent') toast.error(message);
        else setError(message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [days, toast],
  );

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .getDashboard(days)
      .then((result) => {
        if (active) setData(result);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : 'Could not load the dashboard data.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [days]);

  const handleIncidentUpdated = (updated: Outage) => {
    setSelectedIncident(updated);
    void load('silent');
  };

  const header = (
    <div className="page-header">
      <div>
        <div className="eyebrow">
          <span className="eyebrow-dot" />
          Kumasi Metropolitan pilot · Ashanti Region
        </div>
        <h1 className="page-title">Electricity reliability at a glance</h1>
        <p className="page-subtitle">
          Community outage reports and simulated sensor readings, brought together in one
          operational view.
        </p>
      </div>
      <div className="page-header-actions">
        <div className="segmented" role="group" aria-label="Analysis period">
          {PERIODS.map((period) => (
            <button
              key={period}
              type="button"
              className={days === period ? 'active' : ''}
              onClick={() => setDays(period)}
              aria-pressed={days === period}
            >
              {period}d
            </button>
          ))}
        </div>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => void load('refresh')}
          disabled={loading || refreshing}
        >
          <RefreshCw size={15} className={refreshing ? 'spin' : ''} />
          Refresh
        </button>
      </div>
    </div>
  );

  if (loading && !data) {
    return (
      <>
        {header}
        <DashboardSkeleton />
      </>
    );
  }

  if (error && !data) {
    return (
      <>
        {header}
        <ErrorState message={error} onRetry={() => void load('initial')} />
      </>
    );
  }

  if (!data) return null;

  const { summary, dailyTrend, statusBreakdown, outagesByCommunity, recurringCommunities } = data;
  const periodLabel = days === 90 ? '90 days' : `${days} days`;
  const totalStatus = statusBreakdown.reduce((sum, item) => sum + item.count, 0);
  const trendValues = dailyTrend.map((point) => point.reported);
  const maxTrendValue = Math.max(1, ...trendValues, ...dailyTrend.map((point) => point.resolved));

  const trendData = {
    labels: dailyTrend.map((point) => formatShortDate(`${point.date}T12:00:00Z`)),
    datasets: [
      {
        label: 'New reports',
        data: dailyTrend.map((point) => point.reported),
        borderColor: '#f59e0b',
        backgroundColor: 'rgba(245, 158, 11, 0.13)',
        fill: true,
        tension: 0.38,
        borderWidth: 2.5,
        pointRadius: 0,
        pointHoverRadius: 5,
        pointHoverBackgroundColor: '#f59e0b',
        pointHoverBorderColor: '#ffffff',
        pointHoverBorderWidth: 2,
      },
      {
        label: 'Resolved',
        data: dailyTrend.map((point) => point.resolved),
        borderColor: '#10b981',
        backgroundColor: 'transparent',
        fill: false,
        tension: 0.38,
        borderWidth: 2.2,
        borderDash: [5, 4],
        pointRadius: 0,
        pointHoverRadius: 5,
        pointHoverBackgroundColor: '#10b981',
        pointHoverBorderColor: '#ffffff',
        pointHoverBorderWidth: 2,
      },
    ],
  };

  const trendOptions: ChartOptions<'line'> = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: '#0f1c2e',
        titleColor: '#ffffff',
        bodyColor: '#e2e8f0',
        padding: 12,
        cornerRadius: 10,
        displayColors: true,
        boxPadding: 4,
        usePointStyle: true,
      },
    },
    scales: {
      x: {
        grid: { display: false },
        border: { display: false },
        ticks: {
          maxTicksLimit: days <= 7 ? 7 : 8,
          maxRotation: 0,
          autoSkip: true,
          color: '#94a3b8',
          font: { size: 10.5 },
        },
      },
      y: {
        beginAtZero: true,
        suggestedMax: maxTrendValue + 1,
        grid: { color: '#eef2f7' },
        border: { display: false },
        ticks: {
          precision: 0,
          stepSize: maxTrendValue <= 6 ? 1 : undefined,
          color: '#94a3b8',
          font: { size: 10.5 },
          padding: 8,
        },
      },
    },
  };

  const doughnutData = {
    labels: statusBreakdown.map((item) => item.status),
    datasets: [
      {
        data: statusBreakdown.map((item) => item.count),
        backgroundColor: statusBreakdown.map((item) => STATUS_COLORS[item.status]),
        borderColor: '#ffffff',
        borderWidth: 3,
        hoverOffset: 5,
        spacing: 1,
      },
    ],
  };

  const doughnutOptions: ChartOptions<'doughnut'> = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '73%',
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: '#0f1c2e',
        titleColor: '#ffffff',
        bodyColor: '#e2e8f0',
        padding: 10,
        cornerRadius: 10,
        usePointStyle: true,
      },
    },
  };

  const barData = {
    labels: outagesByCommunity.map((item) => item.name),
    datasets: [
      {
        label: 'Outage reports',
        data: outagesByCommunity.map((item) => item.totalOutages),
        backgroundColor: outagesByCommunity.map((item) =>
          item.recurring ? 'rgba(244, 63, 94, 0.86)' : 'rgba(30, 58, 95, 0.78)',
        ),
        hoverBackgroundColor: outagesByCommunity.map((item) =>
          item.recurring ? '#e11d48' : '#0f1c2e',
        ),
        borderRadius: 6,
        borderSkipped: false,
        barThickness: 14,
      },
    ],
  };

  const barOptions: ChartOptions<'bar'> = {
    indexAxis: 'y',
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: '#0f1c2e',
        titleColor: '#ffffff',
        bodyColor: '#e2e8f0',
        padding: 10,
        cornerRadius: 10,
        callbacks: {
          label: (context) => ` ${context.parsed.x} reported outages`,
        },
      },
    },
    scales: {
      x: {
        beginAtZero: true,
        grid: { color: '#eef2f7' },
        border: { display: false },
        ticks: { precision: 0, color: '#94a3b8', font: { size: 10.5 } },
      },
      y: {
        grid: { display: false },
        border: { display: false },
        ticks: { color: '#334155', font: { size: 11.5, weight: 500 } },
      },
    },
  };

  const openCount = summary.openIncidents;

  return (
    <>
      {header}

      <div className="dashboard-meta-row">
        <span className="updated-note">
          <Clock3 size={14} />
          Analytics refreshed at {formatTime(data.generatedAt)} · last {periodLabel}
        </span>
        {refreshing && (
          <span className="refreshing-note">
            <RefreshCw size={13} className="spin" /> Updating…
          </span>
        )}
      </div>

      <div className="kpi-grid">
        <article className="card kpi-card kpi-coral">
          <div className="kpi-top">
            <span className="kpi-icon">
              <Siren size={20} />
            </span>
            <span className="kpi-label">Total reported outages</span>
          </div>
          <div className="kpi-value-row">
            <div className="kpi-value">{formatNumber(summary.totalOutages)}</div>
            <Sparkline values={trendValues} color="#f97316" />
          </div>
          <div className="kpi-meta">
            <span className="kpi-meta-strong">{summary.resolvedInPeriod} resolved</span> in the last{' '}
            {periodLabel}
          </div>
        </article>

        <article className="card kpi-card kpi-blue">
          <div className="kpi-top">
            <span className="kpi-icon">
              <MapPin size={20} />
            </span>
            <span className="kpi-label">Communities affected</span>
          </div>
          <div className="kpi-value-row">
            <div className="kpi-value">
              {summary.affectedCommunities}
              <span className="kpi-value-suffix">/ {summary.totalCommunities}</span>
            </div>
          </div>
          <div className="kpi-progress" aria-hidden="true">
            <span
              style={{
                width: `${Math.round(
                  (summary.affectedCommunities / Math.max(1, summary.totalCommunities)) * 100,
                )}%`,
              }}
            />
          </div>
          <div className="kpi-meta">
            <span className="kpi-meta-strong">{summary.recurringCommunities} communities</span>{' '}
            flagged for recurring problems
          </div>
        </article>

        <article className="card kpi-card kpi-amber">
          <div className="kpi-top">
            <span className="kpi-icon">
              <Timer size={20} />
            </span>
            <span className="kpi-label">Avg. outage duration</span>
          </div>
          <div className="kpi-value-row">
            <div className="kpi-value">{formatDuration(summary.avgDurationMinutes)}</div>
          </div>
          <div className="kpi-meta">
            <span className="kpi-meta-strong">{openCount} open now</span> ·{' '}
            {summary.reportedCount} awaiting triage
          </div>
        </article>

        <article className="card kpi-card kpi-violet">
          <div className="kpi-top">
            <span className="kpi-icon">
              <Activity size={20} />
            </span>
            <span className="kpi-label">Voltage abnormalities</span>
          </div>
          <div className="kpi-value-row">
            <div className="kpi-value">{formatNumber(summary.voltageAbnormal)}</div>
          </div>
          <div className="kpi-split">
            <span className="kpi-chip kpi-chip-low">{summary.lowVoltageCount} low</span>
            <span className="kpi-chip kpi-chip-high">{summary.highVoltageCount} high</span>
            <span className="kpi-chip kpi-chip-neutral">
              {formatPercent(summary.voltageAbnormalRate, 1)} of readings
            </span>
          </div>
        </article>
      </div>

      <div className="dash-grid">
        <section className="card dash-span-8">
          <div className="card-header card-header-row">
            <div>
              <h2 className="card-title">Outage trend</h2>
              <p className="card-subtitle">
                Daily community reports vs. resolved incidents · last {periodLabel}
              </p>
            </div>
            <div className="chart-legend">
              <span className="chart-legend-item">
                <span className="chart-legend-line legend-amber" />
                New reports
              </span>
              <span className="chart-legend-item">
                <span className="chart-legend-line legend-green dashed" />
                Resolved
              </span>
            </div>
          </div>
          <div className="card-body">
            <div className="chart-box chart-box-lg">
              <Line data={trendData} options={trendOptions} />
            </div>
          </div>
        </section>

        <section className="card dash-span-4">
          <div className="card-header">
            <h2 className="card-title">Incident status mix</h2>
            <p className="card-subtitle">Current status of incidents started in this period</p>
          </div>
          <div className="card-body">
            <div className="status-mix">
              <div className="donut-wrap">
                <Doughnut data={doughnutData} options={doughnutOptions} />
                <div className="donut-center">
                  <strong>{totalStatus}</strong>
                  <span>incidents</span>
                </div>
              </div>
              <ul className="status-legend">
                {statusBreakdown.map((item) => (
                  <li key={item.status}>
                    <span
                      className="status-legend-dot"
                      style={{ backgroundColor: STATUS_COLORS[item.status] }}
                    />
                    <div className="status-legend-text">
                      <span>{item.status}</span>
                      <small>
                        {totalStatus ? formatPercent(item.count / totalStatus, 0) : '0%'} of period
                      </small>
                    </div>
                    <strong>{item.count}</strong>
                  </li>
                ))}
              </ul>
            </div>
            <div className="status-foot">
              <span className="status-foot-item">
                <AlertTriangle size={14} /> {openCount} open across all periods
              </span>
            </div>
          </div>
        </section>

        <section className="card dash-span-6">
          <div className="card-header card-header-row">
            <div>
              <h2 className="card-title">Outages by community</h2>
              <p className="card-subtitle">Community reports in the last {periodLabel}</p>
            </div>
            <div className="chart-legend">
              <span className="chart-legend-item">
                <span className="chart-legend-dot legend-rose" />
                Recurring
              </span>
              <span className="chart-legend-item">
                <span className="chart-legend-dot legend-navy" />
                Other
              </span>
            </div>
          </div>
          <div className="card-body">
            <div className="chart-box chart-box-md">
              <Bar data={barData} options={barOptions} />
            </div>
          </div>
        </section>

        <section className="card dash-span-6">
          <div className="card-header card-header-row">
            <div>
              <h2 className="card-title">Recurring problem communities</h2>
              <p className="card-subtitle">
                {data.settings.recurringThreshold}+ reports within {data.settings.recurringWindowDays}{' '}
                days · ranked by volume
              </p>
            </div>
            <span className="header-count-chip">{recurringCommunities.length} flagged</span>
          </div>
          <div className="card-body">
            {recurringCommunities.length === 0 ? (
              <EmptyState
                title="No recurring problems detected"
                message="No community has crossed the recurring threshold for the selected period."
                icon={<CheckCircle2 size={22} />}
              />
            ) : (
              <ul className="recurring-list">
                {recurringCommunities.map((item, index) => (
                  <li key={item.id} className="recurring-item">
                    <span className="recurring-rank">{index + 1}</span>
                    <div className="recurring-main">
                      <div className="recurring-top">
                        <strong>{item.name}</strong>
                        <ScorePill score={item.reliabilityScore} label={item.scoreLabel} size="sm" />
                      </div>
                      <div className="recurring-meta">
                        <span>
                          <strong>{item.totalOutages}</strong> reports
                        </span>
                        <span>avg {formatDuration(item.avgDurationMinutes)}</span>
                        <span>
                          {item.openOutages > 0 ? `${item.openOutages} open` : 'no open incidents'}
                        </span>
                      </div>
                      <div className="reliability-bar" aria-hidden="true">
                        <span
                          className={`tone-bg-${scoreToneClass(item.reliabilityScore)}`}
                          style={{ width: `${item.reliabilityScore}%` }}
                        />
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section className="card dash-span-8">
          <div className="card-header card-header-row">
            <div>
              <h2 className="card-title">Recent incident reports</h2>
              <p className="card-subtitle">Latest reports from the community · click a row to triage</p>
            </div>
            <Link to="/incidents" className="link-inline">
              Open tracker <ArrowUpRight size={15} />
            </Link>
          </div>
          <div className="card-body card-body-flush">
            {data.recentIncidents.length === 0 ? (
              <EmptyState
                title="No incidents reported yet"
                message="New community outage reports will appear here as soon as they are submitted."
                icon={<Siren size={22} />}
              />
            ) : (
              <div className="table-wrap">
                <table className="data-table recent-table">
                  <thead>
                    <tr>
                      <th>Community</th>
                      <th>Incident</th>
                      <th>Status</th>
                      <th>Reported</th>
                      <th className="align-right">Duration</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recentIncidents.map((incident) => (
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
                          <span className="cell-community">
                            <span className="community-dot" />
                            {incident.communityName}
                          </span>
                        </td>
                        <td>
                          <span className="cell-description">{incident.description}</span>
                        </td>
                        <td>
                          <StatusBadge status={incident.status} short />
                        </td>
                        <td>
                          <span className="cell-time" title={formatDateTime(incident.reportedAt)}>
                            {formatRelative(incident.reportedAt)}
                          </span>
                        </td>
                        <td className="align-right cell-duration">
                          {incident.durationMinutes != null
                            ? formatDuration(incident.durationMinutes)
                            : `${formatDuration(incident.elapsedMinutes)} · ongoing`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        <section className="card dash-span-4">
          <div className="card-header card-header-row">
            <div>
              <h2 className="card-title">Voltage watch</h2>
              <p className="card-subtitle">Latest verified sensor readings</p>
            </div>
            <span className="verified-chip">
              <Radio size={13} /> Verified
            </span>
          </div>
          <div className="card-body">
            <div className="voltage-period-summary">
              <div>
                <span className="mini-label">Outside limits</span>
                <strong>
                  {formatNumber(summary.voltageAbnormal)}{' '}
                  <small>of {formatNumber(summary.voltageReadings)}</small>
                </strong>
              </div>
              <div>
                <span className="mini-label">Avg. voltage</span>
                <strong>{formatVoltage(summary.avgVoltage)}</strong>
              </div>
            </div>
            <div className="voltage-watch-list">
              {data.voltageSnapshot.map((reading) => (
                <div
                  key={reading.id}
                  className={`voltage-watch-row ${reading.abnormal ? 'is-abnormal' : ''}`}
                >
                  <div className="voltage-watch-main">
                    <span className="voltage-device-icon">
                      <Radio size={15} />
                    </span>
                    <div>
                      <strong>{reading.communityName}</strong>
                      <small>
                        {reading.deviceId ?? 'Sensor'} · {formatRelative(reading.measuredAt)}
                      </small>
                    </div>
                  </div>
                  <div className="voltage-watch-reading">
                    <span className="voltage-watch-value">{formatVoltage(reading.voltage)}</span>
                    <VoltageBadge status={reading.status} short />
                  </div>
                </div>
              ))}
            </div>
            <Link to="/voltage" className="link-inline voltage-watch-link">
              Open voltage monitor <ArrowUpRight size={15} />
            </Link>
          </div>
        </section>
      </div>

      <div className="dashboard-footer-note">
        <TrendingUp size={15} />
        <span>
          Reliability scores combine outage frequency, average duration, voltage quality and open
          incidents for the selected period. Sensor readings are simulated for this prototype.
        </span>
      </div>

      <IncidentDrawer
        incident={selectedIncident}
        onClose={() => setSelectedIncident(null)}
        onUpdated={handleIncidentUpdated}
      />
    </>
  );
}

function scoreToneClass(score: number): string {
  if (score >= 85) return 'good';
  if (score >= 70) return 'fair';
  if (score >= 50) return 'risk';
  return 'critical';
}
