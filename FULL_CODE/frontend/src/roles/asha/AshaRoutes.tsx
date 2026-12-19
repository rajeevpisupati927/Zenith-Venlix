import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '../../components/navigation/AppShell';
import { OverviewPage } from './OverviewPage';
import { HouseholdsPage } from './HouseholdsPage';
import { HouseholdDetailsPage } from './HouseholdDetailsPage';
import { FieldMapsPage } from './FieldMapsPage';
import { AIAssistantPage } from './AIAssistantPage';
import { AlertsPage } from './AlertsPage';
import { ProfilePage } from './ProfilePage';
import { MorePage } from './MorePage';
import { QuizPage } from '../../features/quiz/QuizPage';

export const AshaRoutes: React.FC = () => {
  return (
    <AppShell>
      <Routes>
        <Route path="overview" element={<OverviewPage />} />
        <Route path="visits" element={<Navigate to="/asha/overview" replace />} />
        <Route path="households" element={<HouseholdsPage />} />
        <Route path="households/:householdId" element={<HouseholdDetailsPage />} />
        <Route path="field-maps" element={<FieldMapsPage />} />
        <Route path="assistant" element={<AIAssistantPage />} />
        <Route path="alerts" element={<AlertsPage />} />
        <Route path="more" element={<MorePage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="quiz" element={<QuizPage />} />
        <Route path="*" element={<Navigate to="overview" replace />} />
      </Routes>
    </AppShell>
  );
};
