
            /* Device capabilities as root state, before first paint (1.9.3):
               the stylesheet carries no media queries — hover, pointer
               precision and reduced motion are resolved once here and
               mirrored onto <html>; the app keeps them in sync via
               matchMedia change listeners (Utilities.watchCapabilities).
               The attributes default to fine-pointer/hover/full-motion
               when matchMedia is unavailable, which matches the historical
               desktop presentation. */
            (function () {
                var root = document.documentElement;
                try {
                    var motion = window.matchMedia &&
                        window.matchMedia("(prefers-reduced-motion: reduce)");
                    root.setAttribute(
                        "data-reduced-motion",
                        motion && motion.matches ? "true" : "false",
                    );
                    var hover = window.matchMedia &&
                        window.matchMedia("(hover: none)");
                    root.setAttribute("data-hover", hover && hover.matches ? "none" : "hover");
                    var pointer = window.matchMedia &&
                        window.matchMedia("(hover: none), (pointer: coarse)");
                    root.setAttribute(
                        "data-pointer",
                        pointer && pointer.matches ? "coarse" : "fine",
                    );
                } catch (e) {
                    root.setAttribute("data-reduced-motion", "false");
                    root.setAttribute("data-hover", "hover");
                    root.setAttribute("data-pointer", "fine");
                }
            })();

            /* Pre-paint presentation (1.9.6). Browser persistence is
               retired: nothing is read from localStorage or its kin, so
               the first paint resolves from the two sources known this
               early — the compiled artifact's view snapshot
               (window.MDHTML_COMPILED, in <head> above) and the Web Boot
               API fragment (`#mdhtml?v-theme=…`). Both are lower in the
               view chain than the document's own frontmatter, which the
               application applies once the document has parsed. With
               neither source defining a theme, "auto" resolves against
               the OS preference — no flash of the wrong palette. */
            (function () {
                function fragmentTheme() {
                    try {
                        var raw = String(window.location.hash || "").replace(/^#/, "");
                        if (raw !== "mdhtml" && raw.indexOf("mdhtml?") !== 0)
                            return null;
                        var qs = raw.slice(6);
                        if (qs.charAt(0) === "?") qs = qs.slice(1);
                        if (!qs) return null;
                        var seen = 0;
                        var value = null;
                        /* Duplicate singleton parameters are rejected with
                           a warning (Config announces it later); the
                           pre-paint pass must agree and use neither. */
                        qs.split("&").forEach(function (pair) {
                            var eq = pair.indexOf("=");
                            var name = eq === -1 ? pair : pair.slice(0, eq);
                            var val = eq === -1 ? "" : pair.slice(eq + 1);
                            if (name !== "v-theme") return;
                            seen++;
                            try { val = decodeURIComponent(val.replace(/\+/g, " ")); }
                            catch (e) {}
                            value = val;
                        });
                        if (seen !== 1) return null;
                        if (value !== "light" && value !== "dark" && value !== "auto")
                            return null;
                        return value;
                    } catch (e) {
                        return null;
                    }
                }
                function compiledTheme() {
                    try {
                        var c = window.MDHTML_COMPILED;
                        var t = c && c.view && c.view.theme;
                        return t === "light" || t === "dark" || t === "auto" ? t : null;
                    } catch (e) {
                        return null;
                    }
                }
                var pref = fragmentTheme() || compiledTheme();
                if (!pref) {
                    pref =
                        window.matchMedia &&
                        window.matchMedia("(prefers-color-scheme: dark)").matches
                            ? "dark"
                            : "light";
                }
                var resolved = pref;
                if (pref === "auto") {
                    resolved =
                        window.matchMedia &&
                        window.matchMedia("(prefers-color-scheme: dark)").matches
                            ? "dark"
                            : "light";
                }
                document.documentElement.setAttribute("data-theme", resolved);
                document.documentElement.setAttribute("data-theme-pref", pref);
            })();

            /* Browser-persistence retirement (1.9.6): nothing the
               application does from here on may read or write document
               content or GUI preferences through localStorage,
               sessionStorage, IndexedDB, cookies, the Cache API, service
               workers or any equivalent browser storage. This one-time
               best-effort sweep removes the keys earlier versions left
               behind (documents, preferences, per-document state) so the
               browser is not left holding data the application can never
               read again; it runs once per load and never writes. */
            (function () {
                try {
                    var legacy = ["md-v-t"];
                    var doomed = [];
                    for (var i = 0; i < localStorage.length; i++) {
                        var k = localStorage.key(i);
                        if (k && k.indexOf("mdwb:") === 0) doomed.push(k);
                    }
                    for (var j = 0; j < legacy.length; j++) {
                        if (localStorage.getItem(legacy[j]) !== null)
                            doomed.push(legacy[j]);
                    }
                    for (var n = 0; n < doomed.length; n++)
                        localStorage.removeItem(doomed[n]);
                } catch (e) {}
            })();
