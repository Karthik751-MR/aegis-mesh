import cvURL from "@techstark/opencv-js/dist/opencv.js?url";
export type Hit = { id: number; points: number[] };
export type Detection = { hits: Hit[]; heap: number };
export class MarkerDetector {
  private worker = new Worker("/markers/worker.js");
  private cancel?: () => void;
  private closed = false;
  private ready = false;
  private busy = false;
  private send(data: string | ImageData) {
    return new Promise<Detection>((resolve, reject) => {
      const timer = setTimeout(() => this.close(), 10000);
      const cleanup = () => {
        clearTimeout(timer);
        this.cancel = undefined;
        this.worker.onmessage = null;
        this.worker.onerror = null;
      };
      this.cancel = () => {
        cleanup();
        reject(new Error("Detector stopped"));
      };
      this.worker.onerror = () => this.close();
      this.worker.onmessage = (e) => {
        if (!e.data) return this.close();
        cleanup();
        resolve(e.data);
      };
      this.worker.postMessage(
        data,
        typeof data === "string" ? [] : [data.data.buffer],
      );
    });
  }
  async detect(image: ImageData) {
    if (
      this.closed ||
      this.busy ||
      !image.width ||
      !image.height ||
      image.width > 1280 ||
      image.height > 960 ||
      image.data.length !== image.width * image.height * 4
    )
      throw Error("Invalid or busy source");
    this.busy = true;
    try {
      if (!this.ready) {
        await this.send(new URL(cvURL, location.href).href);
        this.ready = true;
      }
      return await this.send(image);
    } finally {
      this.busy = false;
    }
  }
  close() {
    this.closed = true;
    this.worker.terminate();
    this.cancel?.();
  }
}
