// Un clic sur l'icône ouvre DocuSûr dans un onglet (ou revient à celui déjà ouvert).
const api = globalThis.browser ?? globalThis.chrome;
api.action.onClicked.addListener(async () => {
  const url = api.runtime.getURL("app.html");
  const base = api.runtime.getURL("");
  const [tab] = await api.tabs.query({ url: `${base}*` });
  if (tab) {
    await api.tabs.update(tab.id, { active: true });
    await api.windows.update(tab.windowId, { focused: true });
  } else {
    await api.tabs.create({ url });
  }
});
