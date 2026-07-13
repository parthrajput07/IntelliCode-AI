/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class', // Support class-based dark mode
  theme: {
    extend: {
      colors: {
        dark: {
          bg: '#0b0f19',        // Deeper background dark slate-blue
          card: '#131c31',      // Card background
          border: '#222f4c',    // Slate blue border
          text: '#f3f4f6',      // White-ish text
          muted: '#9ca3af'      // Muted gray text
        },
        neon: {
          purple: '#a855f7',    // Vibrant neon purple
          teal: '#06b6d4',      // Cyberpunk cyan/teal
          pink: '#ec4899',      // Highlight pink
          green: '#10b981'      // Bright green success
        }
      },
      fontFamily: {
        sans: ['Inter', 'Outfit', 'sans-serif'],
        mono: ['Fira Code', 'Monaco', 'Courier New', 'monospace']
      },
      boxShadow: {
        'glow-purple': '0 0 15px rgba(168, 85, 247, 0.4)',
        'glow-teal': '0 0 15px rgba(6, 182, 212, 0.4)'
      }
    },
  },
  plugins: [],
}
