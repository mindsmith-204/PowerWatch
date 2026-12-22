import { Suspense, useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  CalendarDays,
  ChevronRight,
  ClipboardList,
  LayoutDashboard,
  Loader2,
  Map,
  MapPin,
  Menu,
  Plus,
  Settings,
  Siren,
  X,
  Zap,
} from 'lucide-react';
import { formatLongDate } from '../lib/format';

const NAV_GROUPS = [
  {
    label: 'Overview',
    items: [
      { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
      { to: '/map', label: 'Reliability map', icon: Map, end: false },
    ],
  },
  {
    label: 'Community tools',
    items: [
      { to: '/report-outage', label: 'Report outage', icon: Siren, end: false },
      { to: '/voltage', label: 'Voltage monitor', icon: Zap, end: false },
    ],
  },
  {
    label: 'Operations',
    items: [
      { to: '/incidents', label: 'Incident tracker', icon: ClipboardList, end: false },
      { to: '/settings', label: 'Settings', icon: Settings, end: false },
    ],
  },
];

const PAGE_META: Record<string, { title: string; crumb: string }> = {
  '/': { title: 'Dashboard', crumb: 'Reliability overview' },
  '/map': { title: 'Reliability Map', crumb: 'Community map' },
  '/report-outage': { title: 'Report an Outage', crumb: 'Community reporting' },
  '/voltage': { title: 'Voltage Monitor', crumb: 'Voltage quality' },
  '/incidents': { title: 'Incident Tracker', crumb: 'Case management' },
  '/settings': { title: 'Settings', crumb: 'Configuration' },
};

function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <svg viewBox="0 0 32 32" width="22" height="22" fill="none">
        <path d="M18.6 3.5 8.2 18.3h6.3L13 28.5l10.8-15.1h-6.7l1.5-9.9Z" fill="currentColor" />
      </svg>
    </span>
  );
}

export default function Layout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const meta = PAGE_META[location.pathname] ?? { title: 'PowerWatch', crumb: 'Overview' };

  useEffect(() => {
    setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`} aria-label="Main navigation">
        <div className="sidebar-top">
          <NavLink to="/" className="brand" aria-label="PowerWatch home">
            <BrandMark />
            <span className="brand-copy">
              <span className="brand-name">PowerWatch</span>
              <span className="brand-sub">Ghana · Reliability platform</span>
            </span>
          </NavLink>
          <button
            type="button"
            className="sidebar-close"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {NAV_GROUPS.map((group) => (
            <div className="nav-group" key={group.label}>
              <div className="nav-group-label">{group.label}</div>
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) => `nav-link ${isActive ? 'nav-link-active' : ''}`}
                  >
                    <Icon size={18} strokeWidth={2} aria-hidden="true" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-pilot">
            <div className="sidebar-pilot-label">
              <MapPin size={13} />
              Pilot area
            </div>
            <div className="sidebar-pilot-name">Kumasi Metropolitan</div>
            <div className="sidebar-pilot-meta">10 communities · Ashanti Region</div>
          </div>
          <div className="sidebar-disclaimer">
            <span className="live-dot" aria-hidden="true" />
            <span>Prototype 1.0 · simulated data</span>
          </div>
        </div>
      </aside>

      {mobileOpen && (
        <button
          type="button"
          className="sidebar-backdrop"
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <div className="main-shell">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="menu-button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={20} />
            </button>
            <div className="topbar-context">
              <span className="topbar-crumb">PowerWatch</span>
              <ChevronRight size={14} aria-hidden="true" />
              <span className="topbar-current">{meta.crumb}</span>
            </div>
          </div>
          <div className="topbar-right">
            <span className="topbar-date">
              <CalendarDays size={15} aria-hidden="true" />
              {formatLongDate(new Date().toISOString())}
            </span>
            <button
              type="button"
              className="btn btn-accent btn-sm topbar-cta"
              onClick={() => navigate('/report-outage')}
            >
              <Plus size={16} strokeWidth={2.5} />
              <span>Report outage</span>
            </button>
          </div>
        </header>

        <main className="page-content">
          <Suspense
            fallback={
              <div className="route-loading" role="status" aria-live="polite">
                <Loader2 size={22} className="spin" />
                <span>Loading view…</span>
              </div>
            }
          >
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  );
}
