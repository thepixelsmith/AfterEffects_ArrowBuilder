# Arrow Builder for After Effects

Arrow Builder is a dockable ScriptUI panel for creating and animating arrows from open Bézier paths.

## Install and build

1. Copy [Arrow Builder.jsx](Arrow%20Builder.jsx) into the After Effects `Scripts/ScriptUI Panels` folder, restart After Effects, and choose **Window → Arrow Builder**. You can also open it as a floating panel through **File → Scripts → Run Script File**.
2. Select an open Bézier Path property on a shape layer, choose a head style, and click **Build Arrow**.
3. Adjust **Arrowhead Size** and **Progress** in Effect Controls. Keyframe Progress from 0 to 100 to draw the shaft and move the head together on a freshly built arrow.

To swap styles, select the generated arrow layer, choose a new style, and click **Build Arrow**. **Delete Last Arrow** removes the most recently built arrow and restores the source layer’s previous visibility.

## Published script

The linked JSX on GitHub is modification 21. It includes Triangle, Circle, Chevron, Open Triangle, Dart, Diamond, End Bar, and Double Chevron. **Arrowhead Size** defaults to 157.3, and the independent presets are labeled **Animate Shaft** and **Animate Arrowhead**.

## Newer workspace version

Modification 26 adds Square, Open Diamond, Stealth, Curved Arrowhead, Harpoon, Crosshair, and Asterisk, for 15 styles total. **Arrowhead Size** defaults to 100% with the same starting appearance. Wave and Dashes controls have been removed from the script’s Effect Controls.

| Button | Behavior |
| --- | --- |
| **Animate Progress** | Draws the shaft and moves the arrowhead together. |
| **Animate Shaft Only** | Draws the shaft while the arrowhead stays at the endpoint. |
| **Animate Arrowhead Only** | Moves and turns the arrowhead along the fully drawn shaft using two **Arrowhead Progress** keyframes. |
| **Remove All Animation** | Clears the selected arrow layer’s keyframes and restores the fully drawn arrow. |

Each animation preset runs for one second from the layer’s In Point. Choosing a different preset replaces the previous preset’s keyframes. The newer workspace JSX is pending publication to this repository.
