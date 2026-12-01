import markdown from "material-icon-theme/icons/markdown.svg?url";
import mermaid from "material-icon-theme/icons/mermaid.svg?url";
import readme from "material-icon-theme/icons/readme.svg?url";
import file from "material-icon-theme/icons/file.svg?url";
import html from "material-icon-theme/icons/html.svg?url";
import image from "material-icon-theme/icons/image.svg?url";
import {
  isHtmlFile,
  isImageFile,
  isMarkdownFile,
} from "../workspace/documentTypes";
import folder from "material-icon-theme/icons/folder-base.svg?url";
import folderOpen from "material-icon-theme/icons/folder-base-open.svg?url";

export function FileIcon({ name, size = 16 }: { name: string; size?: number }) {
  const filename = name.toLocaleLowerCase();
  const source =
    filename === "readme.md"
      ? readme
      : /\.(mmd|mermaid)$/.test(filename)
        ? mermaid
        : isMarkdownFile(filename)
          ? markdown
          : isHtmlFile(filename)
            ? html
            : isImageFile(filename)
              ? image
              : file;
  return (
    <img
      src={source}
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      draggable={false}
      style={{ flexShrink: 0 }}
    />
  );
}

export function FolderIcon({ size = 16 }: { size?: number }) {
  return (
    <span
      data-folder-icon
      style={{
        display: "inline-flex",
        width: size,
        height: size,
        flexShrink: 0,
      }}
      aria-hidden="true"
    >
      <img
        data-folder-state="closed"
        src={folder}
        width={size}
        height={size}
        alt=""
        draggable={false}
      />
      <img
        data-folder-state="open"
        src={folderOpen}
        width={size}
        height={size}
        alt=""
        draggable={false}
      />
    </span>
  );
}
