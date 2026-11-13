import "@testing-library/jest-dom";

// jsdom n'implémente pas Blob.arrayBuffer() ni Blob.text(), que tous les
// navigateurs fournissent et que les processeurs utilisent pour lire les
// fichiers. On les complète ici à partir de FileReader, propre à jsdom.
function readBlob<T>(blob: Blob, method: "readAsArrayBuffer" | "readAsText"): Promise<T> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as T);
    reader.onerror = () => reject(reader.error);
    reader[method](blob);
  });
}
if (typeof Blob.prototype.arrayBuffer !== "function") {
  Blob.prototype.arrayBuffer = function (this: Blob) {
    return readBlob<ArrayBuffer>(this, "readAsArrayBuffer");
  };
}
if (typeof Blob.prototype.text !== "function") {
  Blob.prototype.text = function (this: Blob) {
    return readBlob<string>(this, "readAsText");
  };
}

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {},
  }),
});
