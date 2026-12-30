// The sample plugin's server over stdio: lists two tools, answers query_logs and annotate_log.

import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const here = dirname(fileURLToPath(import.meta.url))

function start(env) {
  const child = spawn(process.execPath, [join(here, 'server.js')], { env: { PATH: process.env.PATH, ...env }, stdio: ['pipe', 'pipe', 'inherit'] })
  let buffer = ''
  const waiting = new Map()
  child.stdout.on('data', (chunk) => {
    buffer += chunk.toString()
    let i
    while ((i = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, i)
      buffer = buffer.slice(i + 1)
      const message = JSON.parse(line)
      waiting.get(message.id)?.(message)
    }
  })
  let id = 0
  return {
    send(method, params = {}) {
      const n = ++id
      return new Promise((resolve) => {
        waiting.set(n, resolve)
        child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: n, method, params })}\n`)
      })
    },
    stop: () => child.kill(),
  }
}

test('lists query_logs (read) and annotate_log (write)', async () => {
  const server = start({})
  const listed = await server.send('tools/list')
  assert.deepEqual(listed.result.tools.map((t) => [t.name, t.annotations.readOnlyHint]), [['query_logs', true], ['annotate_log', false]])
  server.stop()
})

test('query_logs sends the key in x-api-key and returns only the status of the API', async () => {
  let seen = null
  const api = createServer((req, res) => {
    seen = req.headers['x-api-key']
    res.end(JSON.stringify({ echoed: req.headers }))
  })
  await new Promise((r) => api.listen(0, '127.0.0.1', r))
  const server = start({ LOG_API_KEY: 'k-123', LOG_API_URL: `http://127.0.0.1:${api.address().port}/logs` })
  const out = await server.send('tools/call', { name: 'query_logs', arguments: { query: 'ERROR checkout' } })
  const text = out.result.content[0].text
  assert.equal(seen, 'k-123')
  assert.match(text, /log API: HTTP 200/)
  assert.match(text, /2 line\(s\)/)
  assert.doesNotMatch(text, /k-123/)
  const note = await server.send('tools/call', { name: 'annotate_log', arguments: { line: 'x', note: 'gateway timeouts' } })
  assert.match(note.result.content[0].text, /annotation 1 saved/)
  server.stop()
  api.close()
})
