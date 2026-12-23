// Runs every check at the same time and reports each one, so one failure doesn't hide the others.
import { spawn } from 'node:child_process'

const steps = ['typecheck', 'lint', 'test', 'build']

const run = (step) => new Promise((resolve) => {
  const started = Date.now()
  let output = ''
  const child = spawn('npm', ['run', '--silent', step], { shell: process.platform === 'win32' })
  child.stdout.on('data', (d) => { output += d })
  child.stderr.on('data', (d) => { output += d })
  child.on('error', (err) => { output += String(err) })
  child.on('close', (code) => {
    const seconds = ((Date.now() - started) / 1000).toFixed(1)
    console.log(`${code === 0 ? '✓' : '✗'} ${step} (${seconds}s)`)
    resolve({ step, ok: code === 0, output })
  })
})

const failed = (await Promise.all(steps.map(run))).filter((r) => !r.ok)
for (const { step, output } of failed) console.log(`\n--- ${step} ---\n${output}`)
process.exit(failed.length ? 1 : 0)
