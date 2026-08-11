// MAGI
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { getPlatformProxy } from 'wrangler'

type DevBindings = { DB: unknown }

export default defineConfig({
  // Bind to the IPv4 loopback so AT Protocol OAuth works: its loopback client
  // rejects the "localhost" hostname (RFC 8252) and requires 127.0.0.1.
  server: { host: '127.0.0.1', port: 5173 },
  plugins: [
    vue(),
    {
      name: 'shizuku-local-ssr',
      configureServer(server) {
        let platformPromise: ReturnType<typeof getPlatformProxy<DevBindings>> | undefined
        const platform = () => platformPromise ??= getPlatformProxy<DevBindings>({ environment: 'vite', remoteBindings: true })
        server.httpServer?.once('close', () => { void platformPromise?.then(({ dispose }) => dispose()) })

        server.middlewares.use(async (request, response, next) => {
          const url = new URL(request.url ?? '/', 'http://127.0.0.1')
          const pathname = url.pathname
          if (pathname === '/api/requests/recent') {
            response.setHeader('Content-Type', 'application/json; charset=utf-8')
            response.setHeader('Cache-Control', 'no-store')
            try {
              const [{ env }, { searchBounties }] = await Promise.all([
                platform(),
                server.ssrLoadModule('/worker/queries.ts'),
              ])
              response.statusCode = 200
              response.end(JSON.stringify(await searchBounties(env.DB, { status: 'open', limit: 6, offset: 0 })))
            } catch (error) {
              response.statusCode = 503
              response.end(JSON.stringify({ error: error instanceof Error ? error.message : '依頼一覧を取得できません' }))
            }
            return
          }
          if (pathname === '/api/inspect') {
            response.setHeader('Content-Type', 'application/json; charset=utf-8')
            response.setHeader('Cache-Control', 'no-store')
            try {
              const uri = url.searchParams.get('uri')
              const kind = url.searchParams.get('kind')
              if (!uri) throw new Error('uriが必要です')
              if (kind === 'bounty') {
                const { inspectBounty } = await server.ssrLoadModule('/src/resolve/inspect.ts')
                response.statusCode = 200
                response.end(JSON.stringify(await inspectBounty(uri)))
                return
              }
              if (kind === 'submission') {
                const requesterDid = url.searchParams.get('requesterDid')
                if (!requesterDid) throw new Error('requesterDidが必要です')
                const { inspectSubmission } = await server.ssrLoadModule('/src/resolve/inspect.ts')
                response.statusCode = 200
                response.end(JSON.stringify(await inspectSubmission(uri, requesterDid)))
                return
              }
              if (kind === 'credential') {
                const { verifyCredential } = await server.ssrLoadModule('/src/resolve/verify.ts')
                response.statusCode = 200
                response.end(JSON.stringify(await verifyCredential(uri)))
                return
              }
              throw new Error('kindが不正です')
            } catch (error) {
              response.statusCode = 400
              response.end(JSON.stringify({ error: error instanceof Error ? error.message : '確認できません' }))
              return
            }
          }
          if (pathname !== '/requests' && !/^\/(b|s|c|u)\//.test(pathname)) {
            next()
            return
          }
          const { renderPath } = await server.ssrLoadModule('/src/ssr/render.ts')
          let deps = {}
          if (pathname === '/requests') {
            const [{ env }, { searchBounties }] = await Promise.all([
              platform(),
              server.ssrLoadModule('/worker/queries.ts'),
            ])
            deps = { searchBounties: (query: unknown) => searchBounties(env.DB, query) }
          }
          const rendered = await renderPath(request.url ?? pathname, deps)
          response.statusCode = rendered.status
          response.setHeader('Content-Type', 'text/html; charset=utf-8')
          response.setHeader('Cache-Control', 'no-store')
          response.end(rendered.html)
        })
      },
    },
  ],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: { target: 'es2022' },
})
// /MAGI
