import { createApp } from 'vue'
import App from './layout/Workbench.vue'
import metadata from './package.json'

createApp(App, { edition: 'ros2', version: metadata.version }).mount('#app')
