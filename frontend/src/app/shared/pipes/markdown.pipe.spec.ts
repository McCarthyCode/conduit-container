import { TestBed } from "@angular/core/testing";
import { MarkdownPipe } from "./markdown.pipe";

describe("MarkdownPipe", () => {
  /** Renders `content` the way the article page shows it. */
  async function render(content: string): Promise<HTMLElement> {
    const pipe = TestBed.runInInjectionContext(() => new MarkdownPipe());
    // A document of its own, where nothing loads or runs.
    const page = document.implementation.createHTMLDocument();
    page.body.innerHTML = await pipe.transform(content);
    return page.body;
  }

  it("turns markdown into HTML", async () => {
    const body = await render(
      "# Title\n\nSome **bold** text and a [link](https://example.com/).\n\n- one\n- two",
    );

    expect(body.querySelector("h1")?.textContent).toBe("Title");
    expect(body.querySelector("strong")?.textContent).toBe("bold");
    expect(body.querySelector("a")?.getAttribute("href")).toBe(
      "https://example.com/",
    );
    expect(body.querySelectorAll("li").length).toBe(2);
  });

  it("gives an empty text for an empty article", async () => {
    expect((await render("")).innerHTML).toBe("");
  });

  it("removes scripts and event handlers, and keeps the text", async () => {
    const body = await render(
      'Before <script>alert(1)</script><img src="x" onerror="alert(1)"> after',
    );

    expect(body.querySelector("script")).toBeNull();
    expect(body.querySelector("[onerror]")).toBeNull();
    expect(body.textContent).toContain("Before");
    expect(body.textContent).toContain("after");
  });

  for (const content of [
    "[click](javascript:alert(1))",
    '<a href="javascript:alert(1)">click</a>',
  ]) {
    it(`disarms the link in ${content}`, async () => {
      const link = (await render(content)).querySelector("a");

      expect(link?.textContent).toBe("click");
      expect(link?.getAttribute("href")).not.toMatch(/^javascript:/);
    });
  }
});
