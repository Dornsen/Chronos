import React from 'react';
import ReactDOM from 'react-dom/client';

import App from './App';
import { applyAppearanceFlags } from './hooks/useAppearance';
import './styles/tokens.css';
import './styles/base.css';
import './styles/header-controls.css';
import './pages/calendar/transitions.css';
import './index.css';

applyAppearanceFlags();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
