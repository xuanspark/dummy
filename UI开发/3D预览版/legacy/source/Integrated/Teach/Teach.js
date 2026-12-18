import Teach from '../../views/Teach/Teach.js'

export default {
  ...Teach,
  setup(props) {
    const state = Teach.setup(props)
    function setDwell(point, value) {
      const seconds = Number(value)
      point.dwell_ms = Number.isFinite(seconds) && value !== '' ? Math.round(seconds * 1000) : null
      state.dirty.value = true
    }
    return { ...state, setDwell }
  },
}
