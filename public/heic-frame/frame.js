/* DocuSûr — cadre de conversion HEIC/HEIF → JPEG, entièrement dans le navigateur.
 * Reçoit { type: 'docusur-heic', id, buffer, quality } de la page parente (même origine
 * uniquement), renvoie { type: 'docusur-heic-result', id, ok, buffers } ou
 * { ..., ok: false, error }. Aucun envoi réseau. */
(function () {
  'use strict';
  window.addEventListener('message', function (e) {
    if (e.origin !== location.origin || e.source !== window.parent) return;
    var m = e.data || {};
    if (m.type !== 'docusur-heic' || !(m.buffer instanceof ArrayBuffer)) return;
    var reply = function (r, transfer) {
      r.type = 'docusur-heic-result'; r.id = m.id;
      window.parent.postMessage(r, location.origin, transfer || []);
    };
    Promise.resolve()
      .then(function () {
        return window.heic2any({ blob: new Blob([m.buffer], { type: 'image/heic' }), toType: 'image/jpeg', quality: m.quality || 0.92 });
      })
      .then(function (out) {
        var blobs = Array.isArray(out) ? out : [out];
        return Promise.all(blobs.map(function (b) { return b.arrayBuffer(); }));
      })
      .then(function (buffers) { reply({ ok: true, buffers: buffers }, buffers); })
      .catch(function (err) { reply({ ok: false, error: String((err && (err.message || err.code)) || 'conversion impossible') }); });
  });
  window.parent.postMessage({ type: 'docusur-heic-ready' }, location.origin);
})();
