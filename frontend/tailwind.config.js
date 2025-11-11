/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/**/*.{js,jsx,ts,tsx}",
    "./public/index.html",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Poppins', 'Inter', 'sans-serif'],
      },
      colors: {
        primary: '#1A73E8',
        secondary: '#34C759',
        neutralBg: '#F8FAFC',
        textMain: '#1E293B',
      },
    },
  },
  plugins: [],
}
