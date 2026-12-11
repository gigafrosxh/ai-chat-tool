export async function verifyWindow(window) {
  const result = await window.webContents.executeJavaScript(`(async () => {
    const providers = await window.agentDesktop.providers();
    return document.querySelector("main h1")?.textContent.trim().length > 0 &&
      ["codex","claude","gemini"].every(name=>providers.some(item=>item.agent===name)) &&
      typeof window.require === "undefined";
  })()`);
  if (!result)
    throw new Error("Desktop-Oberfläche oder Agentenanbindung nicht bereit.");
}
