import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

const pageBreakKey = new PluginKey<DecorationSet>("verticalPageBreaks");
const MM_TO_PX = 96 / 25.4;
const PAGE_GAP_MM = 10;
const PAGE_TOP_MARGIN_MM = 33;
const PAGE_BOTTOM_MARGIN_MM = 66;
const PAGE_HEIGHTS_MM: Record<string, number> = { A5: 210, A4: 297, A3: 420 };

function getPageBreakDecorations(view: Parameters<NonNullable<ConstructorParameters<typeof Plugin>[0]["view"]>>[0]) {
  const pageSize = view.dom.getAttribute("data-page-size") ?? "A4";
  const pageHeight = PAGE_HEIGHTS_MM[pageSize];
  if (!pageHeight) return DecorationSet.empty;

  const pagePitch = (pageHeight + PAGE_GAP_MM) * MM_TO_PX;
  const firstPageContentHeight = (pageHeight - PAGE_TOP_MARGIN_MM - PAGE_BOTTOM_MARGIN_MM) * MM_TO_PX;
  const editorTop = view.dom.getBoundingClientRect().top;
  const widgets: Decoration[] = [];

  view.state.doc.descendants((node, pos) => {
    if (!node.isTextblock) return;

    const endPos = pos + node.nodeSize;
    try {
      const endY = view.coordsAtPos(endPos).bottom - editorTop;
      if (endY <= firstPageContentHeight) return;

      const pageIndex = Math.floor((endY - firstPageContentHeight) / pagePitch) + 1;
      const nextPageTextY = pageIndex * pagePitch;
      const spacerHeight = nextPageTextY - endY;
      if (spacerHeight <= 0) return;

      widgets.push(Decoration.widget(endPos, () => {
        const spacer = document.createElement("div");
        spacer.className = "editor-page-break-spacer";
        spacer.style.height = `${spacerHeight}px`;
        spacer.setAttribute("contenteditable", "false");
        spacer.setAttribute("aria-hidden", "true");
        return spacer;
      }, { side: 1, key: `page-break-${endPos}` }));
    } catch {
      // A position may be temporarily unavailable while the editor is mounting.
    }
  });

  return DecorationSet.create(view.state.doc, widgets);
}

export const VerticalPageBreakExtension = Extension.create({
  name: "verticalPageBreaks",

  addProseMirrorPlugins() {
    return [new Plugin<DecorationSet>({
      key: pageBreakKey,
      state: {
        init: () => DecorationSet.empty,
        apply(transaction, decorations) {
          return transaction.getMeta(pageBreakKey) ?? decorations.map(transaction.mapping, transaction.doc);
        },
      },
      props: {
        decorations(state) {
          return pageBreakKey.getState(state) ?? DecorationSet.empty;
        },
      },
      view: (view) => {
        let signature = "";
        let frame = 0;

        const recalculate = () => {
          frame = 0;
          if (view.isDestroyed) return;
          const decorations = getPageBreakDecorations(view);
          const nextSignature = decorations.find().map(item => `${item.from}:${(item.type as { toDOM?: unknown }).toDOM ? "break" : ""}`).join(",");
          if (nextSignature === signature) return;
          signature = nextSignature;
          view.dispatch(view.state.tr.setMeta(pageBreakKey, decorations));
        };

        const schedule = () => {
          if (!frame) frame = requestAnimationFrame(recalculate);
        };
        const observer = new ResizeObserver(schedule);
        observer.observe(view.dom);
        window.addEventListener("resize", schedule);
        schedule();

        return {
          update: schedule,
          destroy() {
            observer.disconnect();
            window.removeEventListener("resize", schedule);
            if (frame) cancelAnimationFrame(frame);
          },
        };
      },
    })];
  },
});
