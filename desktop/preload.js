'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const call = (ch, ...a) => ipcRenderer.invoke(ch, ...a);
contextBridge.exposeInMainWorld('lhNative', {
  init: () => call('lh:init'),
  open: () => call('lh:open'),
  saveDialog: (name, ext) => call('lh:saveDialog', name, ext),
  write: (path, data) => call('lh:write', path, data),
  print: () => call('lh:print'),
  pdf: path => call('lh:pdf', path),
  paste: () => call('lh:paste'),
  newWindow: () => call('lh:new'),
  draftSave: json => call('lh:draftSave', json),
  draftClear: () => call('lh:draftClear'),
  setState: s => ipcRenderer.send('lh:state', s),
  onCloseRequest: cb => ipcRenderer.on('lh:closeRequest', () => cb()),
  closeOk: () => ipcRenderer.send('lh:closeOk'),
  closeWindow: () => ipcRenderer.send('lh:close'),
});
