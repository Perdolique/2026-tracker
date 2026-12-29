import ky, { type KyInstance } from 'ky'

export const api: KyInstance = ky.create({
  prefix: '/api',
  timeout: 10_000,
})
