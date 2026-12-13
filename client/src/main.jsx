import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { AuthProvider } from './AuthContext';
import { DemoProvider } from './DemoContext';
import { ToastProvider } from './components/Toast';
import './styles.css';
import { Capacitor } from '@capacitor/core';
import { App as NativeApp } from '@capacitor/app';

// Android back button: go back inside the app, leave it from the first screen
if (Capacitor.isNativePlatform()) {
  NativeApp.addListener('backButton', ({ canGoBack }) => (canGoBack ? window.history.back() : NativeApp.exitApp()));
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <DemoProvider>
            <App />
          </DemoProvider>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
