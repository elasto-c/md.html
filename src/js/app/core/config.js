/* Configuration, document-source and artifact-mode resolution (1.9.6)
 * Dependencies: none at definition time; Settings reads the shared domains
 * at call time, so module order in the build manifest does not matter.
 * This source fragment is assembled into the private application IIFE by build.js.
 */

    /* ===================== Configuration model (1.9.6) =====================
       Five named sources feed one per-property resolver:

         CLI / Web Boot API — values from the namespaced URL fragment
           (`#mdhtml?…`). CLI support is reserved for a later version; the
           rules here are transport-independent so a future CLI can reuse
           them verbatim.
         Graphical interface — values the user explicitly selected or
           changed during the current session (in memory only).
         Compiled — values and document content embedded in the compiled
           `.app.md.html` / `.md.html` artifact (window.MDHTML_COMPILED).
         Frontmatter — configuration and metadata in the document's own
           YAML frontmatter.
         Application defaults — apply only when no source defines a value.

       Resolution is per property, on a per-chain basis:

         mode            Boot API < Compiled < Frontmatter < GUI
         document source Boot API < Compiled < GUI
         (compiled-document exception: an AUTHORED compiled document beats
          an incoming Boot API url; a compiled DEFAULT document is only a
          fallback the Boot API url overrides; a GUI selection beats both)
         view params     Compiled < Frontmatter < Boot API < GUI
         export config   Frontmatter < Compiled < Boot API < GUI
         print config    Frontmatter < Compiled < Boot API < GUI

       An undefined value never overrides; explicit `false`/`0` are defined
       values; invalid values are ignored with a non-blocking warning and
       resolution continues down the chain.

       Artifact capability boundary: the compiled artifact fixes the
       profile — `app` (`.app.md.html`, full or publish mode) or `publish`
       (`.md.html`, permanently publish mode). No source can elevate a
       publish artifact. Frontmatter can never define the profile,
       capabilities, Boot API permissions or security restrictions.
    */

    var Config = {
        /* The URL-fragment namespace. Everything after `#mdhtml` (optionally
           `?`-separated) is standard URL-parameter syntax; any other
           fragment is ordinary document-anchor navigation. */
        NAMESPACE: "mdhtml",

        /* Canonical view-parameter domains. Single source of truth: the
           Settings store reads these instead of carrying its own copy. */
        VIEW_DOMAINS: {
            theme: ["auto", "light", "dark"],
            autoHide: ["off", "on"],
            size: ["s", "m", "l"],
            lh: ["s", "m", "l"],
            width: ["s", "m", "l"],
            align: ["left", "center", "justify"],
            family: ["sans", "serif"],
            rawHtml: ["sanitise", "remove"],
            accent: ["none", "blue", "orange", "yellow", "green"],
        },
        VIEW_DEFAULTS: {
            theme: "auto",
            autoHide: "off",
            size: "s",
            lh: "m",
            width: "m",
            align: "left",
            family: "sans",
            rawHtml: "sanitise",
            accent: "none",
        },
        /* Boot API / frontmatter parameter name → internal setting key.
           `boolean` parameters accept 1/0 (fragment) and true/false
           (frontmatter); `fold` parameters are case-insensitive (S/M/L). */
        VIEW_PARAMS: {
            "v-theme": { key: "theme" },
            "v-auto-hide-toolbar": { key: "autoHide", boolean: true },
            "v-size": { key: "size", fold: true },
            "v-line-height": { key: "lh", fold: true },
            "v-width": { key: "width", fold: true },
            "v-text-align": { key: "align" },
            "v-typeface": { key: "family" },
            "v-raw-html": { key: "rawHtml" },
            "v-header-accent": { key: "accent" },
        },
        EXPORT_DEFAULTS: { frontmatter: true, fileMenu: true },

        /* Runtime state */
        profile: "app",
        compiled: null, /* validated copy of window.MDHTML_COMPILED */
        boot: null, /* parsed Boot API fragment */
        fm: null, /* current document's frontmatter configuration */
        gui: {
            mode: undefined,
            view: {},
            export: {},
            print: undefined,
        },

        /* ---------------- intake: compiled artifact ---------------- */

        init: function () {
            Config.compiled = Config.readCompiled();
            /* The canonical build embeds its default document in the
               text/markdown slot rather than inside the payload; both are
               the compiled document source, so the slot feeds the same
               chain (with the role the artifact designated). */
            if (!Config.compiled.source) {
                var slot =
                    typeof document !== "undefined"
                        ? document.getElementById("markdown-source")
                        : null;
                var text = slot ? String(slot.textContent || "") : "";
                if (text.trim()) Config.compiled.source = text;
            }
            Config.profile = Config.compiled.profile;
            Config.boot = Config.parseFragment(
                typeof location !== "undefined" ? location.hash : "",
            );
            /* Capability boundary on the Boot API itself: the published
               version supports only the view and print capabilities. */
            if (Config.profile === "publish" && Config.boot.namespace) {
                if (Config.boot.params.url !== undefined) {
                    Config.boot.warnings.push(
                        "the url parameter is not supported by the published version — the compiled document stays",
                    );
                    delete Config.boot.params.url;
                }
                if (Config.boot.params.mode !== undefined) {
                    Config.boot.warnings.push(
                        "the mode parameter is not supported by the published version — publish mode is permanent",
                    );
                    delete Config.boot.params.mode;
                }
            }
        },

        readCompiled: function () {
            var raw = (typeof window !== "undefined" && window.MDHTML_COMPILED) || null;
            var out = {
                v: 1,
                profile: "app",
                mode: undefined,
                docRole: "default",
                source: "",
                view: {},
                export: {},
                print: undefined,
            };
            if (!raw || typeof raw !== "object") return out;
            if (raw.v !== 1) return out; /* unknown payload revision: ignore */
            if (raw.profile === "publish") out.profile = "publish";
            if (raw.mode === "full" || raw.mode === "publish") out.mode = raw.mode;
            if (raw.docRole === "authored") out.docRole = "authored";
            if (typeof raw.source === "string") out.source = raw.source;
            if (raw.view && typeof raw.view === "object") {
                for (var key in Config.VIEW_DOMAINS) {
                    var value = raw.view[key];
                    if (
                        value !== undefined &&
                        Config.VIEW_DOMAINS[key].indexOf(value) !== -1
                    )
                        out.view[key] = value;
                }
            }
            if (raw.export && typeof raw.export === "object") {
                if (typeof raw.export.frontmatter === "boolean")
                    out.export.frontmatter = raw.export.frontmatter;
                if (typeof raw.export.fileMenu === "boolean")
                    out.export.fileMenu = raw.export.fileMenu;
            }
            if (typeof raw.print === "boolean") out.print = raw.print;
            return out;
        },

        /* ---------------- intake: Boot API fragment ---------------- */

        /* Pure parser. Accepts the full fragment (with or without "#").
           Returns { namespace, params, warnings } — params carries only
           validated values; unknown, invalid and duplicate singleton
           parameters produce warnings and never interrupt loading. */
        parseFragment: function (hash) {
            var out = { namespace: false, params: {}, warnings: [] };
            var raw = String(hash == null ? "" : hash).replace(/^#/, "");
            if (
                raw !== Config.NAMESPACE &&
                raw.indexOf(Config.NAMESPACE + "?") !== 0
            )
                return out;
            out.namespace = true;
            var qs = raw.slice(Config.NAMESPACE.length);
            if (qs.charAt(0) === "?") qs = qs.slice(1);
            if (!qs) return out;
            var params;
            try {
                params = new URLSearchParams(qs);
            } catch (e) {
                out.warnings.push("the fragment could not be parsed as URL parameters");
                return out;
            }
            var counts = Object.create(null);
            params.forEach(function (value, name) {
                counts[name] = (counts[name] || 0) + 1;
            });
            var rejected = Object.create(null);
            params.forEach(function (value, name) {
                if (counts[name] > 1) {
                    if (!rejected[name]) {
                        rejected[name] = true;
                        out.warnings.push(
                            '"' + name + '" appears more than once — neither value is used',
                        );
                    }
                    return;
                }
                Config.applyBootParam(out, name, String(value));
            });
            return out;
        },

        /* Validate one fragment parameter into `out.params`; anything not
           understood or not in its value domain becomes a warning. */
        applyBootParam: function (out, name, value) {
            if (name === "url") {
                var parsed = null;
                try {
                    parsed = new URL(value);
                } catch (e) {
                    parsed = null;
                }
                if (!parsed || (parsed.protocol !== "http:" && parsed.protocol !== "https:")) {
                    out.warnings.push('the url parameter is not a valid http(s) URL — ignored');
                    return;
                }
                out.params.url = parsed.href;
                return;
            }
            if (name === "mode") {
                var mode = value.toLowerCase();
                if (mode !== "full" && mode !== "publish") {
                    out.warnings.push('the mode parameter must be "full" or "publish" — ignored');
                    return;
                }
                out.params.mode = mode;
                return;
            }
            if (name === "print") {
                if (value !== "1" && value !== "0") {
                    out.warnings.push('the print parameter must be 1 or 0 — ignored');
                    return;
                }
                out.params.print = value === "1";
                return;
            }
            var spec = Config.VIEW_PARAMS[name];
            if (!spec) {
                out.warnings.push('unknown parameter "' + name + '" — ignored');
                return;
            }
            var normalised = Config.normaliseValue(spec, value, out.warnings, name);
            if (normalised !== undefined) out.params[name] = normalised;
        },

        /* Shared value normalisation for every view parameter, fragment or
           frontmatter: case folding for S/M/L, boolean coercion, domain
           check. Returns undefined (after a warning) when invalid. */
        normaliseValue: function (spec, value, warnings, name) {
            var raw = String(value == null ? "" : value).trim();
            if (raw === "") {
                warnings.push('"' + name + '" has no value — ignored');
                return undefined;
            }
            if (spec.boolean) {
                var lowered = raw.toLowerCase();
                if (
                    lowered === "1" || lowered === "true" || lowered === "on" ||
                    lowered === "yes"
                )
                    return "on";
                if (
                    lowered === "0" || lowered === "false" || lowered === "off" ||
                    lowered === "no"
                )
                    return "off";
                warnings.push('"' + name + '" must be 1 or 0 — ignored');
                return undefined;
            }
            var folded = spec.fold ? raw.toLowerCase() : raw;
            if (Config.VIEW_DOMAINS[spec.key].indexOf(folded) === -1) {
                warnings.push('"' + name + '" does not accept "' + raw + '" — ignored');
                return undefined;
            }
            return folded;
        },

        /* ---------------- intake: frontmatter ---------------- */

        /* Extract the configuration a document's frontmatter may carry:
           mode, view parameters, export configuration and print behaviour.
           Anything outside the allowed set — including artifact profile,
           capabilities and permissions, which frontmatter must never
           define — is ignored here. */
        fromFrontmatter: function (meta) {
            var out = { mode: undefined, view: {}, export: {}, print: undefined, warnings: [] };
            if (!meta || typeof meta !== "object") return out;

            if (meta.mode !== undefined) {
                var mode = String(meta.mode).trim().toLowerCase();
                if (mode === "full" || mode === "publish") out.mode = mode;
                else
                    out.warnings.push(
                        'frontmatter "mode" must be "full" or "publish" — ignored',
                    );
            }
            for (var param in Config.VIEW_PARAMS) {
                if (!(param in meta)) continue;
                var spec = Config.VIEW_PARAMS[param];
                var value = Config.normaliseValue(spec, meta[param], out.warnings, param);
                if (value !== undefined) out.view[spec.key] = value;
            }
            if (meta["export-frontmatter"] !== undefined) {
                var fm = Config.boolValue(meta["export-frontmatter"]);
                if (fm === undefined)
                    out.warnings.push(
                        'frontmatter "export-frontmatter" must be true or false — ignored',
                    );
                else out.export.frontmatter = fm;
            }
            if (meta["export-file-menu"] !== undefined) {
                var fmenu = Config.boolValue(meta["export-file-menu"]);
                if (fmenu === undefined)
                    out.warnings.push(
                        'frontmatter "export-file-menu" must be true or false — ignored',
                    );
                else out.export.fileMenu = fmenu;
            }
            if (meta.print !== undefined) {
                var p = Config.boolValue(meta.print);
                if (p === undefined)
                    out.warnings.push(
                        'frontmatter "print" must be true or false — ignored',
                    );
                else out.print = p;
            }
            return out;
        },

        boolValue: function (value) {
            var raw = String(value == null ? "" : value).trim().toLowerCase();
            if (
                raw === "1" || raw === "true" || raw === "on" || raw === "yes"
            )
                return true;
            if (raw === "0" || raw === "false" || raw === "off" || raw === "no")
                return false;
            return undefined;
        },

        /* ---------------- resolution (per chain) ---------------- */

        firstDefined: function (layers) {
            for (var i = 0; i < layers.length; i++) {
                var value = layers[i];
                if (value !== undefined && value !== null) return value;
            }
            return undefined;
        },

        /* mode: Boot API < Compiled < Frontmatter < GUI, then clamped by
           the artifact profile. A publish artifact is permanently in
           publish mode; no configuration source can elevate it. */
        resolveMode: function (fm) {
            var doc = fm || Config.fm;
            var value = Config.firstDefined([
                Config.gui.mode,
                doc && doc.mode,
                Config.compiled.mode,
                Config.boot.params.mode,
            ]);
            if (value !== "full" && value !== "publish") value = "full";
            if (Config.profile === "publish") value = "publish";
            return value;
        },

        mode: function () {
            return Config.resolveMode();
        },

        isPublishMode: function () {
            return Config.resolveMode() === "publish";
        },

        /* view parameters: Compiled < Frontmatter < Boot API < GUI */
        resolveViewKey: function (key, fm) {
            var doc = fm || Config.fm;
            var value = Config.firstDefined([
                Config.gui.view[key],
                Config.boot.params[Config.paramNameForKey(key)],
                doc && doc.view[key],
                Config.compiled.view[key],
            ]);
            return value !== undefined ? value : Config.VIEW_DEFAULTS[key];
        },

        resolveView: function (fm) {
            var out = {};
            for (var key in Config.VIEW_DOMAINS) out[key] = Config.resolveViewKey(key, fm);
            return out;
        },

        paramNameForKey: function (key) {
            for (var param in Config.VIEW_PARAMS)
                if (Config.VIEW_PARAMS[param].key === key) return param;
            return null;
        },

        /* export configuration: Frontmatter < Compiled < Boot API < GUI.
           The Boot API defines no export parameters today (the layer stays
           in the chain so a future CLI/API can use it without change). */
        resolveExportKey: function (key, fm) {
            var doc = fm || Config.fm;
            var value = Config.firstDefined([
                Config.gui.export[key],
                Config.compiled.export[key],
                doc && doc.export[key],
            ]);
            return value !== undefined ? value : Config.EXPORT_DEFAULTS[key];
        },

        resolveExport: function (fm) {
            return {
                frontmatter: Config.resolveExportKey("frontmatter", fm),
                fileMenu: Config.resolveExportKey("fileMenu", fm),
            };
        },

        /* print configuration: Frontmatter < Compiled < Boot API < GUI */
        resolvePrint: function (fm) {
            var doc = fm || Config.fm;
            var value = Config.firstDefined([
                Config.gui.print,
                Config.boot.params.print,
                Config.compiled.print,
                doc && doc.print,
            ]);
            return value === true;
        },

        /* ---------------- document-source resolution ----------------
           Boot API < Compiled < GUI, with the compiled-document
           exception: an authored compiled document beats the incoming
           Boot API url; a compiled default document is a fallback the
           url overrides. A GUI selection (any user import during the
           session) always wins — those flow through loadDocument. */
        documentPlan: function () {
            var bootUrl = Config.boot.params.url;
            var compiledSource =
                Config.compiled.source && Config.compiled.source.trim()
                    ? Config.compiled.source
                    : "";
            var role = Config.compiled.docRole;

            if (bootUrl) {
                if (compiledSource && role === "authored") {
                    if (!Config._authoredUrlWarned) {
                        Config._authoredUrlWarned = true;
                        Config.boot.warnings.push(
                            "this artifact carries an authored document — the url parameter was not applied",
                        );
                    }
                } else {
                    return { kind: "url", url: bootUrl };
                }
            }
            if (compiledSource)
                return { kind: "compiled", source: compiledSource, role: role };
            return { kind: "none" };
        },

        /* Boot-time warnings (fragment + capability rejections), consumed
           by the controller after the shell is ready. */
        bootWarnings: function () {
            return (Config.boot && Config.boot.warnings) || [];
        },

        /* The document currently being read contributes its frontmatter
           to every chain; called by the controller on each load. */
        setDocument: function (meta) {
            Config.fm = Config.fromFrontmatter(meta);
            return Config.fm;
        },
    };
