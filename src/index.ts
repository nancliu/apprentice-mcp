#!/usr/bin/env node
const subcommand = process.argv[2]

if (subcommand === 'dashboard') {
  const { startDashboard } = await import('./dashboard/server.js')
  await startDashboard()
} else {
  const { startMcpServer } = await import('./mcp-server.js')
  await startMcpServer()
}
