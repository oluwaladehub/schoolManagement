import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': `${import.meta.dirname}/src` },
    dedupe: ['react', 'react-dom'],
  },
  // Prebundle lazy homepage dependencies together with React. Otherwise a late
  // optimization can leave Motion and React DOM using separate React runtimes.
  optimizeDeps: {
    include: ['react', 'react-dom/client', 'react/jsx-runtime', 'motion/react', 'embla-carousel-react'],
  },
  server: { port: 5173, strictPort: true },
})
