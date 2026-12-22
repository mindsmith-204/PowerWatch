import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { SCHEMA_SQL, DROP_SQL } from './schema.js';

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;
const MINUTE = 60 * 1000;

export const COMMUNITIES = [
  {
    name: 'Adum',
    district: 'Kumasi Metropolitan',
    lat: 6.6885,
    lng: -1.6244,
    population: 18500,
    sensor: null,
  },
  {
    name: 'Asokwa',
    district: 'Kumasi Metropolitan',
    lat: 6.672,
    lng: -1.605,
    population: 24200,
    sensor: {
      deviceId: 'PW-KUM-01',
      base: 227,
      sd: 4.5,
      anomalyRate: 0.05,
      direction: 'mixed',
    },
  },
  {
    name: 'Ahodwo',
    district: 'Kumasi Metropolitan',
    lat: 6.669,
    lng: -1.625,
    population: 15800,
    sensor: {
      deviceId: 'PW-KUM-02',
      base: 229,
      sd: 3.5,
      anomalyRate: 0.02,
      direction: 'mixed',
    },
  },
  {
    name: 'Nhyiaeso',
    district: 'Kumasi Metropolitan',
    lat: 6.66,
    lng: -1.625,
    population: 13400,
    sensor: null,
  },
  {
    name: 'Bantama',
    district: 'Kumasi Metropolitan',
    lat: 6.7,
    lng: -1.635,
    population: 27600,
    sensor: {
      deviceId: 'PW-KUM-03',
      base: 221,
      sd: 6.5,
      anomalyRate: 0.16,
      direction: 'low',
    },
  },
  {
    name: 'Suame',
    district: 'Kumasi Metropolitan',
    lat: 6.71,
    lng: -1.625,
    population: 31400,
    sensor: {
      deviceId: 'PW-KUM-04',
      base: 213,
      sd: 8,
      anomalyRate: 0.3,
      direction: 'low',
    },
  },
  {
    name: 'Tafo',
    district: 'Kumasi Metropolitan',
    lat: 6.725,
    lng: -1.61,
    population: 22100,
    sensor: {
      deviceId: 'PW-KUM-06',
      base: 219,
      sd: 7,
      anomalyRate: 0.18,
      direction: 'low',
    },
  },
  {
    name: 'Ayeduase',
    district: 'Kumasi Metropolitan',
    lat: 6.674,
    lng: -1.573,
    population: 19800,
    sensor: {
      deviceId: 'PW-KUM-05',
      base: 236,
      sd: 6,
      anomalyRate: 0.19,
      direction: 'high',
    },
  },
  {
    name: 'Kotei',
    district: 'Kumasi Metropolitan',
    lat: 6.666,
    lng: -1.568,
    population: 16500,
    sensor: {
      deviceId: 'PW-KUM-07',
      base: 232,
      sd: 5,
      anomalyRate: 0.1,
      direction: 'high',
    },
  },
  {
    name: 'Atonsu',
    district: 'Kumasi Metropolitan',
    lat: 6.65,
    lng: -1.605,
    population: 14700,
    sensor: null,
  },
];

const OUTAGE_PROFILES = {
  Adum: { recent: 2, older: 1, avgMin: 105 },
  Asokwa: { recent: 4, older: 1, avgMin: 120 },
  Ahodwo: { recent: 1, older: 1, avgMin: 55 },
  Nhyiaeso: { recent: 1, older: 0, avgMin: 50 },
  Bantama: { recent: 7, older: 2, avgMin: 185 },
  Suame: { recent: 9, older: 2, avgMin: 210 },
  Tafo: { recent: 5, older: 2, avgMin: 160 },
  Ayeduase: { recent: 6, older: 1, avgMin: 140 },
  Kotei: { recent: 2, older: 0, avgMin: 75 },
  Atonsu: { recent: 2, older: 1, avgMin: 95 },
};

// Ongoing incidents are deliberately recent so the tracker stays useful.
const OPEN_PLAN = {
  Tafo: [{ hoursAgo: 4.6, status: 'Reported' }],
  Ayeduase: [{ hoursAgo: 7.2, status: 'Under investigation' }],
  Bantama: [{ hoursAgo: 11.4, status: 'Under investigation' }],
  Suame: [
    { hoursAgo: 1.4, status: 'Reported' },
    { hoursAgo: 21.5, status: 'Under investigation' },
  ],
};

const REPORTER_NAMES = [
  'Ama Boateng',
  'Kwame Mensah',
  'Akosua Owusu',
  'Yaw Antwi',
  'Abena Serwaa',
  'Kofi Asare',
  'Esi Agyeman',
  'Kojo Appiah',
  'Adwoa Nyarko',
  'Nana Yeboah',
  'Afia Darko',
  'Resident',
];

const RESOLUTION_NOTES = [
  'Supply restored after transformer reclosure.',
  'Feeder restored; voltage checked and stable.',
  'Fault isolated and repaired by the technical team.',
  'Power returned after a breaker was reset.',
  'Supply restored after a cable joint repair.',
  'Load rebalanced across phases; supply is back.',
];

const INVESTIGATION_NOTES = [
  'Field team assigned to inspect the transformer.',
  'Technical team scheduled to visit the site.',
  'Remote feeder diagnostics underway.',
  'Community focal person asked to confirm the affected area.',
];

const MANUAL_NOTES = [
  'Measured at living room socket with a plug-in energy monitor.',
  'Lights were dimming repeatedly during the evening.',
  'Bulbs brightened briefly before one blew.',
  'Fridge compressor kept restarting; voltage looks unstable.',
  'Reading taken at the meter box with a smart meter display.',
  'Measured at a shop on the main road.',
  'Voltage was normal when checked after supply returned.',
  'Reading taken during a rainstorm.',
  'Neighbour reported the same issue at the same time.',
  null,
];

const DESC_TEMPLATES = [
  (name) => `Extended outage in ${name}; residents report the whole area is dark.`,
  (name) => `Transformer tripped after a loud bang near ${name}; supply has not returned.`,
  (name) => `Feeder fault caused a blackout across ${name}; street lights are also off.`,
  (name) => `Repeated evening outage in ${name} for the third time this week.`,
  (name) => `Low voltage followed by a complete loss of supply in ${name}.`,
  (name) => `A pole-mounted fuse blew during heavy rain and power went out in ${name}.`,
  (name) => `Underground cable fault suspected after road works in ${name}.`,
  (name) => `Breaker at the ${name} transformer keeps tripping every few hours.`,
  (name) => `Voltage spike was followed by a power cut in ${name}; a resident reported damaged appliances.`,
  (name) => `Local transformer is making a humming noise and supply in ${name} is intermittent.`,
  (name) => `Unannounced outage in ${name}; no prior notice was received.`,
  (name) => `Power went off during a rainstorm in ${name} and has still not come back.`,
  (name) => `Only one phase appears to be live in ${name}; several homes have no power.`,
  (name) => `Recurring outage around the ${name} junction; businesses had to close early.`,
];

const OPEN_DESC = {
  Reported: (name) => `Power has just gone off across ${name}; residents are waiting for supply to return.`,
  'Under investigation': (name) =>
    `Sustained outage in ${name}; technical team is investigating a suspected transformer fault.`,
};

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(rng) {
  let u = 0;
  let v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const round1 = (value) => Math.round(value * 10) / 10;
const pick = (rng, list) => list[Math.floor(rng() * list.length)];

function iso(ms) {
  return new Date(ms).toISOString();
}

function generateSensorVoltage(profile, low, high, rng) {
  if (rng() < profile.anomalyRate) {
    const isLowEvent = profile.direction === 'low' || (profile.direction === 'mixed' && rng() < 0.65);
    return isLowEvent
      ? round1(low - 3 - rng() * (low * 0.115))
      : round1(high + 3 + rng() * 19);
  }
  return round1(clamp(profile.base + gaussian(rng) * profile.sd, low + 2, high - 2));
}

/**
 * Generates one plausible verified sensor reading for a sensor-equipped community.
 * Used by the simulated IoT feed endpoint in the prototype.
 */
export function sampleSensorVoltage(sensorProfile, settings, rng = Math.random) {
  return generateSensorVoltage(
    sensorProfile,
    settings.voltageLow,
    settings.voltageHigh,
    rng,
  );
}

export const DEFAULT_SETTINGS = {
  voltage_nominal: '230',
  voltage_low: '207',
  voltage_high: '253',
  recurring_threshold: '3',
  recurring_window_days: '30',
};

export function seedDatabase(db, { now = new Date() } = {}) {
  const rng = mulberry32(0x50a5eed);
  const nowMs = now.getTime();

  const insertCommunity = db.prepare(
    `INSERT INTO communities (name, district, region, lat, lng, population, sensor_device_id)
     VALUES (?, ?, 'Ashanti Region', ?, ?, ?, ?)`,
  );

  const insertOutage = db.prepare(
    `INSERT INTO outage_reports
       (community_id, started_at, reported_at, is_restored, resolved_at, status,
        description, reporter_name, resolution_note, investigation_note)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );

  const insertVoltage = db.prepare(
    `INSERT INTO voltage_readings
       (community_id, voltage, measured_at, source, device_id, notes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  );

  const insertSetting = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)');

  db.exec('BEGIN');
  try {
    db.exec(
      'DELETE FROM voltage_readings; DELETE FROM outage_reports; DELETE FROM settings; DELETE FROM communities;',
    );

    const communityIds = new Map();
    for (const c of COMMUNITIES) {
      const result = insertCommunity.run(
        c.name,
        c.district,
        c.lat,
        c.lng,
        c.population,
        c.sensor?.deviceId ?? null,
      );
      communityIds.set(c.name, Number(result.lastInsertRowid));
    }

    for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
      insertSetting.run(key, value);
    }

    // --- Seed outages -----------------------------------------------------
    const addOutage = ({
      community,
      startedMs,
      reportedMs,
      status,
      durationMin,
      description,
      reporterName,
      resolutionNote = null,
      investigationNote = null,
    }) => {
      const resolved = status === 'Resolved';
      insertOutage.run(
        communityIds.get(community),
        iso(startedMs),
        iso(reportedMs),
        resolved ? 1 : 0,
        resolved ? iso(startedMs + durationMin * MINUTE) : null,
        status,
        description,
        reporterName,
        resolved ? resolutionNote : null,
        status === 'Under investigation' ? investigationNote : null,
      );
    };

    for (const c of COMMUNITIES) {
      const profile = OUTAGE_PROFILES[c.name];
      const openPlan = OPEN_PLAN[c.name] ?? [];
      const closedRecent = Math.max(0, profile.recent - openPlan.length);

      // Open incidents: Reported / Under investigation.
      for (const item of openPlan) {
        const startedMs = nowMs - item.hoursAgo * HOUR;
        const reportedMs = Math.min(
          nowMs - 2 * MINUTE,
          startedMs + Math.round((8 + rng() * 14) * MINUTE),
        );
        addOutage({
          community: c.name,
          startedMs,
          reportedMs,
          status: item.status,
          durationMin: 0,
          description: OPEN_DESC[item.status](c.name),
          reporterName: rng() < 0.2 ? null : pick(rng, REPORTER_NAMES),
          investigationNote:
            item.status === 'Under investigation' ? pick(rng, INVESTIGATION_NOTES) : null,
        });
      }

      // Resolved incidents within the last 30 days.
      for (let i = 0; i < closedRecent; i += 1) {
        const durationMin = Math.round(
          clamp(profile.avgMin * (0.45 + rng() * 1.15), 25, 690),
        );
        const latestStart = nowMs - (durationMin + 45) * MINUTE;
        const earliestStart = nowMs - 29.2 * DAY;
        const startedMs = earliestStart + rng() * Math.max(0, latestStart - earliestStart);
        const reportedMs = Math.min(
          nowMs - MINUTE,
          startedMs + Math.round((6 + rng() * 42) * MINUTE),
        );
        addOutage({
          community: c.name,
          startedMs,
          reportedMs,
          status: 'Resolved',
          durationMin,
          description: pick(rng, DESC_TEMPLATES)(c.name),
          reporterName: rng() < 0.28 ? null : pick(rng, REPORTER_NAMES),
          resolutionNote: rng() < 0.78 ? pick(rng, RESOLUTION_NOTES) : null,
        });
      }

      // Historical incidents (30–60 days ago) to make longer trend ranges meaningful.
      for (let i = 0; i < profile.older; i += 1) {
        const durationMin = Math.round(
          clamp(profile.avgMin * (0.5 + rng() * 1.05), 25, 660),
        );
        const latestStart = nowMs - 30.4 * DAY;
        const earliestStart = nowMs - 58 * DAY;
        const startedMs = earliestStart + rng() * (latestStart - earliestStart);
        const reportedMs = startedMs + Math.round((8 + rng() * 40) * MINUTE);
        addOutage({
          community: c.name,
          startedMs,
          reportedMs,
          status: 'Resolved',
          durationMin,
          description: pick(rng, DESC_TEMPLATES)(c.name),
          reporterName: rng() < 0.3 ? null : pick(rng, REPORTER_NAMES),
          resolutionNote: pick(rng, RESOLUTION_NOTES),
        });
      }
    }

    // --- Seed verified sensor readings (simulated IoT feed) ---------------
    const low = Number(DEFAULT_SETTINGS.voltage_low);
    const high = Number(DEFAULT_SETTINGS.voltage_high);

    for (const c of COMMUNITIES) {
      if (!c.sensor) continue;
      const p = c.sensor;
      let t = nowMs - 14 * DAY;
      while (t < nowMs - 40 * MINUTE) {
        // Skip a small number of slots to mimic occasional transmission gaps.
        if (rng() > 0.035) {
          const jitterMs = Math.round((rng() - 0.5) * 50 * MINUTE);
          const measuredMs = Math.min(nowMs - 4 * MINUTE, Math.max(t, t + jitterMs));
          const voltage = generateSensorVoltage(p, low, high, rng);
          insertVoltage.run(
            communityIds.get(c.name),
            voltage,
            iso(measuredMs),
            'sensor',
            p.deviceId,
            null,
            iso(measuredMs),
          );
        }
        t += 3 * HOUR;
      }
    }

    // --- Seed community-submitted voltage reports (unverified) ------------
    for (let i = 0; i < 54; i += 1) {
      const c = pick(rng, COMMUNITIES);
      const measuredMs = nowMs - (1 * HOUR + rng() * (29.2 * DAY - 1 * HOUR));
      const abnormal = rng() < 0.47;
      let voltage;
      if (abnormal) {
        if (rng() < 0.55) {
          voltage = round1(low - 3 - rng() * 24);
        } else {
          voltage = round1(high + 3 + rng() * 18);
        }
      } else {
        voltage = round1(clamp(229 + gaussian(rng) * 7, low + 2, high - 2));
      }
      insertVoltage.run(
        communityIds.get(c.name),
        voltage,
        iso(measuredMs),
        'manual',
        null,
        pick(rng, MANUAL_NOTES),
        iso(measuredMs),
      );
    }

    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function resetAndSeed(db, { now = new Date() } = {}) {
  db.exec('PRAGMA foreign_keys = OFF');
  db.exec(DROP_SQL);
  db.exec(SCHEMA_SQL);
  db.exec('PRAGMA foreign_keys = ON');
  seedDatabase(db, { now });
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const dbPath = process.env.POWERWATCH_DB
    ? path.resolve(process.env.POWERWATCH_DB)
    : path.join(rootDir, 'data', 'powerwatch.sqlite');
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL');
  db.exec('PRAGMA foreign_keys = ON');
  resetAndSeed(db);
  const outages = db.prepare('SELECT COUNT(*) AS c FROM outage_reports').get().c;
  const readings = db.prepare('SELECT COUNT(*) AS c FROM voltage_readings').get().c;
  console.log(`PowerWatch demo data reset — ${outages} outage reports, ${readings} voltage readings.`);
  db.close();
}
