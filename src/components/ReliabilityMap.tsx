import { useEffect, useRef } from 'react';
import L from 'leaflet';
import type {
  MapData,
  MapManualVoltageReport,
  MapOutageHotspot,
  MapSensorMarker,
} from '../types';
import {
  escapeHtml,
  formatDateTime,
  formatDuration,
  formatRelative,
  formatTime,
  formatVoltage,
  scoreToneFromScore,
  voltageStatusLabel,
} from '../lib/format';

export interface MapLayers {
  outages: boolean;
  manual: boolean;
  sensors: boolean;
}

interface ReliabilityMapProps {
  data: MapData;
  layers: MapLayers;
  focus: { communityId: number; nonce: number } | null;
}

/** Places community voltage triangles in a ring around their community's hotspot. */
function ringOffset(index: number, total: number, communityId: number): [number, number] {
  const rotation = -Math.PI / 2 + (communityId % 5) * 0.32;
  const angle = rotation + (index * 2 * Math.PI) / Math.max(1, total);
  const radius = 43;
  return [Math.round(Math.cos(angle) * radius), Math.round(Math.sin(angle) * radius)];
}

function hotspotPopup(hotspot: MapOutageHotspot, data: MapData): string {
  const tone = scoreToneFromScore(hotspot.reliabilityScore);
  const latest = hotspot.latestSensor;
  const recurringLabel = hotspot.recurring
    ? `<div class="pw-popup-flag">
         <span class="pw-popup-badge pw-badge-recurring">Recurring problem</span>
         <span>${hotspot.recurringCount} reports in the last ${data.settings.recurringWindowDays} days</span>
       </div>`
    : `<div class="pw-popup-flag">
         <span class="pw-popup-badge pw-badge-steady">Below recurring threshold</span>
         <span>${hotspot.recurringCount} reports in the last ${data.settings.recurringWindowDays} days</span>
       </div>`;

  return `
    <div class="pw-popup">
      <div class="pw-popup-head">
        <div>
          <h4>${escapeHtml(hotspot.name)}</h4>
          <p>Community outage hotspot · last ${data.days} days</p>
        </div>
        <span class="pw-popup-score tone-${tone}">
          <strong>${hotspot.reliabilityScore}</strong>
          <small>${escapeHtml(hotspot.scoreLabel)}</small>
        </span>
      </div>
      <div class="pw-popup-body">
        <div class="pw-popup-grid">
          <div class="pw-popup-stat"><span>Outage reports</span><strong>${hotspot.totalOutages}</strong></div>
          <div class="pw-popup-stat"><span>Open now</span><strong>${hotspot.openOutages}</strong></div>
          <div class="pw-popup-stat"><span>Avg. duration</span><strong>${formatDuration(hotspot.avgDurationMinutes)}</strong></div>
          <div class="pw-popup-stat"><span>Voltage flags</span><strong>${
            latest ? (latest.abnormal ? 'Yes' : 'No') : '—'
          }</strong></div>
        </div>
        ${recurringLabel}
        <div class="pw-popup-sensor">
          <span class="pw-shape pw-shape-diamond" aria-hidden="true"></span>
          <div>
            ${
              latest
                ? `<strong>Latest verified sensor: ${formatVoltage(latest.voltage)} · ${voltageStatusLabel(latest.status)}</strong>
                   <small>${escapeHtml(latest.deviceId ?? 'Sensor station')} · ${formatRelative(latest.measuredAt)}</small>`
                : `<strong>No verified sensor station</strong>
                   <small>Readings from this community are community reports only</small>`
            }
          </div>
        </div>
        <p class="pw-popup-note">
          Circle markers represent community-submitted outage reports. Reports are unverified and can be
          triaged in the incident tracker.
        </p>
      </div>
    </div>
  `;
}

function manualPopup(report: MapManualVoltageReport): string {
  return `
    <div class="pw-popup">
      <div class="pw-popup-head pw-popup-head-manual">
        <div>
          <h4>${escapeHtml(report.communityName)}</h4>
          <p>Community voltage report · unverified</p>
        </div>
        <span class="pw-popup-kind">▲ Report</span>
      </div>
      <div class="pw-popup-body">
        <div class="pw-popup-voltage-row">
          <strong>${formatVoltage(report.voltage)}</strong>
          <span class="pw-popup-badge ${
            report.status === 'low' ? 'pw-badge-low' : 'pw-badge-high'
          }">${voltageStatusLabel(report.status)}</span>
        </div>
        <div class="pw-popup-grid">
          <div class="pw-popup-stat"><span>Deviation</span><strong>${report.deviationPct > 0 ? '+' : ''}${report.deviationPct.toFixed(1)}%</strong></div>
          <div class="pw-popup-stat"><span>Measured</span><strong>${formatDateTime(report.measuredAt)}</strong></div>
        </div>
        <p class="pw-popup-note">
          Submitted by a community member and flagged outside the configured limits
          (${report.abnormal ? 'needs investigation' : 'within normal range'}). This is not an
          independently verified measurement. Triangle markers show community voltage reports.
        </p>
      </div>
    </div>
  `;
}

function sensorPopup(sensor: MapSensorMarker): string {
  return `
    <div class="pw-popup">
      <div class="pw-popup-head pw-popup-head-sensor">
        <div>
          <h4>${escapeHtml(sensor.name)}</h4>
          <p>Verified sensor measurement · simulated IoT feed</p>
        </div>
        <span class="pw-popup-kind">◆ Sensor</span>
      </div>
      <div class="pw-popup-body">
        <div class="pw-popup-voltage-row">
          <strong>${formatVoltage(sensor.voltage)}</strong>
          <span class="pw-popup-badge ${
            sensor.status === 'normal'
              ? 'pw-badge-normal'
              : sensor.status === 'low'
                ? 'pw-badge-low'
                : 'pw-badge-high'
          }">${voltageStatusLabel(sensor.status)}</span>
        </div>
        <div class="pw-popup-grid">
          <div class="pw-popup-stat"><span>Deviation</span><strong>${sensor.deviationPct > 0 ? '+' : ''}${sensor.deviationPct.toFixed(1)}%</strong></div>
          <div class="pw-popup-stat"><span>Measured</span><strong>${formatRelative(sensor.measuredAt)}</strong></div>
        </div>
        <div class="pw-popup-sensor">
          <span class="pw-shape pw-shape-diamond" aria-hidden="true"></span>
          <div>
            <strong>${escapeHtml(sensor.deviceId ?? 'Sensor station')}</strong>
            <small>${formatDateTime(sensor.measuredAt)} · independently measured${sensor.abnormal ? ' · flagged for review' : ''}</small>
          </div>
        </div>
        <p class="pw-popup-note">
          Diamond markers represent verified sensor measurements from the simulated IoT feed. These are
          kept separate from community reports.
        </p>
      </div>
    </div>
  `;
}

export default function ReliabilityMap({ data, layers, focus }: ReliabilityMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const groupRef = useRef<L.LayerGroup | null>(null);
  const markersRef = useRef<Map<string, L.Marker>>(new Map());
  const resizeObserverRef = useRef<ResizeObserver | null>(null);

  // Initialise the Leaflet map once.
  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) return;

    const map = L.map(container, {
      center: data.pilot.center,
      zoom: data.pilot.zoom,
      zoomControl: false,
      scrollWheelZoom: true,
      attributionControl: true,
      minZoom: 10,
      maxZoom: 18,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors',
    }).addTo(map);

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    groupRef.current = group;
    markersRef.current = new Map();

    const invalidate = () => map.invalidateSize({ animate: false });
    const timer = window.setTimeout(invalidate, 60);
    window.addEventListener('resize', invalidate);
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => {
        map.invalidateSize({ animate: false });
      });
      observer.observe(container);
      resizeObserverRef.current = observer;
    }

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', invalidate);
      resizeObserverRef.current?.disconnect();
      resizeObserverRef.current = null;
      map.remove();
      mapRef.current = null;
      groupRef.current = null;
      markersRef.current.clear();
      const maybeContainer = container as unknown as { _leaflet_id?: number };
      if (maybeContainer && '_leaflet_id' in maybeContainer) {
        delete maybeContainer._leaflet_id;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Build / rebuild the marker layers whenever data or layer visibility changes.
  useEffect(() => {
    const map = mapRef.current;
    const group = groupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    markersRef.current.clear();

    if (layers.outages) {
      for (const hotspot of data.outageHotspots) {
        const size = Math.min(68, Math.max(44, 42 + hotspot.totalOutages * 2.5));
        const icon = L.divIcon({
          className: 'pw-marker',
          html: `
            <div class="hotspot-marker ${hotspot.recurring ? 'is-recurring' : ''}"
                 style="width:${size}px;height:${size}px">
              <span class="hotspot-count">${hotspot.totalOutages}</span>
              <span class="hotspot-label">reports</span>
            </div>
          `,
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2],
          popupAnchor: [0, -size / 2 + 6],
        });
        const marker = L.marker([hotspot.lat, hotspot.lng], {
          icon,
          zIndexOffset: 500 + hotspot.totalOutages * 4,
          keyboard: true,
          title: `${hotspot.name}: ${hotspot.totalOutages} outage reports`,
        })
          .bindPopup(hotspotPopup(hotspot, data), {
            className: 'pw-popup-container',
            maxWidth: 330,
            minWidth: 292,
            autoPanPadding: [28, 28],
          })
          .addTo(group);
        markersRef.current.set(`outage-${hotspot.communityId}`, marker);
      }
    }

    if (layers.manual) {
      const byCommunity = new Map<number, MapManualVoltageReport[]>();
      for (const report of data.manualVoltageReports) {
        const list = byCommunity.get(report.communityId) ?? [];
        list.push(report);
        byCommunity.set(report.communityId, list);
      }

      for (const [communityId, reports] of byCommunity) {
        reports.forEach((report, index) => {
          const [dx, dy] = ringOffset(index, reports.length, communityId);
          const icon = L.divIcon({
            className: 'pw-marker',
            html: `
              <div class="triangle-marker" title="Community voltage report (unverified): ${report.voltage} V">
                <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
                  <path d="M12 3.2 21.6 20.2H2.4L12 3.2Z" fill="#f59e0b" stroke="#ffffff" stroke-width="2.2" stroke-linejoin="round" />
                  <path d="M12 9.6v4.1" stroke="#7c2d12" stroke-width="1.8" stroke-linecap="round" />
                  <circle cx="12" cy="16.6" r="1.1" fill="#7c2d12" />
                </svg>
              </div>
            `,
            iconSize: [24, 24],
            iconAnchor: [12 - dx, 12 - dy],
            popupAnchor: [dx, dy - 14],
          });
          const marker = L.marker([report.lat, report.lng], {
            icon,
            zIndexOffset: 600,
            keyboard: true,
            title: `${report.communityName}: community voltage report ${report.voltage} V`,
          })
            .bindPopup(manualPopup(report), {
              className: 'pw-popup-container',
              maxWidth: 320,
              minWidth: 280,
              autoPanPadding: [28, 28],
            })
            .addTo(group);
          markersRef.current.set(`manual-${report.id}`, marker);
        });
      }
    }

    if (layers.sensors) {
      for (const sensor of data.sensorMarkers) {
        const icon = L.divIcon({
          className: 'pw-marker',
          html: `
            <div class="diamond-marker" title="Verified sensor measurement (simulated): ${sensor.voltage} V">
              <svg viewBox="0 0 28 28" width="28" height="28" aria-hidden="true">
                <rect x="6.2" y="6.2" width="15.6" height="15.6" rx="3"
                      transform="rotate(45 14 14)" fill="#2563eb" stroke="#ffffff" stroke-width="2.3" />
                <circle cx="14" cy="14" r="2.4" fill="#bfdbfe" />
              </svg>
              ${sensor.abnormal ? '<span class="marker-alert">!</span>' : ''}
            </div>
          `,
          iconSize: [28, 28],
          iconAnchor: [14, 14],
          popupAnchor: [0, -15],
        });
        const marker = L.marker([sensor.lat, sensor.lng], {
          icon,
          zIndexOffset: 650,
          keyboard: true,
          title: `${sensor.name}: verified sensor ${sensor.voltage} V`,
        })
          .bindPopup(sensorPopup(sensor), {
            className: 'pw-popup-container',
            maxWidth: 320,
            minWidth: 280,
            autoPanPadding: [28, 28],
          })
          .addTo(group);
        markersRef.current.set(`sensor-${sensor.communityId}`, marker);
      }
    }
  }, [data, layers]);

  // Fit to the pilot communities when the analysis period changes.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const points = data.communities.map((community) => [community.lat, community.lng] as [number, number]);
    if (points.length === 0) return;
    map.fitBounds(L.latLngBounds(points), { padding: [46, 46], maxZoom: 14 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.days]);

  // Fly to and open a hotspot popup when a community is chosen in the side panel.
  useEffect(() => {
    if (!focus) return;
    const map = mapRef.current;
    if (!map) return;
    const community = data.communities.find((item) => item.id === focus.communityId);
    if (!community) return;
    const marker =
      markersRef.current.get(`outage-${focus.communityId}`) ??
      markersRef.current.get(`sensor-${focus.communityId}`);

    map.flyTo(marker ? marker.getLatLng() : [community.lat, community.lng], 14, {
      duration: 0.55,
    });
    if (!marker) return;
    const timer = window.setTimeout(() => {
      if (mapRef.current) marker.openPopup();
    }, 420);
    return () => window.clearTimeout(timer);
  }, [focus, data.communities]);

  return (
    <div
      ref={containerRef}
      className="map-canvas"
      role="application"
      aria-label="Interactive map of community electricity reliability in Kumasi Metropolitan"
    />
  );
}
