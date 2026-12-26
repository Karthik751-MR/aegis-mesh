import fs from "node:fs";
import process from "node:process";
import opencv from "@techstark/opencv-js";
opencv.then((cv) => {
  const dict = cv.getPredefinedDictionary(cv.DICT_4X4_50),
    mat = new cv.Mat(),
    codes = [];
  for (let i = 0; i < 50; i++) {
    cv.generateImageMarker(dict, i, 6, mat, 1);
    codes.push(Array.from(mat.data, (x) => (x ? "0" : "1")).join(""));
  }
  mat.delete();
  dict.delete();
  fs.writeFileSync(
    "src/rewind/codes.json",
    JSON.stringify(codes, null, 2) + "\n",
  );
  const ids = [...Array.from({ length: 18 }, (_, i) => i), 46, 47, 48, 49];
  const label = (id) =>
    id < 18
      ? "Object " + id
      : ["Top left 46", "Top right 47", "Bottom right 48", "Bottom left 49"][
          id - 46
        ];
  function cells(id, draw) {
    return Array.from(codes[id], (b, i) =>
      b === "1" ? draw(i % 6, Math.floor(i / 6)) : "",
    ).join("");
  }
  for (const id of ids)
    fs.writeFileSync(
      "public/markers/" + id + ".svg",
      `<svg xmlns="http://www.w3.org/2000/svg" width="60mm" height="68mm" viewBox="0 0 60 68"><rect width="60" height="68" fill="white"/><path d="${cells(id, (x, y) => "M" + (6 + 8 * x) + " " + (6 + 8 * y) + "h8v8h-8Z")}"/><text x="30" y="64" font-family="sans-serif" font-size="4" text-anchor="middle">${label(id)}</text></svg>\n`,
    );
  const pages = [];
  for (let page = 0; page < 3; page++) {
    let stream = "2.834646 0 0 2.834646 0 0 cm\n";
    function text(x, y, str, size = 4) {
      stream +=
        "BT /F " +
        size +
        " Tf " +
        x +
        " " +
        (297 - y) +
        " Td (" +
        str +
        ") Tj ET\n";
    }
    text(
      12,
      13,
      "Aegis Rewind   /   DICT_4X4_50   /   " +
        ["Six demo objects", "Extended set", "Calibration plane"][page],
      5,
    );
    text(
      12,
      21,
      "A4 at 100%   -   Black squares measure 42 mm. Keep at least 6 mm white margin.",
      3.7,
    );
    const list = [ids.slice(0, 6), ids.slice(6, 18), ids.slice(18)][page];
    list.forEach((id, i) => {
      const x = page === 2 ? [14, 154, 154, 14][i] : 21 + 63 * (i % 3),
        y = page === 2 ? [38, 38, 218, 218][i] : 36 + 64 * Math.floor(i / 3);
      stream += cells(
        id,
        (u, v) => x + 7 * u + " " + (297 - y - 7 * v - 7) + " 7 7 re f\n",
      );
      text(x, y + 52, label(id));
    });
    if (page === 2)
      text(
        20,
        150,
        "Use the four anchors around a flat work area. Keep their order.",
        4,
      );
    pages.push(stream);
  }
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count 3 /Kids [4 0 R 6 0 R 8 0 R] >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  pages.forEach((s, i) =>
    objects.push(
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.276 841.89] /Resources << /Font << /F 3 0 R >> >> /Contents " +
        (5 + i * 2) +
        " 0 R >>",
      "<< /Length " + s.length + " >>\nstream\n" + s + "endstream",
    ),
  );
  let pdf = "%PDF-1.4\n",
    xref = "xref\n0 10\n0000000000 65535 f \n";
  objects.forEach((o, i) => {
    xref += String(pdf.length).padStart(10, "0") + " 00000 n \n";
    pdf += i + 1 + " 0 obj\n" + o + "\nendobj\n";
  });
  fs.writeFileSync(
    "public/markers/rewind.pdf",
    pdf +
      xref +
      "trailer\n<< /Size 10 /Root 1 0 R >>\nstartxref\n" +
      pdf.length +
      "\n%%EOF\n",
  );
  process.exit();
});
