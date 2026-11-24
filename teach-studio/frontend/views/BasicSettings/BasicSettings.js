import { defineComponent, onMounted, reactive, ref } from 'vue'
import { request } from '../../api/client.js'
import { state, perform } from '../../stores/workbench.js'

export default defineComponent({
  name: 'BasicSettings',
  setup() {
    const settings = reactive({ record_interval_ms: 200, still_threshold_deg: 0.5, edit_speed_limit: 5 })
    const limits = ref([])
    const load = () => perform(async () => {
      Object.assign(settings, await request('/settings'))
      limits.value = (await request('/settings/limits')).joints
    }, '设置已读取')
    const save = () => perform(() => request('/settings', 'PUT', settings), '设置已保存')
    onMounted(load)
    return { state, settings, limits, load, save }
  },
})
