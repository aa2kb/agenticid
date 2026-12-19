/** Node has no HTMLRewriter (the Worker does): the same parser, as WebAssembly, behind the same few methods. */
import { HTMLRewriter as WasmRewriter, type DocumentHandlers, type ElementHandlers } from "html-rewriter-wasm";

class NodeHTMLRewriter {
  #elements: [string, ElementHandlers][] = [];
  #documents: DocumentHandlers[] = [];

  on(selector: string, handlers: ElementHandlers) {
    this.#elements.push([selector, handlers]);
    return this;
  }

  onDocument(handlers: DocumentHandlers) {
    this.#documents.push(handlers);
    return this;
  }

  transform(response: Response): Response {
    return new Response(
      new ReadableStream<Uint8Array>({
        start: async (controller) => {
          const rewriter = new WasmRewriter((chunk) => {
            if (chunk.length) controller.enqueue(chunk.slice());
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
