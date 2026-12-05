export function builderId() {
  return crypto.randomUUID().slice(0, 8)
}

export function commaSeparated(value: string) {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
}
