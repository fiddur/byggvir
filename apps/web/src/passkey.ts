import { startRegistration } from '@simplewebauthn/browser'

import { api } from './api.ts'

type RegistrationOptions = Parameters<typeof startRegistration>[0]['optionsJSON']

export const addPasskey = async () => {
  const { options } = await api.post<{ options: RegistrationOptions }>('/api/auth/passkey/add/options')
  const response = await startRegistration({ optionsJSON: options })
  await api.post('/api/auth/passkey/register', { response })
}
