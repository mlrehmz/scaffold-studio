import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { MarkdownContent } from "./MarkdownContent";

test("renders model Markdown as rich text and tables without running HTML", () => {
  const text = "## Review\n\n**Ready** and *careful*.\n\n| Step | Outcome |\n| --- | --- |\n| Pay | Accepted |\n\n> Check the guard\n\n```ts\nconst ready = true;\n```\n\n<script>alert(1)</script>\n\n[unsafe](javascript:alert%281%29)";
  const html = renderToStaticMarkup(<MarkdownContent text={text} />);
  expect(html).toContain("<h2>Review</h2>");
  expect(html).toContain("<strong>Ready</strong>");
  expect(html).toContain("<em>careful</em>");
  expect(html).toContain("<table>");
  expect(html).toContain("<td>Accepted</td>");
  expect(html).toContain("<blockquote>");
  expect(html).toContain('class="language-ts"');
  expect(html).not.toContain("<script>");
  expect(html).not.toContain('href="javascript:');
});
