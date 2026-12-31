/* Safe embedded-document payload helpers
 * Dependencies: none.
 * This source fragment is assembled into the private application IIFE by build.js.
 */

    var Source = {
        /* Browser persistence is retired (1.9.6): the open document lives
           in memory for the current session only. Nothing is saved to or
           restored from browser storage; reloading starts from the
           applicable compiled configuration, document source and
           defaults. The helpers below serve the export paths, which
           remain fully available. */

        /* R10/R14: only a literal closing-script-tag sequence can break out
           of a raw-text script block. Legacy escape for text payloads. */
        escapeEmbed: function (md) {
            return String(md).replace(/<\/script/gi, "<\\/script");
        },
        /* R14 export path: the document travels as a JSON payload with every
           "<" rewritten to its escaped form, so no tag-opening or
           comment-opening sequence can survive into the host HTML. The
           1.9.6 compiled payload accepts a full configuration object
           (profile, docRole, source, view, export) as well as the classic
           bare-source form. */
        embedPayload: function (payload) {
            var data =
                typeof payload === "string"
                    ? { v: 1, source: String(payload == null ? "" : payload) }
                    : payload;
            return JSON.stringify(data).replace(/</g, "\\u003c");
        },
    };
