// Tailwind v3 のローカルビルド設定（v1.0 で Play CDN から移行）
// v4 はネイティブバイナリ（@tailwindcss/oxide）を読むため、開発機の Application Control ポリシーで落ちる。v3 は純 JS。
/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: { extend: {} },
  plugins: []
};
