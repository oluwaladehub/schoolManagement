type AuthFailure = { code?: string; status?: number; name?: string; message?: string }

export function isExpiredSession(error: unknown) {
  const failure = (error ?? {}) as AuthFailure
  return failure.status === 401 || failure.name === 'AuthSessionMissingError' ||
    ['refresh_token_not_found', 'refresh_token_already_used', 'session_not_found', 'session_expired', 'bad_jwt', 'user_not_found', 'user_banned'].includes(failure.code ?? '')
}

export function authMessage(error: unknown): string {
  const failure = (error ?? {}) as AuthFailure
  if (failure.name === 'AuthTimeoutError') return 'The session check took too long. Check your connection and try again.'
  if (isExpiredSession(error)) return 'Your session has expired. Please sign in again.'
  if (failure.code === 'invalid_credentials') return 'The email or password is incorrect. Please try again.'
  if (failure.code === 'email_not_confirmed') return 'Please confirm your email before signing in.'
  if (failure.status === 429) return 'Too many attempts. Please wait a few minutes and try again.'
  if (failure.code === 'same_password') return 'Choose a password different from your current password.'
  if (failure.code === 'weak_password') return 'Choose a stronger password with at least 12 characters, including letters, numbers and symbols.'
  if (failure.name === 'AuthRetryableFetchError' || /fetch|network|offline/i.test(failure.message ?? '')) return 'Unable to connect. Check your internet connection and try again.'
  return 'We could not complete your request. Please try again. If this continues, contact your school administrator.'
}
