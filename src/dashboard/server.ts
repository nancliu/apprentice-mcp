import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { dirname, extname, join } from 'node:path'
import { getDb } from '../db/client.js'
import { getMasteryDistributionReport } from './queries.js'

const require = createRequire(import.meta.url)
const __dirname = dirname(fileURLToPath(import.meta.url))
const PUBLIC_DIR = join(__dirname, 'public')

// chart.js exports map doesn't expose dist/chart.umd.js directly;
// resolve the package entry and join the sibling UMD build path.
const CHART_JS_UMD_PATH = join(dirname(require.resolve('chart.js')), 'chart.umd.js')

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
}

async function serveFile(res: ServerResponse, filePath: string, contentType: string): Promise<void> {
  try {
    const content = await readFile(filePath)
    res.writeHead(200, { 'Content-Type': contentType })
    res.end(content)
  } catch {
    res.writeHead(404)
    res.end('Not Found')
  }
}

export interface StartDashboardOptions {
  openBrowser?: boolean
  port?: number
}

export interface DashboardHandle {
  url: string
  close: () => void
}

export async function startDashboard(options: StartDashboardOptions = {}): Promise<DashboardHandle> {
  const db = getDb()

  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    void handleRequest(req, res, db)
  })

  await new Promise<void>((resolve) => server.listen(options.port ?? 0, resolve))
  const address = server.address()
  const port = typeof address === 'object' && address ? address.port : options.port
  const url = `http://localhost:${port}`

  if (options.openBrowser !== false) {
    const { default: open } = await import('open')
    open(url).catch(() => {
      console.error(`无法自动打开浏览器，请手动访问 ${url}`)
    })
  }

  console.log(`apprentice-mcp dashboard running at ${url}`)
  return { url, close: () => server.close() }
}

async function handleRequest(
  req: IncomingMessage,
  res: ServerResponse,
  db: ReturnType<typeof getDb>
): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://localhost')

  if (url.pathname === '/api/mastery-distribution') {
    const report = getMasteryDistributionReport(db)
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify(report))
    return
  }

  if (url.pathname === '/vendor/chart.js') {
    await serveFile(res, CHART_JS_UMD_PATH, CONTENT_TYPES['.js']!)
    return
  }

  if (url.pathname === '/app.js') {
    await serveFile(res, join(PUBLIC_DIR, 'app.js'), CONTENT_TYPES['.js']!)
    return
  }

  const ext = extname(url.pathname) || '.html'
  await serveFile(res, join(PUBLIC_DIR, 'index.html'), CONTENT_TYPES[ext] ?? CONTENT_TYPES['.html']!)
}
