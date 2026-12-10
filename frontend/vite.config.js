import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In dev, the browser calls http://localhost:5173/api/... and Vite forwards it to Laragon.
// Same origin means the login cookie works with no CORS setup.
// The api/ folder is at C:\laragon\www\HatidFile\api
export default defineConfig({
  plugins: [react()],
  // './' lets the built app (npm run build -> dist/) run from any folder, next to api/.
  base: './',
  server: {
    proxy: {
      '/api': {
        target: 'http://127.0.0.1',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, '/HatidFile/api'),
      },
    },
  },
});