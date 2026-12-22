import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { getDb, ROOT_DIR } from './db.js';
import { resetAndSeed, COMMUNITIES, sampleSensorVoltage } from './seed.js';
import {
  DAY_MS,
  classifyVoltage,
  formatOutage,
  formatReading,
  getDashboard,
  getMapData,
  getSettings,
  getVoltageSummary,
} from './analytics.js';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));

const db = getDb();

const STATUSES = ['Reported', 'Under investigation', 'Resolved'];
const MAX_FUTURE_MS = 15 * 60 * 1000;
const MAX_AGE_DAYS = 180;

class HttpError extends Error {
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

const route = (handler) => (req, res, next) => {
  try {
    handler(req, res, next);
  } catch (error) {
    next(error);
  }
};

const queryValue = (value) => {
  if (typeof value === 'string') return value.trim();
  if (Array.isArray(value) && typeof value[0] === 'string') return value[0].trim();
  return '';
};

function parseIntParam(value, { name, fallback = null, min = 0, max = Number.MAX_SAFE_INTEGER }) {
  const raw = queryValue(value);
  if (raw === '') return fallback;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new HttpError(400, `${name} must be a whole number between ${min} and ${max}.`);
  }
  return parsed;
}

function parseDays(value, fallback = 30) {
  return parseIntParam(value, { name: 'days', fallback, min: 1, max: 365 });
}

function isPastLimit(isoMs) {
  return isoMs > Date.now() + MAX_FUTURE_MS;
}

function isTooOld(isoMs) {
  return isoMs < Date.now() - MAX_AGE_DAYS * DAY_MS;
}

function communityExists(id) {
  return Boolean(db.prepare('SELECT id FROM communities WHERE id = ?').get(id));
}

function getOutageById(id) {
  const row = db
    .prepare(
      `SELECT o.*, c.name AS community_name, c.district, c.lat, c.lng
       FROM outage_reports o
       JOIN communities c ON c.id = o.community_id
       WHERE o.id = ?`,
    )
    .get(id);
  return row ? formatOutage(row) : null;
}

function getReadingById(id) {
  const settings = getSettings(db);
  const row = db
    .prepare(
      `SELECT v.*, c.name AS community_name
       FROM voltage_readings v
       JOIN communities c ON c.id = v.community_id
       WHERE v.id = ?`,
    )
    .get(id);
  return row ? formatReading(row, settings) : null;
}

// ---------------------------------------------------------------------------
// Health & reference data
// ---------------------------------------------------------------------------

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    app: 'PowerWatch API',
    version: '1.0.0',
    time: new Date().toISOString(),
  });
});

app.get(
  '/api/communities',
  route((_req, res) => {
    const rows = db.prepare('SELECT * FROM communities ORDER BY name').all();
    const sensorProfiles = new Map(COMMUNITIES.map((item) => [item.name, item.sensor]));
    res.json({
      items: rows.map((row) => ({
        id: Number(row.id),
        name: row.name,
        district: row.district,
        region: row.region,
        lat: Number(row.lat),
        lng: Number(row.lng),
        population: Number(row.population),
        sensorDeviceId: row.sensor_device_id ?? null,
        hasSensor: Boolean(row.sensor_device_id),
        sensorProfile: sensorProfiles.get(row.name)
          ? {
              deviceId: sensorProfiles.get(row.name).deviceId,
              anomalyRate: sensorProfiles.get(row.name).anomalyRate,
            }
          : null,
      })),
    });
  }),
);

// ---------------------------------------------------------------------------
// Analytics
// ---------------------------------------------------------------------------

app.get(
  '/api/dashboard',
  route((req, res) => {
    const days = parseDays(req.query.days ?? 30);
    res.json(getDashboard(db, { days }));
  }),
);

app.get(
  '/api/map',
  route((req, res) => {
    const days = parseDays(req.query.days ?? 30);
    res.json(getMapData(db, { days }));
  }),
);

// ---------------------------------------------------------------------------
// Outage reporting & incident tracking
// ---------------------------------------------------------------------------

app.get(
  '/api/outages',
  route((req, res) => {
    const status = queryValue(req.query.status);
    if (status && !STATUSES.includes(status)) {
      throw new HttpError(400, `status must be one of: ${STATUSES.join(', ')}.`);
    }
    const communityId = parseIntParam(req.query.communityId, {
      name: 'communityId',
      fallback: null,
      min: 1,
    });
    const days = parseIntParam(req.query.days, {
      name: 'days',
      fallback: null,
      min: 1,
      max: 365,
    });
    const limit = parseIntParam(req.query.limit, {
      name: 'limit',
      fallback: 250,
      min: 1,
      max: 500,
    });
    const search = queryValue(req.query.q).toLowerCase();

    const now = new Date();
    const nowMs = now.getTime();
    const rows = db
      .prepare(
        `SELECT o.*, c.name AS community_name, c.district, c.lat, c.lng
         FROM outage_reports o
         JOIN communities c ON c.id = o.community_id
         ORDER BY o.reported_at DESC, o.id DESC`,
      )
      .all();

    const baseFiltered = rows.filter((row) => {
      if (communityId != null && Number(row.community_id) !== communityId) return false;
      if (days != null) {
        const startedMs = Date.parse(row.started_at);
        if (Number.isNaN(startedMs) || startedMs < nowMs - days * DAY_MS) return false;
      }
      if (search) {
        const haystack = `${row.community_name} ${row.description} ${row.reporter_name ?? ''}`.toLowerCase();
        if (!haystack.includes(search)) return false;
      }
      return true;
    });

    const counts = {
      All: baseFiltered.length,
      Reported: 0,
      'Under investigation': 0,
      Resolved: 0,
    };
    for (const row of baseFiltered) counts[row.status] += 1;

    const filtered = status ? baseFiltered.filter((row) => row.status === status) : baseFiltered;
    const items = filtered.slice(0, limit).map((row) => formatOutage(row, now));

    res.json({
      items,
      total: filtered.length,
      counts,
      limit,
      now: now.toISOString(),
    });
  }),
);

app.get(
  '/api/outages/:id',
  route((req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) throw new HttpError(400, 'Invalid incident id.');
    const item = getOutageById(id);
    if (!item) throw new HttpError(404, 'Incident not found.');
    res.json({ item });
  }),
);

app.post(
  '/api/outages',
  route((req, res) => {
    const body = req.body ?? {};
    const fields = {};
    const now = new Date();
    const nowMs = now.getTime();

    const communityId = Number(body.communityId);
    if (!Number.isInteger(communityId) || communityId < 1) {
      fields.communityId = 'Select a community or location.';
    } else if (!communityExists(communityId)) {
      fields.communityId = 'The selected community is not part of the pilot area.';
    }

    let startedMs = NaN;
    if (typeof body.startedAt !== 'string' || body.startedAt.trim() === '') {
      fields.startedAt = 'Enter the date and time the interruption started.';
    } else {
      startedMs = Date.parse(body.startedAt);
      if (Number.isNaN(startedMs)) {
        fields.startedAt = 'Enter a valid date and time.';
      } else if (isPastLimit(startedMs)) {
        fields.startedAt = 'The interruption start time cannot be in the future.';
      } else if (isTooOld(startedMs)) {
        fields.startedAt = 'Start time cannot be more than 180 days in the past.';
      }
    }

    if (body.isRestored != null && typeof body.isRestored !== 'boolean') {
      fields.isRestored = 'Choose whether electricity has been restored.';
    }
    const isRestored = body.isRestored === true;

    const description = typeof body.description === 'string' ? body.description.trim() : '';
    if (description.length < 10) {
      fields.description = 'Add a brief description (at least 10 characters).';
    } else if (description.length > 600) {
      fields.description = 'Description must be 600 characters or fewer.';
    }

    let reporterName = null;
    if (body.reporterName != null && body.reporterName !== '') {
      if (typeof body.reporterName !== 'string') {
        fields.reporterName = 'Enter a valid name.';
      } else {
        reporterName = body.reporterName.trim();
        if (reporterName.length > 80) {
          fields.reporterName = 'Name must be 80 characters or fewer.';
        }
        if (reporterName.length === 0) reporterName = null;
      }
    }

    if (Object.keys(fields).length > 0) {
      throw new HttpError(400, 'Please fix the highlighted fields.', fields);
    }

    const reportedAt = now.toISOString();
    const resolvedAt = isRestored ? reportedAt : null;
    const status = isRestored ? 'Resolved' : 'Reported';
    const resolutionNote = isRestored ? 'Reported as restored by the community member.' : null;

    const result = db
      .prepare(
        `INSERT INTO outage_reports
           (community_id, started_at, reported_at, is_restored, resolved_at, status,
            description, reporter_name, resolution_note, investigation_note)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
      )
      .run(
        communityId,
        new Date(startedMs).toISOString(),
        reportedAt,
        isRestored ? 1 : 0,
        resolvedAt,
        status,
        description,
        reporterName,
        resolutionNote,
      );

    const item = getOutageById(Number(result.lastInsertRowid));
    res.status(201).json({ item });
  }),
);

app.patch(
  '/api/outages/:id/status',
  route((req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) throw new HttpError(400, 'Invalid incident id.');
    const row = db.prepare('SELECT * FROM outage_reports WHERE id = ?').get(id);
    if (!row) throw new HttpError(404, 'Incident not found.');

    const body = req.body ?? {};
    const status = body.status;
    if (!STATUSES.includes(status)) {
      throw new HttpError(400, `status must be one of: ${STATUSES.join(', ')}.`);
    }
    if (status === row.status) {
      throw new HttpError(400, `Incident is already marked as "${status}".`);
    }
    const note = typeof body.note === 'string' ? body.note.trim() : '';
    if (note.length > 300) {
      throw new HttpError(400, 'Note must be 300 characters or fewer.', {
        note: 'Note must be 300 characters or fewer.',
      });
    }

    const nowIso = new Date().toISOString();

    if (status === 'Under investigation') {
      if (row.status === 'Resolved') {
        throw new HttpError(
          409,
          'Reopen this incident before starting an investigation.',
        );
      }
      db.prepare(
        `UPDATE outage_reports
         SET status = 'Under investigation', is_restored = 0, resolved_at = NULL,
             investigation_note = ?, resolution_note = NULL
         WHERE id = ?`,
      ).run(note || 'Investigation opened.', id);
    } else if (status === 'Resolved') {
      db.prepare(
        `UPDATE outage_reports
         SET status = 'Resolved', is_restored = 1, resolved_at = ?, resolution_note = ?
         WHERE id = ?`,
      ).run(nowIso, note || 'Marked as resolved in the incident tracker.', id);
    } else if (status === 'Reported') {
      // Reopening / returning an incident to the reported state.
      db.prepare(
        `UPDATE outage_reports
         SET status = 'Reported', is_restored = 0, resolved_at = NULL,
             resolution_note = NULL, investigation_note = NULL
         WHERE id = ?`,
      ).run(id);
    }

    res.json({ item: getOutageById(id) });
  }),
);

// ---------------------------------------------------------------------------
// Voltage readings
// ---------------------------------------------------------------------------

app.get(
  '/api/voltage',
  route((req, res) => {
    const now = new Date();
    const nowMs = now.getTime();
    const days = parseDays(req.query.days ?? 30);
    const communityId = parseIntParam(req.query.communityId, {
      name: 'communityId',
      fallback: null,
      min: 1,
    });
    const source = queryValue(req.query.source) || 'all';
    if (!['all', 'manual', 'sensor'].includes(source)) {
      throw new HttpError(400, 'source must be one of: all, manual, sensor.');
    }
    const flaggedRaw = queryValue(req.query.flagged);
    if (flaggedRaw && !['true', 'false'].includes(flaggedRaw)) {
      throw new HttpError(400, 'flagged must be true or false.');
    }
    const flagged = flaggedRaw === 'true' ? true : flaggedRaw === 'false' ? false : null;
    const limit = parseIntParam(req.query.limit, {
      name: 'limit',
      fallback: 100,
      min: 1,
      max: 300,
    });

    const settings = getSettings(db);
    const periodStartIso = new Date(nowMs - days * DAY_MS).toISOString();
    const conditions = ['v.measured_at >= ?'];
    const params = [periodStartIso];
    if (communityId != null) {
      conditions.push('v.community_id = ?');
      params.push(communityId);
    }

    const rows = db
      .prepare(
        `SELECT v.*, c.name AS community_name
         FROM voltage_readings v
         JOIN communities c ON c.id = v.community_id
         WHERE ${conditions.join(' AND ')}
         ORDER BY v.measured_at DESC, v.id DESC`,
      )
      .all(...params);

    const summary = getVoltageSummary(rows, settings);
    let filtered = rows.map((row) => formatReading(row, settings));
    if (source !== 'all') filtered = filtered.filter((item) => item.source === source);
    if (flagged != null) filtered = filtered.filter((item) => item.abnormal === flagged);

    res.json({
      items: filtered.slice(0, limit),
      total: filtered.length,
      limit,
      summary,
      settings,
      days,
      now: now.toISOString(),
    });
  }),
);

app.post(
  '/api/voltage',
  route((req, res) => {
    const body = req.body ?? {};
    const fields = {};
    const now = new Date();
    const nowMs = now.getTime();
    const settings = getSettings(db);

    const communityId = Number(body.communityId);
    if (!Number.isInteger(communityId) || communityId < 1) {
      fields.communityId = 'Select a community or location.';
    } else if (!communityExists(communityId)) {
      fields.communityId = 'The selected community is not part of the pilot area.';
    }

    const voltage = typeof body.voltage === 'number' ? body.voltage : Number(body.voltage);
    if (body.voltage === '' || body.voltage == null || !Number.isFinite(voltage)) {
      fields.voltage = 'Enter the voltage reading in volts.';
    } else if (voltage < 50 || voltage > 400) {
      fields.voltage = 'Voltage must be between 50 V and 400 V.';
    }

    let measuredMs = NaN;
    if (typeof body.measuredAt !== 'string' || body.measuredAt.trim() === '') {
      fields.measuredAt = 'Enter the date and time of measurement.';
    } else {
      measuredMs = Date.parse(body.measuredAt);
      if (Number.isNaN(measuredMs)) {
        fields.measuredAt = 'Enter a valid date and time.';
      } else if (isPastLimit(measuredMs)) {
        fields.measuredAt = 'Measurement time cannot be in the future.';
      } else if (isTooOld(measuredMs)) {
        fields.measuredAt = 'Measurement date cannot be more than 180 days in the past.';
      }
    }

    let notes = null;
    if (body.notes != null && body.notes !== '') {
      if (typeof body.notes !== 'string') {
        fields.notes = 'Enter valid notes.';
      } else {
        notes = body.notes.trim();
        if (notes.length > 240) fields.notes = 'Notes must be 240 characters or fewer.';
        if (notes.length === 0) notes = null;
      }
    }

    if (Object.keys(fields).length > 0) {
      throw new HttpError(400, 'Please fix the highlighted fields.', fields);
    }

    const measuredAt = new Date(measuredMs).toISOString();
    const result = db
      .prepare(
        `INSERT INTO voltage_readings
           (community_id, voltage, measured_at, source, device_id, notes, created_at)
         VALUES (?, ?, ?, 'manual', NULL, ?, ?)`,
      )
      .run(communityId, Math.round(voltage * 10) / 10, measuredAt, notes, now.toISOString());

    const item = getReadingById(Number(result.lastInsertRowid));
    const classification = classifyVoltage(item.voltage, settings);
    res.status(201).json({
      item,
      message: classification.abnormal
        ? `Reading flagged as ${classification.status === 'low' ? 'low' : 'high'} voltage and queued for review.`
        : 'Reading recorded within the normal voltage range.',
    });
  }),
);

app.post(
  '/api/voltage/simulate',
  route((req, res) => {
    const body = req.body ?? {};
    const settings = getSettings(db);
    const sensorCommunities = db
      .prepare(
        `SELECT * FROM communities WHERE sensor_device_id IS NOT NULL ORDER BY name`,
      )
      .all();
    if (sensorCommunities.length === 0) {
      throw new HttpError(409, 'No sensor stations are configured.');
    }

    let community;
    if (body.communityId != null && body.communityId !== '' && body.communityId !== 'random') {
      const id = Number(body.communityId);
      if (!Number.isInteger(id)) throw new HttpError(400, 'Invalid community id.');
      community = sensorCommunities.find((row) => Number(row.id) === id);
      if (!community) {
        throw new HttpError(400, 'The selected community does not have a sensor station.');
      }
    } else {
      community = sensorCommunities[Math.floor(Math.random() * sensorCommunities.length)];
    }

    const profile = COMMUNITIES.find((item) => item.name === community.name)?.sensor;
    if (!profile) throw new HttpError(409, 'Sensor profile is not configured for this community.');

    const voltage = sampleSensorVoltage(profile, settings);
    const nowIso = new Date().toISOString();
    const result = db
      .prepare(
        `INSERT INTO voltage_readings
           (community_id, voltage, measured_at, source, device_id, notes, created_at)
         VALUES (?, ?, ?, 'sensor', ?, 'Simulated sensor transmission', ?)`,
      )
      .run(Number(community.id), voltage, nowIso, profile.deviceId, nowIso);

    const item = getReadingById(Number(result.lastInsertRowid));
    res.status(201).json({
      item,
      message: item.abnormal
        ? `Simulated sensor reading from ${item.communityName} flagged as ${item.status} voltage.`
        : `Simulated sensor reading from ${item.communityName} received and within limits.`,
    });
  }),
);

// ---------------------------------------------------------------------------
// Settings & demo utilities
// ---------------------------------------------------------------------------

app.get(
  '/api/settings',
  route((_req, res) => {
    res.json({ settings: getSettings(db) });
  }),
);

app.put(
  '/api/settings',
  route((req, res) => {
    const body = req.body ?? {};
    const fields = {};
    const numeric = {};
    const specs = [
      ['voltageNominal', 'Nominal voltage'],
      ['voltageLow', 'Lower voltage limit'],
      ['voltageHigh', 'Upper voltage limit'],
    ];
    for (const [key, label] of specs) {
      const value = Number(body[key]);
      if (body[key] == null || body[key] === '' || !Number.isFinite(value)) {
        fields[key] = `${label} must be a number.`;
      } else {
        numeric[key] = value;
      }
    }
    if (!fields.voltageNominal && (numeric.voltageNominal < 100 || numeric.voltageNominal > 300)) {
      fields.voltageNominal = 'Nominal voltage must be between 100 V and 300 V.';
    }
    if (!fields.voltageLow && (numeric.voltageLow < 50 || numeric.voltageLow > 399)) {
      fields.voltageLow = 'Lower limit must be between 50 V and 399 V.';
    }
    if (!fields.voltageHigh && (numeric.voltageHigh < 51 || numeric.voltageHigh > 400)) {
      fields.voltageHigh = 'Upper limit must be between 51 V and 400 V.';
    }
    if (
      !fields.voltageNominal &&
      !fields.voltageLow &&
      !(numeric.voltageLow < numeric.voltageNominal)
    ) {
      fields.voltageLow = 'Lower limit must be below the nominal voltage.';
    }
    if (
      !fields.voltageNominal &&
      !fields.voltageHigh &&
      !(numeric.voltageHigh > numeric.voltageNominal)
    ) {
      fields.voltageHigh = 'Upper limit must be above the nominal voltage.';
    }
    if (
      !fields.voltageLow &&
      !fields.voltageHigh &&
      !(numeric.voltageLow < numeric.voltageHigh)
    ) {
      fields.voltageLow = 'Lower limit must be below the upper limit.';
    }

    const threshold = Number(body.recurringThreshold);
    if (
      body.recurringThreshold == null ||
      body.recurringThreshold === '' ||
      !Number.isInteger(threshold) ||
      threshold < 1 ||
      threshold > 20
    ) {
      fields.recurringThreshold = 'Recurring threshold must be a whole number from 1 to 20.';
    }
    const windowDays = Number(body.recurringWindowDays);
    if (
      body.recurringWindowDays == null ||
      body.recurringWindowDays === '' ||
      !Number.isInteger(windowDays) ||
      windowDays < 1 ||
      windowDays > 180
    ) {
      fields.recurringWindowDays = 'Window must be a whole number from 1 to 180 days.';
    }

    if (Object.keys(fields).length > 0) {
      throw new HttpError(400, 'Please fix the highlighted settings.', fields);
    }

    const upsert = db.prepare(
      `INSERT INTO settings (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    );
    db.exec('BEGIN');
    try {
      upsert.run('voltage_nominal', String(numeric.voltageNominal));
      upsert.run('voltage_low', String(numeric.voltageLow));
      upsert.run('voltage_high', String(numeric.voltageHigh));
      upsert.run('recurring_threshold', String(threshold));
      upsert.run('recurring_window_days', String(windowDays));
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }

    res.json({
      settings: getSettings(db),
      message: 'Settings saved. Flags and analytics have been recalculated.',
    });
  }),
);

app.get(
  '/api/export',
  route((req, res) => {
    const settings = getSettings(db);
    const communities = db
      .prepare('SELECT * FROM communities ORDER BY name')
      .all()
      .map((row) => ({
        id: Number(row.id),
        name: row.name,
        district: row.district,
        region: row.region,
        lat: Number(row.lat),
        lng: Number(row.lng),
        population: Number(row.population),
        sensorDeviceId: row.sensor_device_id ?? null,
      }));
    const outages = db
      .prepare(
        `SELECT o.*, c.name AS community_name, c.district, c.lat, c.lng
         FROM outage_reports o JOIN communities c ON c.id = o.community_id
         ORDER BY o.reported_at DESC`,
      )
      .all()
      .map((row) => formatOutage(row));
    const voltageReadings = db
      .prepare(
        `SELECT v.*, c.name AS community_name
         FROM voltage_readings v JOIN communities c ON c.id = v.community_id
         ORDER BY v.measured_at DESC`,
      )
      .all()
      .map((row) => formatReading(row, settings));

    const payload = {
      exportedAt: new Date().toISOString(),
      application: 'PowerWatch 1.0',
      note: 'Prototype dataset from the Kumasi Metropolitan pilot. Sensor readings are simulated.',
      settings,
      communities,
      outageReports: outages,
      voltageReadings,
    };

    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="powerwatch-export-${stamp}.json"`);
    res.send(JSON.stringify(payload, null, 2));
  }),
);

app.post(
  '/api/demo/reset',
  route((_req, res) => {
    resetAndSeed(db);
    res.json({
      ok: true,
      message: 'Demo data has been reset to the original simulated dataset.',
      settings: getSettings(db),
    });
  }),
);

// ---------------------------------------------------------------------------
// Errors & static frontend (production build)
// ---------------------------------------------------------------------------

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API route not found.' });
});

const distDir = path.join(ROOT_DIR, 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api')) {
      res.sendFile(path.join(distDir, 'index.html'));
      return;
    }
    next();
  });
}

app.use((error, _req, res, _next) => {
  if (error instanceof HttpError) {
    res.status(error.status).json({ error: error.message, fields: error.fields });
    return;
  }
  if (error?.type === 'entity.parse.failed' || error instanceof SyntaxError) {
    res.status(400).json({ error: 'Request body must be valid JSON.' });
    return;
  }
  console.error('[PowerWatch API error]', error);
  res.status(500).json({ error: 'Something went wrong on the server. Please try again.' });
});

const PORT = Number(process.env.PORT) || 3001;
app.listen(PORT, () => {
  const mode = fs.existsSync(distDir) ? 'serving built app' : 'API only (use Vite dev server)';
  console.log(`PowerWatch API listening on http://localhost:${PORT} — ${mode}`);
});
