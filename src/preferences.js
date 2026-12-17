const KEY = 'chatsnap.preferences.v1'
const COPY = new Set(['png', 'text', 'markdown', 'rich'])
const THEMES = new Set(['light', 'dark', 'chat'])

export const DEFAULT_PREFERENCES = Object.freeze({
  copyFormat: 'png', rememberFormat: false, theme: 'light', includeTitle: true, showTime: false,
  showWatermark: true, includeImages: true, width: 820,
})

export function normalizePreferences(value) {
  const raw = value && typeof value === 'object' ? value : {}
  const result = { ...DEFAULT_PREFERENCES }
  if (COPY.has(raw.copyFormat)) result.copyFormat = raw.copyFormat
  if (THEMES.has(raw.theme)) result.theme = raw.theme
  for (const key of ['rememberFormat', 'includeTitle', 'showTime', 'showWatermark', 'includeImages']) {
    if (typeof raw[key] === 'boolean') result[key] = raw[key]
  }
  if ([640, 820, 1080].includes(raw.width)) result.width = raw.width
  return result
}

export function createPreferencesStore() {
  let preferences = { ...DEFAULT_PREFERENCES }
  try { preferences = normalizePreferences(JSON.parse(globalThis.localStorage?.getItem(KEY) ?? 'null')) }
  catch { /* The same preferences remain available in memory. */ }
  const listeners = new Set()
  return {
    get: () => preferences,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener) },
    set(patch) {
      preferences = normalizePreferences({ ...preferences, ...patch })
      try { globalThis.localStorage?.setItem(KEY, JSON.stringify(preferences)) }
      catch { /* Storage can be disabled by the client. */ }
      listeners.forEach(listener => listener())
    },
    dispose() { listeners.clear() },
  }
}
