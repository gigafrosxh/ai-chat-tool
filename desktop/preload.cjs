const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld(
  "agentDesktop",
  Object.freeze({
    providers: () => ipcRenderer.invoke("providers"),
    chooseProject: () => ipcRenderer.invoke("choose-project"),
    run: ({ projectId, agent, prompt, sessionId }) =>
      ipcRenderer.invoke("run-agent", { projectId, agent, prompt, sessionId }),
    history: () => ipcRenderer.invoke("import-history"),
  }),
);
