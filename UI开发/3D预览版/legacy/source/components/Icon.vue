<script setup>
defineProps({ name: { type: String, default: 'grid' } })
const paths = {
  grid: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  sliders: 'M4 4v16 M12 4v16 M20 4v16 M1 8h6 M9 16h6 M17 8h6',
  motion: 'M4 18h16 M6 18v-5l6-4 4 3 M12 9l-2-5 4-2 3 5-5 2 M16 12l4-2 2 3-3 2',
  teach: 'M5 4h14v17H5z M9 2h6v4H9z M9 11h6 M9 15h6',
  plug: 'M8 3v5 M16 3v5 M6 8h12v4a6 6 0 0 1-6 6v3 M8 21h8',
  terminal: 'm4 6 5 6-5 6 M12 18h8',
  refresh: 'M20 7v5h-5 M4 17v-5h5 M5 8a8 8 0 0 1 14-2l1 6 M4 12l1 6a8 8 0 0 0 14-2',
  arrow: 'M4 12h16 M14 6l6 6-6 6',
  plus: 'M12 5v14 M5 12h14',
  play: 'm8 4 12 8-12 8z',
  pause: 'M8 5v14 M16 5v14',
  stop: 'M5 5h14v14H5z',
  save: 'M4 3h13l4 4v14H3V3h1 M7 3v6h10V3 M7 21v-8h10v8',
  point: 'M12 3v4 M12 17v4 M3 12h4 M17 12h4 M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  check: 'm5 12 4 4L19 6',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M12 11v6 M12 7v1',
  close: 'm6 6 12 12 M18 6 6 18',
  chevron: 'm9 5 7 7-7 7',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M12 7v5l3 2',
}
</script>

<template>
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path :d="paths[name] || paths.grid" />
  </svg>
</template>
