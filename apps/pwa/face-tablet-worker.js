// JANUS · reconoce una cara dentro del navegador, aislado en un worker con la misma CSP que los gestos (solo mismo origen).
// Recibe fotogramas en memoria y devuelve 128 números por cara. Ni la imagen ni los números se guardan aquí.
const ROOT = '/vision-assets/face';
let faces = null, options = null;

self.onmessage = async (event) => {
  const message = event.data || {};
  try {
    if (message.type === 'init') {
      faces = await import(`${ROOT}/face-api.mjs`);
      const none = () => { throw new Error('no disponible en el worker'); };
      faces.env.setEnv({
        Canvas: OffscreenCanvas, CanvasRenderingContext2D: OffscreenCanvasRenderingContext2D, Image: ImageBitmap, ImageData, Video: class {},
        createCanvasElement: () => new OffscreenCanvas(1, 1), createImageElement: none, createVideoElement: none, fetch: self.fetch.bind(self), readFile: none,
      });
      if (!await faces.tf.setBackend('webgl').catch(() => false)) await faces.tf.setBackend('cpu');
      await faces.tf.ready();
      await Promise.all([faces.nets.tinyFaceDetector, faces.nets.faceLandmark68Net, faces.nets.faceRecognitionNet].map((net) => net.loadFromUri(ROOT)));
      options = new faces.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 });
      // La primera pasada compila el modelo y es la lenta: se hace en vacío, antes de encender la cámara.
      const blank = new OffscreenCanvas(160, 160); blank.getContext('2d').fillRect(0, 0, 160, 160);
      await faces.detectAllFaces(blank, options); await faces.nets.faceLandmark68Net.detectLandmarks(blank); await faces.nets.faceRecognitionNet.computeFaceDescriptor(blank);
      self.postMessage({ type: 'ready' });
      return;
    }
    if (message.type === 'frame') {
      const { bitmap } = message, canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      canvas.getContext('2d').drawImage(bitmap, 0, 0); bitmap.close();
      const found = await faces.detectAllFaces(canvas, options), largest = Math.max(0, ...found.map((face) => face.box.width));
      // Una foto en la pared o alguien al fondo no cuenta; otra persona al lado, sí.
      const near = found.filter((face) => face.box.width >= largest * 0.5), size = largest / canvas.width;
      const one = near.length === 1 && size >= 0.14 ? await faces.detectSingleFace(canvas, options).withFaceLandmarks().withFaceDescriptor() : null;
      self.postMessage({ type: 'result', faces: near.length, near: size >= 0.14, ...(one ? { quality: one.detection.score, vector: Array.from(one.descriptor) } : {}) });
      return;
    }
    if (message.type === 'close') self.close();
  } catch (error) {
    self.postMessage({ type: 'error', message: String(error?.message || error) });
  }
};
