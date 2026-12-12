import type { ReportFormat } from "./customize/format.js";

/**
 * The part of the person's Customize choices the PDF follows (GET /exports/:dataset?format=pdf&display=<JSON>).
 * The server keeps its OLD PDF defaults for any key left out, so ALL of these are always sent, defaults included,
 * and the PDF matches the screen. Screen-only choices (negativeRed, bandedRows, gridlines, showRows) are not sent:
 * the server refuses keys it does not know.
 */
export const PDF_DISPLAY_KEYS = [
  "divideBy1000", "showRupeeSign", "negativeStyle", "decimals", "emptyCells", "sectionTitles",
  "headerCompany", "headerTitle", "headerPeriod", "headerOrder", "headerAlign",
  "footerDate", "footerTime", "footerBasis", "footerAlign",
] as const;

const MAX_TITLE = 80;
const MAX_TITLES = 20;

export function pdfDisplay(format: ReportFormat): Record<string, unknown> {
  // Only the titles the person typed (the server's limit: 80 characters each, 20 titles).
  const sectionTitles = Object.fromEntries(
    Object.entries(format.sectionTitles)
      .map(([id, title]) => [id, title.trim().slice(0, MAX_TITLE)] as const)
      .filter(([, title]) => title !== "")
      .slice(0, MAX_TITLES),
  );
  return {
    divideBy1000: format.divideBy1000,
    showRupeeSign: format.showRupeeSign,
    negativeStyle: format.negativeStyle,
    decimals: format.decimals,
    emptyCells: format.emptyCells,
    sectionTitles,
    headerCompany: format.headerCompany,
    headerTitle: format.headerTitle,
    headerPeriod: format.headerPeriod,
    headerOrder: format.headerOrder,
    headerAlign: format.headerAlign,
    footerDate: format.footerDate,
    footerTime: format.footerTime,
    footerBasis: format.footerBasis,
    footerAlign: format.footerAlign,
  };
}
