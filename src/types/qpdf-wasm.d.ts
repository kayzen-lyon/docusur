// Le paquet @jspawn/qpdf-wasm ne fournit pas de types pour son build UMD.
declare module "@jspawn/qpdf-wasm/qpdf.js" {
  const createQpdf: (config: Record<string, unknown>) => Promise<unknown>;
  export default createQpdf;
}
