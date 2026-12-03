const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  usuario: {
    create: (data) => ipcRenderer.invoke('usuario:create', data),
    getActive: () => ipcRenderer.invoke('usuario:getActive')
  },
  settings: {
    update: (data) => ipcRenderer.invoke('settings:update', data)
  },
  backup: {
    export: () => ipcRenderer.invoke('backup:export'),
    import: () => ipcRenderer.invoke('backup:import')
  },
  app: {
    factoryReset: () => ipcRenderer.invoke('app:factory-reset')
  },
  catalog: {
    getOptions: () => ipcRenderer.invoke('catalog:options'),
    list: () => ipcRenderer.invoke('catalog:list'),
    get: (id) => ipcRenderer.invoke('catalog:get', id),
    save: (data) => ipcRenderer.invoke('catalog:save', data),
    delete: (id) => ipcRenderer.invoke('catalog:delete', id),
    selectAsset: (type) => ipcRenderer.invoke('catalog:select-asset', type)
  },
  templates: {
    render: (templateName, bookId) => ipcRenderer.invoke('templates:render', templateName, bookId)
  }
});
