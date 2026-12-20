import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// `base` must match the GitHub repository name so assets resolve on
// https://<user>.github.io/rock_bands/. Routing uses HashRouter, so deep
// links need no server-side rewrites.
export default defineConfig({
  base: '/rock_bands/',
  plugins: [react()],
});
