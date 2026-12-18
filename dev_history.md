# Arrow Builder development history

Arrow Builder was created on November 29, 2026. This history follows the `Modification number` in `Arrow Builder.jsx` within version 1.0. Entries group related revisions and record user-visible features, workflow changes, and interface updates.

## December 17, 2026 · Modification 66 · Animation duration and direction

- Added **Duration (seconds)** to the **Animate** tab. Each preset uses the entered duration, and **Animate Both** applies it separately to the head and tail while retaining the frame delay.
- Added a **Forward / Reverse** direction selector. Reverse starts motion at the opposite end of the shaft while keeping the head and tail oriented along the path.

## December 16, 2026 · Modifications 63–65 · Live arrow editing

- Renamed **Build & Edit** to **Build** and added an **Edit** tab between **Build** and **Animate**.
- Added live edits for shaft, taper, head, and tail properties on selected arrows. Added **Read Selection** to load the first selected arrow’s values and duplicated flip and **Apply Length** controls on **Edit**.
- Arranged percentage taper controls with Start on the left and End on the right. Head and tail scale with their respective tapered shaft widths.
- Added triangle step buttons to numeric fields. A click steps by one unit, and Shift-click steps by ten.

## December 15, 2026 · Modification 62 · Fixed-length arrow travel

- Added **Length (%)** to **Build & Edit** for new arrows and **Apply Length** for existing arrows.
- Added **Animate Travel** to move the head, shaft, and tail together along the path over one second from the layer’s In Point. The visible segment retains its length throughout the move.
- Added **Shaft - Length** in Effect Controls and made **Remove All Animation** return travel segments to the beginning of the path.

## December 15, 2026 · Modifications 58–61 · Head and tail animation and new designs

- Renamed **Animate Progress** to **Animate Head**. Added **Animate Tail** to wipe the shaft away and **Animate Both** to combine draw-on and wipe with a frame delay measured from the start of the head animation.
- Added **Shaft remaining (%)** for tail wipes. Positive values retain the final portion of the shaft with both symbols attached. Zero wipes the arrow away completely.
- Renamed the endpoint selector, design groups, removal buttons, and Effect Controls to use **Head** and **Tail**.
- Moved Circle, Diamond, End Bar, Hexagon, and Square to **Tail Designs**.
- Added Chisel, Classic, Concorde, Leaf, Petal, and Spaceship to **Head Designs**, and Cascade and Stagger to **Tail Designs**. The script now has 39 built-in styles.

## December 13, 2026 · Modifications 51–57 · Symbol groups and endpoint controls

- Split the artwork picker into side-by-side **End Designs** and **Start Designs** grids with three columns each. **Apply to** still determines the endpoint.
- Added Burst, Double Vane, Feather, Split Tail, and Stepped Tail alongside Fletching. Refined their shaft joins and incorporated edited SVG artwork into five of these presets.
- Added Scallop, Lightning, Tapered Coil, Crown, Hollow Circle, and Comb from SVG artwork, bringing the total to 31 built-in styles.
- Added separate start and end offsets along the local path direction. Put **Progress** first in Effect Controls and grouped the remaining controls by shaft, start symbol, and end symbol.
- Renamed the **Animation** tab to **Animate** and added **Delete Last Build** to both tabs.
- Added horizontal and vertical flip buttons beside **Apply to** for start and end artwork.

## December 13, 2026 · Modifications 48–50 · Start symbols and panel tabs

- Added the **Start / End** selector and the **Fletching** style. A start symbol stays at the beginning of the path while the existing presets animate the shaft or end head.
- Added independent **Start Symbol Size** and **Opacity - Start Symbol** controls. Built-in styles and custom artwork are available at either endpoint.
- Split the panel into **Build & Edit** and **Animation** tabs. Added side-by-side **Remove Start** and **Remove End** buttons.
- Updated end removal to delete the artwork while keeping the shaft and its animation rig available for reuse.

## December 7, 2026 · Modifications 44–47 · Illustrated arrowheads

- Added Pointing Hand, Rocket, Scissors, Bee, and Car as native shape paths with matching icons. The grid now has 19 built-in styles, with Custom Arrowhead in the last slot.
- Moved the Pointing Hand and Scissors attachment points just behind the artwork so the shaft clears the head with the default butt cap.
- Corrected the Hexagon geometry to use six equal sides.

## December 6, 2026 · Modifications 40–43 · Styles and icon grid

- Removed Chevron, Open Triangle, Double Chevron, Open Diamond, and Crosshair. Set Triangle as the default style.
- Added four filled styles: Capsule, Hexagon, Pentagon, and Spade.
- Replaced the style dropdown with a five-column, three-row grid of icon-only buttons. The 14 built-in styles appear alphabetically with hover labels and a visible selection highlight.
- Placed **Custom Arrowhead…** in the bottom-right corner with a plus-in-a-frame icon.

## Modifications 34–39 · Custom arrowheads

- Added **Custom Arrowhead…**, initially with a Project-panel picker for imported SVG footage and compositions.
- Switched the picker to artwork layers in the active composition, including shape, text, footage, and precomp layers. Arrow Builder duplicates the artwork, attaches it at its Anchor Point, and hides the original layer.
- Added a Fill effect that follows the shaft’s stroke color.
- Refined custom-head sizing while keeping **Arrowhead Size** at a visible default of 100%. Modification 39 increases the custom head’s default size by 25% over modification 38.

## Modifications 27–33 · Batch building and editing

- Added builds from selected open paths or whole shape layers across one or more layers. Each path gets its own arrow layer. Partial builds preserve unconverted artwork.
- Replaced **Delete Last Arrow** with **Delete Last Build** to remove the latest batch and restore its source-path visibility.
- Enabled all animation presets and animation reset across multiple selected arrow layers. Each preset starts at its layer’s In Point.
- Added numbered layer names. For one source layer, the bottommost eligible path in **Contents** becomes the topmost generated arrow and receives the suffix `_01`.
- Enabled **Build Arrow** to replace head styles on multiple selected arrow layers while preserving their animation.

## Modifications 22–26 · Size, animation, and built-in styles

- Normalized the default **Arrowhead Size** display from 157.3% to 100% while preserving the starting size. Removed the Wave and Dashes controls.
- Added **Animate Progress** and **Remove All Animation**. Renamed the independent presets **Animate Shaft Only** and **Animate Arrowhead Only** and made the three animation presets replace one another’s keys.
- Replaced sampled arrowhead Position and Rotation keys with two **Arrowhead Progress** keyframes. The head follows the path while the shaft stays fully drawn.
- Expanded to 15 built-in styles with Square, Open Diamond, Stealth, Curved Arrowhead, Harpoon, Crosshair, and Asterisk.

## November 29, 2026 · Creation and initial build

- Created a dockable After Effects ScriptUI panel that turns an open Bézier path on a shape layer into an editable arrow.
- Added eight built-in arrowhead styles, path-following position and rotation, and the ability to swap the head on an existing arrow.
- Added Effect Controls for size, progress, and stroke styling. Progress drives the shaft draw-on and the head’s movement together.
- Added independent shaft and arrowhead animation buttons and a **Delete Last Arrow** button.

## Updating this history

Update this file in the same commit as every newly published script version or modification. Add the newest entry at the top with the publication date and modification number, then summarize feature additions, behavior changes, and UI changes. For a maintenance-only release, record the version and that it contains no user-facing changes. Keep troubleshooting notes out of this history.
