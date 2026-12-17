# PharmaConnect — Nepal Design Theme Proposal

## Theme name: **Himalayan Clarity**

A modern Nepalese healthcare interface that feels **warm, local, trustworthy, and fast**—not like a tourism website or a generic Western SaaS dashboard.

The visual idea is **“the pharmacy counter, opened up”**: a medicine shelf seen in calm three-dimensional space, with Nepal’s landscape and craft language expressed through light, material, rhythm, and form rather than pasted-on cultural decoration.

---

## 1. Design principles

### 1. Clarity before spectacle

- The medicine search, stock status, distance, and pharmacy verification must remain the strongest visual signals.
- 3D is reserved for moments where depth communicates **stock, proximity, hierarchy, or discovery**.
- No decorative 3D object may compete with a primary call to action.

### 2. Depth means hierarchy

- Use **one dominant layer, one supporting layer, one interactive layer** on a screen.
- Surfaces should feel like paper, resin, glass, or carved wood—not every element should float in space.
- Shadows communicate elevation and ownership of an object, not just visual gloss.

### 3. Local identity without costume

- Draw from landscape, craft, language, and everyday pharmacy culture rather than using flags as wallpaper.
- Prayer-flag colors, Himalayan silhouettes, dhaka geometry, and lali gurans should appear as restrained accents with a purpose.
- The interface should feel recognizably Nepali without requiring an explanation.

### 4. Trust is part of the visual system

- “Verified pharmacy,” “updated 8 min ago,” and exact quantity should use consistent trust cues.
- Success is pine green; urgency is saffron or crimson; informational blue is reserved for neutral system states.
- Medicine names stay in Latin script where that matches packaging, while interface copy supports English and Nepali.

### 5. Designed for every network

- Lite mode is the default visual benchmark: if the experience works in lite mode, it works.
- Every WebGL scene needs a still, useful fallback.
- Avoid large textures, video backgrounds, and continuous rendering.

### 6. Motion explains change

- Motion should show where an object came from, what changed, or where to look next.
- Results may settle onto the map like medicine being placed on a shelf.
- Hover motion is subtle; reduced-motion users receive static compositions.

---

## 2. Visual language

### Color system

| Token | Suggested value | Use |
|---|---:|---|
| `lokta` / canvas | `#FBF9F5` | Warm paper background |
| `pine` / primary | `#175E4C` | Actions, verified states, active navigation |
| `himalayan-night` | `#0B100F` | Dark-mode canvas |
| `flag-blue` | `#003893` | Map geometry, links, informational accents |
| `crimson` | `#C8102E` | Urgent medicine/emergency states only |
| `saffron` | `#E09B28` | Attention, low-stock state, festival highlights |
| `gurans` | `#C0265A` | Rare cultural accent and special moments |
| `terracotta` | `#B4552D` | Warm surfaces and craft-derived details |

**Recommended hierarchy:** pine remains the product accent. Nepal blue, saffron, crimson, and gurans should occupy roughly 5–10% of a typical screen rather than compete as equal brand colors.

### Materials

- **Lokta paper:** warm, nearly-white background with a very faint fiber texture.
- **Pharmacy glass:** subtle transparency and blur only for the sticky navigation and map overlays.
- **Resin:** saturated accent surfaces such as the logo tile and active medicine marker.
- **Carved detail:** fine-line Newari window geometry can appear at low opacity in empty states or section dividers.

### Typography

- **Fraunces:** headlines and editorial moments; keep it warm rather than luxurious.
- **Public Sans:** interface and body copy.
- **Mukta / Noto Serif Devanagari:** Nepali display and UI copy.
- Use a slightly increased line height for Devanagari and avoid negative tracking.

### Shape and rhythm

- Medium radii (`10–16px`) feel approachable without becoming toy-like.
- Thin hairlines and woven micro-patterns can replace heavy borders.
- Small diagonal details may echo dhaka weaving, but should never make controls harder to hit.

---

## 3. 3D component concepts

### A. **Shelf Beacon** — hero centerpiece

A glossy medicine capsule standing upright like an item on a pharmacy shelf.

- The seam catches a warm highlight.
- A small quantity tag sits on the front surface.
- It rotates slowly at rest and responds to pointer movement with a maximum tilt of about 8 degrees.
- Behind it, a soft topographic shadow suggests a mountain without using a literal skyline.

**Purpose:** communicates medicine and pharmacy stock in one object.

**Implementation:** adapt the existing lazy `Hero3DScene`; use physical materials, one key light, one soft fill, and a lightweight contact shadow.

### B. **Himalayan Shelf** — search hero background

Three or four low, softly extruded terrain shelves behind the search card.

- Nearest layer is warm paper.
- Layers recede toward pine and Himalayan blue.
- Search results appear as small light objects settling onto the shelves.
- Reduced-motion and lite mode use a static SVG ridge.

**Purpose:** gives the page depth and a sense of place while keeping the search readable.

### C. **Pharmacy Stacks** — 3D result markers

Each verified pharmacy becomes a small architectural marker rather than a generic pin.

- Base width communicates distance from the user.
- Height communicates available quantity.
- A crisp roofline or medical cross identifies the pharmacy.
- The nearest in-stock result receives one warm highlight.
- Quantity remains written in text; 3D is only the quick visual comparison layer.

**Purpose:** lets users scan stock and proximity without opening every card.

**Implementation:** MapLibre custom marker layers or lightweight extruded geometry. Never render dozens of animated meshes—batch geometry and keep interaction on DOM markers where possible.

### D. **Route Ribbon** — navigation direction

The route to the selected pharmacy becomes a narrow ribbon that follows the terrain.

- Flag blue is the base route.
- Saffron marks the current segment.
- A small moving highlight indicates direction.
- Reduced-motion replaces movement with a static dashed route.

**Purpose:** makes the final approach to the pharmacy understandable, not merely decorative.

### E. **Availability Ripples** — live updates

A quiet topographic ring expands from a pharmacy when stock changes.

- One pulse for stock found.
- A muted saffron pulse for low stock.
- No red pulsing except in emergency mode.

**Purpose:** communicates freshness without adding a permanent notification badge.

### F. **Craft Weave Card** — supporting cards

Content cards use a faint woven corner detail and a shallow lift on hover.

- Weave is a CSS/SVG layer, not a texture-heavy image.
- The card lifts by 2–4px and its shadow deepens slightly.
- Touch devices receive no hover animation.

**Purpose:** brings a subtle dhaka-inspired rhythm into the interface without turning every component into a pattern.

---

## 4. Where 3D should and should not appear

### Good uses

1. Homepage hero / medicine search centerpiece.
2. The 3D pharmacy map, where height can encode stock.
3. Selected-pharmacy route and nearby location emphasis.
4. Small loading/empty-state objects.

### Avoid

1. Every card having a 3D tilt.
2. The navbar, forms, dashboards, and stock tables.
3. Full-screen WebGL backgrounds.
4. 3D elements that hide quantity, price, phone number, or verification status.
5. Constant ambient animation in dashboards used for long work sessions.

---

## 5. Interaction and motion principles

- **150–250ms:** hover, color, and small surface transitions.
- **300–500ms:** cards settling, markers arriving, menus opening.
- **Spring easing:** use sparingly for physical objects such as capsules or result markers.
- **Pointer tilt:** maximum 6–8 degrees; never rotate text containers.
- **Map arrival:** results drop in a short stagger, then become completely still.
- **Reduced motion:** preserve state changes with opacity and color only.
- **Lite mode:** replace WebGL with SVG silhouettes, CSS elevation, and static color cues.

---

## 6. Accessibility and resilience

- All 3D objects are decorative; the same information must exist in text.
- Maintain WCAG AA contrast for every text/background combination.
- Do not encode stock status by color alone—pair it with a label and icon.
- WebGL failure, slow hardware, data saver, and offline mode need designed fallbacks.
- Keep the primary patient flow fully usable without WebGL.
- Provide clear focus rings on all DOM controls; 3D hover states must never be the only way to discover an action.

---

## 7. Performance guardrails

- Lazy-load the Three.js scene only when it is near the viewport.
- Cap device pixel ratio at `1.5–1.75`.
- Pause the render loop when the scene is off-screen.
- Use simple geometry, low-poly mountains, and no HDR environment maps.
- Prefer CSS gradients and SVG for borders, route lines, and background terrain.
- Keep the WebGL scene under roughly `150 KB` compressed where possible.
- Reuse one canvas for the map scene rather than creating a renderer per marker.

---

## 8. Suggested component architecture

```text
components/
  nepal/
    ShelfBeacon.tsx          # lazy WebGL capsule
    ShelfBeaconFallback.tsx  # CSS/SVG still
    HimalayaShelf.tsx        # layered hero background
    PharmacyStack.tsx        # map marker geometry
    RouteRibbon.tsx          # selected route
    NepalPatterns.tsx        # weave, window, and terrain SVGs
```

Keep the scene components independent from product data. Pass semantic props such as `quantity`, `distance`, and `verified`; do not let the 3D layer fetch pharmacy data itself.

---

## 9. Recommended rollout

1. **First:** replace the generic capsule hero with **Shelf Beacon + static fallback**.
2. **Second:** introduce **Himalayan Shelf** as a low-contrast hero background.
3. **Third:** upgrade map markers to **Pharmacy Stacks**, keeping quantity text visible.
4. **Fourth:** add **Route Ribbon** and availability ripples.
5. **Finally:** add craft details to cards and empty states.

The result should feel unmistakably Nepali because of its **light, landscape, material, and spatial composition**—not because every surface is covered in national symbols.
