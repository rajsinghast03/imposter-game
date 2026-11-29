/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['Fredoka', 'Nunito', 'system-ui', 'sans-serif'],
        body: ['Nunito', 'system-ui', 'sans-serif'],
      },
      colors: {
        brand: {
          50: '#F6F3FF',
          100: '#EDE7FF',
          200: '#DCD0FF',
          300: '#BBA6FF',
          400: '#9A7BFF',
          500: '#7B4DFF',
          600: '#6C3CE9',
          700: '#5B2DD6',
          800: '#4A1FB8',
          900: '#2E1478',
        },
        ink: { DEFAULT: '#24164F', soft: '#5A4D86', faint: '#9A8FC2' },
        sun: { light: '#FFDE66', DEFAULT: '#FFC933', deep: '#FFB800', edge: '#D99A00', text: '#2B1B00' },
        night: { DEFAULT: '#2A1478', deep: '#170B4A' },
        danger: { DEFAULT: '#F43F5E', soft: '#FFE4EA' },
        ok: { DEFAULT: '#16A34A', soft: '#DCFCE7' },
      },
      boxShadow: {
        card: '0 1px 0 rgba(255,255,255,0.8) inset, 0 14px 34px -14px rgba(76,40,180,0.30)',
        float: '0 18px 40px -16px rgba(76,40,180,0.45)',
      },
      animation: {
        'fade-in': 'fadeIn 0.3s ease-out',
        'slide-up': 'slideUp 0.35s cubic-bezier(0.16, 1, 0.3, 1)',
        'bounce-in': 'bounceIn 0.5s cubic-bezier(0.34, 1.56, 0.64, 1)',
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        float: 'float 5s ease-in-out infinite',
      },
      keyframes: {
        fadeIn: { from: { opacity: '0' }, to: { opacity: '1' } },
        slideUp: {
          from: { opacity: '0', transform: 'translateY(24px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        bounceIn: {
          from: { opacity: '0', transform: 'scale(0.8)' },
          to: { opacity: '1', transform: 'scale(1)' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-10px)' },
        },
      },
    },
  },
  plugins: [],
};
