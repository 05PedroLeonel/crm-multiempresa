import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// base './' faz o site funcionar dentro do GitHub Pages (endereço com o nome do repositório)
export default defineConfig({
  plugins: [react()],
  base: './',
})
