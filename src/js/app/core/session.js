/* In-memory session state (1.9.6)
 * Dependencies: core/config.js (definition order only; no call-time coupling).
 * This source fragment is assembled into the private application IIFE by build.js.
 */

    /* ===================== Session state (1.9.6) ==========================
       Browser persistence is retired: the application does not persist
       document content or GUI preferences through localStorage,
       sessionStorage, IndexedDB, cookies, the Cache API, service workers
       or any equivalent browser storage. Everything a session accumulates
       — metadata edits, task-list ticks, reading positions, the last
       drawer width — lives in this in-memory store and evaporates when
       the page is reloaded or reopened, which then starts again from the
       applicable compiled configuration, document source and defaults.
       Explicit user-initiated exports, downloads and clipboard operations
       remain available and are the only durable way content leaves.
    */

    var Session = {
        docs: Object.create(null),

        /* Per-document record, created on demand. Keys are the session's
           own vocabulary ("meta", "tasks", "scroll"). */
        record: function (docId) {
            var id = docId || "_anon";
            if (!Session.docs[id]) Session.docs[id] = Object.create(null);
            return Session.docs[id];
        },

        get: function (docId, key, fallback) {
            if (!docId) return fallback;
            var rec = Session.docs[docId];
            return rec && rec[key] !== undefined && rec[key] !== null
                ? rec[key]
                : fallback;
        },

        set: function (docId, key, value) {
            if (!docId) return false;
            Session.record(docId)[key] = value;
            return true;
        },
    };
