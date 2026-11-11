import { useCallback, useEffect, useState } from 'react';
import { emgsPaymentAPI } from '../../api/endpoints';
import { useAuthStore } from '../../store/authStore';

const EMPTY = [];

export default function usePaymentAccounts({ currency, accountType, universityId }) {
  const user = useAuthStore((state) => state.user);
  const key = JSON.stringify([user?.id, user?.tenantId || user?.tenant?.id, currency, accountType, universityId]);
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    let active = true;
    setResult(null);
    emgsPaymentAPI.listAccounts({ currency, ...(accountType && { accountType }), ...(accountType === 'UNIVERSITY_ACCOUNT' && { universityId }) })
      .then((response) => { if (active) setResult({ key, accounts: response.data.data || [] }); })
      .catch((error) => { if (active) setResult({ key, error: error.response?.data?.message || 'Payment accounts could not be loaded.' }); });
    return () => { active = false; };
  }, [key, currency, accountType, universityId, attempt]);

  const current = result?.key === key ? result : null;
  return { accounts: current?.accounts || EMPTY, loading: !current, error: current?.error || '', retry };
}
