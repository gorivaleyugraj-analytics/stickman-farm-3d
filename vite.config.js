import { defineConfig } from 'vite';

export default defineConfig({
  base: '/stickman-farm-3d/',
  server: {
    host: true,
  },
  build: {
    target: 'es2020',
  },
});
