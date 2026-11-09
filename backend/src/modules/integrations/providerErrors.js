function category(error) {
  const status = Number(
    error?.response?.status ||
      error?.statusCode ||
      error?.status ||
      error?.code,
  );
  const reason =
    error?.response?.data?.error?.status ||
    error?.response?.data?.error ||
    error?.errors?.[0]?.reason;
  if (error?.safe) return error.safe;
  if (reason === 'invalid_grant' || status === 401)
    return 'CREDENTIALS_EXPIRED_OR_REVOKED';
  if (
    status === 429 ||
    [
      'rateLimitExceeded',
      'userRateLimitExceeded',
      'storageQuotaExceeded',
    ].includes(reason)
  )
    return 'QUOTA_OR_RATE_LIMIT';
  if (status === 403) return 'PERMISSION_DENIED';
  if (status === 404) return 'RESOURCE_NOT_FOUND';
  if (
    status >= 500 ||
    ['ETIMEDOUT', 'ECONNRESET', 'ENOTFOUND'].includes(error?.code)
  )
    return 'PROVIDER_UNAVAILABLE';
  return 'PROVIDER_CHECK_FAILED';
}
const recovery = {
  CONFIGURATION_MISSING:
    'The platform operator must configure the missing server settings.',
  CREDENTIAL_FILE_PERMISSIONS:
    'The operator must secure the refresh credential file with mode 0600.',
  CREDENTIALS_EXPIRED_OR_REVOKED:
    'Reconnect the authorized Google account using the protected operator command.',
  PERMISSION_DENIED:
    'Check the account/API-key permissions and access to the configured folder or domain.',
  QUOTA_OR_RATE_LIMIT:
    'Check provider quota and retry after the provider backoff period.',
  RESOURCE_NOT_FOUND:
    'Check the configured folder identifier and authorized account.',
  PROVIDER_UNAVAILABLE:
    'The provider is temporarily unavailable. Local files remain saved; retry later.',
  DOMAIN_NOT_VERIFIED:
    'Verify the configured sender domain in Resend before enabling outbound delivery.',
  PROVIDER_CHECK_FAILED:
    'The operator should check provider configuration and retry the diagnostic.',
};
module.exports = { category, recovery };
