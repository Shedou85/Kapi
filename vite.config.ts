import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Santykiniai keliai, kad ta pati versija veiktų ir naršyklėje, ir Electron, ir Android.
export default defineConfig({ base: './', plugins: [react()] });
