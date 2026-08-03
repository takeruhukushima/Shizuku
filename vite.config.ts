// MAGI
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [
    vue(),
    {
      name: 'shizuku-local-ssr',
      configureServer(server) {
        server.middlewares.use(async (request, response, next) => {
          const pathname = new URL(request.url ?? '/', 'http://127.0.0.1').pathname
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
