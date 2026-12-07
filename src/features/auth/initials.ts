export function initials(name: string, email: string): string {
  const source = name.trim() || email
  const words = source.split(/\s+/).filter(Boolean)
  if (words.length >= 2) {
    return (words[0][0] + words[words.length - 1][0]).toUpperCase()
  }
  return source.slice(0, 2).toUpperCase()
}
