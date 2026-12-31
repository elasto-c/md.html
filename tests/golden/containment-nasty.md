---
title: Containment Nasty Fixture
---

# Containment Nasty Fixture

This document tries to break its host. The closing-tag sequence below
must never terminate the containing script block early:

- Inline text: `</script>` inside a code span.
- A literal mention of `<!--` also inside a code span.

The raw HTML block below is subject to the Raw HTML policy — permitted
after sanitisation under **Sanitise**, removed before rendering under
**Remove**:

<div data-role="fixture">
  <p>Raw HTML paragraph with a <span>span</span> and an image:</p>
  <img src="fixture.png" alt="A fixture image" />
</div>

An autolink and a reference link survive both policies:

- https://mdhtml.online/
- [the project domain][home]

[home]: https://mdhtml.online/ "md.html"

A fenced block that contains tag-looking content is always preserved:

```html
<script>
  // this is inside a fenced code block, not real HTML
</script>
```
