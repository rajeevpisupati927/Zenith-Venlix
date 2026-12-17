import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '../../components/navigation/AppShell';
import { OverviewPage } from './OverviewPage';
import { VisitListPage } from './VisitListPage';
import { HouseholdsPage } from './HouseholdsPage';
import { HouseholdDetailsPage } from './HouseholdDetailsPage';
import { FieldMapPage } from './FieldMapPage';
import { AIAssistantPage } from './AIAssistantPage';
import { AlertsPage } from './AlertsPage';
import { ProfilePage } from './ProfilePage';

export const AshaRoutes: React.FC = () => {
  return (
    <AppShell>
      <Routes>
        <Route path="overview" element={<OverviewPage />} />
        <Route path="visits" element={<VisitListPage />} />
        <Route path="households" element={<HouseholdsPage />} />
        <Route path="households/:householdId" element={<HouseholdDetailsPage />} />
        <Route path="map" element={<FieldMapPage />} />
        <Route path="field-maps" element={<Navigate to="../map" replace />} />
        <Route path="assistant" element={<AIAssistantPage />} />
        <Route path="alerts" element={<AlertsPage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="*" element={<Navigate to="overview" replace />} />
      </Routes>
    </AppShell>
  );
};
