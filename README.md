# Arrow Builder for After Effects

**Created** November 29, 2026  
**Last updated** December 4, 2026

Arrow Builder is a dockable ScriptUI panel that turns open Bézier paths into editable arrows. Each arrow gets its own shape layer, and its head follows the shaft and turns along the path.

## Install

Download [Arrow Builder.jsx](Arrow%20Builder.jsx) and place it in your After Effects `Scripts/ScriptUI Panels` folder. Restart After Effects and choose **Window → Arrow Builder**. You can also open it as a floating panel through **File → Scripts → Run Script File**.

## Build and edit arrows

1. Select one or more shape layers, or explicitly select the Bézier paths you want.
2. Choose a head style and click **Build Arrow**. For each selected shape layer, Arrow Builder uses its explicitly selected paths when present. Otherwise, it builds an arrow for every open Bézier path in its Contents, including nested groups. Closed paths are skipped.
3. Adjust **Arrowhead Size**, **Progress**, shaft and head opacity, and stroke cap and join in **Effect Controls**. Arrowhead Size defaults to 100% and scales relative to the shaft width.

Arrow Builder builds from the bottom of each source layer’s Contents upward. In a single-source build, the bottommost eligible path becomes the topmost new arrow layer with the suffix `_01`, followed by `_02`, `_03`, and so on.

Partial builds keep unconverted artwork visible. If After Effects cannot hide a converted source path individually, the panel reports that the original path remains visible. **Delete Last Build** removes the latest batch and restores source visibility.

To change the head style on existing arrows, select one or more Arrow Builder layers, choose a style, and click **Build Arrow**. Their existing animation is preserved.

### Arrowhead styles

Triangle, Circle, Chevron, Open Triangle, Dart, Diamond, End Bar, Double Chevron, Square, Open Diamond, Stealth, Curved Arrowhead, Harpoon, Crosshair, and Asterisk.

## Animate arrows

Select one or more unlocked Arrow Builder layers. Each preset runs for one second from each layer’s own In Point. Choosing another preset replaces the previous preset’s keyframes.

| Button | Behavior |
| --- | --- |
| **Animate Progress** | Keys Progress to draw the shaft and move the arrowhead together. |
| **Animate Shaft Only** | Keys Trim Paths End to draw the shaft while the head stays at the endpoint. |
| **Animate Arrowhead Only** | Uses two Arrowhead Progress keys to move and turn the head along the fully drawn shaft. |
| **Remove All Animation** | Clears keyframes on the selected arrow layers and restores each arrow to its fully drawn state. |

You can also keyframe **Progress** directly on a newly built arrow to draw the shaft and move the head together.
