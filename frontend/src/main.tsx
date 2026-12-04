import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { I18nProvider, applyDocumentLang, getInitialLang } from './i18n/I18nProvider';
import './index.css';

const container = document.getElementById('root');

if (!container) {
  throw new Error('Root element #root was not found');
}

// Set lang/dir before the first paint so RTL layouts do not flash.
applyDocumentLang(getInitialLang());

createRoot(container).render(
  <StrictMode>
    <I18nProvider>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </I18nProvider>
  </StrictMode>,
);
