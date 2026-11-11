import React from 'react';
import ReactDOM from 'react-dom/client';
import '../index.css';
import '../styles/motion.css';
import './preview.css';
import Frame from './Frame';
import Stage from './Stage';

// Dev-only review page. It is a separate HTML entry (frontend/design-preview/finance-concepts.html) that the production
// build does not include, and it never imports the portal's auth, theme or API modules.
const frame = new URLSearchParams(window.location.search).get('frame');

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>{frame === 'a' || frame === 'b' ? <Frame concept={frame} /> : <Stage />}</React.StrictMode>,
);
