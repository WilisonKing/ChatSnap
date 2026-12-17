import React from 'react'
import { createSelectionStore } from './selection.js'
import { createPreferencesStore } from './preferences.js'
import { createMessageSelector, getShareMessage, getShareMessages, selectMessages, hydrateShareMessages } from './messages.js'
import { COPY_FORMATS, DOWNLOAD_FORMATS, createShareHtml, preparePng, preparePdf, prepareDocx, serialize } from './export.js'
import { FORMATS, makeFilename, writePngNow, writeRichNow, writeTextNow } from './clipboard.js'
import { en, zh } from './locale.js'
import { CSS } from './styles.js'

const { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } = React
const NS = 'chatsnap'
const COPY_KEYS = { png: 'copyPng', text: 'copyText', markdown: 'copyMarkdown', rich: 'copyRich' }
const DOWNLOAD_KEYS = { png: 'savePng', text: 'saveText', markdown: 'saveMarkdown', pdf: 'savePdf', docx: 'saveDocx', html: 'saveHtml', json: 'saveJson' }
const FORMAT_NAMES = { png: 'PNG', text: 'TXT', markdown: 'Markdown', rich: 'HTML', pdf: 'PDF', docx: 'Word', html: 'HTML', json: 'JSON' }

export const inject = ['slots', 'locale', 'sessions']

function Icon({ name, ...props }) {
  const paths = {
    share: <><path d="M12 3v13m-4-9 4-4 4 4"/><path d="M7 11H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-2"/></>,
    checked: <><rect x="3" y="3" width="18" height="18" rx="4"/><path d="m7.5 12 3 3 6-6"/></>,
    square: <rect x="3" y="3" width="18" height="18" rx="4"/>,
    check: <path d="m5 12 4 4L19 6"/>,
    down: <path d="m6 9 6 6 6-6"/>,
    copy: <><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></>,
    picture: <><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8" cy="9" r="1.4"/><path d="m3 16 4-4 4 4 4-6 6 6"/></>,
    file: <><path d="M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10z"/><path d="M13 3v7h7M8 14h8M8 17h6"/></>,
    download: <><path d="M12 3v13m-5-5 5 5 5-5M4 17v3h16v-3"/></>,
    close: <path d="m6 6 12 12M18 6 6 18"/>,
    preview: <><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/></>,
  }
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>{paths[name]}</svg>
}

function IconButton({ label, icon, checked, ongoing, onClick, ...rest }) {
  return <button type="button" className="chatsnap-icon" title={label} aria-label={label}
    aria-pressed={checked === undefined ? undefined : checked}
    data-checked={checked || undefined} data-action-ongoing={ongoing || undefined}
    onClick={onClick} {...rest}>
    <Icon name={icon} width="16" height="16"/>
  </button>
}

function Button({ children, primary, plain, buttonRef, icon, ...props }) {
  return <button ref={buttonRef} type="button" className="chatsnap-button" data-primary={primary || undefined} data-plain={plain || undefined} {...props}>
    {icon && <Icon name={icon}/>} {children}
  </button>
}

function Dialog({ title, small, onDismiss, children, footer, closeLabel }) {
  const ref = useRef(null)
  const heading = useId()
  useLayoutEffect(() => {
    const dialog = ref.current
    const previousFocus = dialog.ownerDocument.activeElement
    dialog.showModal()
    return () => {
      if (dialog.open) dialog.close()
      if (previousFocus?.isConnected) previousFocus.focus?.({ preventScroll: true })
    }
  }, [])
  return <dialog className="chatsnap-ui chatsnap-dialog" data-small={small || undefined} ref={ref} aria-labelledby={heading}
    onCancel={event => { event.preventDefault(); onDismiss() }}
    onClick={event => { if (event.target === event.currentTarget) onDismiss() }}>
    <div className="chatsnap-dialog-content">
      <div className="chatsnap-dialog-header"><h2 id={heading}>{title}</h2><IconButton label={closeLabel} icon="close" onClick={onDismiss}/></div>
      <div className="chatsnap-dialog-body">{children}</div>
      {footer && <div className="chatsnap-dialog-footer">{footer}</div>}
    </div>
  </dialog>
}

function FormatMenu({ anchor, t, selected, onChoose, onDismiss }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const menu = ref.current
    const doc = menu.ownerDocument
    const win = doc.defaultView
    const position = () => {
      const rectangle = anchor.current?.getBoundingClientRect()
      if (!rectangle) return
      const height = menu.offsetHeight
      menu.style.left = `${Math.max(8, Math.min(rectangle.right - menu.offsetWidth, win.innerWidth - menu.offsetWidth - 8))}px`
      menu.style.top = `${rectangle.top - height - 8 >= 8 ? rectangle.top - height - 8 : Math.min(Math.max(8, rectangle.bottom + 8), Math.max(8, win.innerHeight - height - 8))}px`
    }
    position()
    const buttons = () => [...menu.querySelectorAll('button')]
    buttons()[0]?.focus({ preventScroll: true })
    const outside = event => {
      if (!menu.contains(event.target) && !anchor.current?.contains(event.target)) onDismiss(false)
    }
    const key = event => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onDismiss(true); return }
      if (event.key === 'Tab') { onDismiss(false); return }
      if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return
      event.preventDefault()
      const options = buttons()
      let index = options.indexOf(doc.activeElement)
      if (event.key === 'Home') index = 0
      else if (event.key === 'End') index = options.length - 1
      else index = (index + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length
      options[index]?.focus({ preventScroll: true })
    }
    doc.addEventListener('pointerdown', outside, true)
    menu.addEventListener('keydown', key)
    win.addEventListener('resize', position)
    return () => {
      doc.removeEventListener('pointerdown', outside, true)
      menu.removeEventListener('keydown', key)
      win.removeEventListener('resize', position)
    }
  }, [anchor, onDismiss])
  const row = (format, action) => <button key={`${action}-${format}`} type="button" role="menuitem" className="chatsnap-menu-item"
    onClick={() => onChoose(format, action)}>
    <Icon name={format === 'png' ? 'picture' : action === 'copy' ? 'copy' : 'download'}/>
    {t(action === 'copy' ? COPY_KEYS[format] : DOWNLOAD_KEYS[format])}
    {action === 'copy' && selected === format && <Icon name="check" className="chatsnap-menu-check"/>}
  </button>
  return <div ref={ref} className="chatsnap-ui chatsnap-format-menu" role="menu" aria-label={t('formats')}>
    <div className="chatsnap-menu-section">{t('copying')}</div>
    {COPY_FORMATS.map(format => row(format, 'copy'))}
    <div className="chatsnap-menu-section">{t('downloading')}</div>
    {DOWNLOAD_FORMATS.map(format => row(format, 'download'))}
  </div>
}

function MessageList({ messages, state, t, onToggle, onAll, onClear, hasMore }) {
  return <div className="chatsnap-list-body">
    <div className="chatsnap-list-intro">
      <div className="chatsnap-toolbar"><strong>{t('selected', { count: messages.filter(message => state.selected.has(message.id)).length })}</strong><span className="chatsnap-spacer"/>
        <Button onClick={onAll} disabled={Boolean(state.job) || !messages.length}>{t('all')}</Button><Button onClick={onClear} disabled={Boolean(state.job) || !state.selected.size}>{t('clear')}</Button></div>
      <p className="chatsnap-note">{t('selectListHint')}</p>
      {hasMore && <p className="chatsnap-note">{t('moreHistory')}</p>}
    </div>
    <div className="chatsnap-message-list">
      {!messages.length && <p className="chatsnap-note">{t('empty')}</p>}
      {messages.map(message => {
        const selected = state.selected.has(message.id)
        const summary = message.text.trim()
        const attachments = message.attachments?.map(item => item.name || t(item.type === 'image' ? 'image' : 'attachment')).join(' · ')
        return <label key={message.id} className="chatsnap-message-row" data-checked={selected || undefined}>
          <input type="checkbox" checked={selected} readOnly disabled={Boolean(state.job)} onClick={event => onToggle(message.id, event.shiftKey)}/>
          <span style={{ minWidth: 0 }}><strong>{t(message.role)}</strong><span className="chatsnap-message-summary">
            {summary.length > 260 ? `${summary.slice(0, 260)}…` : summary}{attachments ? `${summary ? '\n' : ''}${attachments}` : ''}
          </span></span>
        </label>
      })}
    </div>
  </div>
}

function PreviewSettings({ t, preferences, onPreferences, title, onTitle, disabled }) {
  return <div className="chatsnap-settings" aria-label={t('settings')}>
    <label className="chatsnap-field">{t('theme')}<select value={preferences.theme} disabled={disabled} onChange={event => onPreferences({ theme: event.target.value })}>
      {['light', 'dark', 'chat'].map(theme => <option key={theme} value={theme}>{t(theme)}</option>)}
    </select></label>
    <label className="chatsnap-field">{t('width')}<select value={preferences.width} disabled={disabled} onChange={event => onPreferences({ width: Number(event.target.value) })}>
      {[640, 820, 1080].map(width => <option key={width} value={width}>{width} px</option>)}
    </select></label>
    <label className="chatsnap-field">{t('title')}<input type="text" value={title} maxLength={160} placeholder={t('titlePlaceholder')} disabled={disabled || !preferences.includeTitle} onChange={event => onTitle(event.target.value)}/></label>
    {[['includeTitle', 'showTitle'], ['showTime', 'showTime'], ['showWatermark', 'watermark'], ['includeImages', 'includeImages'], ['rememberFormat', 'rememberFormat']].map(([key, label]) =>
      <label key={key} className="chatsnap-checkbox"><input type="checkbox" checked={preferences[key]} disabled={disabled} onChange={event => onPreferences({ [key]: event.target.checked })}/>{t(label)}</label>)}
    <p className="chatsnap-note">{t('previewHelp')}</p>
  </div>
}

function PreviewPaper({ html, width }) {
  const viewport = useRef(null)
  const paper = useRef(null)
  const [size, setSize] = useState({ scale: 1, height: 0 })
  useLayoutEffect(() => {
    const container = viewport.current
    const content = paper.current
    const measure = () => {
      const scale = Math.min(1, Math.max(0.1, container.clientWidth / width))
      const height = content.offsetHeight
      setSize(previous => previous.scale === scale && previous.height === height ? previous : { scale, height })
    }
    measure()
    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver(measure)
      observer.observe(container)
      observer.observe(content)
      return () => observer.disconnect()
    }
    const win = container.ownerDocument.defaultView
    win.addEventListener('resize', measure)
    return () => win.removeEventListener('resize', measure)
  }, [html, width])
  return <div ref={viewport} className="chatsnap-preview-paper">
    <div className="chatsnap-preview-scaled" style={{ width: width * size.scale, height: size.height * size.scale }}>
      <div ref={paper} className="chatsnap-preview-content" style={{ width, transform: `scale(${size.scale})` }}
        onClick={event => { if (event.target.closest?.('a')) event.preventDefault() }} dangerouslySetInnerHTML={{ __html: html }}/>
    </div>
  </div>
}

function Feedback({ status, busy, t, onDownload, onRetry, onPdf, onCancel }) {
  return <>
    {busy && <><div className="chatsnap-status" role="status"><span>{busy.writing ? t('writing') : t('generating', { format: FORMAT_NAMES[busy.format] })}</span><span className="chatsnap-spacer"/><Button plain onClick={onCancel}>{t(busy.writing ? 'stopWaiting' : 'cancelExport')}</Button></div>
      <progress className="chatsnap-progress" max={1} value={busy.progress ?? undefined} aria-label={t('generating', { format: FORMAT_NAMES[busy.format] })}/></>}
    {!busy && status && <div role="status" aria-live="polite" className="chatsnap-status" data-kind={status.kind}>
      {status.kind === 'success' && <Icon name="check" width="14" height="14"/>}<span>{status.message}</span>
      {status.fallback && status.retry && <Button onClick={() => onRetry(status.fallback)} icon="copy">{t('retryCopy')}</Button>}
      {status.fallback && <Button onClick={() => onDownload(status.fallback)} icon="download">{t('downloadFallback')}</Button>}
      {status.pdf && <Button onClick={onPdf}>{t('savePdf')}</Button>}
    </div>}
  </>
}

export function apply(ctx) {
  const selections = createSelectionStore()
  const preferencesStore = createPreferencesStore()
  const loaded = new Map()
  const translate = ctx.locale.bind(NS)

  ctx.effect(() => ctx.locale.register(NS, 'zh', zh))
  ctx.effect(() => ctx.locale.register(NS, 'en', en))
  ctx.effect(() => () => { selections.dispose(); preferencesStore.dispose(); loaded.clear() })

  function useLocale() {
    const snapshot = useSyncExternalStore(
      useCallback(listener => ctx.locale.subscribe(listener), []),
      useCallback(() => ctx.locale.getSnapshot(), []),
    )
    return { t: translate, language: snapshot.active.startsWith('zh') ? 'zh' : 'en' }
  }

  function useSelection(sessionId) {
    return useSyncExternalStore(
      useCallback(listener => selections.subscribe(sessionId, listener), [sessionId]),
      useCallback(() => selections.get(sessionId), [sessionId]),
    )
  }

  function MessageAction(props) {
    const { t } = useLocale()
    const { sessionId, messageId } = props
    const state = useSelection(sessionId)
    const selector = useCallback(snapshot => getShareMessage(snapshot, messageId), [messageId])
    const message = props.useChat(selector)
    if (!message) return null
    const checked = state.selected.has(messageId)
    return <IconButton
      label={t(state.active ? checked ? 'deselect' : 'select' : 'share')}
      icon={state.active ? checked ? 'checked' : 'square' : 'share'}
      checked={state.active ? checked : undefined} ongoing={state.active} disabled={Boolean(state.job)}
      onClick={event => {
        event.stopPropagation()
        selections.toggle(sessionId, messageId, loaded.get(sessionId) ?? [message], event.shiftKey)
      }}/>
  }

  function HeaderAction(props) {
    const { t } = useLocale()
    const state = useSelection(props.sessionId)
    const available = props.useChat(snapshot => getShareMessages(snapshot).length > 0)
    if (!available) return null
    return <IconButton icon={state.active ? 'checked' : 'share'} label={t(state.active ? 'cancel' : 'share')} checked={state.active} disabled={Boolean(state.job)}
      onClick={event => { event.stopPropagation(); if (state.active) selections.close(props.sessionId); else selections.open(props.sessionId) }}/>
  }

  function ShareDock(props) {
    const { sessionId } = props
    const { t, language } = useLocale()
    const state = useSelection(sessionId)
    const preferences = useSyncExternalStore(preferencesStore.subscribe, preferencesStore.get)
    const selector = useMemo(createMessageSelector, [])
    const messages = props.useChat(selector)
    const hasMore = props.useSession(snapshot => Boolean(snapshot?.hasMore))
    const Portal = props.useDocumentPortal()
    const [title, setTitle] = useState('')
    const [modal, setModal] = useState(null)
    const [menu, setMenu] = useState(false)
    const [busy, setBusy] = useState(null)
    const [status, setStatus] = useState(null)
    const [preview, setPreview] = useState(null)
    const jobRef = useRef(null)
    const rasterRef = useRef(null)
    const menuAnchor = useRef(null)
    const textarea = useRef(null)
    const modalTextarea = useRef(null)
    const downloads = useRef(new Map())
    const picked = useMemo(() => selectMessages(messages, state.selected), [messages, state.selected])
    const previewMessages = useMemo(() => picked.slice(0, 60), [picked])
    const { theme, includeTitle, showTime, showWatermark, includeImages, width } = preferences
    const options = useMemo(() => ({ theme, includeTitle, showTime, showWatermark, includeImages, width }), [theme, includeTitle, showTime, showWatermark, includeImages, width])
    const shareContext = useMemo(() => ({}), [picked, title, language, options])
    const currentStatus = status?.context === shareContext ? status : null
    const locked = Boolean(state.job)
    const missingCount = state.selected.size - picked.length
    const exportDisabled = locked || !picked.length || missingCount > 0

    function report(result) { setStatus({ ...result, context: shareContext }) }

    useLayoutEffect(() => {
      loaded.set(sessionId, messages)
      return () => { if (loaded.get(sessionId) === messages) loaded.delete(sessionId) }
    }, [sessionId, messages])

    useEffect(() => () => {
      const job = jobRef.current
      job?.controller.abort()
      if (job) selections.end(sessionId, job)
      jobRef.current = null
      for (const [url, timer] of downloads.current) { clearTimeout(timer); URL.revokeObjectURL(url) }
      downloads.current.clear()
    }, [])

    useEffect(() => {
      if (state.active) return
      const job = jobRef.current
      job?.controller.abort()
      if (job) selections.end(sessionId, job)
      jobRef.current = null
      setBusy(null); setStatus(null); setModal(null); setMenu(false)
    }, [state.active])

    useEffect(() => {
      if (status && status.context !== shareContext) setStatus(null)
    }, [status, shareContext])

    useEffect(() => {
      if (modal !== 'preview') return
      const controller = new AbortController()
      const token = { source: previewMessages, includeImages: options.includeImages }
      setPreview({ ...token, loading: true })
      hydrateShareMessages(ctx, sessionId, previewMessages, { signal: controller.signal, includeImages: options.includeImages }).then(result => {
        if (!controller.signal.aborted) setPreview({ ...token, ...result, loading: false })
      }, () => { if (!controller.signal.aborted) setPreview({ ...token, loading: false, messages: previewMessages, warnings: [] }) })
      return () => controller.abort()
    }, [modal, sessionId, previewMessages, options.includeImages])

    function downloadFile(artifact) {
      const url = URL.createObjectURL(artifact.blob)
      const owner = rasterRef.current?.ownerDocument ?? document
      const anchor = owner.createElement('a')
      anchor.href = url
      anchor.download = artifact.name
      anchor.click()
      const timer = setTimeout(() => { URL.revokeObjectURL(url); downloads.current.delete(url) }, 30_000)
      downloads.current.set(url, timer)
    }

    const dismissMenu = useCallback(restore => {
      setMenu(false)
      if (restore) menuAnchor.current?.focus({ preventScroll: true })
    }, [])

    function cancelExport() {
      const job = jobRef.current
      if (!job) return
      job.controller.abort()
      jobRef.current = null
      selections.end(sessionId, job)
      setBusy(null)
      report({ kind: 'info', message: t(job.action === 'copy' && job.payloadReady ? 'stoppedWaiting' : 'cancelled') })
    }

    function closeSelection() {
      cancelExport()
      selections.close(sessionId)
    }

    function run(format, action) {
      if (jobRef.current || exportDisabled || !FORMATS[format]) return
      setMenu(false)
      setStatus(null)
      const controller = new AbortController()
      const job = { controller, action, payloadReady: false }
      if (!selections.begin(sessionId, job)) return
      jobRef.current = job
      const signal = controller.signal
      setBusy({ format, progress: null })
      const doc = { title, locale: language, messages: picked }
      const renderOptions = {
        ...options, mount: rasterRef.current,
        onProgress(progress) { if (jobRef.current === job) setBusy({ format, progress }) },
      }
      const name = makeFilename(format, options.includeTitle ? title : '')
      const textual = format === 'text' || format === 'markdown'
      let text
      let plain
      let prepared
      let clipboard
      let richFallback = false

      try {
        if (textual) {
          text = serialize(doc, format, renderOptions)
          prepared = Promise.resolve({ blob: new Blob([text], { type: FORMATS[format].type }), warnings: [], name, format, plain: text })
        } else {
          if (format === 'rich') plain = serialize(doc, 'text', renderOptions)
          // The actual PNG/HTML data is delivered asynchronously. Clipboard
          // API calls are issued below before this click loses activation.
          prepared = (async () => {
            const hydrated = await hydrateShareMessages(ctx, sessionId, picked, { signal, includeImages: options.includeImages })
            if (signal.aborted) throw new DOMException('Export cancelled', 'AbortError')
            const exportDoc = { ...doc, messages: hydrated.messages }
            let blob
            if (format === 'png') blob = await preparePng(exportDoc, renderOptions, signal)
            else if (format === 'pdf') blob = await preparePdf(exportDoc, renderOptions, signal)
            else if (format === 'docx') blob = await prepareDocx(exportDoc, renderOptions, signal)
            else blob = new Blob([serialize(exportDoc, format, renderOptions)], { type: format === 'rich' ? 'text/html' : FORMATS[format].type })
            if (signal.aborted) throw new DOMException('Export cancelled', 'AbortError')
            return { blob, warnings: hydrated.warnings, name, format, plain }
          })()
        }

        prepared = prepared.then(artifact => {
          if (signal.aborted) throw new DOMException('Export cancelled', 'AbortError')
          job.payloadReady = true
          if (jobRef.current === job && action === 'copy') setBusy({ format, progress: 1, writing: true })
          return artifact
        })

        if (action === 'copy') {
          const fallbackControl = modalTextarea.current ?? textarea.current
          if (format === 'png') clipboard = writePngNow(prepared.then(artifact => artifact.blob))
          else if (format === 'rich') {
            const result = writeRichNow(prepared.then(artifact => artifact.blob), plain, fallbackControl)
            clipboard = result.promise
            richFallback = result.fallback
          } else clipboard = writeTextNow(text, fallbackControl)
        }
      } catch (error) { prepared = Promise.reject(error) }

      Promise.allSettled([prepared, clipboard ?? Promise.resolve()]).then(([generated, copied]) => {
        if (jobRef.current !== job) return
        if (signal.aborted) { report({ kind: 'info', message: t('cancelled') }); return }
        if (generated.status === 'rejected') {
          const error = generated.reason
          if (error?.code === 'IMAGE_TOO_LONG') report({ kind: 'error', message: t('imageLimit'), pdf: true })
          else report({ kind: 'error', message: error?.code ? error.message : t('failed') })
          return
        }
        const artifact = generated.value
        const note = artifact.warnings.length ? ` ${t('attachmentWarnings', { count: artifact.warnings.length })}` : ''
        if (action === 'download') {
          try {
            downloadFile(artifact)
            report({ kind: 'success', message: t('downloaded') + note })
          } catch { report({ kind: 'error', message: t('failed'), fallback: artifact }) }
        } else if (copied.status === 'fulfilled') {
          preferencesStore.set({ copyFormat: format })
          report({ kind: 'success', message: t(richFallback ? 'copiedPlain' : format === 'png' ? 'pastedImage' : 'pasted') + note })
        } else {
          report({ kind: 'error', message: t('clipboardFailed') + note, fallback: artifact, retry: true })
        }
      }).finally(() => {
        selections.end(sessionId, job)
        if (jobRef.current === job) { jobRef.current = null; setBusy(null) }
      })
    }

    function downloadFallback(artifact) {
      if (currentStatus?.fallback !== artifact) return
      try { downloadFile(artifact); report({ kind: 'success', message: t('downloaded') }) }
      catch { report({ kind: 'error', message: t('failed'), fallback: artifact, retry: currentStatus.retry }) }
    }

    function retryCopy(artifact) {
      if (jobRef.current || locked || currentStatus?.fallback !== artifact) return
      const job = { controller: new AbortController(), action: 'copy', payloadReady: true }
      if (!selections.begin(sessionId, job)) return
      jobRef.current = job
      setStatus(null)
      setBusy({ format: artifact.format, progress: 1, writing: true })
      const control = modalTextarea.current ?? textarea.current
      let result
      if (artifact.format === 'png') result = { promise: writePngNow(Promise.resolve(artifact.blob)) }
      else if (artifact.format === 'rich') result = writeRichNow(Promise.resolve(artifact.blob), artifact.plain, control)
      else result = { promise: writeTextNow(artifact.plain, control) }
      result.promise.then(() => {
        if (jobRef.current !== job) return
        preferencesStore.set({ copyFormat: artifact.format })
        report({ kind: 'success', message: t(result.fallback ? 'copiedPlain' : artifact.format === 'png' ? 'pastedImage' : 'pasted') })
      }, () => {
        if (jobRef.current === job) report({ kind: 'error', message: t('clipboardFailed'), fallback: artifact, retry: true })
      }).finally(() => {
        selections.end(sessionId, job)
        if (jobRef.current === job) { jobRef.current = null; setBusy(null) }
      })
    }

    const feedback = () => <Feedback status={currentStatus} busy={busy} t={t} onDownload={downloadFallback} onRetry={retryCopy} onPdf={() => run('pdf', 'download')} onCancel={cancelExport}/>
    const selectionControl = () => <>
      <Button plain disabled={locked || !messages.length} onClick={() => selections.all(sessionId, messages)}>{t('all')}</Button>
      <Button plain disabled={locked || !messages.some(message => message.id === state.anchor && message.turn !== undefined)} onClick={() => selections.turn(sessionId, messages)}>{t('turn')}</Button>
      <Button plain disabled={locked || !state.selected.size} onClick={() => selections.clear(sessionId)}>{t('clear')}</Button>
    </>
    const copyFormat = preferences.rememberFormat && COPY_FORMATS.includes(preferences.copyFormat) ? preferences.copyFormat : 'png'
    const previewReady = preview?.source === previewMessages && preview.includeImages === options.includeImages
    const previewHtml = useMemo(() => {
      if (modal !== 'preview') return ''
      const content = previewReady && preview.messages ? preview.messages : previewMessages
      return createShareHtml({ title, locale: language, messages: content }, options)
    }, [modal, previewReady, preview, previewMessages, title, language, options])

    return <>
      <style>{CSS}</style>
      {state.active && <div className="chatsnap-ui chatsnap-dock" aria-label={t('selectMode')}>
        <div className="chatsnap-toolbar">
          <span className="chatsnap-count" aria-live="polite"><Icon name="share"/>{t('selected', { count: picked.length })}</span>
          {selectionControl()}
          <span className="chatsnap-spacer"/>
          <Button onClick={() => { setMenu(false); setModal('messages') }} disabled={locked || !messages.length}>{t('list')}</Button>
          <Button icon="preview" onClick={() => { setMenu(false); setModal('preview') }} disabled={exportDisabled}>{t('preview')}</Button>
          <div className="chatsnap-split">
            <Button primary icon={copyFormat === 'png' ? 'picture' : 'copy'} onClick={() => run(copyFormat, 'copy')} disabled={exportDisabled}>{t(COPY_KEYS[copyFormat])}</Button>
            <Button primary buttonRef={menuAnchor} aria-label={t('formats')} title={t('formats')} aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(open => !open)} disabled={exportDisabled}><Icon name="down"/></Button>
          </div>
          <Button plain onClick={closeSelection} disabled={locked && !busy}>{t(currentStatus?.kind === 'success' ? 'done' : 'cancel')}</Button>
        </div>
        {!picked.length && <p className="chatsnap-note">{t('selectHint')}</p>}
        {missingCount > 0 && <div className="chatsnap-missing" role="status">{t('missing', { count: missingCount })} <Button plain disabled={locked} onClick={() => selections.keepLoaded(sessionId, messages)}>{t('keepLoaded')}</Button></div>}
        {hasMore && <p className="chatsnap-note">{t('moreHistory')}</p>}
        {feedback()}
        <textarea ref={textarea} tabIndex={-1} aria-hidden="true" className="chatsnap-hidden-control"/>
        <Portal>
          <div ref={rasterRef} className="chatsnap-raster-mount" aria-hidden="true"/>
          {menu && !exportDisabled && <FormatMenu anchor={menuAnchor} t={t} selected={copyFormat} onChoose={(format, action) => { menuAnchor.current?.focus({ preventScroll: true }); run(format, action) }} onDismiss={dismissMenu}/>}
          {modal === 'messages' && <Dialog title={t('selectList')} small closeLabel={t('close')} onDismiss={() => setModal(null)}
            footer={<div className="chatsnap-toolbar"><span className="chatsnap-spacer"/><Button primary onClick={() => setModal(null)}>{t('close')}</Button></div>}>
            <MessageList messages={messages} state={state} t={t} hasMore={hasMore} onToggle={(id, range) => selections.toggle(sessionId, id, messages, range)} onAll={() => selections.all(sessionId, messages)} onClear={() => selections.clear(sessionId)}/>
          </Dialog>}
          {modal === 'preview' && <Dialog title={t('previewTitle')} closeLabel={t('close')} onDismiss={() => setModal(null)}
            footer={<><div className="chatsnap-toolbar"><span className="chatsnap-count">{t('selected', { count: picked.length })}</span><span className="chatsnap-spacer"/>
              <Button icon="download" disabled={exportDisabled} onClick={() => run('pdf', 'download')}>{t('savePdf')}</Button>
              <Button icon="picture" primary disabled={exportDisabled} onClick={() => run('png', 'copy')}>{t('copyPng')}</Button>
            </div>{feedback()}<textarea ref={modalTextarea} tabIndex={-1} aria-hidden="true" className="chatsnap-hidden-control"/></>}>
            <PreviewSettings t={t} preferences={preferences} onPreferences={patch => preferencesStore.set(patch)} title={title} onTitle={setTitle} disabled={locked}/>
            <div className="chatsnap-preview">
              {picked.length > previewMessages.length && <div className="chatsnap-note">{t('previewLimit', { count: previewMessages.length })}</div>}
              {previewReady && preview.loading && <div className="chatsnap-note" role="status">{t('preparingImages')}</div>}
              {previewReady && !!preview.warnings?.length && <div className="chatsnap-note">{t('attachmentWarnings', { count: preview.warnings.length })}</div>}
              <PreviewPaper html={previewHtml} width={options.width}/>
            </div>
          </Dialog>}
        </Portal>
      </div>}
    </>
  }

  function DockEntry(props) { return <ShareDock key={props.sessionId} {...props}/> }

  // Use additive, session-scoped slots. Each effect follows the owner slot's
  // lifetime, including plugin recomposition and the corresponding declaration.
  const entries = [
    ['conversation.chat.user-actions', 'chatsnap', MessageAction, 25],
    ['conversation.chat.assistant-actions', 'chatsnap', MessageAction, 25],
    ['conversation.session.header.utilities', 'chatsnap', HeaderAction, 5],
    ['conversation.input.dock', 'chatsnap', DockEntry, 30],
  ]
  for (const [name, id, Component, order] of entries) {
    ctx.slots.inject(name, () => ctx.slots.register({ name, id, order }, Component))
  }
}
