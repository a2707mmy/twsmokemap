/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // 主色：沉穩的青藍，乾淨、不刺眼
        brand: {
          50: '#eef7f7',
          100: '#d6ecec',
          500: '#0e8d8d',
          600: '#0b7575',
          700: '#095e5e',
        },
        // 吸菸區 = 官方（青藍）/ 眾包（琥珀）；煙味回報 = 紅
        official: '#0b7575',
        crowd: '#d97706',
        smell: '#dc2626',
      },
      fontFamily: {
        // 用裝置內建的中文字型，不從 Google Fonts 下載（思源黑體網路字型約 1 MB，會拖慢手機載入）：
        // iPhone／Mac 蘋方、Android 內建思源黑體（Noto Sans CJK）、Windows 微軟正黑體
        sans: [
          '"PingFang TC"',
          '"Noto Sans TC"',
          '"Noto Sans CJK TC"',
          '"Microsoft JhengHei"',
          'system-ui',
          'sans-serif',
        ],
      },
    },
  },
  plugins: [],
};
