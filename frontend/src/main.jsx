import { isPrivateFile, downloadPrivateFile } from './components/common/PrivateFile';
import { toast } from './components/ui/toast';
document.addEventListener('click', (event) => {
  const anchor = event.target.closest?.('a[href]');
  if (!anchor || !isPrivateFile(anchor.href)) return;
  event.preventDefault();
  downloadPrivateFile(anchor.href, anchor.getAttribute('download') || 'document').catch(() => toast.error('File could not be downloaded'));
}, true);
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
