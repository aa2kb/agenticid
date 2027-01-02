/** Node has no HTMLRewriter (the Worker does): the same parser, as WebAssembly, behind the same few methods. */
import { HTMLRewriter as WasmRewriter } from "html-rewriter-wasm";
import type { DocumentHandlers, ElementHandlers } from "html-rewriter-wasm";

class NodeHTMLRewriter {
  readonly #elements: [string, ElementHandlers][] = [];
  readonly #documents: DocumentHandlers[] = [];

  on(selector: string, handlers: ElementHandlers): this {
    this.#elements.push([selector, handlers]);
    return this;
  }

  onDocument(handlers: DocumentHandlers): this {
    this.#documents.push(handlers);
    return this;
  }

  transform(response: Response): Response {
    return new Response(
      new ReadableStream<Uint8Array>({
        start: async (controller) => {
          const rewriter = new WasmRewriter((chunk) => {
            if (chunk.length > 0) controller.enqueue(new Uint8Array(chunk));
          });
          try {
            for (const [selector, handlers] of this.#elements) rewriter.on(selector, handlers);
            for (const handlers of this.#documents) rewriter.onDocument(handlers);
            await rewriter.write(new Uint8Array(await response.arrayBuffer()));
            await rewriter.end();
            controller.close();
          } finally {
            rewriter.free();
          }
        },
      }),
    );
  }
}

Object.assign(globalThis, { HTMLRewriter: NodeHTMLRewriter });
