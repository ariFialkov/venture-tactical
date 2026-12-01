import { defineConfig } from 'vite';

// Relative base so the build works from any sub-path (GitHub Pages, itch, etc.)
export default defineConfig({ base: './', build: { chunkSizeWarningLimit: 900 } });
