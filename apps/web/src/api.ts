export interface ApiError {
  status: number
  error: string
}

export const isApiError = (value: unknown): value is ApiError =>
  typeof value === 'object' && value !== null && 'status' in value && 'error' in value

const request = async <Result>(method: string, path: string, body?: unknown): Promise<Result> => {
  const response = await fetch(path, {
    method,
    credentials: 'same-origin',
    ...(body === undefined
      ? {}
      : body instanceof FormData
        ? { body }
        : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
  })

  const answered: unknown = await response.json().catch(() => ({}))
  if (!response.ok) {
    const error =
      typeof answered === 'object' &&
      answered !== null &&
      'error' in answered &&
      typeof answered.error === 'string'
        ? answered.error
        : 'failed'
    const failure: ApiError = { status: response.status, error }
    throw failure
  }

  return answered as Result
}

export const api = {
  get: <Result>(path: string) => request<Result>('GET', path),
  post: <Result>(path: string, body: unknown = {}) => request<Result>('POST', path, body),
  put: <Result>(path: string, body: unknown = {}) => request<Result>('PUT', path, body),
  patch: <Result>(path: string, body: unknown) => request<Result>('PATCH', path, body),
  delete: <Result>(path: string) => request<Result>('DELETE', path),
}
