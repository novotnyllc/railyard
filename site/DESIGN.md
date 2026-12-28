---
name: Railyard
description: A dispatch diagram for delivery evidence and a logbook for the guides.
colors:
  primary: "#132630"
  signal: "#FFC071"
  link: "#944409"
  ground: "#F6F8F7"
  ink: "#152730"
  callout: "#7C2D12"
  callout-text: "#F9E6D2"
  page: "#FFFFFF"
  completed: "#64DDC4"
  primary-copy: "#D2E1E6"
  review-copy: "#C5D9DF"
  rail: "#E4EEF1"
  rail-rule: "#59727C"
  rail-divider: "#344E58"
  code-background: "#24292E"
  code-controls: "#344653"
  code-message: "#E1ECEF"
  selection: "#F6C081"
typography:
  display:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontWeight: 750
    lineHeight: 0.99
  body:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    lineHeight: 1.7
rounded:
  sm: "6px"
  branch: "1.7rem"
spacing:
  phone: "16px"
  wide: "24px"
---

# Railyard design system

## Overview

A dispatcher’s illuminated track shows where a change went for review
and where the repair rejoined the delivery. Each stop names the work
and links to a public record. Use real evidence here. Keep hypothetical
examples in the walkthrough and identify them as examples.

The guides work like a logbook. A reader can find the next action,
copy a request with its limits intact, then compare the result with
the observation that matters.

- Put a safe local action and an ongoing team path within reach.
- Connect objections to their repairs and verification.
- Leave room for longer explanations on a phone in either color scheme.

## Colors

Use slate `#132630` for the dispatch background, white for its main
line and amber `#FFC071` for the review branch. A teal endpoint
accompanies explicit completion text. Use dark amber `#944409`
for links on the pale guide background `#F6F8F7`. In dark mode the
reading surface changes to `#0C1C24` with ink `#EAF2F2`.
Reserve rust `#7C2D12` for the first read-only exercise.

## Typography

The self-hosted Archivo 750 face gives the home headline and guide
titles their weight. The wide headline scales from 3rem to 4.65rem.
System text in articles uses 1.7 line spacing and a 72ch maximum
measure. Keep shell commands and sample output in monospace.

## Layout

At most 1160px wide, the home page pairs the primary action with the
review diagram. It stacks at 900px. Article navigation occupies the
left column. The optional page outline disappears at 1100px. At 760px
or narrower the document menu can fold above the article. Screen edges
allow 24px each, narrowing to 16px at 620px.

## Elevation & Depth

Use flat planes, fine rules and spacing. Reserve contrasting outlines
and outer rings for keyboard focus.

## Shapes

Round the bends of the branch, keep guides square and use small
corners on controls and code blocks. Preserve the original badge.

## Components

- **Delivery diagram.** An ordered list provides the reading order.
  Draw connecting lines in CSS so long labels can wrap naturally.
- **Guides.** Use native links, summaries and tables. Pair each
  sequence diagram with an enlarged view and a numbered explanation.
- **Copy.** Keep each prompt, command and result separate. Show a
  control only when copying is available. Keep the source selectable.

## Do's and Don'ts

- Do identify the reviewer and link the corresponding fix.
- Do make the request’s stopping point explicit before publication.
- Don’t use color alone to convey status.
- Don’t assume scripts, a wide screen or a live clipboard.

## Image provenance

The site retains the Railyard brand assets from the
[previous public site](https://github.com/novotnyllc/railyard/tree/d33407dafd7cf218036d79af678179916f402e6e/site/public).
These include `assets/railyard-icon.png`, `apple-touch-icon.png`,
`favicon-16.png` and `favicon-32.png`. The new social card
`og/railyard-og.png` is a 1200 × 630 Chromium rendering of the
adjacent authored SVG with the bundled Archivo 750 Latin font,
no margins and a device scale factor of one.
