/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './src/**/*.{js,jsx}'
  ],
  theme: {
    extend: {
      colors: {
        prism: {
          bg: '#080F1E',
          secondary: '#101B2D',
          surface: '#142238',
          elevated: '#1B2D48',
          border: '#223654',
          accent: '#00D4AA',
          indigo: '#818CF8',
          success: '#22C55E',
          warning: '#F59E0B',
          danger: '#EF4444',
          text: '#F1F5F9',
          muted: '#94A3B8'
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace']
      },
      boxShadow: {
        prism: '0 8px 30px rgba(0, 0, 0, 0.35)',
        glow: '0 0 20px rgba(0, 212, 170, 0.16)'
      }
    }
  },
  plugins: []
};
