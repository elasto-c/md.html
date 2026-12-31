// Package strip performs the publish-profile static strip — the
// deterministic removal of authoring surfaces from a published artifact:
// the Edit route/panel, the Import group and its settings, the
// Full-version export item, the file-menu export setting, the
// empty-state import actions, #meta-description/#meta-edit/#meta-form,
// and the authoring rows of the command palette and shortcut map.
//
// The strip list is a spec-fixed contract (docs/spec/, Publication
// module); a candidate follow-up promotes it to a declarative manifest
// shared by the application and this package.
//
// Status: scaffolded in v1.9.7.
package strip
