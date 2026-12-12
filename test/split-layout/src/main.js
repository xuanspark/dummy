import { createApp } from 'vue'
import Workbench from './Workbench/Workbench.vue'
import Live from './Live/Live.vue'
import metadata from '../package.json'

if (document.querySelector('#app')) {
  createApp(Workbench, { edition: 'local', version: metadata.version }).mount('#app')
}

export function mountLive(subscribe) {
  createApp(Live, { subscribe }).mount('#live')
}
