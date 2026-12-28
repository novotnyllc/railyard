# The Railyard Family — Brand Kit

One railroad, two core products, and named integrations. This document keeps
every surface — icons, READMEs, guides, announcement copy, the public site —
speaking with one voice. When adding or regenerating any visual or tagline,
start here.

## The story

Freight doesn't move itself. The **railyard** receives your work, sorts it
to the right track, assembles the train, clears the departure, and confirms
arrival. The **roundhouse** keeps the engines — your machines — serviced and
ready to run. **Tart Xcode Runner** is an optional integration: your UI tests
run somewhere else.

The era is golden-age railroading — 19th-century iconography, modern
execution. Places and structures, never person-titles: the yard, the
roundhouse, the toolbox. Nothing in the family is a "-master," a "-man," or
a boast.

## Names and taglines

| Plugin | One-liner | Tagline |
| --- | --- | --- |
| **railyard** | Coordinate agents, verify delivery and guide a product across sessions | "One owner for the whole change." |
| **roundhouse** | Check a machine and maintain a fleet | "Know where the work can run." |
| **agent-utilities (private identity)** | The craft-skill toolbox | "Self-contained craft skills for any session." |
| **tart-xcode-runner** | Xcode builds and XCUITests in disposable VMs | "Your agent runs the UI tests. Your screen stays yours." |

Voice: calm confidence, concrete promises, light rail flavor that never
requires decoding. The value proposition always lands in the first sentence;
the metaphor seasons, never carries.

## Iconography

Core family, one construction:

- **Frame**: rounded-square badge with a thick border. Positive (charcoal
  border on white ground) or inverse (white badge on charcoal ground) both
  belong to the family; the tart badge fills its ground in pastry gold —
  it is the family's dessert, a deliberate wink.
- **Style**: minimal flat vector, geometric, crisp uniform line weight — no
  gradients, no photorealism, no text ever.
- **Ink**: charcoal gray (`#3D3D3D` range) outlines everywhere.
- **Accent per core product**:
  - railyard — signal amber `#B45309`
  - roundhouse — brick rust `#7C2D12`
  - tart-xcode-runner — pastry gold + berry red
- **Private identity accent**:
  - agent-utilities — shop teal `#0F766E`
- **Subjects** (structures and objects, never people): railyard = the
  switch tower over converging yard tracks; roundhouse = the arched shed
  over its turntable and locomotive; tart = the fruit tart carrying a glossy
  VM cube. The private agent-utilities identity uses the open toolbox.

Regeneration prompt skeleton (Atlas Cloud, current flagship image model):

> Minimal flat vector logo emblem: [SUBJECT], [ACCENT] accent, in a
> rounded-square badge frame with a thick border, geometric flat vector
> composition, crisp uniform line weight, charcoal gray outlines on a clean
> white background, modern and simple, matching a consistent icon family,
> no text, no letters, no words

## Color reference

| Role | Hex | Used by |
| --- | --- | --- |
| Signal amber | `#B45309` | railyard accent, family primary |
| Brick rust | `#7C2D12` | roundhouse accent |
| Shop teal | `#0F766E` | private agent-utilities identity accent |
| Charcoal ink | `#3D3D3D` | outlines, text on light |
| Clean white | `#FFFFFF` | grounds |

## Public site

Pair a delivery question with an inspectable answer. Link real review
findings, repairs and published versions together. Label worked examples
and stop where the evidence stops. Show a one-machine start before fleet
setup, and a product milestone alongside a single delivery. See the
[site design](../site/DESIGN.md) for the reading and dispatch layouts.

## Usage rules

- Icons top-right in READMEs at 130–170px, `align="right"`.
- Never stretch, recolor outside the palette, or add text to an icon.
- The core product family is named together where it helps ("the railyard
  family"), and each core README links its sibling.
- For the public site or richer collateral, run the `impeccable` design
  skill against this document — it owns UI polish; this document owns
  identity.
