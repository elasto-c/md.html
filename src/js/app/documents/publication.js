/* Publish version (.md.html) generation and authoring-surface removal
 * Dependencies: documents/source.js, core/config.js and the metadata model.
 * This source fragment is assembled into the private application IIFE by build.js.
 */

    /* =================== Publication renderer (1.9.6) ======================
       The published artifact is a real web document built from state — not
       a screenshot of the reader. Its compiled designation is the publish
       profile: permanently restricted to publish mode, with the read-only
       ethos of a published document — no application-supported way to edit
       the Markdown source or its properties, import replacement content,
       switch to full mode, or generate a Full version (.app.md.html)
       artifact. Reader operations (view preferences, copying, exporting,
       printing) remain and never alter the document.

       The reader-facing surfaces (More → View, Command, Shortcuts, Search)
       stay. The File menu, when the author includes it, is restricted to
       the export operations; Document properties opens the read-only
       popup without the editing form.
    */

    var Publication = {
        esc: function (s) {
            return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
                switch (c) {
                    case "&": return "&amp;";
                    case "<": return "&lt;";
                    case ">": return "&gt;";
                    case '"': return "&quot;";
                    default: return "&#39;";
                }
            });
        },

        /* Elements that never travel with a published artifact. Each is
           removed from the serialized DOM — not hidden — so the published
           file carries no authoring control at all: no import entries, no
           editing panels or dialogs, no full-version export, no import
           settings, and the empty state's import actions. */
        EXCLUDED_MENU_IDS: [
            "mi-edit",
            "edit-menu",
            "mi-meta-edit",
            "file-import-group",
            "mi-import-settings",
            "import-settings",
            "mi-open",
            "mi-open-url",
            "mi-paste",
            "mi-export",
            "mi-export-file-menu",
            "btn-open-empty",
            "btn-paste-empty",
            "btn-url-empty",
        ],

        setFavicon: function (root, href) {
            var link = root.querySelector('link[rel="icon"]');
            if (link && href) link.setAttribute("href", href);
        },

        /* Update or remove one named metadata value. Empty document values
           remove inherited shell metadata instead of leaving product copy in
           the published article. The names passed here are fixed literals. */
        setMeta: function (root, name, content) {
            var nodes = root.querySelectorAll('meta[name="' + name + '"]');
            if (!content) {
                Array.prototype.forEach.call(nodes, function (node) {
                    if (node.parentNode) node.parentNode.removeChild(node);
                });
                return;
            }
            var meta = nodes.length ? nodes[0] : root.createElement("meta");
            if (!nodes.length) {
                meta.setAttribute("name", name);
                root.querySelector("head").appendChild(meta);
            }
            meta.setAttribute("content", String(content));
            for (var i = 1; i < nodes.length; i++) {
                if (nodes[i].parentNode) nodes[i].parentNode.removeChild(nodes[i]);
            }
        },

        setPropertyMeta: function (root, property, content) {
            var nodes = root.querySelectorAll('meta[property="' + property + '"]');
            if (!content) {
                Array.prototype.forEach.call(nodes, function (node) {
                    if (node.parentNode) node.parentNode.removeChild(node);
                });
                return;
            }
            var meta = nodes.length ? nodes[0] : root.createElement("meta");
            if (!nodes.length) {
                meta.setAttribute("property", property);
                root.querySelector("head").appendChild(meta);
            }
            meta.setAttribute("content", String(content));
            for (var i = 1; i < nodes.length; i++) {
                if (nodes[i].parentNode) nodes[i].parentNode.removeChild(nodes[i]);
            }
        },

        setCanonical: function (root, value) {
            var nodes = root.querySelectorAll('link[rel="canonical"]');
            if (!value || !Meta.validCanonical(value)) {
                Array.prototype.forEach.call(nodes, function (node) {
                    if (node.parentNode) node.parentNode.removeChild(node);
                });
                return;
            }
            var link = nodes.length ? nodes[0] : root.createElement("link");
            if (!nodes.length) {
                link.setAttribute("rel", "canonical");
                root.querySelector("head").appendChild(link);
            }
            link.setAttribute("href", String(value));
            for (var i = 1; i < nodes.length; i++) {
                if (nodes[i].parentNode) nodes[i].parentNode.removeChild(nodes[i]);
            }
        },

        setAuthors: function (root, authorText) {
            var existing = root.querySelectorAll('meta[name="author"]');
            Array.prototype.forEach.call(existing, function (node) {
                if (node.parentNode) node.parentNode.removeChild(node);
            });
            Meta.authors(authorText).forEach(function (author) {
                var meta = root.createElement("meta");
                meta.setAttribute("name", "author");
                meta.setAttribute("content", author);
                root.querySelector("head").appendChild(meta);
            });
        },

        /* The compiled payload replaces both the canonical build's
           configuration script and its default-document slot: the
           published artifact designates itself — publish profile,
           permanently publish mode, authored document — and carries the
           document source (frontmatter included or not per the Export
           Settings) plus the exporter's view snapshot and the export
           configuration the published copy starts from. */
        swapEmbed: function (root, doc, payload) {
            var host = root.getElementById("markdown-source");
            if (host && host.parentNode) host.parentNode.removeChild(host);
            var stale = root.querySelectorAll("script");
            for (var i = 0; i < stale.length; i++) {
                if (/^\s*window\.MDHTML_COMPILED\s*=/.test(stale[i].textContent)) {
                    host = stale[i];
                    break;
                }
            }
            var embed = root.createElement("script");
            /* Same containment as every export path: all "<" become
               "\u003c", so no payload byte can open a tag or a comment. */
            embed.textContent =
                "window.MDHTML_COMPILED = " +
                Source.embedPayload(payload) +
                ";";
            if (host) host.parentNode.replaceChild(embed, host);
            else root.body.insertBefore(embed, root.body.firstChild);
        },

        /* Remove the authoring surfaces from the published replica. */
        stripPublishSurfaces: function (root) {
            Publication.EXCLUDED_MENU_IDS.forEach(function (id) {
                var node = root.getElementById(id);
                if (node && node.parentNode) node.parentNode.removeChild(node);
            });

            /* Document properties becomes a direct More item: the shell
               ships it hidden for full mode; a published artifact shows
               it and labels it. */
            var metaItem = root.getElementById("mi-meta");
            if (metaItem) {
                metaItem.removeAttribute("hidden");
                var label = metaItem.querySelector(".menu-item-text");
                if (label) label.textContent = "Document properties";
            }

            /* The properties dialog is read-only: its description, its
               Edit button and the whole editing form are removed — without
               their presence, exactly as the spec requires. The dialog's
               aria-describedby reference goes with them. */
            ["meta-description", "meta-edit", "meta-form"].forEach(function (id) {
                var node = root.getElementById(id);
                if (node && node.parentNode) node.parentNode.removeChild(node);
            });
            var panel = root.getElementById("meta-panel");
            if (panel) panel.removeAttribute("aria-describedby");
        },

        /* Authoring shortcut rows disappear; the File navigation hint
           remains only while the File route exists. */
        stripHelpRows: function (root, withMenu) {
            var rows = root.querySelectorAll("#help-panel .help-row");
            Array.prototype.forEach.call(rows, function (row) {
                if (row.getAttribute("data-authoring") === "true" ||
                    (!withMenu && row.textContent.indexOf("File actions") !== -1)) {
                    if (row.parentNode) row.parentNode.removeChild(row);
                }
            });
        },

        /* The app's own <script> (contains the public API assignment). */
        findAppScript: function (root) {
            var scripts = root.querySelectorAll("script");
            for (var i = scripts.length - 1; i >= 0; i--) {
                var s = scripts[i];
                if (s.getAttribute("src")) continue;
                if (/MDHtml\s*=/.test(s.textContent)) return s;
            }
            return null;
        },

        build: function (doc) {
            if (!doc || !App.bootHTML || typeof DOMParser === "undefined")
                return null;
            /* Use the same effective-metadata precedence as the reader and
               editor. Missing keys retain content fallbacks; explicit empty
               values stay empty (and therefore remove optional head tags). */
            var metadata = Meta.effectiveMeta(doc);
            var title = metadata.title || "Untitled";
            var author = metadata.author;
            var desc = metadata.description;
            var published = Meta.isValidDate(metadata.date) ? metadata.date : "";
            var modified = Meta.isValidDate(metadata.modified) ? metadata.modified : "";
            var canonical = Meta.validCanonical(metadata.canonical) ? metadata.canonical : "";
            var image = Meta.isSafeImageDataUrl(metadata.image) ? metadata.image : "";
            var faviconHref = Meta.isSafeFaviconDataUrl(metadata.favicon)
                ? metadata.favicon
                : "";
            var includeFrontmatter = Config.resolveExportKey("frontmatter");
            var withMenu = Config.resolveExportKey("fileMenu");

            var split = Parser.splitFrontmatter(doc.source);
            var payload = {
                v: 1,
                profile: "publish",
                mode: "publish",
                docRole: "authored",
                source: includeFrontmatter ? doc.source : split.body,
                view: Settings.getAll(),
                export: { frontmatter: includeFrontmatter },
            };

            var root = new DOMParser().parseFromString(
                App.bootHTML,
                "text/html",
            );

            /* 1. The document rides inside the compiled payload. */
            Publication.swapEmbed(root, doc, payload);

            /* 2. Head metadata. Use DOM text/attribute APIs for all values;
               no metadata is concatenated into executable markup. */
            var head = root.querySelector("head");
            var t = root.querySelector("title");
            if (!t) {
                t = root.createElement("title");
                head.appendChild(t);
            }
            t.textContent = title;
            Publication.setAuthors(root, author);
            Publication.setMeta(root, "description", desc);
            Publication.setCanonical(root, canonical);
            Publication.setMeta(root, "date", published);
            Publication.setMeta(root, "last-modified", modified);
            Publication.setMeta(root, "generator", "md.html " + APP_VERSION);

            /* Open Graph article fields and Twitter/X card metadata are
               emitted only when their corresponding document values exist.
               Data-URL images make the HTML self-contained, but are not
               guaranteed to be accepted by external social crawlers. */
            Publication.setPropertyMeta(root, "og:title", title);
            Publication.setPropertyMeta(root, "og:description", desc);
            Publication.setPropertyMeta(root, "og:type", "article");
            Publication.setPropertyMeta(root, "og:url", canonical);
            Publication.setPropertyMeta(root, "og:image", image);
            Publication.setFavicon(root, faviconHref);
            Publication.setPropertyMeta(root, "article:published_time", published);
            Publication.setPropertyMeta(root, "article:modified_time", modified);
            Publication.setMeta(root, "twitter:card", image ? "summary_large_image" : "summary");
            Publication.setMeta(root, "twitter:title", title);
            Publication.setMeta(root, "twitter:description", desc);
            Publication.setMeta(root, "twitter:image", image);

            /* 3. The published, read-only surfaces: authoring controls and
               the editing form leave the artifact entirely. */
            Publication.stripPublishSurfaces(root);
            Publication.stripHelpRows(root, withMenu);

            /* 4. The File route follows the author's export setting. An
               excluded File menu is removed from the artifact together
               with its panels — the published surface never carries a
               control it must not expose; an included one stays in its
               initially hidden panel state. */
            var moreButton = root.getElementById("btn-more");
            if (moreButton) moreButton.hidden = false;
            if (!withMenu) {
                ["mi-file", "doc-menu", "import-settings", "export-settings"].forEach(function (id) {
                    var node = root.getElementById(id);
                    if (node && node.parentNode) node.parentNode.removeChild(node);
                });
            } else {
                var filePanel = root.getElementById("doc-menu");
                if (filePanel) filePanel.hidden = true;
            }

            return (
                "<!doctype html>\n" + root.documentElement.outerHTML
            );
        },
    };
