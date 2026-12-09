import { useEffect, useRef } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import type { Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useAppStore } from "../store/appStore";
import { ENTITY_HIGHLIGHT_KEY, EntityHighlightExtension } from "../extensions/entityHighlight";
import { VerticalPageBreakExtension } from "../extensions/verticalPageBreak";

interface Props {
  mode: "prose" | "notes";
  value: string;
  onChange: (json: string, text: string) => void;
  onEditorReady?: (editor: Editor | null) => void;
  placeholder?: string;
  className?: string;
  pageSize?: "A5" | "A4" | "A3" | "unlimited";
}

const EMPTY_DOC = '{"type":"doc","content":[]}';

function buildExtensions(mode: "prose" | "notes") {
  return [
    StarterKit.configure({
      heading: mode === "prose" ? { levels: [1, 2] } : false,
      blockquote: false,
      bulletList: false,
      orderedList: false,
      listItem: false,
      codeBlock: false,
      code: false,
      horizontalRule: false,
      strike: false,
    }),
    EntityHighlightExtension,
    ...(mode === "prose" ? [VerticalPageBreakExtension] : []),
  ];
}

function getPlainText(editor: Editor | null): string {
  return editor?.getText() ?? "";
}

export function RichTextEditor({ mode, value, onChange, onEditorReady, placeholder, className, pageSize = "A4" }: Props) {
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const onEditorReadyRef = useRef(onEditorReady);
  onEditorReadyRef.current = onEditorReady;

  const entitySignature = useAppStore(state => {
    const all = [...state.rootEntities, ...Object.values(state.entitiesByFolder).flat()];
    return all.map(e => `${e.id}:${e.name}`).join(",");
  });

  const editor = useEditor({
    extensions: buildExtensions(mode),
    content: value && value !== EMPTY_DOC ? JSON.parse(value) : undefined,
    editable: true,
    editorProps: {
      attributes: {
        class: [
          "prose-editor outline-none min-h-full",
          mode === "prose" ? "prose-prose" : "prose-notes",
        ].join(" "),
        ...(placeholder ? { "data-placeholder": placeholder } : {}),
        "data-page-size": pageSize,
        contenteditable: "true",
        spellcheck: "true",
      },
    },
    onUpdate({ editor }) {
      onChangeRef.current(JSON.stringify(editor.getJSON()), getPlainText(editor));
    },
  });

  useEffect(() => {
    if (!editor) return;
    editor.setEditable(true);
    onEditorReadyRef.current?.(editor);

    return () => {
      onEditorReadyRef.current?.(null);
    };
  }, [editor]);

  useEffect(() => {
    if (!editor) return;
    editor.view.dispatch(editor.state.tr.setMeta(ENTITY_HIGHLIGHT_KEY, "refresh"));
  }, [entitySignature, editor]);

  useEffect(() => {
    if (!editor) return;
    editor.setEditable(true);
    editor.view.dom.setAttribute("data-page-size", pageSize);
    window.dispatchEvent(new Event("resize"));
    const current = JSON.stringify(editor.getJSON());
    const incoming = value || EMPTY_DOC;
    if (current !== incoming) {
      try {
        editor.commands.setContent(incoming ? JSON.parse(incoming) : null, { emitUpdate: false });
      } catch {
        editor.commands.setContent(null, { emitUpdate: false });
      }
    }
  }, [value, pageSize, editor]);

  return (
    <div
      className={`${className ?? "h-full"} prose-editor-container`}
      onMouseDown={() => editor?.commands.focus()}
      onClick={() => editor?.commands.focus()}
    >
      <EditorContent editor={editor} className="h-full" />
    </div>
  );
}
