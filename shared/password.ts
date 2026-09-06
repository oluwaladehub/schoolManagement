// Use unbiased Web Crypto sampling; never derive credentials from pupil details.
export function generatePassword() {
  const groups = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnopqrstuvwxyz', '23456789', '!@#$%&*?']
  const random = (limit: number) => {
    const bytes = new Uint32Array(1)
    const ceiling = Math.floor(0x100000000 / limit) * limit
    do { crypto.getRandomValues(bytes) } while (bytes[0] >= ceiling)
    return bytes[0] % limit
  }
  const characters = groups.map(group => group[random(group.length)])
  const alphabet = groups.join('')
  while (characters.length < 16) characters.push(alphabet[random(alphabet.length)])
  for (let i = characters.length - 1; i > 0; i--) {
    const j = random(i + 1)
    ;[characters[i], characters[j]] = [characters[j], characters[i]]
  }
  return characters.join('')
}
