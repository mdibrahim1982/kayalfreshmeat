// Builds the printable Word (.docx) delivery list: a summary page, then one page per zone.
// Loaded only when "Download Word" is pressed (dynamic import), so the shop site stays light.
import {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, AlignmentType, PageOrientation,
  BorderStyle, ShadingType, Footer, PageNumber, HeadingLevel, VerticalAlign, TabStopType,
} from "docx";
import { groupByZone, longDate } from "./deliveryLogic.js";
import { HOME_PICKUP } from "./zones.js";

const GREEN = "14532D", RED = "C4161C", GREY = "808080", HEAD_FILL = "E8F3EA";
// Tamil product names need a complex-script font; Nirmala UI ships with Windows, Latha is the fallback
const FONT = { ascii: "Calibri", hAnsi: "Calibri", eastAsia: "Calibri", cs: "Nirmala UI" };
// "பீஃப் – 1 கிலோ (₹450)"; website orders may carry a plain text line instead
const itemLine = it => it.text || `${it.name}${it.qtyText ? ` – ${it.qtyText}` : ""}${it.amount ? ` (${rupee(it.amount)})` : ""}`;
const rupee = n => `₹${Number(n || 0).toLocaleString("en-IN")}`;

const run = (text, o = {}) => new TextRun({ text, font: FONT, size: 21, ...o });
const para = (children, o = {}) => new Paragraph({ spacing: { before: 0, after: 40 }, ...o, children: Array.isArray(children) ? children : [run(children)] });

const border = { style: BorderStyle.SINGLE, size: 4, color: "A6A6A6" };
const borders = { top: border, bottom: border, left: border, right: border };

const cell = (width, paragraphs, o = {}) => new TableCell({
  width: { size: width, type: WidthType.DXA }, borders, verticalAlign: VerticalAlign.TOP,
  margins: { top: 60, bottom: 60, left: 100, right: 100 }, children: paragraphs, ...o,
});
const headCell = (width, text, align) => cell(width, [para([run(text, { bold: true, color: GREEN })], { alignment: align })], {
  shading: { type: ShadingType.CLEAR, fill: HEAD_FILL, color: "auto" }, verticalAlign: VerticalAlign.CENTER,
});

// A4 landscape, 0.6" margins -> 15110 twips of usable width
const COLS = [500, 2500, 3600, 5300, 1000, 1200, 1010];
const COLS_W = COLS.reduce((a, b) => a + b, 0);

function zoneTable(entries) {
  const head = new TableRow({
    tableHeader: true, cantSplit: true,
    children: [headCell(COLS[0], "No", AlignmentType.CENTER), headCell(COLS[1], "Customer / Mobile"), headCell(COLS[2], "Street & address"),
      headCell(COLS[3], "Items"), headCell(COLS[4], "Delivery", AlignmentType.RIGHT), headCell(COLS[5], "Total", AlignmentType.RIGHT), headCell(COLS[6], "Done", AlignmentType.CENTER)],
  });
  const rows = entries.map((e, i) => new TableRow({
    cantSplit: true,
    children: [
      cell(COLS[0], [para(String(i + 1), { alignment: AlignmentType.CENTER })]),
      cell(COLS[1], [para([run(e.name, { bold: true })]), para([run(e.mobile)]), ...(e.alt ? [para([run(`Alt: ${e.alt}`)])] : [])]),
      cell(COLS[2], [
        para([e.street ? run(e.street, { bold: true }) : e.homePickup || e.zone === HOME_PICKUP ? run("Home pickup", { bold: true }) : run("(street not identified)", { bold: true, color: RED })]),
        para(e.address),
        ...(e.notes ? [para([run(`Note: ${e.notes}`, { italics: true })])] : []),
        ...(e.addOn ? [para([run(`Add On: ${e.addOn}`, { bold: true })])] : []),
      ]),
      cell(COLS[3], e.items.map(it => para(itemLine(it)))),
      cell(COLS[4], [para(e.deliveryCharge ? rupee(e.deliveryCharge) : "–", { alignment: AlignmentType.RIGHT })]),
      cell(COLS[5], [
        para([run(rupee(e.total), { bold: true })], { alignment: AlignmentType.RIGHT }),
        ...(e.payment ? [para([run(e.payment === "COD" ? "COD – collect" : "Paid", { size: 17, bold: e.payment === "COD", color: e.payment === "COD" ? RED : GREY })], { alignment: AlignmentType.RIGHT })] : []),
      ]),
      cell(COLS[6], [para([run("☐", { font: "Segoe UI Symbol", size: 28 })], { alignment: AlignmentType.CENTER })], { verticalAlign: VerticalAlign.CENTER }),
    ],
  }));
  return new Table({ width: { size: COLS_W, type: WidthType.DXA }, columnWidths: COLS, rows: [head, ...rows] });
}

function summaryTable(groups) {
  const W = [3200, 1600, 2200, 2400];
  const head = new TableRow({ tableHeader: true, children: [headCell(W[0], "Zone"), headCell(W[1], "Orders", AlignmentType.RIGHT), headCell(W[2], "Delivery charges", AlignmentType.RIGHT), headCell(W[3], "Total value", AlignmentType.RIGHT)] });
  const body = groups.map(g => new TableRow({ children: [
    cell(W[0], [para(g.zone)]), cell(W[1], [para(String(g.count), { alignment: AlignmentType.RIGHT })]),
    cell(W[2], [para(rupee(g.charges), { alignment: AlignmentType.RIGHT })]), cell(W[3], [para(rupee(g.total), { alignment: AlignmentType.RIGHT })]),
  ] }));
  const sum = k => groups.reduce((s, g) => s + g[k], 0);
  const tot = new TableRow({ children: [
    cell(W[0], [para([run("All zones", { bold: true })])], { shading: { type: ShadingType.CLEAR, fill: HEAD_FILL, color: "auto" } }),
    cell(W[1], [para([run(String(sum("count")), { bold: true })], { alignment: AlignmentType.RIGHT })], { shading: { type: ShadingType.CLEAR, fill: HEAD_FILL, color: "auto" } }),
    cell(W[2], [para([run(rupee(sum("charges")), { bold: true })], { alignment: AlignmentType.RIGHT })], { shading: { type: ShadingType.CLEAR, fill: HEAD_FILL, color: "auto" } }),
    cell(W[3], [para([run(rupee(sum("total")), { bold: true })], { alignment: AlignmentType.RIGHT })], { shading: { type: ShadingType.CLEAR, fill: HEAD_FILL, color: "auto" } }),
  ] });
  return new Table({ width: { size: W.reduce((a, b) => a + b, 0), type: WidthType.DXA }, columnWidths: W, rows: [head, ...body, tot] });
}

const zoneLabel = z => (z === "Unassigned" ? "Unassigned (street not in the zone list)" : z === HOME_PICKUP ? "Home Pickup (customer collects from home)" : z);

// entries: [{ name, mobile, address, street, zone, items:[{name, qtyText, amount}], deliveryCharge, total }]
export function deliveryDocument({ entries, date, shop = "KAYAL FRESH MEAT" }) {
  const groups = groupByZone(entries);
  const grand = groups.reduce((s, g) => s + g.total, 0);
  const dateText = longDate(date);

  const children = [
    new Paragraph({ spacing: { before: 0, after: 40 }, children: [run(shop, { bold: true, size: 40, color: GREEN })] }),
    new Paragraph({ spacing: { before: 0, after: 40 }, children: [run("Delivery plan", { bold: true, size: 32 })] }),
    new Paragraph({
      spacing: { before: 0, after: 200 },
      border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: RED, space: 4 } },
      children: [run(`Delivery date: ${dateText}`, { size: 24 }), run(`     Orders: ${entries.length}     Total: ${rupee(grand)}`, { size: 24, color: GREY })],
    }),
  ];

  if (!entries.length) {
    children.push(para([run("No orders are planned for this date.", { size: 24 })]));
  } else {
    children.push(new Paragraph({ heading: HeadingLevel.HEADING_2, spacing: { before: 120, after: 120 }, children: [run("Summary by zone", { bold: true, size: 28, color: GREEN })] }));
    children.push(summaryTable(groups));
    groups.forEach(g => {
      children.push(new Paragraph({
        heading: HeadingLevel.HEADING_1, pageBreakBefore: true, keepNext: true, spacing: { before: 0, after: 120 },
        children: [run(zoneLabel(g.zone), { bold: true, size: 36, color: GREEN }), run(`   ${g.count} ${g.count === 1 ? "order" : "orders"} · ${rupee(g.total)}`, { size: 26, color: GREY })],
      }));
      children.push(zoneTable(g.entries));
    });
  }

  return new Document({
    creator: shop, title: `${shop} – Delivery plan ${date}`,
    styles: {
      default: { document: { run: { font: FONT, size: 21 } } },
      paragraphStyles: [
        { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: FONT, size: 36, bold: true, color: GREEN }, paragraph: { spacing: { before: 0, after: 120 }, keepNext: true, outlineLevel: 0 } },
        { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: FONT, size: 28, bold: true, color: GREEN }, paragraph: { spacing: { before: 120, after: 120 }, keepNext: true, outlineLevel: 1 } },
      ],
    },
    sections: [{
      properties: { page: { size: { width: 11906, height: 16838, orientation: PageOrientation.LANDSCAPE }, margin: { top: 864, bottom: 864, left: 864, right: 864 } } },
      footers: { default: new Footer({ children: [new Paragraph({
        tabStops: [{ type: TabStopType.RIGHT, position: 15110 }], spacing: { before: 0, after: 0 },
        children: [run(`${shop} · Delivery plan · ${dateText}`, { size: 18, color: GREY }), run("\tPage ", { size: 18, color: GREY }),
          new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 18, color: GREY }), run(" of ", { size: 18, color: GREY }),
          new TextRun({ children: [PageNumber.TOTAL_PAGES], font: FONT, size: 18, color: GREY })],
      })] }) },
      children,
    }],
  });
}

export const deliveryDocBlob = opts => Packer.toBlob(deliveryDocument(opts));
export const deliveryDocBuffer = opts => Packer.toBuffer(deliveryDocument(opts));
