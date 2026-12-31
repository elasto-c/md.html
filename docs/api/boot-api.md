# Web Boot API — reference

> Normative reference for md.html's URL-fragment boot API. The fragment namespace never conflicts with ordinary document-anchor navigation.

## Shape

```text
https://mdhtml.online/#mdhtml?url=https%3A%2F%2Fexample.com%2Fdocument.md&mode=full&v-theme=dark
```

Everything after `#mdhtml` (with an optional `?` separator) is standard URL-parameter syntax. Parameters may appear in any order; the imported URL must be URL-encoded as a parameter value. Unknown or invalid parameters never interrupt document loading; duplicate singleton parameters are rejected with a warning.

## Parameters

| Parameter | Values | Capability |
|---|---|---|
| `url` | an HTTP(S) Markdown/text resource | Import a document by URL |
| `mode` | `full` / `publish` (default `full`) | Select the application mode, subject to the artifact profile |
| `print` | `1` / `0` (default `0`) | Trigger printing once, when the document is ready — never on later view updates |
| `v-theme` | `auto`, `light`, `dark` | Initial view preference |
| `v-auto-hide-toolbar` | `1` / `0` | Initial view preference |
| `v-size` | `s`, `m`, `l` (case-insensitive) | Initial view preference |
| `v-line-height` | `s`, `m`, `l` | Initial view preference |
| `v-width` | `s`, `m`, `l` | Initial view preference |
| `v-text-align` | `left`, `center`, `justify` | Initial view preference |
| `v-typeface` | `sans`, `serif` | Initial view preference |
| `v-raw-html` | `sanitise`, `remove` | Initial view preference |
| `v-header-accent` | `none`, `blue`, `orange`, `yellow`, `green` | Initial view preference |

## Per-profile capabilities

| Capability | Full version (`.app.md.html`) | Publish version (`.md.html`) |
|---|---|---|
| Import a document by URL (`url`) | Yes — overrides a compiled *default* document; an *authored* compiled document keeps its own book with a warning | No — rejected with a warning |
| Select application mode (`mode`) | Yes, subject to the artifact profile | No — publish mode is permanent |
| Set initial view preferences (`v-*`) | Yes | Yes |
| Trigger printing (`print`) | Yes | Yes |

## How the fragment resolves

The fragment is one of five configuration sources and resolves through the documented chains — see [config-precedence.md](config-precedence.md). A failed `url` fetch falls back to the compiled default document with a toast; a GUI import during the session takes precedence over the fragment for the document source. Boot API URLs may remain in browser history; the application never places document text or sensitive information in URL fragments.

## Notes for non-browser consumers

The namespace lives in the **fragment**, which browsers preserve across redirects but some proxies, link unwrappers and non-browser clients do not — prefer linking the artifact directly (`https://mdhtml.online/`) rather than through a redirect when the Boot API parameters matter. AI agents and harnesses can pass documents without a fragment at all by opening the app and using **Paste from clipboard** or **Open markdown file…**.
