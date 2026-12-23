// Ночной режим (ТЗ «Доработки Ziperion» п.4): единая тёмно-графитовая тема с
// мягким контрастом. Страницы свёрстаны на обычных классах Tailwind (bg-white,
// text-slate-600, bg-amber-50…), поэтому оттенки, которые в светлой теме
// означают «фон», «рамку» и «текст», заведены переменными и в .dark меняются
// целиком — без dark:-классов на каждой странице. Насыщенные фоны (bg-blue-600
// у кнопок) остаются как есть.
const palette = require("tailwindcss/colors")

const NEUTRAL = ["slate", "gray", "zinc", "neutral", "stone"]
const HUES = ["red", "orange", "amber", "yellow", "lime", "green", "emerald", "teal", "cyan", "sky", "blue", "indigo", "violet", "purple", "fuchsia", "pink", "rose"]

const SURFACE = "#25262a"
const DARK_NEUTRAL = {
  bg: { 50: "#2b2d31", 100: "#33353a", 200: "#3e4147", 300: "#4c5057" },
  text: { 300: "#6c7078", 400: "#8b8f97", 500: "#a0a4ab", 600: "#b4b8be", 700: "#c8cbd0", 800: "#d8dadf", 900: "#e6e7ea" },
  border: { 50: "#2f3136", 100: "#33353a", 200: "#3c3f45", 300: "#4a4e55", 400: "#5d6169", 900: "#a0a4ab" },
}

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const mix = (hex, share) => rgb(hex).map((v, i) => Math.round(v * share + rgb(SURFACE)[i] * (1 - share)))

const light = { "--k-surface": "255 255 255" }
const dark = { "--k-surface": rgb(SURFACE).join(" ") }
const colors = { bg: {}, text: {}, border: {} }

function define(kind, hue, shade, darkRgb) {
  const name = `--k-${kind}-${hue}-${shade}`
  light[name] = rgb(palette[hue][shade]).join(" ")
  dark[name] = darkRgb.join(" ")
  colors[kind][hue] = { ...colors[kind][hue], [shade]: `rgb(var(${name}) / <alpha-value>)` }
}

for (const hue of NEUTRAL) {
  for (const kind of ["bg", "text", "border"]) {
    for (const [shade, hex] of Object.entries(DARK_NEUTRAL[kind])) define(kind, hue, shade, rgb(hex))
  }
}
for (const hue of HUES) {
  const base = palette[hue][500]
  for (const [shade, share] of [[50, 0.12], [100, 0.2], [200, 0.3]]) define("bg", hue, shade, mix(base, share))
  for (const [shade, share] of [[100, 0.25], [200, 0.35], [300, 0.5]]) define("border", hue, shade, mix(base, share))
  // 50–400 как текст стоят на насыщенном фоне — их не трогаем.
  for (const [shade, to] of [[500, 400], [600, 400], [700, 300], [800, 300], [900, 200]]) define("text", hue, shade, rgb(palette[hue][to]))
}
colors.bg.white = "rgb(var(--k-surface) / <alpha-value>)"

module.exports = {
  colors,
  plugin: ({ addBase }) => addBase({ ":root": light, ".dark": dark }),
}
