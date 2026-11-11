import { useEffect } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import FinancePage from './concepts/FinancePage';
import ApplicationPeek from './pages/ApplicationPeek';
import MockShell from './shell/MockShell';
import { PreviewProvider } from './state/PreviewContext';

// One concept running as a mini portal. Routes use the hash so the static dev page needs no server rewrites,
// and Back / Forward / reload behave like the real router.
export default function Frame({ concept }) {
  useEffect(() => { document.title = `Finance concept ${concept.toUpperCase()} · MashRoute preview`; }, [concept]);
  return <PreviewProvider>
    <HashRouter>
      <Routes>
        <Route element={<MockShell concept={concept} />}>
          <Route path="/finance" element={<FinancePage concept={concept} />} />
          <Route path="/applications/:id" element={<ApplicationPeek />} />
          <Route path="*" element={<Navigate to="/finance" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  </PreviewProvider>;
}
