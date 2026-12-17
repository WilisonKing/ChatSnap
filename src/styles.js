// Use the live DSH theme tokens for controls. Export artwork has its own palette.
export const CSS = String.raw`
.chatsnap-ui { color:var(--dsw-alias-label-primary); font:inherit; box-sizing:border-box; }
.chatsnap-ui *, .chatsnap-ui *::before, .chatsnap-ui *::after { box-sizing:border-box; }
.chatsnap-icon { display:inline-flex; align-items:center; justify-content:center; flex:none; width:28px; height:28px; padding:5px; border:0; border-radius:6px; background:transparent; color:var(--dsw-alias-label-secondary); cursor:pointer; }
.chatsnap-icon svg { width:16px; height:16px; flex:none; }
.chatsnap-icon:hover { background:var(--dsw-alias-bg-layer-2); color:var(--dsw-alias-label-primary); }
.chatsnap-icon[data-checked='true'] { background:var(--dsw-alias-bg-layer-2); color:var(--dsw-alias-brand-primary); }
.chatsnap-icon:focus-visible, .chatsnap-ui button:focus-visible, .chatsnap-ui input:focus-visible, .chatsnap-ui select:focus-visible { outline:2px solid var(--dsw-alias-brand-primary); outline-offset:2px; }
.chatsnap-icon:disabled { opacity:.45; cursor:default; }
.chatsnap-dock { margin:6px 0; padding:10px 12px; border:1px solid var(--dsw-alias-border-l1); border-radius:12px; background:var(--dsw-alias-bg-layer-1); font-size:13px; }
.chatsnap-toolbar { display:flex; flex-wrap:wrap; align-items:center; gap:6px; }
.chatsnap-count { display:flex; align-items:center; gap:7px; font-weight:600; margin-right:4px; white-space:nowrap; }
.chatsnap-count svg { color:var(--dsw-alias-brand-primary); width:16px; height:16px; }
.chatsnap-spacer { flex:1 1 10px; }
.chatsnap-button { font:inherit; line-height:1.35; min-height:30px; display:inline-flex; align-items:center; justify-content:center; gap:5px; padding:6px 10px; background:var(--dsw-alias-bg-layer-1); color:var(--dsw-alias-label-primary); border:1px solid var(--dsw-alias-border-l1); border-radius:7px; cursor:pointer; white-space:nowrap; }
.chatsnap-button:hover:not(:disabled) { background:var(--dsw-alias-bg-layer-2); border-color:var(--dsw-alias-border-l2); }
.chatsnap-button:disabled { opacity:.45; cursor:default; }
.chatsnap-button[data-plain='true'] { background:transparent; border-color:transparent; padding:5px 7px; color:var(--dsw-alias-label-secondary); }
.chatsnap-button[data-primary='true'] { color:var(--dsw-alias-bg-base); background:var(--dsw-alias-brand-primary); border-color:var(--dsw-alias-brand-primary); font-weight:600; }
.chatsnap-button[data-primary='true']:hover:not(:disabled) { background:color-mix(in srgb,var(--dsw-alias-brand-primary) 90%,var(--dsw-alias-label-primary)); }
.chatsnap-button svg { width:15px; height:15px; flex:none; }
.chatsnap-split { display:inline-flex; align-items:stretch; }
.chatsnap-split .chatsnap-button:first-child { border-radius:7px 0 0 7px; }
.chatsnap-split .chatsnap-button:last-child { border-radius:0 7px 7px 0; border-left-color:var(--dsw-alias-bg-base); padding:5px 7px; }
.chatsnap-status { display:flex; align-items:center; flex-wrap:wrap; gap:7px; margin-top:7px; color:var(--dsw-alias-label-secondary); font-size:12px; line-height:1.5; }
.chatsnap-status[data-kind='success'] { color:var(--dsw-alias-state-success-primary); }
.chatsnap-status[data-kind='error'] { color:var(--dsw-alias-state-error-primary); }
.chatsnap-note { margin:5px 0 0; color:var(--dsw-alias-label-secondary); font-size:12px; line-height:1.5; }
.chatsnap-progress { width:100%; height:3px; appearance:none; border:0; border-radius:8px; background:var(--dsw-alias-bg-layer-2); color:var(--dsw-alias-brand-primary); }
.chatsnap-progress::-webkit-progress-bar { background:var(--dsw-alias-bg-layer-2); border-radius:8px; }
.chatsnap-progress::-webkit-progress-value { background:var(--dsw-alias-brand-primary); border-radius:8px; }
.chatsnap-format-menu { position:fixed; z-index:2147483000; width:228px; max-width:calc(100vw - 16px); max-height:min(72vh,480px); overflow:auto; padding:6px; border:1px solid var(--dsw-alias-border-l2); border-radius:12px; background:var(--dsw-alias-bg-overlay); color:var(--dsw-alias-label-primary); box-shadow:0 8px 28px color-mix(in srgb,var(--dsw-alias-label-primary) 16%,transparent); font-size:13px; }
.chatsnap-menu-section { padding:5px 8px 3px; color:var(--dsw-alias-label-secondary); font-size:11px; }
.chatsnap-menu-section:not(:first-child) { margin-top:4px; border-top:1px solid var(--dsw-alias-border-l1); padding-top:8px; }
.chatsnap-menu-item { display:flex; gap:9px; align-items:center; width:100%; min-height:31px; border:0; padding:6px 9px; background:transparent; color:inherit; font:inherit; text-align:left; border-radius:6px; cursor:pointer; }
.chatsnap-menu-item:hover, .chatsnap-menu-item:focus-visible { background:var(--dsw-alias-bg-layer-2); }
.chatsnap-menu-item svg { width:15px; height:15px; flex:none; }
.chatsnap-menu-item .chatsnap-menu-check { margin-left:auto; color:var(--dsw-alias-brand-primary); }
.chatsnap-dialog { width:min(1120px,calc(100vw - 36px)); max-width:calc(100vw - 36px); max-height:calc(100dvh - 36px); margin:auto; padding:0; border:1px solid var(--dsw-alias-border-l2); border-radius:14px; color:var(--dsw-alias-label-primary); background:var(--dsw-alias-bg-base); box-shadow:0 18px 70px color-mix(in srgb,var(--dsw-alias-label-primary) 20%,transparent); overflow:hidden; font-size:14px; }
.chatsnap-dialog::backdrop { background:color-mix(in srgb,var(--dsw-alias-bg-base) 72%,transparent); }
.chatsnap-dialog[data-small='true'] { width:min(680px,calc(100vw - 36px)); }
.chatsnap-dialog-content { display:flex; flex-direction:column; max-height:calc(100dvh - 38px); }
.chatsnap-dialog-header { display:flex; align-items:center; justify-content:space-between; gap:12px; padding:12px 18px; border-bottom:1px solid var(--dsw-alias-border-l1); }
.chatsnap-dialog-header h2 { font-size:16px; font-weight:600; margin:0; }
.chatsnap-dialog-body { display:flex; flex:1 1 auto; min-height:0; overflow:auto; }
.chatsnap-dialog-footer { padding:10px 16px; border-top:1px solid var(--dsw-alias-border-l1); }
.chatsnap-settings { flex:0 0 238px; overflow:auto; padding:18px; border-right:1px solid var(--dsw-alias-border-l1); background:var(--dsw-alias-bg-layer-1); }
.chatsnap-field { display:flex; flex-direction:column; gap:6px; margin-bottom:15px; font-size:13px; }
.chatsnap-field input[type='text'],.chatsnap-field select { width:100%; height:34px; padding:6px 8px; border:1px solid var(--dsw-alias-border-l2); border-radius:6px; color:var(--dsw-alias-label-primary); background:var(--dsw-alias-bg-base); font:inherit; }
.chatsnap-checkbox { display:flex; align-items:center; gap:8px; margin:10px 0; cursor:pointer; font-size:13px; }
.chatsnap-checkbox input, .chatsnap-message-row input { margin:0; width:16px; height:16px; accent-color:var(--dsw-alias-brand-primary); flex:none; }
.chatsnap-preview { min-width:0; flex:1 1 auto; display:flex; flex-direction:column; gap:10px; background:var(--dsw-alias-bg-layer-2); padding:16px; overflow:auto; }
.chatsnap-preview-paper { min-width:0; flex:none; overflow:auto; border:1px solid var(--dsw-alias-border-l1); border-radius:8px; }
.chatsnap-preview-scaled { position:relative; margin:0 auto; overflow:hidden; }
.chatsnap-preview-content { position:absolute; top:0; left:0; transform-origin:top left; }
.chatsnap-missing { margin-top:7px; padding:8px; border:1px solid var(--dsw-alias-state-warn-primary); border-radius:7px; color:var(--dsw-alias-label-primary); font-size:12px; line-height:1.5; }
.chatsnap-list-body { flex:1 1 auto; min-height:0; display:flex; flex-direction:column; overflow:auto; }
.chatsnap-list-intro { padding:12px 16px; border-bottom:1px solid var(--dsw-alias-border-l1); }
.chatsnap-message-list { overflow:auto; padding:5px 12px 10px; min-height:140px; }
.chatsnap-message-row { display:flex; align-items:flex-start; gap:12px; padding:12px 8px; margin:3px 0; border:1px solid transparent; border-radius:8px; cursor:pointer; }
.chatsnap-message-row:hover { background:var(--dsw-alias-bg-layer-1); }
.chatsnap-message-row[data-checked='true'] { background:var(--dsw-alias-bg-layer-1); border-color:var(--dsw-alias-brand-primary); }
.chatsnap-message-row input { margin-top:2px; }
.chatsnap-message-row strong { font-size:12px; font-weight:600; }
.chatsnap-message-summary { display:block; color:var(--dsw-alias-label-secondary); white-space:pre-wrap; overflow-wrap:anywhere; line-height:1.5; font-size:13px; margin-top:3px; }
.chatsnap-raster-mount { position:fixed; left:-20000px; top:0; width:max-content; height:auto; pointer-events:none; }
.chatsnap-hidden-control { position:fixed; left:-20000px; top:0; width:1px; height:1px; opacity:0; pointer-events:none; }
@media (max-width:720px) {
  .chatsnap-dialog { width:calc(100vw - 16px); max-width:calc(100vw - 16px); max-height:calc(100dvh - 16px); }
  .chatsnap-dialog-content { max-height:calc(100dvh - 18px); }
  .chatsnap-dialog-body { flex-direction:column; }
  .chatsnap-settings { flex:0 0 auto; border-right:none; border-bottom:1px solid var(--dsw-alias-border-l1); display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:6px 14px; overflow:visible; padding:12px; }
  .chatsnap-field { margin:0; }
  .chatsnap-checkbox { margin:4px 0; }
  .chatsnap-preview { overflow:visible; padding:10px; }
  .chatsnap-spacer { flex-basis:0; }
}
@media (pointer:coarse) {
  .chatsnap-icon { min-width:36px; min-height:36px; }
  .chatsnap-button { min-height:36px; }
}
`
