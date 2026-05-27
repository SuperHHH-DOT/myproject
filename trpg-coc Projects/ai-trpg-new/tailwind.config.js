/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary:     'var(--color-primary)',
        'primary-dim': 'var(--color-primary-dim)',
        accent:      'var(--color-accent)',
        surface:     'var(--color-surface)',
        bg:          'var(--color-bg)',
        text:        'var(--color-text)',
        'text-dim':  'var(--color-text-dim)',
        danger:      'var(--color-danger)',
        gold:        'var(--color-gold)',
      },
      fontFamily: {
        body:  ['var(--font-body)', 'sans-serif'],
        title: ['var(--font-title)', 'serif'],
      },
    },
  },
  plugins: [],
};
