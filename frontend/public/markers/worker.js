/* global self, importScripts */
let detector, cv;
self.onmessage = ({ data }) => {
  try {
    if (typeof data === "string") {
      importScripts(data);
      self.cv.then((lib) => {
        cv = lib;
        const dict = cv.getPredefinedDictionary(cv.DICT_4X4_50),
          p = new cv.aruco_DetectorParameters(),
          r = new cv.aruco_RefineParameters(10, 3, true);
        try {
          detector = new cv.aruco_ArucoDetector(dict, p, r);
        } finally {
          dict.delete();
          p.delete();
          r.delete();
        }
        self.postMessage(true);
      });
      return;
    }
    const owned = [];
    function own(m) {
      owned.push(m);
      return m;
    }
    try {
      const src = own(cv.matFromImageData(data)),
        gray = own(new cv.Mat()),
        ids = own(new cv.Mat()),
        corners = own(new cv.MatVector()),
        reject = own(new cv.MatVector());
      cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
      detector.detectMarkers(gray, corners, ids, reject);
      const hits = [];
      if (corners.size() > 64) throw Error();
      for (let i = 0; i < corners.size(); i++) {
        const c = own(corners.get(i));
        hits.push({ id: ids.data32S[i], points: Array.from(c.data32F) });
      }
      self.postMessage({ hits, heap: cv.HEAPU8.byteLength });
    } finally {
      for (const m of owned.reverse()) m.delete();
    }
  } catch {
    self.postMessage(false);
  }
};
