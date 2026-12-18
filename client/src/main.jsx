import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import ErrorBoundary from './components/ErrorBoundary';
import { AuthProvider } from './AuthContext';
import { DemoProvider } from './DemoContext';
import { ToastProvider } from './components/Toast';
import '@fontsource/bricolage-grotesque/500.css';
import '@fontsource/bricolage-grotesque/700.css';
import '@fontsource/bricolage-grotesque/800.css';
import '@fontsource/unbounded/900.css';
import './fonts/emoji.css';
import './styles.css';
import { Capacitor } from '@capacitor/core';
import api from './api';
import { App as NativeApp } from '@capacitor/app';

// Android back button: go back inside the app, leave it from the first screen
if (Capacitor.isNativePlatform()) {
  NativeApp.addListener('backButton', ({ canGoBack }) => (canGoBack ? window.history.back() : NativeApp.exitApp()));
}

// Wake the server as soon as the app opens and keep it awake while it is open
const warm = () => api.get('/health', { timeout: 60000 }).catch(() => {});
warm();
setInterval(warm, 4 * 60 * 1000);

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <DemoProvider>
            <App />
          </DemoProvider>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
    </ErrorBoundary>
  </React.StrictMode>
);
