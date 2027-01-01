/** Starts Scalar in the browser with our spec and our names for its menu buttons. */
export const initScript = `// Same-origin spec (served by the Worker, with the CLI x-codeSamples). Nothing is loaded from a CDN and
// no request goes to Scalar: fonts, telemetry, the proxy and the hosted agent are all off.
// The text list of operations (for crawlers and readers without JavaScript) gives way to the interactive reference.
var apiFallback = document.querySelector("main.api-fallback");
if (apiFallback) apiFallback.remove();
Scalar.createApiReference("#app", {
  url: "/api/openapi.json",
  withDefaultFonts: false,
  telemetry: false,
  agent: { disabled: true },
  mcp: { disabled: true },
  showDeveloperTools: "never",
  hideDownloadButton: false,
  metaData: { title: "API reference | AgenticID" },
});

// On phones Scalar shows its own button (the hamburger under our header) that opens the list of API operations and the
// search. Scalar names it "Open Menu" (and "Close Menu" once open), the same as the site menu was named, so the text
// Scalar already renders for screen readers is replaced: "API navigation" / "Close API navigation". site.css shows it
// next to the icon; the site menu keeps "Site menu".
(function () {
  var NAMES = { "Open Menu": "API navigation", "Close Menu": "Close API navigation" };
  function rename() {
    var labels = document.querySelectorAll("#app button > .sr-only");
    for (var i = 0; i < labels.length; i++) {
      var next = NAMES[labels[i].textContent];
      if (next) labels[i].textContent = next;
    }
  }
  new MutationObserver(rename).observe(document.getElementById("app"), { childList: true, subtree: true, characterData: true });
  rename();
})();
`;
