/** @type {import('tailwindcss').Config} */
module.exports = {
  // hover: styles only where hovering exists; on touch screens (iPhone) they otherwise stick after a tap.
  future: { hoverOnlyWhenSupported: true },
  content: [
    './pages/**/*.{js,jsx}',
    './components/**/*.{js,jsx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        // Variables set in pages/_app.js from lib/fonts.js (next/font).
        sans: ['var(--font-poppins)', 'system-ui', 'sans-serif'],
        script: ['var(--font-script)', 'cursive'],
      },
      keyframes: {
        spinSlow: {
          from: { transform: 'rotate(0deg)' },
          to: { transform: 'rotate(360deg)' },
        },
      },
      animation: {
        'spin-slow': 'spinSlow 8s linear infinite',
      },
      colors: {
        base: '#0a0a0b',
        elevated: '#1a1a1d',
        hover: '#232326',
        spotify: '#1DB954',
      },
    },
  },
}
