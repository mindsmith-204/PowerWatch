export const DAY_MS = 24 * 60 * 60 * 1000;

const DEFAULT_SETTINGS = {
  voltage_nominal: '230',
  voltage_low: '207',
  voltage_high: '253',
  recurring_threshold: '3',
  recurring_window_days: '30',
};

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const mean = (values) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);
const round = (value, places = 1) => {
  if (value == null || Number.isNaN(value)) return null;
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
};

export function getSettings(db) {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const raw = { ...DEFAULT_SETTINGS };
  for (const row of rows) raw[row.key] = row.value;
  return {
    voltageNominal: Number(raw.voltage_nominal),
    voltageLow: Number(raw.voltage_low),
    voltageHigh: Number(raw.voltage_high),
    recurringThreshold: Number(raw.recurring_threshold),
    recurringWindowDays: Number(raw.recurring_window_days),
  };
}

export function classifyVoltage(voltage, settings) {
  let status = 'normal';
  if (voltage < settings.voltageLow) status = 'low';
  else if (voltage > settings.voltageHigh) status = 'high';
  return {
    status,
    abnormal: status !== 'normal',
    deviationPct: round(((voltage - settings.voltageNominal) / settings.voltageNominal) * 100, 1),
  };
}

export function formatReading(row, settings) {
  const classify = classifyVoltage(Number(row.voltage), settings);
  const verified = row.source === 'sensor';
  return {
    id: Number(row.id),
    communityId: Number(row.community_id),
    communityName: row.community_name,
    voltage: Number(row.voltage),
    measuredAt: row.measured_at,
    source: row.source,
    deviceId: row.device_id ?? null,
    notes: row.notes ?? null,
    createdAt: row.created_at,
    verified,
    verification:
      row.source === 'sensor'
        ? `Verified sensor measurement${row.device_id ? ` · ${row.device_id}` : ''} (simulated)`
        : 'Community report (unverified)',
    ...classify,
    limits: {
      nominal: settings.voltageNominal,
      low: settings.voltageLow,
      high: settings.voltageHigh,
    },
  };
}

export function formatOutage(row, now = new Date()) {
  const resolvedAt = row.resolved_at ?? null;
  const startedMs = Date.parse(row.started_at);
  let durationMinutes = null;
  if (resolvedAt) {
    durationMinutes = Math.max(0, Math.round((Date.parse(resolvedAt) - startedMs) / 60000));
  }
  return {
    id: Number(row.id),
    communityId: Number(row.community_id),
    communityName: row.community_name,
    district: row.district ?? null,
    lat: row.lat != null ? Number(row.lat) : null,
    lng: row.lng != null ? Number(row.lng) : null,
    startedAt: row.started_at,
    reportedAt: row.reported_at,
    isRestored: Boolean(row.is_restored),
    resolvedAt,
    status: row.status,
    description: row.description,
    reporterName: row.reporter_name ?? null,
    resolutionNote: row.resolution_note ?? null,
    investigationNote: row.investigation_note ?? null,
    durationMinutes,
    elapsedMinutes:
      !resolvedAt && startedMs <= now.getTime()
        ? Math.max(0, Math.round((now.getTime() - startedMs) / 60000))
        : null,
  };
}

function scoreLabel(score) {
  if (score >= 85) return 'Good';
  if (score >= 70) return 'Fair';
  if (score >= 50) return 'At risk';
  return 'Critical';
}

function reliabilityScore({ outages, avgDurationMinutes, abnormalRate, openOutages }) {
  const outagePenalty = Math.min(40, outages * 4);
  const durationHours = avgDurationMinutes ? avgDurationMinutes / 60 : 0;
  const durationPenalty = Math.min(25, durationHours * 2.2);
  const voltagePenalty = Math.min(20, abnormalRate * 25);
  const openPenalty = Math.min(15, openOutages * 4);
  const score = Math.round(clamp(100 - outagePenalty - durationPenalty - voltagePenalty - openPenalty, 0, 100));
  return { score, scoreLabel: scoreLabel(score) };
}

/**
 * Per-community roll-up used by the map, dashboard recurring list and topbar.
 */
export function getCommunityInsights(db, { days = 30, now = new Date() } = {}) {
  const settings = getSettings(db);
  const nowMs = now.getTime();
  const periodStartMs = nowMs - days * DAY_MS;
  const recurringStartMs = nowMs - settings.recurringWindowDays * DAY_MS;

  const communities = db.prepare('SELECT * FROM communities ORDER BY name').all();
  const outages = db
    .prepare(
      `SELECT id, community_id, started_at, reported_at, resolved_at, status
       FROM outage_reports`,
    )
    .all();
  const readings = db
    .prepare(
      `SELECT id, community_id, voltage, measured_at, source, device_id
       FROM voltage_readings`,
    )
    .all();

  // Bucket rows by community so each insight is a single pass.
  const outagesByCommunity = new Map();
  for (const row of outages) {
    const key = Number(row.community_id);
    if (!outagesByCommunity.has(key)) outagesByCommunity.set(key, []);
    outagesByCommunity.get(key).push(row);
  }
  const readingsByCommunity = new Map();
  for (const row of readings) {
    const key = Number(row.community_id);
    if (!readingsByCommunity.has(key)) readingsByCommunity.set(key, []);
    readingsByCommunity.get(key).push(row);
  }

  const insights = communities.map((community) => {
    const id = Number(community.id);
    const communityOutages = outagesByCommunity.get(id) ?? [];
    const communityReadings = readingsByCommunity.get(id) ?? [];

    const periodOutages = communityOutages.filter((row) => {
      const ms = Date.parse(row.started_at);
      return ms >= periodStartMs && ms <= nowMs + 5 * 60000;
    });
    const openOutages = communityOutages.filter((row) => row.status !== 'Resolved').length;
    const recurringCount = communityOutages.filter((row) => {
      const ms = Date.parse(row.started_at);
      return ms >= recurringStartMs && ms <= nowMs + 5 * 60000;
    }).length;

    const resolvedDurations = periodOutages
      .filter((row) => row.resolved_at)
      .map((row) => Math.max(0, (Date.parse(row.resolved_at) - Date.parse(row.started_at)) / 60000));
    const avgDurationRaw = mean(resolvedDurations);

    const periodReadings = communityReadings.filter((row) => {
      const ms = Date.parse(row.measured_at);
      return ms >= periodStartMs && ms <= nowMs + 5 * 60000;
    });
    const classified = periodReadings.map((row) => ({
      ...row,
      ...classifyVoltage(Number(row.voltage), settings),
    }));
    const abnormalReadings = classified.filter((row) => row.abnormal);
    const manualAbnormalCount = abnormalReadings.filter((row) => row.source === 'manual').length;
    const sensorAbnormalCount = abnormalReadings.filter((row) => row.source === 'sensor').length;
    const abnormalRate = periodReadings.length ? abnormalReadings.length / periodReadings.length : 0;

    const sensorReadings = communityReadings
      .filter((row) => row.source === 'sensor')
      .sort((a, b) => Date.parse(b.measured_at) - Date.parse(a.measured_at));
    let latestSensor = null;
    if (sensorReadings[0]) {
      const latest = sensorReadings[0];
      const classifiedLatest = classifyVoltage(Number(latest.voltage), settings);
      latestSensor = {
        id: Number(latest.id),
        voltage: Number(latest.voltage),
        measuredAt: latest.measured_at,
        deviceId: latest.device_id ?? community.sensor_device_id ?? null,
        ...classifiedLatest,
      };
    }

    const latestReadingAt = periodReadings.reduce((latest, row) => {
      return !latest || Date.parse(row.measured_at) > Date.parse(latest) ? row.measured_at : latest;
    }, null);

    const lastIncidentAt = communityOutages.reduce((latest, row) => {
      return !latest || Date.parse(row.reported_at) > Date.parse(latest) ? row.reported_at : latest;
    }, null);

    const avgDurationMinutes = avgDurationRaw != null ? Math.round(avgDurationRaw) : null;
    const { score, scoreLabel: label } = reliabilityScore({
      outages: periodOutages.length,
      avgDurationMinutes,
      abnormalRate,
      openOutages,
    });

    return {
      id,
      name: community.name,
      district: community.district,
      region: community.region,
      lat: Number(community.lat),
      lng: Number(community.lng),
      population: Number(community.population),
      sensorDeviceId: community.sensor_device_id ?? null,
      totalOutages: periodOutages.length,
      openOutages,
      recurringCount,
      recurring: recurringCount >= settings.recurringThreshold,
      avgDurationMinutes,
      resolvedOutages: resolvedDurations.length,
      voltageReadings: periodReadings.length,
      voltageAbnormal: abnormalReadings.length,
      voltageLow: classified.filter((row) => row.status === 'low').length,
      voltageHigh: classified.filter((row) => row.status === 'high').length,
      abnormalRate: round(abnormalRate, 3),
      avgVoltage: round(mean(periodReadings.map((row) => Number(row.voltage))), 1),
      manualAbnormalCount,
      sensorAbnormalCount,
      latestSensor,
      latestReadingAt,
      lastIncidentAt,
      reliabilityScore: score,
      scoreLabel: label,
    };
  });

  insights.sort((a, b) => a.name.localeCompare(b.name));
  return { settings, insights, periodDays: days };
}

export function getDashboard(db, { days = 30, now = new Date() } = {}) {
  const settings = getSettings(db);
  const { insights } = getCommunityInsights(db, { days, now });
  const nowMs = now.getTime();
  const periodStartMs = nowMs - days * DAY_MS;
  const periodStartIso = new Date(periodStartMs).toISOString();

  const outageRows = db
    .prepare(
      `SELECT o.*, c.name AS community_name, c.district, c.lat, c.lng
       FROM outage_reports o
       JOIN communities c ON c.id = o.community_id
       ORDER BY o.reported_at DESC`,
    )
    .all();

  const periodOutages = outageRows.filter((row) => {
    const ms = Date.parse(row.started_at);
    return ms >= periodStartMs && ms <= nowMs + 5 * 60000;
  });

  const resolvedInPeriod = periodOutages.filter((row) => row.resolved_at);
  const periodDurations = resolvedInPeriod.map((row) =>
    Math.max(0, (Date.parse(row.resolved_at) - Date.parse(row.started_at)) / 60000),
  );

  const affectedCommunities = new Set(periodOutages.map((row) => Number(row.community_id))).size;
  const openIncidents = outageRows.filter((row) => row.status !== 'Resolved');
  const reportedCount = openIncidents.filter((row) => row.status === 'Reported').length;
  const investigatingCount = openIncidents.filter((row) => row.status === 'Under investigation').length;

  // Voltage roll-up for the period.
  const readingRows = db
    .prepare(
      `SELECT v.*, c.name AS community_name
       FROM voltage_readings v
       JOIN communities c ON c.id = v.community_id
       WHERE v.measured_at >= ?`,
    )
    .all(periodStartIso);
  const classified = readingRows.map((row) => ({
    ...row,
    ...formatReading(row, settings),
  }));
  const abnormal = classified.filter((row) => row.abnormal);
  const sensorReadings = classified.filter((row) => row.source === 'sensor');
  const manualReadings = classified.filter((row) => row.source === 'manual');
  const sensorAbnormal = sensorReadings.filter((row) => row.abnormal).length;
  const manualAbnormal = manualReadings.filter((row) => row.abnormal).length;

  // Daily trend: generate every date between the period start and today (UTC = Accra time).
  const todayStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const firstDay = todayStart - (days - 1) * DAY_MS;
  const dayKeys = [];
  for (let i = 0; i < days; i += 1) {
    dayKeys.push(new Date(firstDay + i * DAY_MS).toISOString().slice(0, 10));
  }
  const dayIndex = new Map(dayKeys.map((key, index) => [key, index]));
  const dailyTrend = dayKeys.map((date) => ({ date, reported: 0, resolved: 0 }));

  for (const row of periodOutages) {
    const key = row.started_at.slice(0, 10);
    const index = dayIndex.get(key);
    if (index != null) dailyTrend[index].reported += 1;
  }
  for (const row of outageRows) {
    if (!row.resolved_at) continue;
    const key = row.resolved_at.slice(0, 10);
    const index = dayIndex.get(key);
    if (index != null) dailyTrend[index].resolved += 1;
  }

  const statusBreakdown = [
    { status: 'Reported', count: 0 },
    { status: 'Under investigation', count: 0 },
    { status: 'Resolved', count: 0 },
  ];
  for (const row of periodOutages) {
    const entry = statusBreakdown.find((item) => item.status === row.status);
    if (entry) entry.count += 1;
  }

  const outagesByCommunity = [...insights]
    .map((item) => ({
      communityId: item.id,
      name: item.name,
      totalOutages: item.totalOutages,
      openOutages: item.openOutages,
      recurring: item.recurring,
      avgDurationMinutes: item.avgDurationMinutes,
      reliabilityScore: item.reliabilityScore,
      scoreLabel: item.scoreLabel,
    }))
    .sort((a, b) => b.totalOutages - a.totalOutages || a.name.localeCompare(b.name));

  const recurringCommunities = insights
    .filter((item) => item.recurring)
    .sort((a, b) => b.totalOutages - a.totalOutages || a.reliabilityScore - b.reliabilityScore)
    .map((item) => ({
      id: item.id,
      name: item.name,
      recurringCount: item.recurringCount,
      totalOutages: item.totalOutages,
      openOutages: item.openOutages,
      avgDurationMinutes: item.avgDurationMinutes,
      abnormalRate: item.abnormalRate,
      voltageAbnormal: item.voltageAbnormal,
      reliabilityScore: item.reliabilityScore,
      scoreLabel: item.scoreLabel,
      latestSensor: item.latestSensor,
    }));

  const recentIncidents = outageRows.slice(0, 6).map((row) => formatOutage(row, now));

  const voltageSnapshot = db
    .prepare(
      `SELECT v.*, c.name AS community_name
       FROM voltage_readings v
       JOIN communities c ON c.id = v.community_id
       WHERE v.source = 'sensor'
       ORDER BY v.measured_at DESC
       LIMIT 4`,
    )
    .all()
    .map((row) => formatReading(row, settings));

  const avgDuration = mean(periodDurations);
  const avgScore = round(mean(insights.map((item) => item.reliabilityScore)), 0);

  return {
    generatedAt: now.toISOString(),
    days,
    settings,
    summary: {
      totalOutages: periodOutages.length,
      affectedCommunities,
      totalCommunities: insights.length,
      openIncidents: openIncidents.length,
      reportedCount,
      investigatingCount,
      resolvedInPeriod: resolvedInPeriod.length,
      avgDurationMinutes: avgDuration != null ? Math.round(avgDuration) : null,
      recurringCommunities: recurringCommunities.length,
      voltageReadings: classified.length,
      voltageAbnormal: abnormal.length,
      voltageAbnormalRate: classified.length ? round(abnormal.length / classified.length, 3) : 0,
      lowVoltageCount: classified.filter((row) => row.status === 'low').length,
      highVoltageCount: classified.filter((row) => row.status === 'high').length,
      sensorReadings: sensorReadings.length,
      sensorAbnormal,
      manualReadings: manualReadings.length,
      manualAbnormal,
      avgVoltage: round(mean(classified.map((row) => Number(row.voltage))), 1),
      avgReliabilityScore: avgScore,
    },
    dailyTrend,
    statusBreakdown,
    outagesByCommunity,
    recurringCommunities,
    recentIncidents,
    voltageSnapshot,
  };
}

export function getMapData(db, { days = 30, now = new Date() } = {}) {
  const settings = getSettings(db);
  const { insights } = getCommunityInsights(db, { days, now });
  const periodStartIso = new Date(now.getTime() - days * DAY_MS).toISOString();

  const outageHotspots = insights
    .filter((item) => item.totalOutages > 0 || item.openOutages > 0)
    .map((item) => ({
      communityId: item.id,
      name: item.name,
      lat: item.lat,
      lng: item.lng,
      totalOutages: item.totalOutages,
      openOutages: item.openOutages,
      recurring: item.recurring,
      recurringCount: item.recurringCount,
      avgDurationMinutes: item.avgDurationMinutes,
      reliabilityScore: item.reliabilityScore,
      scoreLabel: item.scoreLabel,
      latestSensor: item.latestSensor,
    }));

  const manualRows = db
    .prepare(
      `SELECT v.*, c.name AS community_name, c.lat, c.lng
       FROM voltage_readings v
       JOIN communities c ON c.id = v.community_id
       WHERE v.source = 'manual' AND v.measured_at >= ?
       ORDER BY v.measured_at DESC`,
    )
    .all(periodStartIso);

  const manualVoltageReports = manualRows
    .map((row) => ({ ...formatReading(row, settings), lat: Number(row.lat), lng: Number(row.lng) }))
    .filter((row) => row.abnormal)
    .slice(0, 40)
    .map((row) => ({
      id: row.id,
      communityId: row.communityId,
      communityName: row.communityName,
      lat: row.lat,
      lng: row.lng,
      voltage: row.voltage,
      measuredAt: row.measuredAt,
      status: row.status,
      abnormal: row.abnormal,
      deviationPct: row.deviationPct,
      source: 'manual',
      verified: false,
      verification: row.verification,
    }));

  const sensorMarkers = insights
    .filter((item) => item.latestSensor)
    .map((item) => ({
      communityId: item.id,
      name: item.name,
      lat: item.lat,
      lng: item.lng,
      deviceId: item.latestSensor.deviceId,
      voltage: item.latestSensor.voltage,
      measuredAt: item.latestSensor.measuredAt,
      status: item.latestSensor.status,
      abnormal: item.latestSensor.abnormal,
      deviationPct: item.latestSensor.deviationPct,
      source: 'sensor',
      verified: true,
    }));

  const totalOpen = insights.reduce((sum, item) => sum + item.openOutages, 0);
  const centerLat = mean(insights.map((item) => item.lat)) ?? 6.685;
  const centerLng = mean(insights.map((item) => item.lng)) ?? -1.61;

  return {
    generatedAt: now.toISOString(),
    days,
    settings,
    pilot: {
      name: 'Kumasi Metropolitan',
      region: 'Ashanti Region',
      center: [round(centerLat, 5), round(centerLng, 5)],
      zoom: 13,
    },
    communities: insights,
    outageHotspots,
    manualVoltageReports,
    sensorMarkers,
    stats: {
      communities: insights.length,
      openIncidents: totalOpen,
      recurringCommunities: insights.filter((item) => item.recurring).length,
      sensorStations: insights.filter((item) => item.sensorDeviceId).length,
      sensorMarkers: sensorMarkers.length,
      manualAbnormalReports: manualVoltageReports.length,
      communitiesWithAbnormalities: insights.filter((item) => item.voltageAbnormal > 0).length,
    },
  };
}

export function getVoltageSummary(rows, settings) {
  const classified = rows.map((row) => formatReading(row, settings));
  const abnormal = classified.filter((row) => row.abnormal);
  const sensor = classified.filter((row) => row.source === 'sensor');
  const manual = classified.filter((row) => row.source === 'manual');
  return {
    total: classified.length,
    abnormal: abnormal.length,
    low: classified.filter((row) => row.status === 'low').length,
    high: classified.filter((row) => row.status === 'high').length,
    normal: classified.filter((row) => row.status === 'normal').length,
    abnormalRate: classified.length ? round(abnormal.length / classified.length, 3) : 0,
    sensorTotal: sensor.length,
    sensorAbnormal: sensor.filter((row) => row.abnormal).length,
    manualTotal: manual.length,
    manualAbnormal: manual.filter((row) => row.abnormal).length,
    avgVoltage: round(mean(classified.map((row) => Number(row.voltage))), 1),
  };
}
