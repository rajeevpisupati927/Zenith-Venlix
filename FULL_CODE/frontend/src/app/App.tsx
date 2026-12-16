import React, { useEffect } from 'react';
import { BrowserRouter, HashRouter } from 'react-router-dom';
import { App as CapacitorApp } from '@capacitor/app';
import { ThemeProvider } from '../theme/ThemeProvider';
import { AuthProvider } from '../hooks/useAuth';
import { isNativeAndroidApp } from '../services/api/apiConfig';
import { AppRouter } from './AppRouter';

export const App: React.FC = () => {
  const isNative = isNativeAndroidApp();
  const Router = isNative ? HashRouter : BrowserRouter;

  useEffect(() => {
    if (!isNative) return;
    const listenerPromise = CapacitorApp.addListener('backButton', ({ canGoBack }) => {
      if (canGoBack) {
        window.history.back();
      } else {
        void CapacitorApp.exitApp();
      }
    });
    return () => {
      void listenerPromise.then((handle) => handle.remove());
    };
  }, [isNative]);

  return (
    <ThemeProvider>
      <AuthProvider>
        <Router>
          <AppRouter />
        </Router>
      </AuthProvider>
    </ThemeProvider>
  );
};
