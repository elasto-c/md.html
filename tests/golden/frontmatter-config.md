---
title: Frontmatter Config Fixture
author: md.html
lang: en
description: Exercises every supported frontmatter key.
mode: publish
v-theme: dark
v-auto-hide-toolbar: true
v-size: L
v-line-height: s
v-width: l
v-text-align: justify
v-typeface: serif
v-raw-html: remove
v-header-accent: blue
export-frontmatter: false
export-file-menu: false
print: false
---

# Frontmatter Config Fixture

Every supported key appears above. `mode`, the nine `v-*` view
parameters, the export configuration and `print` join their chains;
`title`, `author`, `lang` and `description` join the metadata chain.

The view parameters are case-insensitive where the domain is S/M/L;
boolean keys accept true/false here and 1/0 in the Boot API fragment.

A document may also carry **unmanaged** keys — they ride along in
Markdown-bearing exports when frontmatter is included:

- `canonical: https://example.com/frontmatter-config`
- `date: 2027-01-01`
