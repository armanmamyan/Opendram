// The desktop renders exports from an authorized workspace snapshot.
function desktopOnly(): never {
  throw new Error("Desktop export required");
}
export {
  desktopOnly as exportDossierPdf,
  desktopOnly as exportInstructionPdf,
  desktopOnly as exportMarkdown,
  desktopOnly as exportPdf,
  desktopOnly as exportXlsx,
};
