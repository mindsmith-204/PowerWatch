import { lazy } from 'react';
import { Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';

// Route-level code splitting keeps the first paint light: Chart.js only loads
// for the dashboard and Leaflet only loads when a map is opened.
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const MapPage = lazy(() => import('./pages/MapPage'));
const ReportOutagePage = lazy(() => import('./pages/ReportOutagePage'));
const VoltagePage = lazy(() => import('./pages/VoltagePage'));
const IncidentsPage = lazy(() => import('./pages/IncidentsPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<DashboardPage />} />
        <Route path="map" element={<MapPage />} />
        <Route path="report-outage" element={<ReportOutagePage />} />
        <Route path="voltage" element={<VoltagePage />} />
        <Route path="incidents" element={<IncidentsPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
