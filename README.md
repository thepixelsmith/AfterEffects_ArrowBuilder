# Arrow Builder for After Effects

**Created** November 29, 2026  
**Last updated** December 17, 2026

Arrow Builder is a dockable ScriptUI panel that turns open Bézier paths into editable arrows. Each arrow gets its own shape layer, and its head and tail can follow the path as the shaft draws on or wipes away.

## Features

- Build editable arrows from selected paths or whole shape layers, with one numbered arrow layer per open path.
- Choose from 39 built-in styles across two three-column icon grids, or use an artwork layer in the current composition as a custom head.
- Attach custom heads at the artwork’s Anchor Point, size them relative to the shaft, and link their Fill to the shaft’s stroke color.
- Apply, replace, flip, or remove head and tail artwork independently across multiple arrow layers.
- Use **Build** for artwork, **Edit** for live adjustments, and **Animate** for animation presets.
- Draw on the shaft with the head, wipe it away with the tail, or combine both with a frame delay and an adjustable shaft remainder.
- Move a fixed-length arrow segment along the full path with its head and tail attached.
- Set animation duration and choose forward or reverse motion before applying a preset.
- Adjust size, opacity, offsets, and stroke cap and join in Effect Controls.

## Install

Download [Arrow Builder.jsx](Arrow%20Builder.jsx) and place it in your After Effects `Scripts/ScriptUI Panels` folder. Restart After Effects and choose **Window → Arrow Builder**. You can also open it as a floating panel through **File → Scripts → Run Script File**.

## Build and edit arrows

1. Select one or more shape layers, or explicitly select the Bézier paths you want.
2. In **Build**, choose **Tail** or **Head** under **Apply to**, select a style icon, and click **Build Arrow**. For each selected shape layer, Arrow Builder uses its explicitly selected paths when present. Otherwise, it builds an arrow for every open Bézier path in its Contents, including nested groups. Closed paths are skipped.
3. In **Effect Controls**, **Progress** appears first, followed by the **Shaft**, **Tail**, and **Head** controls. The size sliders default to 100% and scale relative to the shaft width.

Arrow Builder builds from the bottom of each source layer’s Contents upward. In a single-source build, the bottommost eligible path becomes the topmost new arrow layer with the suffix `_01`, followed by `_02`, `_03`, and so on.

Partial builds keep unconverted artwork visible. If After Effects cannot hide a converted source path individually, the panel reports that the original path remains visible. **Delete Last Build** is available on **Build** and **Animate**. It removes the latest batch and restores source visibility.

To change an existing arrow, select one or more Arrow Builder layers, choose which endpoint to edit and a style, then click **Build Arrow**. **Head** is selected by default. The tail stays at the beginning of the path until a tail wipe animates it. Use **Tail - Size** and **Tail - Opacity** to adjust it independently. **Tail - Offset** and **Head - Offset** shift artwork along the local path direction. Positive values move forward and negative values move backward.

**Remove Tail** and **Remove Head** delete the artwork at the chosen endpoint, including its generated companion layer when using custom artwork. The shaft and animation controls remain available so you can add a new symbol later.

To flip artwork, select the arrow layers, choose **Tail** or **Head** under **Apply to**, then click one of the triangle icons beside the selector. The vertical divider indicates a horizontal flip, and the horizontal divider indicates a vertical flip. Click the same button again to reverse the flip.

### Symbol styles

**Head Designs** on the left includes Asterisk, Bee, Capsule, Car, Chisel, Classic, Concorde, Curved Arrowhead, Dart, Harpoon, Leaf, Pentagon, Petal, Pointing Hand, Rocket, Scissors, Spaceship, Spade, Stealth, Triangle.

**Tail Designs** on the right includes Burst, Cascade, Circle, Comb, Crown, Diamond, Double Vane, End Bar, Feather, Fletching, Hexagon, Hollow Circle, Lightning, Scallop, Split Tail, Square, Stagger, Stepped Tail, Tapered Coil.

Each group is alphabetized, and Triangle is selected by default. **Apply to** lets you use any design at either endpoint. Hover over an icon to see its style name. The last icon in **Head Designs** opens the **Custom Arrowhead…** option when you click **Build Arrow**.

## Use a custom arrowhead

1. Place the artwork in the same composition as the arrow. You can use a shape, text, footage, or precomp layer. For a directional design, point the artwork to the right and place its **Anchor Point** where it should meet the shaft.
2. Select the shaft paths or the Arrow Builder layers to update. Choose **Tail** or **Head**, select **Custom Arrowhead…**, click **Build Arrow**, and pick the artwork layer.
3. Arrow Builder duplicates the artwork for each arrow and turns off the original layer’s visibility. Adjust **Head - Size** for the head or **Tail - Size** for the tail. Both default to 100%, and the companion layer’s **Fill** follows the shaft stroke color.

## Edit selected arrows

Open **Edit** and select one or more unlocked Arrow Builder layers. **Read Selection** refreshes the fields from the first selected arrow. Changes to the styling fields apply to all selected, unlocked arrows as you enter them.

- **Shaft** includes width, opacity, color as a six-digit hex value, cap, and join.
- **Taper (%)** shows Start on the left and End on the right. Each side has Length and Width controls. When taper length is above zero, the tail or head scales in proportion to the shaft width at that endpoint. Existing arrows get this scale link when you edit their taper in the panel.
- **Head** and **Tail** each have size, opacity, offset, and horizontal and vertical flip buttons. Flip and **Apply Length** are also available on **Build**.

Click a numeric field’s up or down triangle to adjust by one unit. Shift-click to adjust by ten. You can also type values directly.

## Move a fixed-length arrow along a path

1. In **Build**, set **Length (%)** before building a new arrow. To resize existing arrows, select their Arrow Builder layers and click **Apply Length**. The field defaults to 100%.
2. Choose artwork for each endpoint with **Apply to → Head / Tail**.
3. In **Animate**, click **Animate Travel**. This creates editable **Progress** keyframes at the chosen duration, starting at each layer’s In Point.

A 25% arrow starts across 0–25% of the path and ends across 75–100%. The shaft stays the same length while both symbols follow the path. Adjust **Shaft - Length** in Effect Controls to resize a travel segment.

## Animate arrows

Open **Animate** and select one or more unlocked Arrow Builder layers. Set **Duration (seconds)** and **Direction**, then click a preset. Duration defaults to one second. **Forward** follows the shaft’s original direction. **Reverse** starts from the opposite end and reorients the symbols along the path. Reverse requires a shaft path that Arrow Builder can link with its direction expression.

Motion starts at each layer’s In Point. In **Animate Both**, the head and tail each use the specified duration, and the tail starts after the separate frame delay. Choosing another preset replaces the previous preset’s keyframes.

| Button | Behavior |
| --- | --- |
| **Animate Head** | Keys Progress to draw the shaft and move the head together. |
| **Animate Tail** | Starts with a fully drawn shaft and wipes it away behind the moving tail. |
| **Animate Both** | Draws on with the head and starts the tail wipe after the frame delay. |
| **Animate Travel** | Moves the shaft, head, and tail together at a fixed length. |
| **Animate Shaft Only** | Keys Trim Paths End to draw the shaft while the head stays at the endpoint. |
| **Animate Arrowhead Only** | Uses two **Head - Progress** keys to move and turn the head along the fully drawn shaft. |
| **Remove All Animation** | Clears keyframes on the selected arrow layers and restores each arrow to its resting state. A travel segment returns to the beginning of the path. |

Set **Both delay (frames)** to delay the tail from the start of the head animation. The default is 15 frames. **Shaft remaining (%)** applies to **Animate Tail** and **Animate Both** and can also be adjusted afterward as **Shaft - Remaining** in Effect Controls. At 25%, the tail stops at 75% and leaves the last quarter of the shaft with both symbols attached. At the default 0%, the shaft and both symbols disappear when the wipe finishes.

You can also keyframe **Progress** directly on a newly built arrow to draw the shaft and move the head together.

See [development history](dev_history.md) for major revisions.
