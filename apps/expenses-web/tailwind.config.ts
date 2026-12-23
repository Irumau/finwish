import type { Config } from 'tailwindcss';
import preset from '@finwish/ui/theme/tailwind-preset';

export default {
  presets: [preset],
  content: ['./index.html', './src/**/*.{ts,tsx}', '../../packages/{ui,account}/src/**/*.{ts,tsx}'],
} satisfies Config;
