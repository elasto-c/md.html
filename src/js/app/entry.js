/* Global error handling, preserved test API and application startup
 * Dependencies: all application modules; this file closes the private runtime IIFE.
 * This source fragment is assembled into the private application IIFE by build.js.
 */

    /* Top-level guards: never a blank page (R5) */
    var fatalShown = false;
    function onGlobalError(err) {
        if (fatalShown) return;
        fatalShown = true;
        try {
            App.showFatal(err);
        } catch (e) {}
    }
    window.addEventListener("error", function (e) {
        onGlobalError(e.error || e.message);
    });
    window.addEventListener("unhandledrejection", function (e) {
        onGlobalError(e.reason);
    });

    /* Public test hook for the verification harness (corpus runner).
       md.html 1.9.6: the interface is window.MDHtml — the project's own
       name; the historical MDWebbook spelling is retired with the rename. */
    window.MDHtml = {
        version: APP_VERSION,
        render: function (md, opts) {
            return Parser.render(md, opts && opts.strict);
        },
        splitFrontmatter: function (md) {
            return Parser.splitFrontmatter(md);
        },
        escapeEmbed: function (md) {
            return Source.escapeEmbed(md);
        },
        embedPayload: function (md) {
            return Source.embedPayload(md);
        },
        openMarkdown: function (md) {
            App.loadDocument(String(md == null ? "" : md), "imported");
        },
        toolbar: {
            state: function () {
                return {
                    hidden: !!App.toolbarHidden,
                    autoHide: Settings.get("autoHide"),
                    height: getComputedStyle(document.documentElement).getPropertyValue("--header-height").trim(),
                };
            },
            setHidden: function (hidden) { App.setToolbarHidden(!!hidden); },
            updateScroll: function (y) { App.updateToolbarAutoHide(y); },
        },
        more: {
            open: function (view) {
                if (!App.activePopover || App.activePopover.pop !== App.dom.moreMenu)
                    App.toggleMore();
                return App.showMoreView(view || "home");
            },
            back: function () {
                return App.showMoreView(
                    App.menuView === "import-settings" ||
                        App.menuView === "export-settings"
                        ? "file"
                        : "home",
                );
            },
            close: function () { App.closePopovers(true); },
            state: function () {
                return {
                    open: !!(App.activePopover && App.activePopover.pop === App.dom.moreMenu),
                    view: App.menuView,
                };
            },
        },
        settings: {
            get: function (k) {
                return Settings.get(k);
            },
            set: function (k, v) {
                var ok = Settings.set(k, v);
                if (ok) {
                    App.syncSettingsUi();
                    if (k === "autoHide") {
                        App.resetToolbarScroll(window.scrollY || 0);
                        if (Settings.get("autoHide") === "off") App.setToolbarHidden(false);
                    }
                }
                return ok;
            },
            all: function () {
                return Settings.getAll();
            },
        },
        config: {
            /* Verification hooks for the 1.9.6 configuration model. */
            profile: function () { return Config.profile; },
            mode: function () { return Config.resolveMode(); },
            resolveMode: function (fm) { return Config.resolveMode(fm); },
            parseFragment: function (hash) { return Config.parseFragment(hash); },
            fromFrontmatter: function (meta) { return Config.fromFrontmatter(meta); },
            resolveView: function (fm) { return Config.resolveView(fm); },
            resolveExport: function (fm) { return Config.resolveExport(fm); },
            resolvePrint: function (fm) { return Config.resolvePrint(fm); },
            documentPlan: function () { return Config.documentPlan(); },
            compiled: function () { return Config.compiled; },
            boot: function () { return Config.boot; },
            warnings: function () { return Config.bootWarnings(); },
            setGuiView: function (key, value) {
                if (value === null) delete Config.gui.view[key];
                else Config.gui.view[key] = value;
                Settings.resync(Config.fm);
                App.syncSettingsUi();
                return Settings.get(key);
            },
            setGuiExport: function (key, value) {
                if (value === null) delete Config.gui.export[key];
                else Config.gui.export[key] = value;
                App.syncImportExportUi();
                return Config.resolveExportKey(key);
            },
        },
        exportSettings: {
            frontmatter: function () {
                return Config.resolveExportKey("frontmatter");
            },
            fileMenu: function () {
                return Config.resolveExportKey("fileMenu");
            },
            setFrontmatter: function (v) {
                Config.gui.export.frontmatter = !!v;
                App.syncImportExportUi();
                return Config.resolveExportKey("frontmatter");
            },
            setFileMenu: function (v) {
                Config.gui.export.fileMenu = !!v;
                App.syncImportExportUi();
                return Config.resolveExportKey("fileMenu");
            },
            removeMediaUrls: function () {
                return MediaTools.stripEnabled;
            },
            setRemoveMediaUrls: function (v) {
                MediaTools.setStrip(!!v);
                App.syncImportExportUi();
                return MediaTools.stripEnabled;
            },
        },
        find: {
            run: function (q) {
                return Find.run(q);
            },
            step: function (dir) {
                Find.step(dir);
                return Find.state();
            },
            open: function () {
                Find.show();
            },
            close: function () {
                Find.close();
            },
            state: function () {
                return Find.state();
            },
        },
        palette: {
            open: function () {
                Palette.openPalette();
            },
            close: function () {
                Palette.close();
            },
            query: function (q) {
                Palette.buildList(q);
            },
            items: function () {
                return Palette.filtered.map(function (it) {
                    return {
                        label: it.label,
                        group: it.group,
                        level: it.level || 0,
                    };
                });
            },
            execute: function (i) {
                Palette.execute(Palette.filtered[i]);
            },
            state: function () {
                return Palette.state();
            },
        },
        help: {
            open: function () {
                Help.openHelp();
            },
            close: function () {
                Help.close();
            },
            state: function () {
                return Help.state();
            },
        },
        lightbox: {
            openFor: function (el) {
                Lightbox.openFor(el);
            },
            close: function () {
                Lightbox.close();
            },
            state: function () {
                return Lightbox.state();
            },
            /* Harness hooks (1.9.5, Gallery Mode engine): drive the zoom
               model synchronously — zoomAtPoint applies its transform
               immediately, so no frame flush is needed in jsdom. */
            zoomTo: function (scale, clientX, clientY) {
                Lightbox.zoomAtPoint(
                    scale,
                    clientX == null ? null : clientX,
                    clientY == null ? null : clientY,
                    false,
                );
            },
            navigate: function (direction) {
                Lightbox.navigate(direction);
            },
            jumpTo: function (index) {
                Lightbox.jumpTo(index);
            },
            setControls: function (visible) {
                Lightbox.setControls(!!visible);
            },
        },
        strict: null, /* per-document strict toggle removed (1.5.0) */
        /* Verification hook (RP1): the consume-once scroll pin that
           render-triggering setting changes use to keep the exact reading
           position. */
        scrollPin: {
            set: function (y) {
                App._keepScrollY = y;
            },
            get: function () {
                return App._keepScrollY == null ? null : App._keepScrollY;
            },
        },
        publication: {
            build: function () {
                return Publication.build(App.current);
            },
        },
        metaDialog: {
            open: function () {
                Meta.openEditor();
            },
            close: function () {
                Meta.close();
            },
            save: function () {
                Meta.save();
            },
            state: function () {
                return Meta.state();
            },
        },
        openUrlDialog: {
            open: function () {
                OpenUrl.openEditor();
            },
            close: function () {
                OpenUrl.cancel();
            },
            /* Harness/test hook: prefill the field and submit in one call. */
            submit: function (url) {
                if (!OpenUrl.open) OpenUrl.openEditor();
                OpenUrl.input.value = url == null ? "" : String(url);
                OpenUrl.fetch();
            },
            state: function () {
                return OpenUrl.state();
            },
        },
        imports: {
            begin: function (origin, fileMeta) {
                return App.createImportContext(origin, fileMeta);
            },
            load: function (source, origin, context) {
                return App.loadDocument(source, origin, context);
            },
            cancel: function (context) {
                App.cancelImport(context);
            },
            handleFile: function (file) {
                App.handleFile(file);
            },
            current: function () {
                if (!App.current) return null;
                return {
                    source: App.current.source,
                    origin: App.current.origin,
                    fileName: App.current.fileName,
                    fileExt: App.current.fileExt,
                    id: App.current.id,
                };
            },
            maxBytes: function () { return MAX_IMPORT_BYTES; },
            timeoutMs: function () { return URL_IMPORT_TIMEOUT_MS; },
        },
        testing: {
            stripRawHtml: function (md) { return Parser.stripRawHtml(md); },
            sessionGet: function (key, fallback) {
                return App.current ? Session.get(App.current.id, key, fallback) : fallback;
            },
            sessionSet: function (key, value) {
                if (!App.current) return false;
                return Session.set(App.current.id, key, value);
            },
            autoPrintDone: function () { return !!App._autoPrinted; },
            settleTables: function (root) { Enhancer.settleTables(root || App.dom.content); },
            updateTableAffordance: function (scroller) { return Enhancer.updateTableAffordance(scroller); },
            /* 1.9.4 focused verification: the URL importer's pure parser
               and the sticky-header module's classification/lifecycle
               state, so the JSDOM suite can assert them without
               simulating networks or real layout. */
            urlParse: function (raw) { return OpenUrl.parse(raw); },
            urlMessages: function () {
                return { unreachable: OpenUrl.UNREACHABLE, timeout: OpenUrl.TIMEOUT };
            },
            tableHeaderRow: function (table) { return Tables.headerRowFor(table); },
            tablesState: function () {
                return {
                    candidateCount: Tables.candidates.length,
                    candidateScrollers: Tables.candidates.map(function (entry) {
                        return entry.scroller;
                    }),
                    overlayPresent: !!Tables.overlay,
                    overlayInert: !!(Tables.overlay &&
                        Tables.overlay.hasAttribute("inert")),
                    overlayAriaHidden: !!(Tables.overlay &&
                        Tables.overlay.getAttribute("aria-hidden") === "true"),
                    overlayFor: Tables.overlayFor,
                    overlayHasIds: !!(Tables.overlay &&
                        Tables.overlay.querySelector("[id]")),
                };
            },
            tablesUpdate: function () { Tables.update(); },
            tablesReset: function () { Tables.reset(); },
            toast: function (message, isError, options) { return UI.toast(message, isError, options); },
            toastDismiss: function () { UI.dismissToast(); },
            toastState: function () {
                var toast = $("toast");
                var dismiss = $("toast-dismiss");
                return {
                    visible: !!toast && toast.classList.contains("show"),
                    error: !!toast && toast.classList.contains("is-error"),
                    persistent: !!toast && toast.classList.contains("is-persistent"),
                    dismissVisible: !!dismiss && !dismiss.hidden,
                    role: toast ? toast.getAttribute("role") : null,
                    live: toast ? toast.getAttribute("aria-live") : null,
                    message: $("toast-message") ? $("toast-message").textContent : toast ? toast.textContent : "",
                    duration: UI._toastDuration,
                    timerActive: UI._toastTimer !== null,
                };
            },
        },
        downloadName: function () {
            return Exporter.downloadName();
        },
        /* The Markdown-out bytes (source + effective-metadata block) that
           Raw markdown (.md) writes and Copy as markdown places on the
           clipboard — subject to the frontmatter export setting. */
        markdownExport: function () {
            return Exporter.markdownExport();
        },
        downloadLabel: function () {
            return Exporter.downloadLabel();
        },
        media: {
            /* Harness/console hook: the load-time media pipeline (1.8.6). */
            prepare: function (md) {
                return MediaTools.prepare(md);
            },
            strip: function (md) {
                return MediaTools.stripMedia(md);
            },
            stripEnabled: function () {
                return MediaTools.stripEnabled;
            },
            setStrip: function (v) {
                MediaTools.setStrip(!!v);
                App.syncImportExportUi();
                return MediaTools.stripEnabled;
            },
            state: function () {
                return MediaTools.state();
            },
        },
        clipboard: {
            paste: function () {
                App.pasteFromClipboard();
            },
            state: function () {
                var board = navigator.clipboard || null;
                return {
                    supported: !!(
                        board && typeof board.readText === "function"
                    ),
                };
            },
        },
        buildStandaloneHTML: function () {
            return Exporter.buildStandalone(App.current);
        },
        renderedText: function () {
            return Exporter.renderedText();
        },
    };

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", function () {
            App.boot();
        });
    } else {
        App.boot();
    }
})();
