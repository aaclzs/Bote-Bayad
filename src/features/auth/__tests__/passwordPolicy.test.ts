import { describe, expect, it } from 'vitest'

import {
  MIN_PASSWORD_LENGTH,
  PASSWORD_LENGTH_ERROR,
  isPasswordLengthValid,
} from '../passwordPolicy'

describe('password policy', () => {
  it('requires eight characters', () => {
    expect(MIN_PASSWORD_LENGTH).toBe(8)
    expect(isPasswordLengthValid('1234567')).toBe(false)
    expect(isPasswordLengthValid('12345678')).toBe(true)
    expect(isPasswordLengthValid('a-longer-password')).toBe(true)
    expect(PASSWORD_LENGTH_ERROR).toBe('Use at least 8 characters.')
  })
})
