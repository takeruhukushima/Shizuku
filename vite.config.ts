// MAGI
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  // Bind to the IPv4 loopback so AT Protocol OAuth works: its loopback client
  // rejects the "localhost" hostname (RFC 8252) and requires 127.0.0.1.
  server: { host: '127.0.0.1', port: 5173 },
  plugins: [
    vue(),
    {
      name: 'shizuku-local-ssr',
      configureServer(server) {
        server.middlewares.use(async (request, response, next) => {
          const url = new URL(request.url ?? '/', 'http://127.0.0.1')
          const pathname = url.pathname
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
          if (!/^\/(b|s|c|u)\//.test(pathname)) {
            next()
            return
          }
          const { renderPath } = await server.ssrLoadModule('/src/ssr/render.ts')
          const rendered = await renderPath(request.url ?? pathname)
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
