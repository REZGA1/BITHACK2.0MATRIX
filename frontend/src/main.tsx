import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { I18nProvider, applyDocumentLang, getInitialLang } from './i18n/I18nProvider';
import { ThemeProvider, applyDocumentTheme, getInitialTheme } from './lib/theme';
import './index.css';

const container = document.getElementById('root');

if (!container) {
  throw new Error('Root element #root was not found');
}

// Set lang/dir before the first paint so RTL layouts do not flash.
applyDocumentLang(getInitialLang());
// Apply the stored theme before the first paint so dark mode does not flash.
applyDocumentTheme(getInitialTheme());

createRoot(container).render(
  <StrictMode>
    <ThemeProvider>
      <I18nProvider>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </I18nProvider>
    </ThemeProvider>
  </StrictMode>,
);
