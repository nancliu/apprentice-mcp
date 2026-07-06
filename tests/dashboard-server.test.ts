import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { resetDbForTests } from '../src/db/client.js'
import { startDashboard, type DashboardHandle } from '../src/dashboard/server.js'

describe('dashboard server', () => {
  let handle: DashboardHandle

  beforeAll(async () => {
    process.env['APPRENTICE_MCP_DB_PATH'] = ':memory:'
    handle = await startDashboard({ openBrowser: false, port: 0 })
  })

  afterAll(() => {
    handle.close()
    resetDbForTests()
    delete process.env['APPRENTICE_MCP_DB_PATH']
  })

  it('serves the mastery distribution API as JSON', async () => {
    const res = await fetch(`${handle.url}/api/mastery-distribution`)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('application/json')
    const body = await res.json()
    expect(body).toHaveProperty('overall')
    expect(body).toHaveProperty('bySubject')
    expect(body).toHaveProperty('byPersona')
  })

  it('serves the index page', async () => {
    const res = await fetch(handle.url)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('text/html')
  })

  it('serves app.js', async () => {
    const res = await fetch(`${handle.url}/app.js`)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('text/javascript')
  })

  it('serves the vendored chart.js', async () => {
    const res = await fetch(`${handle.url}/vendor/chart.js`)
    expect(res.status).toBe(200)
  })
})
