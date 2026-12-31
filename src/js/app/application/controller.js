/* Application lifecycle, document orchestration and import handling
 * Dependencies: the config, session, document, reader and UI modules.
 * This source fragment is assembled into the private application IIFE by build.js.
 */

    /* ================================ App ================================== */

    var App = {
        state: "booting", /* booting | empty | loading | reading | error */
        current: null,
        _operationSequence: 0,
        _lastCommittedOperationId: 0,
        _activeOperations: Object.create(null),
        _loadingOperationId: null,
        /* Print-once (1.9.6): a print request from the Boot API, the
           compiled artifact or a document's frontmatter fires when a
           document carrying it becomes ready — never again on later view
           updates (in-place re-renders carry the "reloaded" origin). */
        _autoPrinted: false,
        activePopover: null,
        menuView: "home",
        menuReturnFocus: null,
        toolbarHidden: false,
        _toolbarScroll: { lastY: null, direction: 0, distance: 0 },

        createImportContext: function (origin, fileMeta) {
            var meta = fileMeta || {};
            var controller = typeof AbortController === "function"
                ? new AbortController()
                : null;
            var context = {
                id: ++App._operationSequence,
                origin: String(origin || "imported"),
                sourceName: meta.name || null,
                sourceExtension: meta.ext || null,
                startedAt: Date.now(),
                controller: controller,
                signal: controller ? controller.signal : null,
                retired: false,
            };
            App._activeOperations[context.id] = context;
            return context;
        },

        operationCanCommit: function (context) {
            return !!context && !context.retired &&
                !(context.signal && context.signal.aborted) &&
                context.id > App._lastCommittedOperationId;
        },

        finishImport: function (context) {
            if (!context || context.retired) return;
            context.retired = true;
            delete App._activeOperations[context.id];
        },

        cancelImport: function (context) {
            if (!context || context.retired) return;
            context.cancelled = true;
            try { if (context.controller) context.controller.abort(); } catch (e) {}
            try { if (typeof context.cancelRead === "function") context.cancelRead(); } catch (e) {}
            if (App._loadingOperationId === context.id) {
                App._loadingOperationId = null;
                UI.hideLoading();
            }
            App.finishImport(context);
        },

        utf8ByteLength: function (text, stopAt) {
            var value = String(text == null ? "" : text);
            var bytes = 0;
            for (var i = 0; i < value.length; i++) {
                var code = value.charCodeAt(i);
                if (code < 0x80) bytes += 1;
                else if (code < 0x800) bytes += 2;
                else if (code >= 0xD800 && code <= 0xDBFF && i + 1 < value.length &&
                    value.charCodeAt(i + 1) >= 0xDC00 && value.charCodeAt(i + 1) <= 0xDFFF) {
                    bytes += 4; i++;
                } else bytes += 3;
                if (stopAt && bytes > stopAt) return bytes;
            }
            return bytes;
        },

        /* Non-blocking warnings (1.9.6): invalid values from any
           configuration source are ignored with a warning and resolution
           continues down the chain. The announcements ride the ordinary
           toast surface; they never interrupt document loading. */
        announceWarnings: function (prefix, list) {
            if (!list || !list.length) return;
            var message = list.slice(0, 3).join("; ");
            if (list.length > 3) message += " +" + (list.length - 3) + " more";
            UI.toast(prefix + message, true, { duration: 4200 });
        },

        announceBootWarnings: function () {
            App.announceWarnings("Boot API: ", Config.bootWarnings());
        },

        /* True while the focus sits in an editable control — the global
           key layer must never intercept typing (inputs, textareas and
           contenteditable hosts, e.g. the find field or the metadata
           description editor). */
        typingTarget: function (t) {
            return (
                !!t &&
                (t.tagName === "INPUT" ||
                    t.tagName === "TEXTAREA" ||
                    t.isContentEditable)
            );
        },

        cacheDom: function () {
            App.dom = {
                content: $("content"),
                empty: $("empty-state"),
                fatal: $("fatal"),
                fatalMsg: $("fatal-msg"),
                headerTitle: $("header-title"),
                footerTitle: $("footer-title"),
                footerSep: $("footer-sep"),
                toolbar: $("app-toolbar"),
                btnToc: $("btn-toc"),
                btnOpenEmpty: $("btn-open-empty"),
                btnPasteEmpty: $("btn-paste-empty"),
                btnUrlEmpty: $("btn-url-empty"),
                fileInput: $("file-input"),
                btnSearch: $("btn-search"),
                btnMore: $("btn-more"),
                moreMenu: $("more-menu"),
                moreHome: $("more-home"),
                aaPopover: $("aa-popover"),
                docMenu: $("doc-menu"),
                editMenu: $("edit-menu"),
                scrim: $("scrim"),
                tocSidebar: $("toc-sidebar"),
            };
        },

        boot: function () {
            try {
                /* First thing, before any mutation: snapshot the pristine
                   page — the HTML exports are rebuilt from it. */
                App.captureBootHTML();
                App.cacheDom();
                App.bindChrome();
                Nav.bind();
                /* Configuration first (1.9.6): the compiled artifact and
                   the Web Boot API fragment settle the profile, the mode
                   and every precedence chain before a document is chosen.
                   Nothing is restored from browser storage — persistence
                   is retired, so a reload starts exactly here. */
                Config.init();
                Settings.load();
                Settings.applyAll();
                App.applyMode();
                App.setToolbarHidden(false);
                App.resetToolbarScroll(window.scrollY || 0);
                Settings.watchSystem();
                watchCapabilityQueries();
                App.syncSettingsUi();
                App.syncImportExportUi();
                Find.init();
                Tables.init();
                Palette.init();
                Help.init();
                Meta.init();
                OpenUrl.init();
                Lightbox.init();
                MediaTools.init();

                /* Document-source precedence (1.9.6): an incoming Boot API
                   url overrides a compiled default document; an authored
                   compiled document overrides the url; a GUI selection
                   (any import during the session) beats both. */
                var plan = Config.documentPlan();
                App.announceBootWarnings();
                if (plan.kind === "url") {
                    App.bootFromUrl(plan.url);
                } else if (plan.kind === "compiled") {
                    App.loadDocument(
                        plan.source,
                        "embedded",
                        App.createImportContext("embedded"),
                    );
                } else {
                    App.showEmpty();
                }
            } catch (err) {
                App.showFatal(err);
            }
        },

        /* Boot-time document import (1.9.6): when the Boot API url wins
           the document-source chain, the fetch runs through the same
           bounded pipeline as the Open-from-url dialog — no dialog, no
           busy state. A failed boot fetch falls back to the compiled
           default document and ends in the empty state otherwise; the
           failure is announced, never a blank page. */
        bootFromUrl: function (url) {
            var context = App.createImportContext("url", OpenUrl.fileMeta(url));
            UI.showLoading();
            OpenUrl.fetchRemote(url, context).then(function (text) {
                MediaTools.prepare(text).then(function (prepared) {
                    if (!App.operationCanCommit(context)) {
                        App.finishImport(context);
                        UI.hideLoading();
                        return;
                    }
                    var heavy = prepared.length > HEAVY_DOC_CHARS;
                    App.loadDocument(prepared, "url", context);
                    if (!heavy) UI.hideLoading();
                });
            }, function (error) {
                App.finishImport(context);
                UI.hideLoading();
                var message =
                    error && error.name === "AbortError"
                        ? "The boot import was cancelled"
                        : error && error.message
                          ? error.message
                          : OpenUrl.UNREACHABLE;
                UI.toast(message, true);
                var compiled =
                    Config.compiled.source && Config.compiled.source.trim()
                        ? Config.compiled.source
                        : "";
                if (compiled) {
                    App.loadDocument(
                        compiled,
                        "embedded",
                        App.createImportContext("embedded"),
                    );
                } else {
                    App.showEmpty();
                }
            });
        },

        captureBootHTML: function () {
            try {
                App.bootHTML =
                    "<!doctype html>\n" +
                    document.documentElement.outerHTML;
            } catch (e) {
                App.bootHTML = null;
            }
        },

        /* -------------------- document lifecycle (R3, R4) ------------------ */

        loadDocument: function (source, origin, context) {
            var ctx = context || App.createImportContext(
                origin,
                origin === "reloaded" && App.current
                    ? { name: App.current.fileName, ext: App.current.fileExt }
                    : null,
            );
            var docOrigin = ctx.origin || origin || "imported";
            source = String(source == null ? "" : source);

            if (!App.operationCanCommit(ctx)) {
                App.finishImport(ctx);
                return false;
            }
            App.closePopovers();
            Palette.close();
            Find.invalidate();
            /* A pinned sticky-header mirror must never outlive its
               source: drop it before the reader's content changes. */
            Tables.reset();

            var run = function () {
                if (!App.operationCanCommit(ctx)) {
                    if (App._loadingOperationId === ctx.id) {
                        App._loadingOperationId = null;
                        UI.hideLoading();
                    }
                    App.finishImport(ctx);
                    return;
                }
                App.doLoad(source, docOrigin, ctx);
            };

            if (source.length > HEAVY_DOC_CHARS) {
                App._loadingOperationId = ctx.id;
                UI.showLoading();
                setTimeout(run, 30);
            } else {
                run();
            }
            return true;
        },

        doLoad: function (source, origin, context) {
            var ctx = context;
            if (!App.operationCanCommit(ctx)) {
                App.finishImport(ctx);
                return false;
            }
            try {
                /* Prepare everything off-DOM first. A parser/enhancer failure
                   must not partially replace the currently committed reader. */
                var split = Parser.splitFrontmatter(source);
                /* The document's frontmatter joins every configuration
                   chain (1.9.6): mode, view parameters, export settings
                   and print behaviour re-resolve with it, then the reader
                   renders under the resolved raw-HTML policy — Sanitise
                   permits supported author-supplied HTML after
                   sanitisation, Remove strips it before rendering. */
                var fm = Config.setDocument(split.meta);
                Settings.resync(fm);
                App.applyMode();
                App.syncImportExportUi();
                App.syncSettingsUi();
                App.announceWarnings("Frontmatter: ", fm.warnings);
                var docId = djb2(source);
                var rawHtml = Settings.get("rawHtml");
                var html = Parser.render(split.body, rawHtml);
                if (!App.operationCanCommit(ctx)) {
                    App.finishImport(ctx);
                    return false;
                }
                var fragment = document.createElement("div");
                fragment.innerHTML = html;
                var headings = Enhancer.collect(fragment);
                var meta = App.resolveMeta(split.meta, headings);
                var doc = {
                    source: source,
                    meta: meta,
                    id: docId,
                    origin: origin,
                    headings: headings,
                    rawHtml: rawHtml,
                    fileName: ctx.sourceName || null,
                    fileExt: ctx.sourceExtension || null,
                };

                if (!App.operationCanCommit(ctx)) {
                    App.finishImport(ctx);
                    return false;
                }
                App.dom.content.innerHTML = html;
                App.current = doc;
                App._lastCommittedOperationId = ctx.id;
                if (App._loadingOperationId && App._loadingOperationId < ctx.id) {
                    App._loadingOperationId = null;
                    UI.hideLoading();
                }
                App.applyDoc(doc);
                Enhancer.settleTables(App.dom.content);
                Tables.settle(App.dom.content);
                App.applyTaskStates(doc);

                if (App._loadingOperationId === ctx.id) {
                    App._loadingOperationId = null;
                    UI.hideLoading();
                }
                App.state = "reading";
                App.syncToolbar();
                App.syncDownloadLabel();

                if (origin === "imported" || origin === "pasted" || origin === "url")
                    UI.toast('Opened "' + Meta.effectiveMeta().title + '"');
                /* The document is rendered and committed — a print request
                   this document carries fires exactly once, now. */
                App.maybeAutoPrint(ctx);
                App.finishImport(ctx);
                return true;
            } catch (err) {
                if (App._loadingOperationId === ctx.id) {
                    App._loadingOperationId = null;
                    UI.hideLoading();
                }
                App.finishImport(ctx);
                if (App.current) {
                    App.state = "reading";
                    UI.toast("Couldn't open that document", true);
                } else {
                    App.showFatal(err);
                }
                return false;
            }
        },

        resolveMeta: function (fmMeta, headings) {
            var meta = {
                title: "",
                author: "",
                date: "",
                lang: "",
                description: "",
                modified: "",
                canonical: "",
            };
            ["title", "author", "date", "lang"].forEach(function (k) {
                if (fmMeta && fmMeta[k]) meta[k] = String(fmMeta[k]).slice(0, 200);
            });
            /* The export path (1.9.3) writes these document properties back
               as front matter; recognising them keeps the download → open
               round-trip lossless. */
            ["description", "modified", "canonical"].forEach(function (k) {
                if (fmMeta && fmMeta[k])
                    meta[k] = String(fmMeta[k]).slice(0, 500);
            });

            if (!meta.title) {
                for (var i = 0; i < headings.length; i++) {
                    if (headings[i].level === 1) {
                        meta.title = headings[i].text;
                        break;
                    }
                }
            }
            meta.title = meta.title
                ? meta.title.slice(0, 80)
                : "Untitled";
            return meta;
        },

        /* Document favicon (1.9.5): one managed <link rel="icon"> in the
           live head swaps to the document's data URL and back to the app's
           own book icon when the document has none. The swap survives
           nothing — the boot snapshot keeps the default, and each export
           path re-applies the document's favicon explicitly. */
        applyFavicon: function () {
            var link = document.querySelector('link[rel="icon"]');
            if (!link) return;
            if (!App.defaultFavicon)
                App.defaultFavicon = link.getAttribute("href") || "";
            var favicon = "";
            try {
                favicon = String(Meta.effectiveMeta().favicon || "");
            } catch (e) {
                favicon = "";
            }
            var safe = favicon && Meta.isSafeFaviconDataUrl(favicon)
                ? favicon
                : "";
            var next = safe || App.defaultFavicon;
            if (link.getAttribute("href") !== next)
                link.setAttribute("href", next);
        },

        applyTitle: function (t) {
            /* Every chrome surface that names the document in one place:
               browser tab, toolbar and footer (1.8.2). */
            document.title = t;
            App.dom.headerTitle.textContent = t;
            App.dom.footerTitle.textContent = t;
        },

        applyDoc: function (doc) {
            /* A document with saved metadata shows its captured title from
               the moment it loads — restored docs included (1.8.2). */
            App.applyTitle(Meta.effectiveMeta().title);
            App.applyFavicon();
            App.dom.footerTitle.hidden = false;
            App.dom.footerSep.hidden = false;
            if (doc.meta.lang)
                document.documentElement.lang = doc.meta.lang;

            App.dom.empty.hidden = true;
            App.dom.content.hidden = false;

            Nav.buildToC(doc.headings);
            Nav.activeId = null;
            Nav.restoreScroll();
            Nav.updateActive();
            Nav.updateChrome();
        },

        /* Re-apply this session's task ticks to the freshly rendered DOM
           (1.9.6: session-only, never browser storage). */
        applyTaskStates: function (doc) {
            var saved = Session.get(doc.id, "tasks", null);
            if (!saved) return;
            Array.prototype.forEach.call(
                App.dom.content.querySelectorAll(".task-checkbox"),
                function (box) {
                    var idx = box.getAttribute("data-task-index");
                    if (idx != null && idx in saved) box.checked = !!saved[idx];
                },
            );
        },

        showEmpty: function () {
            App.state = "empty";
            App.current = null;
            document.title = "md.html";
            App.dom.headerTitle.textContent = "md.html";
            App.dom.footerTitle.hidden = true;
            App.dom.footerSep.hidden = true;
            App.dom.content.hidden = true;
            App.dom.content.innerHTML = "";
            App.dom.empty.hidden = false;
            Nav.buildToC([]);
            Nav.updateChrome();
            App.syncToolbar();
            App.syncDownloadLabel();
        },

        /* ------------------------- chrome & states ------------------------- */

        syncToolbar: function () {
            var disabled = App.state !== "reading";
            App.dom.btnSearch.disabled = disabled;
            [
                "mi-copy-md",
                "mi-copy-text",
                "mi-download",
                "mi-export",
                "mi-publish",
                "mi-print",
                "mi-meta",
                "mi-meta-edit",
                "mi-edit",
            ].forEach(function (id) {
                var el = $(id);
                if (el) el.disabled = disabled;
            });
        },

        /* Extension-aware File-menu label (1.9.6): "Raw markdown (.mdx)"
           for an imported .mdx file, "Raw markdown (.md)" otherwise. The
           label lives in the row's .menu-item-text span — only that text is
           rewritten, so the icon and layout survive untouched. */
        syncDownloadLabel: function () {
            var item = $("mi-download");
            if (!item) return;
            var label = item.querySelector(".menu-item-text");
            if (!label) return;
            var next = Exporter.downloadLabel();
            label.textContent = String(label.textContent).replace(
                /Raw markdown\s+\(\.[a-z0-9]+\)/i,
                next,
            );
        },

        /* ----------------- import & export settings (1.9.6) ---------------- */

        /* Import Settings ("Remove media urls", default false) is a
           session-only GUI state: it removes media references from the
           imported working copy — never ordinary hyperlinks — and the
           original source is never modified. Export Settings resolve
           through the export-configuration chain (Frontmatter < Compiled
           < Boot API < GUI); a GUI toggle is the top of that chain for
           the rest of the session, and it affects only exported copies. */
        syncImportExportUi: function () {
            var strip = $("mi-remove-media-urls");
            if (strip)
                strip.setAttribute(
                    "aria-checked",
                    MediaTools.stripEnabled ? "true" : "false",
                );
            var fm = $("mi-export-frontmatter");
            if (fm)
                fm.setAttribute(
                    "aria-checked",
                    Config.resolveExportKey("frontmatter") ? "true" : "false",
                );
            var menu = $("mi-export-file-menu");
            if (menu)
                menu.setAttribute(
                    "aria-checked",
                    Config.resolveExportKey("fileMenu") ? "true" : "false",
                );
        },

        toggleRemoveMediaUrls: function () {
            MediaTools.setStrip(!MediaTools.stripEnabled);
            App.syncImportExportUi();
            UI.toast(
                MediaTools.stripEnabled
                    ? "Media urls will be removed from imported documents"
                    : "Media urls will be kept in imported documents",
            );
        },

        toggleExportFrontmatter: function () {
            Config.gui.export.frontmatter = !Config.resolveExportKey("frontmatter");
            App.syncImportExportUi();
            UI.toast(
                Config.resolveExportKey("frontmatter")
                    ? "Markdown exports will include frontmatter"
                    : "Markdown exports will omit frontmatter",
            );
        },

        toggleExportFileMenu: function () {
            Config.gui.export.fileMenu = !Config.resolveExportKey("fileMenu");
            App.syncImportExportUi();
            UI.toast(
                Config.resolveExportKey("fileMenu")
                    ? "Published .md.html will include the File menu"
                    : "Published .md.html will be the document only",
            );
        },

        /* ------------------------- mode & profile (1.9.6) ------------------ */

        /* The resolved mode shapes the application surface. Full mode
           carries the complete menus. Publish mode is the published
           version's read-only presentation: no import, no editing, no
           full-version export, a read-only Document properties dialog and
           no mode controls. The artifact profile clamps the mode before
           it reaches this function, so a published (.md.html) artifact
           can only ever resolve to publish mode. */
        applyMode: function () {
            var publish = Config.isPublishMode();
            document.documentElement.setAttribute(
                "data-mode",
                publish ? "publish" : "full",
            );
            var set = function (id, hidden) {
                var el = $(id);
                if (el) el.hidden = hidden;
            };
            /* More menu: Edit... exists only in full mode; Document
               properties is its publish-mode counterpart. */
            set("mi-edit", publish);
            set("mi-meta-edit", publish);
            set("mi-meta", !publish);
            /* File menu: the Import group and the Full version export are
               authoring surfaces — the published File menu is export-only. */
            set("file-import-group", publish);
            set("mi-import-settings", publish);
            set("mi-export", publish);
            /* Export Settings in publish mode keeps only the frontmatter
               option: whether a published artifact carries the File menu
               was decided by its author. */
            set("mi-export-file-menu", publish);
            /* Publish mode is read-only. The metadata dialog keeps its
               readable properties view; its description, its Edit button
               and the editing form are taken out of the accessible
               surface (published artifacts remove them from the file
               itself — see Publication). The form's visibility is owned
               by Meta.setMode and restored through it. */
            ["meta-description", "meta-edit"].forEach(function (id) {
                var el = $(id);
                if (el) el.hidden = publish;
            });
            var form = $("meta-form");
            if (publish) {
                if (form) form.hidden = true;
            } else if (form && typeof Meta !== "undefined" && Meta.form) {
                Meta.setMode(Meta.mode);
            }
            /* Authoring rows leave the shortcut map in publish mode. */
            var help = $("help-panel");
            if (help) {
                Array.prototype.forEach.call(
                    help.querySelectorAll('.help-row[data-authoring="true"]'),
                    function (row) {
                        row.hidden = publish;
                    },
                );
            }
            /* The empty state's import actions are authoring commands. */
            set("btn-open-empty", publish);
            set("btn-paste-empty", publish);
            set("btn-url-empty", publish);
            App.syncToolbar();
        },

        /* Import commands (menus, shortcuts, drag & drop) exist only in
           full mode — the published version must not import replacement
           content. */
        canImport: function () {
            return !Config.isPublishMode();
        },

        /* A print request fires once, when a document that carries it
           becomes ready. In-place re-renders ("reloaded" — e.g. a raw-HTML
           toggle) are view updates and never trigger printing. */
        maybeAutoPrint: function (ctx) {
            if (App._autoPrinted) return;
            if (ctx && ctx.origin === "reloaded") return;
            if (!Config.resolvePrint()) return;
            App._autoPrinted = true;
            setTimeout(function () {
                try {
                    window.print();
                } catch (e) {}
            }, 350);
        },

        /* ------------------ paste from clipboard (1.8.6) -------------------*/

        /* One API, one gesture: navigator.clipboard.readText() is invoked
           SYNCHRONOUSLY inside this handler — the direct user-gesture call
           stack the Async Clipboard API requires — so the browser's
           transient activation is intact and the native permission prompt
           appears whenever the origin's clipboard-read state is 'prompt'.
           Everything after the call only handles its outcome: a resolved
           payload flows through the media pipeline per the Strip remote
           media state; a rejected one is classified (denied, non-text,
            empty) and announced with a non-intrusive error toast. Never
           throws. */
        pasteFromClipboard: function () {
            var fail = function (msg) {
                UI.toast(msg, true);
            };
            if (!App.canImport()) {
                fail("The published version doesn't import documents");
                return;
            }
            var board = navigator.clipboard || null;
            if (!board || typeof board.readText !== "function") {
                fail("Pasting isn't available in this browser");
                return;
            }
            var context = App.createImportContext("pasted");
            var reading;
            try {
                /* Still inside the gesture's call stack — the read request
                   reaches the browser before any await can break it. */
                reading = Promise.resolve(board.readText());
            } catch (e) {
                App.finishImport(context);
                fail("Couldn't read the clipboard — copy the text and try again");
                return;
            }
            reading.then(
                function (text) {
                    text = text == null ? "" : String(text);
                    if (!text.trim()) {
                        App.finishImport(context);
                        fail("The clipboard is empty");
                        return;
                    }
                    App.importPasted(text, context);
                },
                function (err) {
                    App.finishImport(context);
                    var name = err && err.name ? String(err.name) : "";
                    if (name === "NotFoundError" || name === "DataError") {
                        /* Chromium answers a clipboard that holds no text
                           representation with NotFoundError. */
                        fail(
                            "The clipboard doesn't hold any text — copy the Markdown source and try again",
                        );
                    } else if (
                        name === "NotAllowedError" ||
                        name === "SecurityError"
                    ) {
                        /* Permission denied, or the prompt was dismissed. */
                        fail(
                            "Clipboard access was denied — allow it and try again",
                        );
                    } else {
                        fail(
                            "Couldn't read the clipboard — copy the text and try again",
                        );
                    }
                },
            );
        },

        /* Clipboard text confirmed as text: run the media pre-render pass,
           then render. loadDocument's own toast is the success message. */
        importPasted: function (text, context) {
            var ctx = context || App.createImportContext("pasted");
            text = String(text == null ? "" : text);
            if (!App.operationCanCommit(ctx)) return App.finishImport(ctx);
            if (App.utf8ByteLength(text, MAX_IMPORT_BYTES) > MAX_IMPORT_BYTES) {
                App.finishImport(ctx);
                UI.toast("That text is too large to open (maximum " + App.formatImportLimit() + ")", true);
                return;
            }
            MediaTools.prepare(text).then(function (prepared) {
                if (!App.operationCanCommit(ctx)) return App.finishImport(ctx);
                App.loadDocument(prepared, "pasted", ctx);
            });
        },

        /* One popover owner manages the unified More surface. File, View and
           Edit are internal views; they never become competing popovers.
           A menu and the findbar are mutually exclusive (1.9.3): opening
           one dismisses the other, mirroring the contents-drawer rule. */
        openPopover: function (pop, trigger) {
            Lightbox.close();
            if (Find.isOpen) Find.close();
            App.closePopovers();
            /* Any exit still animating from a previous close is
               superseded: its tail must never hide a fresh open. */
            App.popExitToken = (App.popExitToken || 0) + 1;
            pop.hidden = false;
            trigger.classList.add("active");
            trigger.setAttribute("aria-expanded", "true");
            App.activePopover = { pop: pop, trigger: trigger };
            var candidates = pop.querySelectorAll("button:not([disabled])");
            var first = null;
            for (var i = 0; i < candidates.length; i++) {
                var node = candidates[i];
                var hiddenParent = false;
                while (node && node !== pop) {
                    if (node.hidden) { hiddenParent = true; break; }
                    node = node.parentElement;
                }
                if (!hiddenParent) { first = candidates[i]; break; }
            }
            if (first) first.focus();
        },

        resetMoreMenuView: function () {
            if (!App.dom || !App.dom.moreMenu) return;
            App.menuView = "home";
            App.menuReturnFocus = null;
            Array.prototype.forEach.call(
                App.dom.moreMenu.querySelectorAll("[data-menu-panel]"),
                function (panel) { panel.hidden = true; },
            );
            if (App.dom.moreHome) App.dom.moreHome.hidden = false;
            Array.prototype.forEach.call(
                App.dom.moreMenu.querySelectorAll("[data-menu-view]"),
                function (button) { button.setAttribute("aria-expanded", "false"); },
            );
        },

        showMoreView: function (view, focusTarget) {
            var valid = [
                "home", "file", "view", "edit", "import-settings", "export-settings",
            ];
            if (valid.indexOf(view) === -1) return false;
            if (!App.dom || !App.dom.moreMenu) return false;
            /* Settings menus are children of the File panel: their back
               control returns to File, not to More (1.9.6). */
            var parentOf = function (v) {
                return v === "import-settings" || v === "export-settings"
                    ? "file"
                    : "home";
            };
            var previousView = App.menuView;
            if (view === "home" && previousView !== "home") {
                focusTarget = focusTarget || App.menuReturnFocus;
                App.menuReturnFocus = null;
            } else if (view !== "home" && previousView === "home") {
                App.menuReturnFocus =
                    focusTarget ||
                    App.dom.moreHome.querySelector('[data-menu-view="' + view + '"]');
            } else if (
                previousView !== "home" &&
                parentOf(previousView) === view
            ) {
                /* Back out of a settings menu: focus the adjust icon that
                   opened it (it lives in the File panel, which is visible
                   again). */
                focusTarget =
                    focusTarget ||
                    App.dom.moreMenu.querySelector(
                        '[data-menu-view="' + previousView + '"]',
                    );
            } else if (view !== "home" && parentOf(view) === previousView) {
                /* Forward into a settings menu: focus its first control —
                   the opening icon is about to be hidden with its panel. */
                focusTarget = null;
            }
            App.menuView = view;
            if (App.dom.moreMenu) {
                /* Submenu navigation (1.9.5): the journey travels forward;
                   the back control returns. The router records the
                   direction so the entering panel slides in from the side
                   it came from. */
                App.dom.moreMenu.setAttribute(
                    "data-nav",
                    previousView !== "home" && parentOf(previousView) === view
                        ? "back"
                        : "forward",
                );
                var titleIds = {
                    home: "more-home-title",
                    file: "file-menu-title",
                    view: "view-menu-title",
                    edit: "edit-menu-title",
                    "import-settings": "import-settings-title",
                    "export-settings": "export-settings-title",
                };
                App.dom.moreMenu.setAttribute("aria-labelledby", titleIds[view]);
            }
            if (App.dom.moreHome) App.dom.moreHome.hidden = view !== "home";
            Array.prototype.forEach.call(
                App.dom.moreMenu.querySelectorAll("[data-menu-panel]"),
                function (panel) {
                    panel.hidden = panel.getAttribute("data-menu-panel") !== view;
                },
            );
            Array.prototype.forEach.call(
                App.dom.moreMenu.querySelectorAll("[data-menu-view]"),
                function (button) {
                    button.setAttribute(
                        "aria-expanded",
                        button.getAttribute("data-menu-view") === view ? "true" : "false",
                    );
                },
            );
            if (view === "file") {
                App.syncToolbar();
                App.syncImportExportUi();
            } else if (view === "view") {
                App.syncSettingsUi();
            } else if (view === "import-settings" || view === "export-settings") {
                App.syncImportExportUi();
            }
            var target = focusTarget || (view === "home"
                ? App.dom.moreHome.querySelector("button:not([hidden]):not([disabled])")
                : App.dom.moreMenu.querySelector('[data-menu-panel="' + view + '"] button:not([disabled])'));
            if (target && target.focus) target.focus();
            return true;
        },

        openMoreView: function (view) {
            if (!App.activePopover || App.activePopover.pop !== App.dom.moreMenu) {
                App.resetMoreMenuView();
                App.syncToolbar();
                App.openPopover(App.dom.moreMenu, App.dom.btnMore);
            }
            return App.showMoreView(view || "home");
        },

        closePopovers: function (refocus) {
            var active = App.activePopover;
            if (!active) return;
            App.activePopover = null;
            /* The dismissal's state settles immediately (trigger,
               focus, view reset); the popover itself plays a short
               exit and hides on completion — synchronously wherever
               animations cannot run (UI.hideAnimated, 1.9.5). A newer
               open supersedes the tail and keeps the popover visible. */
            var token = (App.popExitToken = (App.popExitToken || 0) + 1);
            App.resetMoreMenuView();
            active.trigger.classList.remove("active");
            active.trigger.setAttribute("aria-expanded", "false");
            if (refocus && !active.trigger.disabled) active.trigger.focus();
            UI.hideAnimated(
                active.pop,
                function () {
                    if (token !== App.popExitToken) return;
                    active.pop.hidden = true;
                },
                [
                    { opacity: 1, transform: "translateY(-1px) scale(1)" },
                    { opacity: 0, transform: "translateY(-5px) scale(0.98)" },
                ],
                120,
            );
        },

        toggleMore: function () {
            if (App.activePopover && App.activePopover.pop === App.dom.moreMenu)
                App.closePopovers(true);
            else {
                App.resetMoreMenuView();
                App.syncToolbar();
                App.openPopover(App.dom.moreMenu, App.dom.btnMore);
            }
        },

        setToolbarHidden: function (hidden) {
            var next = !!hidden;
            if (!App.dom || !App.dom.toolbar) return;
            if (next && App.dom.toolbar.contains(document.activeElement)) return;
            App.toolbarHidden = next;
            document.documentElement.setAttribute(
                "data-toolbar-hidden",
                next ? "true" : "false",
            );
            /* Chrome geometry changed: a pinned table header follows it
               immediately rather than waiting for the next scroll tick.
               The live measurement also rides the 0.18s slide itself,
               because update() reads the toolbar's current rect. */
            Tables.update();
        },

        toolbarMustStayVisible: function () {
            if (Settings.get("autoHide") !== "on") return true;
            /* An open Find bar no longer pins the toolbar (1.9.3
               refinement): with auto-hide on, the toolbar hides even while
               Find is active and the find bar docks to the reading-progress
               line (see the search-layer rules). Menus, dialogs, overlays,
               the drawer and focused toolbar controls still pin it. */
            if (App.activePopover || Palette.open || Meta.open ||
                OpenUrl.open || Help.open || Lightbox.open) return true;
            if (App.dom && App.dom.tocSidebar && App.dom.tocSidebar.classList.contains("open")) return true;
            if (App.dom && App.dom.toolbar && App.dom.toolbar.contains(document.activeElement)) return true;
            return false;
        },

        resetToolbarScroll: function (y) {
            App._toolbarScroll = {
                lastY: typeof y === "number" ? y : (window.scrollY || 0),
                direction: 0,
                distance: 0,
            };
        },

        updateToolbarAutoHide: function (scrollY) {
            if (Settings.get("autoHide") !== "on") {
                App.setToolbarHidden(false);
                App.resetToolbarScroll(scrollY);
                return;
            }
            var state = App._toolbarScroll;
            var y = Math.max(0, Number(scrollY) || 0);
            if (state.lastY == null || y < 24) {
                App.resetToolbarScroll(y);
                App.setToolbarHidden(false);
                return;
            }
            if (App.toolbarMustStayVisible()) {
                App.resetToolbarScroll(y);
                App.setToolbarHidden(false);
                return;
            }
            var delta = y - state.lastY;
            state.lastY = y;
            if (Math.abs(delta) < 2) return;
            var direction = delta > 0 ? 1 : -1;
            if (direction !== state.direction) {
                state.direction = direction;
                state.distance = 0;
            }
            state.distance += Math.abs(delta);
            if (direction > 0 && y > 96 && state.distance >= 42)
                App.setToolbarHidden(true);
            else if (direction < 0 && state.distance >= 20)
                App.setToolbarHidden(false);
        },

        syncSettingsUi: function () {
            if (!App.dom || !App.dom.aaPopover) return;
            Array.prototype.forEach.call(
                App.dom.aaPopover.querySelectorAll(".seg"),
                function (seg) {
                    var key = seg.getAttribute("data-setting");
                    var value = Settings.get(key);
                    Array.prototype.forEach.call(
                        seg.querySelectorAll("button"),
                        function (btn) {
                            btn.setAttribute(
                                "aria-pressed",
                                btn.getAttribute("data-value") === value
                                    ? "true"
                                    : "false",
                            );
                        },
                    );
                },
            );
        },

        openToc: function () {
            Lightbox.close();
            App.setToolbarHidden(false);
            /* Contents drawer and search layer are mutually exclusive
               (1.8.0): opening the drawer dismisses an open findbar. */
            if (Find.isOpen) Find.close();
            App.dom.tocSidebar.classList.add("open");
            App.dom.tocSidebar.removeAttribute("inert");
            App.dom.tocSidebar.setAttribute("aria-hidden", "false");
            App.dom.btnToc.classList.add("active");
            App.dom.btnToc.setAttribute("aria-expanded", "true");
            if (isMobileWidth()) App.dom.scrim.hidden = false;
            var first = App.dom.tocSidebar.querySelector("a.toc-link");
            if (first) first.focus();
        },

        closeToc: function () {
            var wasOpen = App.dom.tocSidebar.classList.contains("open");
            App.dom.tocSidebar.classList.remove("open");
            /* The dismissed sheet is out of the tab order and the
               accessibility tree from the moment it starts sliding. */
            App.dom.tocSidebar.setAttribute("inert", "");
            App.dom.tocSidebar.setAttribute("aria-hidden", "true");
            App.dom.btnToc.classList.remove("active");
            App.dom.btnToc.setAttribute("aria-expanded", "false");
            App.dom.scrim.hidden = true;
            if (wasOpen) App.dom.btnToc.focus();
        },

        toggleToc: function () {
            if (App.dom.tocSidebar.classList.contains("open")) App.closeToc();
            else App.openToc();
        },


        /* ---------------------------- import (R3) -------------------------- */

        handleFile: function (file) {
            if (!file) return;
            if (!App.canImport()) {
                UI.toast("The published version doesn't import documents", true);
                return;
            }
            var okName = /\.(md|markdown|mdown|mdx|txt)$/i.test(file.name || "");
            var okType = /^text\/|markdown/i.test(file.type || "");
            if (!okName && !okType) {
                UI.toast("Unsupported file — please open .md, .markdown or .mdx", true);
                return;
            }
            if (typeof file.size === "number" && file.size > MAX_IMPORT_BYTES) {
                UI.toast("That file is too large to open (maximum " + App.formatImportLimit() + ")", true);
                return;
            }
            var m = /\.([a-z0-9]+)$/i.exec(file.name || "");
            var context = App.createImportContext("imported", {
                name: file.name || null,
                ext: m ? m[1].toLowerCase() : null,
            });
            App.readLocalFile(file, context).then(function (text) {
                if (!App.operationCanCommit(context)) return App.finishImport(context);
                if (text.indexOf("\u0000") !== -1) {
                    App.finishImport(context);
                    UI.toast("That looks like a binary file, not Markdown", true);
                    return;
                }
                MediaTools.prepare(text).then(function (prepared) {
                    if (!App.operationCanCommit(context)) return App.finishImport(context);
                    App.loadDocument(prepared, "imported", context);
                });
            }).catch(function (err) {
                App.finishImport(context);
                if (err && err.name === "AbortError") return;
                UI.toast("Could not read that file", true);
            });
        },

        formatImportLimit: function () {
            return (MAX_IMPORT_BYTES / (1024 * 1024)) + " MiB";
        },

        readLocalFile: function (file, context) {
            if (typeof file.size !== "number" || !Number.isFinite(file.size) || file.size < 0)
                return Promise.reject(new Error("This file's size could not be verified safely"));
            if (file.size > MAX_IMPORT_BYTES)
                return Promise.reject(new Error("File exceeds import limit"));
            if (file.stream && typeof TextDecoder === "function") {
                return new Promise(function (resolve, reject) {
                    var reader;
                    try { reader = file.stream().getReader(); }
                    catch (err) { reject(err); return; }
                    var decoder = new TextDecoder("utf-8");
                    var chunks = [];
                    var bytes = 0;
                    var abort = function () {
                        try { Promise.resolve(reader.cancel()).catch(function () {}); } catch (e) {}
                        clean();
                        var error = new Error("Import cancelled");
                        error.name = "AbortError";
                        reject(error);
                    };
                    context.cancelRead = abort;
                    if (context.signal) {
                        if (context.signal.aborted) return abort();
                        context.signal.addEventListener("abort", abort, { once: true });
                    }
                    function clean() {
                        if (context.signal) context.signal.removeEventListener("abort", abort);
                        context.cancelRead = null;
                    }
                    function pump() {
                        if (!App.operationCanCommit(context)) { clean(); return abort(); }
                        reader.read().then(function (part) {
                            if (part.done) {
                                chunks.push(decoder.decode());
                                clean();
                                resolve(chunks.join(""));
                                return;
                            }
                            bytes += part.value.byteLength;
                            if (bytes > MAX_IMPORT_BYTES) {
                                clean();
                                try { reader.cancel(); } catch (e) {}
                                reject(new Error("File exceeds import limit"));
                                return;
                            }
                            chunks.push(decoder.decode(part.value, { stream: true }));
                            pump();
                        }, function (err) { clean(); reject(err); });
                    }
                    pump();
                });
            }
            /* FileReader provides an abortable bounded fallback on browsers
               without Blob streams; File.size was checked before allocation. */
            return new Promise(function (resolve, reject) {
                var reader = new FileReader();
                var abort = function () { try { reader.abort(); } catch (e) {} };
                context.cancelRead = abort;
                function clean() {
                    if (context.signal) context.signal.removeEventListener("abort", abort);
                    context.cancelRead = null;
                }
                if (context.signal) {
                    if (context.signal.aborted) { abort(); return; }
                    context.signal.addEventListener("abort", abort, { once: true });
                }
                reader.onload = function () {
                    clean();
                    resolve(String(reader.result || ""));
                };
                reader.onerror = function () {
                    clean();
                    reject(reader.error || new Error("File read failed"));
                };
                reader.onabort = function () {
                    clean();
                    var err = new Error("Import cancelled"); err.name = "AbortError"; reject(err);
                };
                reader.readAsText(file);
            });
        },

        /* ------------------------- error boundary (R5) --------------------- */

        showFatal: function (err) {
            App.state = "error";
            UI.hideLoading();
            var msg = err && err.message ? String(err.message) : String(err);
            /* A trimmed stack helps report failures precisely; most readers
               will never see this panel, and those who do deserve detail. */
            if (err && err.stack) {
                var lines = String(err.stack)
                    .split("\n")
                    .slice(1, 4)
                    .map(function (l) {
                        return l.trim().replace(/\(.*$/, "");
                    })
                    .filter(Boolean);
                if (lines.length) msg += "  [" + lines.join(" | ") + "]";
            }
            try {
                $("fatal-msg").textContent =
                    "The reader hit an unexpected error and could not continue. " +
                    msg;
                App.dom.fatal.hidden = false;
                App.dom.content.hidden = true;
                App.dom.empty.hidden = true;
            } catch (e) {
                /* Even the error UI failed; leave the message in the console. */
                if (window.console && console.error) console.error(err);
            }
        },
    };
