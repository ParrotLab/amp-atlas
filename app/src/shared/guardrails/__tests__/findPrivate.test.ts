import { describe, expect, it } from 'vitest'
import { findPrivate } from '../findPrivate'

const look = (...lines: string[]) => findPrivate(lines.map((text, i) => ({ file: 'notes.md', line: i + 1, text })))
const mix = 'a1B2c3D4e5F6g7H8i9J0'
// Put together here, so this file never looks like it holds a key.
const KEYS: [string, string][] = [
  ['a Claude key', 'sk-' + `ant-api03-${mix}${mix}`], ['an OpenAI key', 'sk-' + `proj-${mix}${mix}`], ['a GitHub key', 'gh' + `p_${mix}${mix}`],
  ['a GitHub key', 'github' + `_pat_${mix}${mix}${mix}`], ['a Slack key', 'xo' + `xb-123456789012-${mix}`], ['an Amazon key', 'AK' + 'IA1234567890ABCDEF'],
  ['a Slack posting address', 'https://hooks.' + `slack.com/services/T000/B000/${mix}`], ['a Stripe key', 'sk' + `_live_${mix}`],
  ['an Airtable key', 'pa' + `tAbCdEfGhIjKl12.${'0123456789abcdef'.repeat(4)}`], ['a Google key', 'AI' + `za${mix}${mix.slice(0, 15)}`],
  ['a HighLevel key', 'pi' + 't-12345678-1234-1234-1234-123456789abc'], ['a database address with its password', 'postgres' + '://app:s3cretpw9@db.host/main'],
  ['a private key', '-----BEGIN ' + 'RSA PRIVATE KEY-----'],
]

describe('keys', () => {
  it.each(KEYS)('finds %s', (what, key) => {
    const [found, ...more] = look('Fine', `token = "${key}"`)
    expect(found).toMatchObject({ what, level: 'key', file: 'notes.md', line: 2 })
    expect(more).toEqual([])
    expect(found.starts.length).toBeLessThan(8)
  })
  it('leaves samples and names alone', () => {
    expect(look(
      '"SLACK_BOT_TOKEN": "xo' + 'xb-your-token-here"', 'AK' + 'IAIOSFODNN7EXAMPLE', 'export API_KEY=$MY_KEY_123456', 'password: <your password 123>',
      'api_key = os.environ["SERVICE_KEY_1"]', 'SESSION_SECRET=generate-32-random-bytes', 'secret: see reference/keys-2026.md', 'the sk-' + 'ant- prefix',
      'postgres' + '://user:password@localhost/db', 'commit 9fceb02d0ae598e95dc970b74767f19372d61af8',
    )).toEqual([])
  })
  it('asks about something named like a password', () => {
    expect(look('password: k3yB0ard-Horse9')).toMatchObject([{ what: 'a password or key', level: 'check' }])
  })
})

describe('private details', () => {
  it('asks about numbers that identify or charge someone', () => {
    expect(look('SSN 219-09-' + '9999').map((t) => t.what)).toEqual(['a Social Security number'])
    expect(look('Card 5555 5555 5555 ' + '4444', 'Card 4012 8888 8888 ' + '1881')).toHaveLength(1)
    expect(look('Order 4012888888881882', 'Call 312-555-0199', 'ID 1234567890123', 'v2026-12-22')).toEqual([])
  })
  it('asks about a list of people, not one address', () => {
    expect(look('Write to casey@example.com')).toEqual([])
    expect(look(...Array.from({ length: 15 }, (_, i) => `guest${i}@example.com`))).toMatchObject([{ what: 'a list of 15 email addresses', line: 1 }])
  })
})
