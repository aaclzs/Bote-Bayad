export const MIN_PASSWORD_LENGTH = 8

export const PASSWORD_LENGTH_ERROR = `Use at least ${MIN_PASSWORD_LENGTH} characters.`
export const PASSWORD_LENGTH_HINT = `At least ${MIN_PASSWORD_LENGTH} characters.`

export function isPasswordLengthValid(password: string): boolean {
  return password.length >= MIN_PASSWORD_LENGTH
}
