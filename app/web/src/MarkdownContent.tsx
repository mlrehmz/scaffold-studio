/** Render model text as Markdown. Do not run HTML from model output. */
import { memo } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import "./markdownContent.css";

const plugins = [remarkGfm];

export const MarkdownContent = memo(function MarkdownContent({ text }: { text: string }) {
  return <div className="markdown-content"><ReactMarkdown remarkPlugins={plugins} skipHtml
    components={{
      table: ({ children }) => <div className="markdown-table"><table>{children}</table></div>,
      a: ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>,
      img: ({ alt }) => <span className="markdown-image">{alt || "Image"}</span>,
    }}>{text}</ReactMarkdown></div>;
});
