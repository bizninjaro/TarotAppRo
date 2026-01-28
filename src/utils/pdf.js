// src/utils/pdf.js
import jsPDF from "jspdf";
import html2canvas from "html2canvas";

export async function exportElementToPDF({
  elementId,
  filename = "tarot-reading.pdf",
  marginMm = 10,
}) {
  const el = document.getElementById(elementId);
  if (!el) throw new Error(`Nu găsesc elementul cu id="${elementId}" pentru PDF.`);

  const canvas = await html2canvas(el, {
    scale: 2,
    useCORS: true,
    backgroundColor: "#0b0b10",
  });

  const imgData = canvas.toDataURL("image/png");

  const pdf = new jsPDF("p", "mm", "a4");
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();

  const usableW = pageW - marginMm * 2;
  const usableH = pageH - marginMm * 2;

  const imgW = usableW;
  const imgH = (canvas.height * imgW) / canvas.width;

  // Multi-page simplu (ca prima versiune)
  let remaining = imgH;
  let position = marginMm;

  while (remaining > 0) {
    pdf.addImage(imgData, "PNG", marginMm, position, imgW, imgH);
    remaining -= usableH;
    position -= usableH;
    if (remaining > 0) pdf.addPage();
  }

  pdf.save(filename);
}
