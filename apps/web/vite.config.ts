import preact from '@preact/preset-vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [preact()],

  server: {
    proxy: Object.fromEntries(
      ['/api', '/img', '/site.css', '/icon.svg', '/manifest.webmanifest', '/mcp'].map((prefix) => [
        prefix,
        { target: 'http://localhost:3000', changeOrigin: true },
      ]),
    ),
  },

  build: {
    sourcemap: true,
    rollupOptions: {
      input: { app: 'index.html', public: 'src/public.ts' },
      output: {
        entryFileNames: (chunk) => (chunk.name === 'public' ? 'assets/public.js' : 'assets/[name]-[hash].js'),
      },
    },
  },
})
