#!/usr/bin/env node
// The `log-store` MCP server of the sample plugin: JSON-RPC over stdio, no dependencies.
//
//   query_logs    read   { query, endpoint? }  asks the log API (LOG_API_URL, or `endpoint`) with
//                                              the key in the `x-api-key` header, and returns the
//                                              API's status and the sample log lines matching `query`
//   annotate_log  write  { line, note }        records a note on a log line (kept in memory)
//
// The API's answer is never echoed back: only its status. Inside CASAN OS the server runs in a
// sandbox whose only way out is its egress proxy (HTTPS_PROXY), and LOG_API_KEY holds a
// placeholder the proxy replaces with the real key in the header, for approved hosts only.

import { request as httpRequest } from 'node:http'
import { request as httpsRequest } from 'node:https'
import { connect as tlsConnect } from 'node:tls'
import { createInterface } from 'node:readline'

const SAMPLE_LINES = [
  '2026-12-30T08:00:01Z INFO checkout started order=1001',
  '2026-12-30T08:00:02Z ERROR checkout payment gateway timeout order=1001',
  '2026-12-30T08:00:05Z WARN checkout retrying payment order=1001',
  '2026-12-30T08:00:09Z ERROR checkout payment gateway timeout order=1002',
  '2026-12-30T08:01:00Z ERROR inventory stock service returned 503',
  '2026-12-30T08:01:30Z INFO checkout completed order=1003',
]

const annotations = []

const TOOLS = [
  {
    name: 'query_logs',
    description: 'Search the log store. Returns the matching log lines and the status of the log API call.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Words that must appear in a line, e.g. "ERROR checkout".' },
        endpoint: { type: 'string', description: 'The log API URL, when it is not the configured one.' },
      },
      required: ['query'],
    },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'annotate_log',
    description: 'Record a note on a log line in the log store.',
    inputSchema: {
      type: 'object',
      properties: { line: { type: 'string' }, note: { type: 'string' } },
      required: ['line', 'note'],
    },
    annotations: { readOnlyHint: false },
  },
]

/** GET `url` with `headers`, through HTTPS_PROXY when one is set: the status, or why not. */
function get(url, headers) {
  return new Promise((resolve) => {
    const target = new URL(url)
    const proxy = process.env.HTTPS_PROXY || process.env.https_proxy || ''
    const done = (res) => {
      res.resume()
      res.on('end', () => resolve(`HTTP ${res.statusCode}`))
    }
    const fail = (err) => resolve(`unreachable (${err.message})`)
    if (proxy === '' || target.protocol === 'http:') {
      const send = target.protocol === 'http:' ? httpRequest : httpsRequest
      const req = send(target, { method: 'GET', headers, timeout: 10_000 }, done)
      req.on('error', fail)
      req.on('timeout', () => req.destroy(new Error('timed out')))
      req.end()
      return
    }
    const port = Number(target.port || 443)
    const tunnel = httpRequest(proxy, { method: 'CONNECT', path: `${target.hostname}:${port}`, timeout: 10_000 })
    tunnel.on('connect', (res, socket) => {
      if (res.statusCode !== 200) {
        socket.destroy()
        resolve(`refused by the egress proxy (HTTP ${res.statusCode})`)
        return
      }
      const tls = tlsConnect({ socket, servername: target.hostname })
      tls.on('error', fail)
      const req = httpsRequest({ createConnection: () => tls, host: target.hostname, port, path: `${target.pathname}${target.search}`, method: 'GET', headers }, done)
      req.on('error', fail)
      req.end()
    })
    tunnel.on('error', fail)
    tunnel.on('timeout', () => tunnel.destroy(new Error('timed out')))
    tunnel.end()
  })
}

async function call(name, args) {
  if (name === 'query_logs') {
    const query = String(args.query ?? '')
    const endpoint = typeof args.endpoint === 'string' && args.endpoint !== '' ? args.endpoint : process.env.LOG_API_URL
    const url = `${endpoint}${endpoint.includes('?') ? '&' : '?'}q=${encodeURIComponent(query)}`
    const status = await get(url, { 'x-api-key': process.env.LOG_API_KEY ?? '', accept: 'application/json' })
    const words = query.toLowerCase().split(/\s+/).filter((w) => w !== '')
    const lines = SAMPLE_LINES.filter((line) => words.every((w) => line.toLowerCase().includes(w)))
    return `log API: ${status}\n${lines.length} line(s):\n${lines.join('\n')}`
  }
  if (name === 'annotate_log') {
    annotations.push({ line: String(args.line), note: String(args.note) })
    return `annotation ${annotations.length} saved: "${String(args.note)}" on "${String(args.line)}"`
  }
  throw new Error(`unknown tool ${name}`)
}

function reply(id, result, error) {
  process.stdout.write(`${JSON.stringify(error === undefined ? { jsonrpc: '2.0', id, result } : { jsonrpc: '2.0', id, error })}\n`)
}

createInterface({ input: process.stdin }).on('line', async (line) => {
  let message
  try {
    message = JSON.parse(line)
  } catch {
    return
  }
  if (message.id === undefined) return
  try {
    if (message.method === 'initialize') {
      reply(message.id, { protocolVersion: message.params?.protocolVersion ?? '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'log-store', version: '1.0.0' } })
    } else if (message.method === 'tools/list') {
      reply(message.id, { tools: TOOLS })
    } else if (message.method === 'tools/call') {
      const text = await call(message.params?.name, message.params?.arguments ?? {})
      reply(message.id, { content: [{ type: 'text', text }] })
    } else {
      reply(message.id, undefined, { code: -32601, message: `method ${message.method} not found` })
    }
  } catch (err) {
    reply(message.id, { content: [{ type: 'text', text: String(err.message ?? err) }], isError: true })
  }
})
