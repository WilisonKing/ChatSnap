import { selectRange, selectTurn, toggleSelection } from './messages.js'

const EMPTY = Object.freeze({ active: false, selected: new Set(), anchor: null, job: null })

/** One ephemeral selection per session, shared by all its slot entries. */
export function createSelectionStore() {
  const entries = new Map()
  const listeners = new Map()
  const get = id => entries.get(id) ?? EMPTY
  const set = (id, state) => {
    if (!state.active) entries.delete(id)
    else entries.set(id, state)
    listeners.get(id)?.forEach(listener => listener())
  }
  return {
    get,
    subscribe(id, listener) {
      let group = listeners.get(id)
      if (!group) listeners.set(id, group = new Set())
      group.add(listener)
      return () => {
        group.delete(listener)
        if (group.size === 0) listeners.delete(id)
      }
    },
    open(id) {
      if (!get(id).active) set(id, { ...EMPTY, active: true, selected: new Set() })
    },
    close(id) { if (!get(id).job) set(id, EMPTY) },
    clear(id) { if (!get(id).job) set(id, { ...EMPTY, active: true, selected: new Set() }) },
    toggle(id, messageId, messages, range = false) {
      const state = get(id)
      if (state.job) return
      const selected = range && state.anchor !== null
        ? selectRange(messages, state.selected, state.anchor, messageId)
        : toggleSelection(state.selected, messageId)
      set(id, { active: true, selected, anchor: messageId, job: null })
    },
    all(id, messages) {
      const state = get(id)
      if (state.job) return
      set(id, { ...state, active: true, selected: new Set(messages.map(message => message.id)) })
    },
    turn(id, messages) {
      const state = get(id)
      if (state.job) return
      set(id, { ...state, selected: selectTurn(messages, state.selected, state.anchor) })
    },
    keepLoaded(id, messages) {
      const state = get(id)
      if (state.job) return
      const available = new Set(messages.map(message => message.id))
      set(id, { ...state, selected: new Set([...state.selected].filter(messageId => available.has(messageId))) })
    },
    begin(id, job) {
      const state = get(id)
      if (state.job || !state.active) return false
      set(id, { ...state, job })
      return true
    },
    end(id, job) {
      const state = get(id)
      if (state.job === job) set(id, { ...state, job: null })
    },
    dispose() {
      entries.clear()
      listeners.forEach(group => group.forEach(listener => listener()))
      listeners.clear()
    },
  }
}
