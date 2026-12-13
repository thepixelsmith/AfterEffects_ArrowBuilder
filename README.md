# Arrow Builder for After Effects

**Created** November 29, 2026  
**Last updated** December 13, 2026

Arrow Builder is a dockable ScriptUI panel that turns open Bézier paths into editable arrows. Each arrow gets its own shape layer, and its end head follows the shaft and turns along the path. An optional start symbol stays attached to the beginning of the path.

## Features

- Build editable arrows from selected paths or whole shape layers, with one numbered arrow layer per open path.
- Choose from 31 built-in styles across two three-column icon grids, or use an artwork layer in the current composition as a custom head.
- Attach custom heads at the artwork’s Anchor Point, size them relative to the shaft, and link their Fill to the shaft’s stroke color.
- Apply, replace, flip, or remove start and end artwork independently across multiple arrow layers.
- Use the **Build & Edit** tab for artwork and the **Animate** tab for animation presets.
- Animate the shaft and head together or independently across multiple arrows.
- Adjust size, opacity, offsets, and stroke cap and join in Effect Controls.

## Install

Download [Arrow Builder.jsx](Arrow%20Builder.jsx) and place it in your After Effects `Scripts/ScriptUI Panels` folder. Restart After Effects and choose **Window → Arrow Builder**. You can also open it as a floating panel through **File → Scripts → Run Script File**.

## Build and edit arrows

1. Select one or more shape layers, or explicitly select the Bézier paths you want.
2. In **Build & Edit**, choose **Start** or **End** under **Apply to**, select a style icon, and click **Build Arrow**. For each selected shape layer, Arrow Builder uses its explicitly selected paths when present. Otherwise, it builds an arrow for every open Bézier path in its Contents, including nested groups. Closed paths are skipped.
3. In **Effect Controls**, **Progress** appears first, followed by the **Shaft**, **Start Symbol**, and **End Symbol** controls. The size sliders default to 100% and scale relative to the shaft width.

Arrow Builder builds from the bottom of each source layer’s Contents upward. In a single-source build, the bottommost eligible path becomes the topmost new arrow layer with the suffix `_01`, followed by `_02`, `_03`, and so on.

Partial builds keep unconverted artwork visible. If After Effects cannot hide a converted source path individually, the panel reports that the original path remains visible. **Delete Last Build** is available on both tabs. It removes the latest batch and restores source visibility.

To change an existing arrow, select one or more Arrow Builder layers, choose which endpoint to edit and a style, then click **Build Arrow**. **End** is selected by default. The start symbol stays at the beginning of the shaft while the end head animates. Use **Start Symbol - Size** and **Start Symbol - Opacity** to adjust it independently. **Start Symbol - Offset** and **End Symbol - Offset** shift artwork along the local path direction. Positive values move forward and negative values move backward.

**Remove Start** and **Remove End** delete the artwork at the chosen endpoint, including its generated companion layer when using custom artwork. The shaft and animation controls remain available so you can add a new symbol later.

To flip artwork, select the arrow layers, choose **Start** or **End** under **Apply to**, then click one of the triangle icons beside the selector. The vertical divider indicates a horizontal flip, and the horizontal divider indicates a vertical flip. Click the same button again to reverse the flip.

### Symbol styles

**End Designs** on the left includes Asterisk, Bee, Capsule, Car, Circle, Curved Arrowhead, Dart, Diamond, End Bar, Harpoon, Hexagon, Pentagon, Pointing Hand, Rocket, Scissors, Spade, Square, Stealth, and Triangle.

**Start Designs** on the right includes Burst, Comb, Crown, Double Vane, Feather, Fletching, Hollow Circle, Lightning, Scallop, Split Tail, Stepped Tail, and Tapered Coil.

Each group is alphabetized, and Triangle is selected by default. **Apply to** lets you use any design at either endpoint. Hover over an icon to see its style name. The last icon in **End Designs** opens the **Custom Arrowhead…** option when you click **Build Arrow**.

## Use a custom arrowhead

1. Place the artwork in the same composition as the arrow. You can use a shape, text, footage, or precomp layer. For a directional design, point the artwork to the right and place its **Anchor Point** where it should meet the shaft.
2. Select the shaft paths or the Arrow Builder layers to update. Choose **Start** or **End**, select **Custom Arrowhead…**, click **Build Arrow**, and pick the artwork layer.
3. Arrow Builder duplicates the artwork for each arrow and turns off the original layer’s visibility. Adjust **End Symbol - Size** for the end or **Start Symbol - Size** for the start. Both default to 100%, and the companion layer’s **Fill** follows the shaft stroke color.

## Animate arrows

Open the **Animate** tab and select one or more unlocked Arrow Builder layers. Each preset runs for one second from each layer’s own In Point. Choosing another preset replaces the previous preset’s keyframes.

| Button | Behavior |
| --- | --- |
| **Animate Progress** | Keys Progress to draw the shaft and move the arrowhead together. |
| **Animate Shaft Only** | Keys Trim Paths End to draw the shaft while the head stays at the endpoint. |
| **Animate Arrowhead Only** | Uses two **End Symbol - Progress** keys to move and turn the head along the fully drawn shaft. |
| **Remove All Animation** | Clears keyframes on the selected arrow layers and restores each arrow to its fully drawn state. |

You can also keyframe **Progress** directly on a newly built arrow to draw the shaft and move the head together.

See [development history](dev_history.md) for major revisions.
