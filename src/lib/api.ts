import type {
  Community,
  DashboardData,
  IncidentStatus,
  MapData,
  OutagesResponse,
  Settings,
  VoltageReading,
  VoltageResponse,
} from '../types';

export class ApiError extends Error {
  status: number;
  fields?: Record<string, string>;

  constructor(message: string, status: number, fields?: Record<string, string>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fields = fields;
  }
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      ...options,
      headers: {
        Accept: 'application/json',
        ...(options?.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options?.headers ?? {}),
      },
    });
  } catch {
    throw new ApiError(
      'Could not reach the PowerWatch server. Check that the API is running and try again.',
      0,
    );
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const data = (payload ?? {}) as { error?: string; fields?: Record<string, string> };
    throw new ApiError(
      data.error || `Request failed with status ${response.status}.`,
      response.status,
      data.fields,
    );
  }

  return payload as T;
}

function buildQuery(params: Record<string, string | number | boolean | null | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === null || value === undefined || value === '') continue;
    search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `?${query}` : '';
}

export interface OutageQuery {
  status?: string;
  communityId?: number | null;
  days?: number | null;
  q?: string;
  limit?: number;
}

export interface OutagePayload {
  communityId: number;
  startedAt: string;
  isRestored: boolean;
  description: string;
  reporterName?: string;
}

export interface VoltageQuery {
  communityId?: number | null;
  source?: 'all' | 'manual' | 'sensor';
  flagged?: boolean | null;
  days?: number;
  limit?: number;
}

export interface VoltagePayload {
  communityId: number;
  voltage: number;
  measuredAt: string;
  notes?: string;
}

export const api = {
  getDashboard(days: number): Promise<DashboardData> {
    return request<DashboardData>(`/api/dashboard${buildQuery({ days })}`);
  },

  getMap(days: number): Promise<MapData> {
    return request<MapData>(`/api/map${buildQuery({ days })}`);
  },

  getCommunities(): Promise<{ items: Community[] }> {
    return request<{ items: Community[] }>('/api/communities');
  },

  getOutages(params: OutageQuery = {}): Promise<OutagesResponse> {
    return request<OutagesResponse>(
      `/api/outages${buildQuery({
        status: params.status,
        communityId: params.communityId,
        days: params.days,
        q: params.q,
        limit: params.limit,
      })}`,
    );
  },

  getOutage(id: number): Promise<{ item: import('../types').Outage }> {
    return request(`/api/outages/${id}`);
  },

  createOutage(payload: OutagePayload): Promise<{ item: import('../types').Outage }> {
    return request('/api/outages', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateOutageStatus(
    id: number,
    status: IncidentStatus,
    note?: string,
  ): Promise<{ item: import('../types').Outage }> {
    return request(`/api/outages/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, note: note ?? '' }),
    });
  },

  getVoltage(params: VoltageQuery = {}): Promise<VoltageResponse> {
    return request<VoltageResponse>(
      `/api/voltage${buildQuery({
        communityId: params.communityId,
        source: params.source && params.source !== 'all' ? params.source : undefined,
        flagged: params.flagged == null ? undefined : params.flagged,
        days: params.days,
        limit: params.limit,
      })}`,
    );
  },

  createVoltage(payload: VoltagePayload): Promise<{ item: VoltageReading; message: string }> {
    return request('/api/voltage', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  simulateVoltage(
    communityId?: number | 'random',
  ): Promise<{ item: VoltageReading; message: string }> {
    return request('/api/voltage/simulate', {
      method: 'POST',
      body: JSON.stringify({ communityId: communityId ?? 'random' }),
    });
  },

  getSettings(): Promise<{ settings: Settings }> {
    return request('/api/settings');
  },

  updateSettings(
    settings: Settings,
  ): Promise<{ settings: Settings; message: string }> {
    return request('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    });
  },

  resetDemo(): Promise<{ ok: boolean; message: string }> {
    return request('/api/demo/reset', { method: 'POST' });
  },
};

export const EXPORT_URL = '/api/export';
