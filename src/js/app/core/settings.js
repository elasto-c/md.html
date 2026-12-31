/* Reader settings: resolved view state, DOM application, session overrides
 * Dependencies: core/config.js (canonical domains, defaults and resolution).
 * This source fragment is assembled into the private application IIFE by build.js.
 */

    /* ===================== Settings (1.9.6) ================================
       Reader preferences are no longer persisted to the browser. They are
       resolved per property through the view-parameter chain
       (Compiled < Frontmatter < CLI/Web Boot API < Graphical interface;
       application defaults last), applied through data attributes and CSS
       custom properties — never a re-render. Every consumer (theme,
       family, size, width, line height) reads the same resolved values.
       Code-block wrapping is deliberately NOT a global setting: each
       block owns its independent toggle.

       Raw HTML is the one setting that changes rendering output; its
       values are the spec's two options — "sanitise" (default: permit
       supported author-supplied raw HTML after sanitisation) and
       "remove" (remove author-supplied raw HTML before rendering). There
       is no unsanitised option. */

    var Settings = {
        /* Canonical domains and defaults come from Config — one table for
           the Boot API, frontmatter, compiled artifacts and this store. */
        DEFAULTS: Config.VIEW_DEFAULTS,
        VALUES: Config.VIEW_DOMAINS,

        data: null,

        /* Resolve the initial view (no document frontmatter yet). */
        load: function () {
            Settings.data = Config.resolveView(null);
        },

        /* Re-resolve after a document load: the frontmatter layer joins
           the chain, so keys the GUI or Boot API do not own can change
           with the document. */
        resync: function (fm) {
            Settings.data = Config.resolveView(fm);
            Settings.applyAll();
        },

        get: function (key) {
            return Settings.data
                ? Settings.data[key]
                : Settings.DEFAULTS[key];
        },

        /* A GUI change: the highest-precedence source for view parameters
           from this moment until the session ends. */
        set: function (key, value) {
            if (
                !Settings.VALUES[key] ||
                Settings.VALUES[key].indexOf(value) === -1
            )
                return false;
            Config.gui.view[key] = value;
            Settings.data[key] = value;
            Settings.apply(key);
            return true;
        },

        getAll: function () {
            var out = {};
            for (var k in Settings.DEFAULTS) out[k] = Settings.get(k);
            return out;
        },

        resolvedTheme: function () {
            if (Settings.data.theme !== "auto") return Settings.data.theme;
            var m = safeMatchMedia("(prefers-color-scheme: dark)");
            return m && m.matches ? "dark" : "light";
        },

        apply: function (key) {
            var root = document.documentElement;
            if (key === "theme") {
                root.setAttribute("data-theme", Settings.resolvedTheme());
                root.setAttribute("data-theme-pref", Settings.data.theme);
            } else {
                /* HTML data attributes are kebab-case. Keep camel-case
                   preference names (autoHide) aligned with dataset access
                   and the pre-paint attribute written in boot.js. */
                var attribute = "data-" + key.replace(/[A-Z]/g, function (letter) {
                    return "-" + letter.toLowerCase();
                });
                root.setAttribute(attribute, Settings.data[key]);
            }
        },

        applyAll: function () {
            for (var k in Settings.DEFAULTS) Settings.apply(k);
        },

        /* While the preference is "auto", the resolved palette follows the
           OS. Nothing is persisted — a reload re-resolves from scratch. */
        watchSystem: function () {
            var m = safeMatchMedia("(prefers-color-scheme: dark)");
            if (!m) return;
            var onChange = function () {
                if (Settings.data.theme === "auto") Settings.apply("theme");
            };
            if (typeof m.addEventListener === "function")
                m.addEventListener("change", onChange);
            else if (typeof m.addListener === "function")
                m.addListener(onChange);
        },
    };
