export class AuthTimeoutError extends Error {
  constructor() {
    super('The session check took too long. Check your connection and try again.')
    this.name = 'AuthTimeoutError'
  }
}

// Bound the whole operation, including SDK initialization and token refresh.
export async function withAuthTimeout<T>(operation: PromiseLike<T>, milliseconds = 12000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      operation,
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new AuthTimeoutError()), milliseconds) }),
    ])
  } finally { clearTimeout(timer) }
}
