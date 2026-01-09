import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  // Fix: Replaced process.cwd() with '.' to avoid TypeScript error regarding missing 'cwd' property on Process type
  const env = loadEnv(mode, '.', '');
  return {
    plugins: [react()],
    base: './', // Ensures relative paths work on GitHub Pages
    define: {
      // This allows 'process.env.API_KEY' to work in the browser after build
      'process.env.API_KEY': JSON.stringify(env.API_KEY)
    }
  }
})