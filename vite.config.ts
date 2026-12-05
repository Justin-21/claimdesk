import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), ['API_TARGET', 'PORT'])
  return {
    server: {
      proxy: { '/api': { target: env.API_TARGET || 'http://localhost:' + (env.PORT || 3001) } },
    },
  }
})
