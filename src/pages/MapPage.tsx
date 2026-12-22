import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  MapPin,
  Radio,
  RefreshCw,
  Siren,
  Users,
} from 'lucide-react';
import type { MapData } from '../types';
import { api, ApiError } from '../lib/api';
import { formatPercent, scoreToneFromScore } from '../lib/format';
import { useToast } from '../components/Toast';
import { ErrorState, LoadingBlock, ScorePill } from '../components/ui';
import ReliabilityMap, { type MapLayers } from '../components/ReliabilityMap';

const PERIODS = [7, 30, 90];

const LAYER_CONFIG: {
  key: keyof MapLayers;
  title: string;
  subtitle: string;
  shape: 'circle' | 'triangle' | 'diamond';
  tone: string;
}[] = [
  {
    key: 'outages',
    title: 'Outage hotspots',
    subtitle: 'Community reports · circle, sized by reports',
    shape: 'circle',
    tone: 'coral',
  },
  {
    key: 'manual',
    title: 'Community voltage reports',
    subtitle: 'Flagged outside limits · unverified · triangle',
    shape: 'triangle',
    tone: 'amber',
  },
  {
    key: 'sensors',
    title: 'Verified sensor measurements',
    subtitle: 'Simulated IoT feed · diamond',
    shape: 'diamond',
    tone: 'blue',
  },
];

function ShapeIcon({ shape, size = 18 }: { shape: 'circle' | 'triangle' | 'diamond'; size?: number }) {
  if (shape === 'triangle') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M12 3.2 21.6 20.2H2.4L12 3.2Z"
          fill="#f59e0b"
          stroke="#ffffff"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (shape === 'diamond') {
    return (
      <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true">
        <rect
          x="6.2"
          y="6.2"
          width="15.6"
          height="15.6"
          rx="3"
          transform="rotate(45 14 14)"
          fill="#2563eb"
          stroke="#ffffff"
          strokeWidth="2.3"
        />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill="#f43f5e" stroke="#ffffff" strokeWidth="2.2" />
    </svg>
  );
}

function MapSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading reliability map">
      <div className="map-stats">
        {[0, 1, 2, 3].map((item) => (
          <div className="card map-stat-card" key={item}>
            <LoadingBlock width={38} height={38} radius={11} />
            <div className="voltage-stat-copy">
              <LoadingBlock width="62%" height={11} />
              <LoadingBlock width="42%" height={26} radius={8} />
            </div>
          </div>
        ))}
      </div>
      <div className="map-layout">
        <div className="card map-card">
          <LoadingBlock height={640} radius={18} />
        </div>
        <div className="map-side">
          <div className="card">
            <div className="card-body">
              <LoadingBlock width={130} height={18} />
              <div className="skeleton-gap" />
              <LoadingBlock height={62} radius={12} />
              <div className="skeleton-gap" />
              <LoadingBlock height={62} radius={12} />
              <div className="skeleton-gap" />
              <LoadingBlock height={62} radius={12} />
            </div>
          </div>
          <div className="card">
            <div className="card-body">
              <LoadingBlock width={150} height={18} />
              <div className="skeleton-gap" />
              <LoadingBlock height={250} radius={12} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function MapPage() {
  const toast = useToast();
  const [days, setDays] = useState(30);
  const [data, setData] = useState<MapData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [layers, setLayers] = useState<MapLayers>({
    outages: true,
    manual: true,
    sensors: true,
  });
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [focus, setFocus] = useState<{ communityId: number; nonce: number } | null>(null);

  const load = useCallback(
    async (mode: 'load' | 'refresh' = 'load') => {
      if (mode === 'load') setLoading(true);
      if (mode === 'refresh') setRefreshing(true);
      setError(null);
      try {
        const result = await api.getMap(days);
        setData(result);
      } catch (err) {
        const message = err instanceof ApiError ? err.message : 'Could not load the reliability map.';
        if (mode === 'refresh') toast.error(message);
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
    setFocus(null);
    api
      .getMap(days)
      .then((result) => {
        if (active) setData(result);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : 'Could not load the reliability map.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [days]);

  const toggleLayer = (key: keyof MapLayers) => {
    setLayers((current) => ({ ...current, [key]: !current[key] }));
  };

  const handleFocus = (communityId: number) => {
    setSelectedId(communityId);
    setFocus({ communityId, nonce: Date.now() });
  };

  const header = (
    <div className="page-header">
      <div>
        <div className="eyebrow">
          <span className="eyebrow-dot" />
          Community mapping · Kumasi Metropolitan
        </div>
        <h1 className="page-title">Community electricity reliability map</h1>
        <p className="page-subtitle">
          See where communities report outages and recurring problems, and where voltage is abnormal —
          with community reports clearly separated from verified sensor measurements.
        </p>
      </div>
      <div className="page-header-actions">
        <div className="segmented" role="group" aria-label="Map time period">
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
        <MapSkeleton />
      </>
    );
  }

  if (error && !data) {
    return (
      <>
        {header}
        <ErrorState message={error} onRetry={() => void load('load')} />
      </>
    );
  }

  if (!data) return null;

  const { stats, settings } = data;
  const pulseCommunities = [...data.communities].sort(
    (a, b) =>
      a.reliabilityScore - b.reliabilityScore ||
      b.totalOutages - a.totalOutages ||
      a.name.localeCompare(b.name),
  );
  const layerCounts: Record<keyof MapLayers, number> = {
    outages: data.outageHotspots.length,
    manual: data.manualVoltageReports.length,
    sensors: data.sensorMarkers.length,
  };

  return (
    <>
      {header}

      <div className="map-stats">
        <article className="card map-stat-card stat-navy">
          <span className="map-stat-icon">
            <MapPin size={19} />
          </span>
          <div className="voltage-stat-copy">
            <span className="voltage-stat-label">Communities monitored</span>
            <strong>{stats.communities}</strong>
            <small>Kumasi Metropolitan pilot</small>
          </div>
        </article>
        <article className="card map-stat-card stat-coral">
          <span className="map-stat-icon">
            <Siren size={19} />
          </span>
          <div className="voltage-stat-copy">
            <span className="voltage-stat-label">Open incidents</span>
            <strong>{stats.openIncidents}</strong>
            <small>Unresolved across all periods</small>
          </div>
        </article>
        <article className="card map-stat-card stat-rose">
          <span className="map-stat-icon">
            <AlertTriangle size={19} />
          </span>
          <div className="voltage-stat-copy">
            <span className="voltage-stat-label">Recurring problem areas</span>
            <strong>{stats.recurringCommunities}</strong>
            <small>
              {settings.recurringThreshold}+ reports in {settings.recurringWindowDays} days
            </small>
          </div>
        </article>
        <article className="card map-stat-card stat-blue">
          <span className="map-stat-icon">
            <Radio size={19} />
          </span>
          <div className="voltage-stat-copy">
            <span className="voltage-stat-label">Verified sensor stations</span>
            <strong>
              {stats.sensorMarkers}
              <span className="kpi-value-suffix">/ {stats.sensorStations}</span>
            </strong>
            <small>Simulated IoT feed · {stats.communitiesWithAbnormalities} communities with voltage flags</small>
          </div>
        </article>
      </div>

      <div className="map-layout">
        <section className="card map-card">
          <div className="map-stage">
            <ReliabilityMap data={data} layers={layers} focus={focus} />

            <div className="map-overlay map-overlay-top">
              <span className="map-chip">
                <MapPin size={14} />
                {data.pilot.name} · {days}-day view
              </span>
            </div>

            <div className="map-legend" aria-label="Map legend">
              <div className="map-legend-title">Map legend</div>
              <div className="map-legend-item">
                <span className="map-legend-shape">
                  <ShapeIcon shape="circle" size={17} />
                </span>
                <span>
                  Community outage hotspot <em>size = reports</em>
                </span>
              </div>
              <div className="map-legend-item">
                <span className="map-legend-shape">
                  <ShapeIcon shape="triangle" size={17} />
                </span>
                <span>
                  Community voltage report <em>unverified</em>
                </span>
              </div>
              <div className="map-legend-item">
                <span className="map-legend-shape">
                  <ShapeIcon shape="diamond" size={18} />
                </span>
                <span>
                  Verified sensor measurement <em>simulated</em>
                </span>
              </div>
              <div className="map-legend-item">
                <span className="map-legend-shape">
                  <span className="legend-pulse" aria-hidden="true" />
                </span>
                <span>Recurring problem community</span>
              </div>
            </div>
          </div>
        </section>

        <aside className="map-side">
          <section className="card map-side-card">
            <div className="card-header">
              <h2 className="card-title">Map layers</h2>
              <p className="card-subtitle">Show or hide each data source</p>
            </div>
            <div className="card-body layer-list">
              {LAYER_CONFIG.map((layer) => {
                const active = layers[layer.key];
                return (
                  <button
                    key={layer.key}
                    type="button"
                    role="switch"
                    aria-checked={active}
                    className={`layer-toggle layer-${layer.tone} ${active ? 'layer-on' : ''}`}
                    onClick={() => toggleLayer(layer.key)}
                  >
                    <span className="layer-shape">
                      <ShapeIcon shape={layer.shape} size={20} />
                    </span>
                    <span className="layer-copy">
                      <strong>{layer.title}</strong>
                      <small>{layer.subtitle}</small>
                    </span>
                    <span className="layer-count">{layerCounts[layer.key]}</span>
                    <span className="switch" aria-hidden="true">
                      <span className="switch-knob" />
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="card map-side-card pulse-card">
            <div className="card-header card-header-row">
              <div>
                <h2 className="card-title">Community pulse</h2>
                <p className="card-subtitle">
                  Ranked by reliability score · lowest first
                </p>
              </div>
              <span className="header-count-chip">{stats.communities}</span>
            </div>
            <div className="pulse-list">
              {pulseCommunities.map((community, index) => (
                <button
                  key={community.id}
                  type="button"
                  className={`pulse-item ${selectedId === community.id ? 'pulse-item-active' : ''}`}
                  onClick={() => handleFocus(community.id)}
                  title={`Show ${community.name} on the map`}
                >
                  <span className="pulse-top">
                    <span className="pulse-rank">{index + 1}</span>
                    <strong className="pulse-name">{community.name}</strong>
                    {community.recurring && <span className="pulse-flag">Recurring</span>}
                    <ScorePill
                      score={community.reliabilityScore}
                      label={community.scoreLabel}
                      size="sm"
                    />
                  </span>
                  <span className="pulse-meta">
                    <span>
                      <Siren size={12} /> {community.totalOutages} outages
                    </span>
                    <span>{community.openOutages > 0 ? `${community.openOutages} open` : 'None open'}</span>
                    <span>
                      <Activity size={12} /> {community.voltageAbnormal} voltage flags (
                      {formatPercent(community.abnormalRate, 0)})
                    </span>
                  </span>
                  <span className="reliability-bar reliability-bar-light" aria-hidden="true">
                    <span
                      className={`tone-bg-${scoreToneFromScore(community.reliabilityScore)}`}
                      style={{ width: `${community.reliabilityScore}%` }}
                    />
                  </span>
                  <span className="pulse-foot">
                    <span>
                      <Users size={12} /> {community.district}
                    </span>
                    <span>{community.sensorDeviceId ? `Sensor ${community.sensorDeviceId}` : 'No sensor station'}</span>
                  </span>
                </button>
              ))}
            </div>
            <div className="pulse-card-footer">
              Select a community to fly to it on the map and open its popup.
            </div>
          </section>
        </aside>
      </div>

      <div className="dashboard-footer-note">
        <MapPin size={15} />
        <span>
          Community positions are approximate community centroids. Voltage triangles are offset slightly
          from the centroid and show only flagged community readings from the selected period. Sensor
          measurements come from a simulated IoT feed for this prototype and are visually distinct from
          community reports.
        </span>
      </div>
    </>
  );
}
