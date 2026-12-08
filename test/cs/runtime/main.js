import { createApp } from 'vue'
import Workbench from '../../../shared/workbench/Integrated/Integrated.vue'

const edition = document.documentElement.dataset.edition === 'ros2' ? 'ros2' : 'local'
createApp(Workbench, { edition, version: edition === 'ros2' ? __ROS_VERSION__ : __LOCAL_VERSION__ }).mount('#app')
