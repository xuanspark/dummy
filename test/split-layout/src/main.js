import { createApp } from 'vue'
import Workbench from './Workbench/Workbench.vue'
import metadata from '../package.json'

createApp(Workbench, { edition: 'local', version: metadata.version }).mount('#app')
