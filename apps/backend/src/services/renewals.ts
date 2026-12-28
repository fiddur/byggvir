export type Renewals = (key: string, renew: () => Promise<void>) => Promise<void>

export const createRenewals = (): Renewals => {
  const under_way = new Map<string, Promise<void>>()

  return (key, renew) => {
    const other = under_way.get(key)
    if (other !== undefined) return other

    const started = renew().finally(() => under_way.delete(key))
    under_way.set(key, started)

    return started
  }
}
