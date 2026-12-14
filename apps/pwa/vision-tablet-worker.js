// JANUS · reconocedor de manos de la tablet, aislado en un worker.
// El Core sirve este archivo con su propia CSP (connect-src 'self'): solo puede leer los activos
// locales /vision-assets/ y la telemetría de la librería hacia terceros queda bloqueada por el navegador.
// Recibe fotogramas en memoria y devuelve solo landmarks normalizados y el nombre del gesto. Nada se guarda.
let recognizer = null;

self.onmessage = async (event) => {
  const message = event.data || {};
  try {
    if (message.type === 'init') {
      const { FilesetResolver, GestureRecognizer } = await import('/vision-assets/vision_bundle.mjs');
      const files = await FilesetResolver.forVisionTasks('/vision-assets/wasm', true);
      recognizer = await GestureRecognizer.createFromOptions(files, {
        baseOptions: { modelAssetPath: '/vision-assets/gesture_recognizer.task', delegate: 'CPU' },
        runningMode: 'VIDEO',
        numHands: 2,
      });
      self.postMessage({ type: 'ready' });
      return;
    }
    if (message.type === 'frame') {
      const bitmap = message.bitmap;
      if (!recognizer) { bitmap?.close?.(); return; }
      const result = recognizer.recognizeForVideo(bitmap, message.t);
      bitmap.close();
      const hands = (result.landmarks || []).slice(0, 2).map((landmarks, index) => ({
        landmarks: landmarks.map((p) => ({ x: p.x, y: p.y })),
        gesture: result.gestures?.[index]?.[0]?.categoryName || 'None',
      }));
      self.postMessage({ type: 'result', t: message.t, hands });
      return;
    }
    if (message.type === 'close') {
      recognizer?.close?.();
      recognizer = null;
      self.close();
    }
  } catch (error) {
    self.postMessage({ type: 'error', message: String(error?.message || error) });
  }
};
