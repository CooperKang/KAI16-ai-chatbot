import react from '@vitejs/plugin-react';
import {defineConfig} from 'vite';

// 배포하는 dist와 섞이지 않게 따로 빌드한다. 서버는 로컬에서만 /lab으로 내준다.
export default defineConfig({
  plugins: [react()],
  base: '/lab/',
  publicDir: false,
  build: {
    outDir: '../dist-lab',
    emptyOutDir: true,
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 1500,
    rolldownOptions: {input: 'lab.html'},
  },
});
