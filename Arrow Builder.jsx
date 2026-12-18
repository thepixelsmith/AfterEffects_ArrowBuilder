// Arrow Builder.jsx
// Creation date: 2026-11-29
// Version: 1.0
// Modification number: 66
//
// Features
// - Dockable After Effects ScriptUI panel with a floating palette fallback.
// - Editable shaft, 39 built-in arrowhead styles, and custom artwork from layers in the active composition.
// - Replaces the head artwork in a selected Arrow Builder layer.
// - Matches the source path's solid stroke color when available.
// - Keyframeable Head - Size slider relative to shaft stroke width, defaulting to 100%.
// - Keyframeable Progress slider that drives Trim Paths End.
// - Arrowhead follows the visible stroke endpoint and rotates along its tangent.
// - Builds in the direction set by the source path's Reverse Path Direction switch.
// - Exposes shaft and head opacity, caps, and joins in Effect Controls.
// - Each build uses one undo step.
// - Builds separate arrows for selected paths or every open Bézier path on selected layers.
// - Preserves unconverted artwork and restores source visibility when deleting the last build.
// - Keys one-second combined or independent animations from the arrow layer's In Point.
// - Removes layer keyframes and restores the Progress-driven rig.

#target aftereffects

(function (host) {
    var PATH_GROUP = "ADBE Vector Shape - Group";
    var PATH = "ADBE Vector Shape";
    var PATH_DIRECTION = "ADBE Vector Shape Direction";
    var CONTENTS = "ADBE Vectors Group";
    var GROUP = "ADBE Vector Group";
    var GROUP_TRANSFORM = "ADBE Vector Transform Group";
    var STROKE = "ADBE Vector Graphic - Stroke";
    var GRADIENT_STROKE = "ADBE Vector Graphic - G-Stroke";
    var STROKE_COLOR = "ADBE Vector Stroke Color";
    var STROKE_WIDTH = "ADBE Vector Stroke Width";
    var DEFAULT_STROKE_WIDTH = 4;
    var BASE_HEAD_SCALE = 157.3;
    var SHAFT_HALF_WIDTH = 50 / BASE_HEAD_SCALE;
    var START_OFFSET = "Tail - Offset";
    var END_OFFSET = "Head - Offset";
    var CUSTOM_HEAD_SCALE_MULTIPLIER = 2.10;
    var CUSTOM_HEAD_TAG = "Arrow Builder: Custom Arrowhead";
    var CUSTOM_START_TAG = "Arrow Builder: Custom Start Symbol";
    var START_SYMBOL = "Start Symbol";
    var HEAD_ARTWORK = "Arrowhead Artwork";
    var FILL = "ADBE Vector Graphic - Fill";
    var FILL_COLOR = "ADBE Vector Fill Color";
    var DEFAULT_HEAD_STYLE = "Triangle";
    var CUSTOM_HEAD_STYLE = "Custom Arrowhead…";
    var HEAD_STYLES = [
        "Asterisk", "Bee", "Capsule", "Car", "Chisel", "Classic", "Concorde",
        "Curved Arrowhead", "Dart", "Harpoon", "Leaf", "Pentagon", "Petal", "Pointing Hand",
        "Rocket", "Scissors", "Spaceship", "Spade", "Stealth", DEFAULT_HEAD_STYLE
    ];
    var START_STYLES = [
        "Burst", "Cascade", "Circle", "Comb", "Crown", "Diamond", "Double Vane",
        "End Bar", "Feather", "Fletching", "Hexagon", "Hollow Circle", "Lightning", "Scallop",
        "Split Tail", "Square", "Stagger", "Stepped Tail", "Tapered Coil"
    ];
    var TRIM = "ADBE Vector Filter - Trim";
    var TRIM_START = "ADBE Vector Trim Start";
    var TRIM_END = "ADBE Vector Trim End";
    var HEAD_POSITION = "ADBE Vector Position";
    var HEAD_ROTATION = "ADBE Vector Rotation";
    var HEAD_OPACITY = "ADBE Vector Group Opacity";
    var REVERSE_PATH_EXPRESSION = [
        "// Arrow Builder: Reverse direction",
        "thisProperty.createPath(thisProperty.points().reverse(),",
        "    thisProperty.outTangents().reverse(), thisProperty.inTangents().reverse(),",
        "    thisProperty.isClosed());"
    ].join("\n");
    var PROGRESS = 'clamp(effect("Progress")(1), 0, 100)';
    var HEAD_PROGRESS_CONTROL = "Head - Progress";
    var TAIL_PROGRESS_CONTROL = "Tail - Progress";
    var SHAFT_REMAINING_CONTROL = "Shaft - Remaining";
    var TAIL_PROGRESS = 'clamp(effect("' + TAIL_PROGRESS_CONTROL + '")(1), 0, 100)';
    var SHAFT_REMAINING = 'clamp(effect("' + SHAFT_REMAINING_CONTROL + '")(1), 0, 100)';
    var WIPE_START = 'Math.min(' + PROGRESS + ', ' + TAIL_PROGRESS + ' * (1 - ' + SHAFT_REMAINING + ' / 100))';
    var WIPE_COMPLETE = '(' + TAIL_PROGRESS + ' >= 100 && ' + SHAFT_REMAINING + ' === 0)';
    var SHAFT_LENGTH_CONTROL = "Shaft - Length";
    var SHAFT_LENGTH = 'clamp(effect("' + SHAFT_LENGTH_CONTROL + '")(1), 0.01, 100)';
    var TRAVEL_START = '(' + PROGRESS + ' * (100 - ' + SHAFT_LENGTH + ') / 100)';
    var TRAVEL_END = '(' + TRAVEL_START + ' + ' + SHAFT_LENGTH + ')';
    var CONTROL_NAMES = [
        ["Opacity - Shaft", "Shaft - Opacity"],
        ["Stroke - Cap", "Shaft - Cap"],
        ["Stroke - Join", "Shaft - Join"],
        [null, SHAFT_LENGTH_CONTROL],
        [null, SHAFT_REMAINING_CONTROL],
        ["Start Symbol Size", "Tail - Size", "Start Symbol - Size"],
        ["Opacity - Start Symbol", "Tail - Opacity", "Start Symbol - Opacity"],
        ["Start Symbol Offset", "Tail - Offset", "Start Symbol - Offset"],
        [null, TAIL_PROGRESS_CONTROL, "Start Symbol - Progress"],
        ["Arrowhead Size", "Head - Size", "End Symbol - Size"],
        ["Opacity - Arrowhead", "Head - Opacity", "End Symbol - Opacity"],
        ["End Symbol Offset", "Head - Offset", "End Symbol - Offset"],
        ["Arrowhead Progress", HEAD_PROGRESS_CONTROL, "End Symbol - Progress"]
    ];
    var LEGACY_HEAD_OPACITY = 'effect("Progress")(1) > 0 ? value : 0;';
    var HEAD_OPACITY_CONTROL = 'clamp(effect("Head - Opacity")(1), 0, 100);';
    var HEAD_OPACITY_EXPRESSION = 'effect("Progress")(1) > 0 ? ' + HEAD_OPACITY_CONTROL.slice(0, -1) + ' : 0;';
    var lastBuild = null;
    var GROUP_TRANSFORM_PROPERTIES = [
        "ADBE Vector Anchor", "ADBE Vector Position", "ADBE Vector Scale",
        "ADBE Vector Skew", "ADBE Vector Skew Axis", "ADBE Vector Rotation"
    ];

    function selectedPaths(layer) {
        var properties = layer.selectedProperties;
        var paths = [];
        for (var i = 0; i < properties.length; i++) {
            var candidate = properties[i];
            if (candidate.matchName === PATH_GROUP) {
                candidate = candidate.property(PATH);
            }
            if (candidate.matchName === PATH && candidate.parentProperty.matchName === PATH_GROUP &&
                !containsPath(paths, candidate)) {
                paths.push(candidate);
            }
        }
        return paths;
    }

    function containsPath(paths, path) {
        for (var i = 0; i < paths.length; i++) {
            if (sameGroup(paths[i], path)) {
                return true;
            }
        }
        return false;
    }

    function collectPaths(contents, paths) {
        for (var i = 1; i <= contents.numProperties; i++) {
            var item = contents.property(i);
            if (item.matchName === GROUP) {
                collectPaths(item.property(CONTENTS), paths);
            } else if (item.matchName.indexOf("ADBE Vector Shape - ") === 0) {
                // Keep parametric shapes in the inventory when deciding whether to hide the layer.
                paths.push(item.matchName === PATH_GROUP ? item.property(PATH) : null);
            }
        }
    }

    // Host objects can be returned through different wrappers for the same property.
    function sameGroup(first, second) {
        while (first.propertyDepth > 0 && second.propertyDepth > 0) {
            if (first.propertyIndex !== second.propertyIndex) {
                return false;
            }
            first = first.parentProperty;
            second = second.parentProperty;
        }
        return first.propertyDepth === second.propertyDepth;
    }

    function addPath(contents, name, shape) {
        var group = contents.addProperty(PATH_GROUP);
        group.name = name;
        group.property(PATH).setValue(shape);
        return group;
    }

    function reverseOpenShape(shape) {
        var reversed = new Shape();
        reversed.vertices = shape.vertices.slice().reverse();
        reversed.inTangents = shape.outTangents.slice().reverse();
        reversed.outTangents = shape.inTangents.slice().reverse();
        reversed.closed = false;
        return reversed;
    }

    function sourceStroke(path, time) {
        var gradientWidth = null;
        // A paint operator applies to eligible contents above it in its group.
        for (var item = path.parentProperty; item && item.propertyDepth > 0; item = item.parentProperty) {
            if (item.matchName !== PATH_GROUP && item.matchName !== GROUP) {
                continue;
            }
            var contents = item.parentProperty;
            for (var i = item.propertyIndex + 1; i <= contents.numProperties; i++) {
                var stroke = contents.property(i);
                if (stroke.matchName === STROKE && stroke.enabled) {
                    return {
                        color: stroke.property(STROKE_COLOR).valueAtTime(time, false),
                        width: stroke.property(STROKE_WIDTH).valueAtTime(time, false)
                    };
                }
                if (gradientWidth === null && stroke.matchName === GRADIENT_STROKE && stroke.enabled) {
                    gradientWidth = stroke.property(STROKE_WIDTH).valueAtTime(time, false);
                }
            }
        }
        return {color: [1, 1, 1], width: gradientWidth === null ? DEFAULT_STROKE_WIDTH : gradientWidth};
    }

    function addStroke(contents, color, width) {
        var stroke = contents.addProperty(STROKE);
        stroke.property(STROKE_COLOR).setValue(color);
        stroke.property(STROKE_WIDTH).setValue(width);
        stroke.property("ADBE Vector Stroke Line Cap").setValue(1);
        stroke.property("ADBE Vector Stroke Line Join").setValue(2);
        return stroke;
    }

    function linkStyleControl(effects, property, name, options) {
        if (!property || !property.canSetExpression) {
            return;
        }

        if (!effects.property(name)) {
            var defaultValue = property.value;
            var effect = effects.addProperty(options ? "ADBE Dropdown Control" : "ADBE Slider Control");
            var index = effect.propertyIndex;
            if (options) {
                effect.property(1).setPropertyParameters(options);
                effect = effects.property(index);
            }
            effect.name = name;
            effect.property(1).setValue(defaultValue);
        }
        property.expression = 'effect("' + name + '")(1);';
    }

    function updateControlReferences(group, names) {
        for (var i = 1; i <= group.numProperties; i++) {
            var property = group.property(i);
            if (property.propertyType !== PropertyType.PROPERTY) {
                updateControlReferences(property, names);
            } else if (property.canSetExpression && property.expression) {
                var expression = property.expression.replace(/effect\("([^"]+)"\)/g, function (match, name) {
                    return names.hasOwnProperty(name) ? 'effect("' + names[name] + '")' : match;
                });
                if (expression !== property.expression) {
                    var enabled = property.expressionEnabled;
                    property.expression = expression;
                    property.expressionEnabled = enabled;
                }
            }
        }
    }

    function migrateControls(layer) {
        var effects = layer.property("ADBE Effect Parade");
        var renamed = {};
        var changed = false;
        for (var i = 0; i < CONTROL_NAMES.length; i++) {
            var names = CONTROL_NAMES[i];
            var newName = names[1];
            var oldName = names[2];
            var control = oldName && effects.property(oldName);
            if (!control) {
                oldName = names[0];
                control = oldName && effects.property(oldName);
            }
            if (control && !effects.property(newName)) {
                control.name = newName;
                renamed[oldName] = newName;
                changed = true;
            }
        }
        if (changed) {
            updateControlReferences(layer.property("ADBE Root Vectors Group"), renamed);
        }
    }

    function orderControls(layer) {
        var effects = layer.property("ADBE Effect Parade");
        var position = 1;
        for (var i = -1; i < CONTROL_NAMES.length; i++) {
            var name = i < 0 ? "Progress" : CONTROL_NAMES[i][1];
            var control = effects.property(name);
            if (control) {
                if (control.propertyIndex !== position) {
                    control.moveTo(position);
                }
                position++;
            }
        }
    }

    function addStrokeControls(effects, stroke) {
        linkStyleControl(effects, stroke.property("ADBE Vector Stroke Line Cap"), "Shaft - Cap", ["Butt", "Round", "Projecting"]);
        linkStyleControl(effects, stroke.property("ADBE Vector Stroke Line Join"), "Shaft - Join", ["Miter", "Round", "Bevel"]);
    }

    // Artwork faces +X and has a painted span of one unit across the shaft.
    // Each definition specifies where the shaft endpoint sits in artwork coordinates.
    function headArtwork(style) {
        var triangleHeight = Math.sqrt(3) / 2;
        switch (style) {
        case "Circle":
            return {ellipse: true, anchor: [0, 0]};
        case "Triangle":
            return {paths: [[[-triangleHeight, -0.5], [0, 0], [-triangleHeight, 0.5]]],
                closed: true, anchor: [-90 / BASE_HEAD_SCALE, 0]};
        case "Dart":
            return {paths: [[[0, 0], [-0.73, 0.5], [-0.56, 0], [-0.73, -0.5]]],
                closed: true, anchor: [-0.52, 0]};
        case "Diamond":
            return {paths: [[[0, 0], [-0.55, 0.5], [-1.1, 0], [-0.55, -0.5]]],
                closed: true, anchor: [-0.55, 0]};
        case "Square":
            return {paths: [[[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]],
                closed: true, anchor: [-0.5, 0]};
        case "Stealth":
            return {paths: [[[0, 0], [-1.28, 0.5], [-0.88, 0], [-1.28, -0.5]]],
                closed: true, anchor: [-0.84, 0]};
        case "Curved Arrowhead":
            return {paths: [[[0, 0], [-0.96, 0.5], [-0.96, -0.5]]], closed: true,
                inTangents: [[-0.34, -0.13], [0.3, -0.21], [0.24, 0.29]],
                outTangents: [[-0.34, 0.13], [0.24, -0.29], [0.3, 0.21]],
                anchor: [-0.76, 0]};
        case "Harpoon":
            return {paths: [[[0, 0], [-1.16, 0.5], [-0.73, 0], [-1.16, -0.5]]], closed: true,
                inTangents: [[-0.51, -0.28], [0.38, 0], [0, 0.18], [0.34, 0.17]],
                outTangents: [[-0.51, 0.28], [0.34, -0.17], [0, -0.18], [0.38, 0]],
                anchor: [-0.70, 0]};
        case "Pentagon":
            return {paths: [[[0, -0.5], [0.66, -0.5], [1.28, 0], [0.66, 0.5], [0, 0.5]]],
                closed: true, anchor: [0, 0]};
        case "Feather":
            return {closed: true, anchor: [-0.02, 0],
                paths: [[[0.0, -0.317864], [-0.55, -0.39], [-0.49, -0.2], [-1.12, -0.48],
                    [-1.01, -0.28], [-1.65, -0.5], [-1.03, 0.2], [-1.27, 0.24],
                    [-0.68, 0.28], [-0.87, 0.42], [0.0, 0.317864]]],
                inTangents: [[0.0, 0.0], [0.26, 0.08], [0.0, 0.0], [0.28, -0.03],
                    [0.0, 0.0], [0.28, 0.19], [-0.29, 0.07], [0.0, 0.0],
                    [-0.23, 0.12], [0.0, 0.0], [-0.16, 0.0]],
                outTangents: [[-0.17, 0.0], [0.0, 0.0], [-0.12, -0.23], [0.0, 0.0],
                    [-0.17, -0.17], [0.09, 0.33], [0.0, 0.0], [0.25, 0.2],
                    [0.0, 0.0], [0.39, 0.1], [0.0, 0.0]]};
        case "Double Vane":
            return {closed: true, anchor: [-0.02, 0],
                paths: [[[-0.530001, 0.0], [-1.270001, 0.5], [0.0, 0.317864], [0.0, -0.317864],
                    [-1.270001, -0.5]]],
                inTangents: [[-0.26, -0.02], [0.24, -0.34], [-0.25, 0.09], [0.0, 0.0],
                    [0.43, 0.22]],
                outTangents: [[-0.26, 0.02], [0.43, -0.22], [0.0, 0.0], [-0.25, -0.09],
                    [0.24, 0.34]]};
        case "Burst":
            return {closed: true, anchor: [-0.02, 0],
                paths: [[[0.0, -0.317864], [-0.660019, -0.5], [-1.650019, 0.0], [-0.660019, 0.5],
                    [0.0, 0.317864]]],
                inTangents: [[0.0, 0.0], [0.04, 0.14], [0.87, -0.04], [-0.02, -0.35],
                    [-0.19, 0.0]],
                outTangents: [[-0.19, 0.0], [-0.02, 0.35], [0.87, 0.04], [0.04, -0.14],
                    [0.0, 0.0]]};
        case "Split Tail":
            return {closed: true, anchor: [-0.02, 0],
                paths: [[[-0.562853, 0.012276], [-1.353429, 0.250387], [-1.363369, 0.255601], [-1.501381, 0.485621],
                    [-1.493335, 0.50209], [0.0, 0.317864], [0.0, -0.317864], [-1.493335, -0.50209],
                    [-1.501381, -0.485621], [-1.363369, -0.255601], [-1.353429, -0.250387], [-0.562853, -0.012276]]],
                inTangents: [[0.012238, -0.003649], [0.303467, 0.01677], [0.002068, -0.003447], [0.0, 0.0],
                    [-0.007824, -0.000924], [-0.486097, -0.129476], [0.0, 0.0], [0.574479, -0.067811],
                    [-0.004053, -0.006755], [0.0, 0.0], [-0.004013, 0.000222], [-0.363597, -0.108422]],
                outTangents: [[-0.363597, 0.108422], [-0.004013, -0.000222], [0.0, 0.0], [-0.004053, 0.006755],
                    [0.574479, 0.067811], [0.0, 0.0], [-0.486097, 0.129476], [-0.007824, 0.000923],
                    [0.0, 0.0], [0.002068, 0.003447], [0.303467, -0.01677], [0.012238, 0.003649]]};
        case "Stepped Tail":
            return {closed: true, anchor: [-0.02, 0],
                paths: [[[-0.786295, -0.418242], [-0.593904, -0.418242], [-0.593904, -0.114193], [-0.460066, -0.114193],
                    [-0.460066, -0.368053], [-0.292769, -0.368053], [-0.292769, -0.114193], [-0.158932, -0.114193],
                    [-0.158932, -0.317864], [0.0, -0.317864], [0.0, 0.317864], [-0.158932, 0.317864],
                    [-0.158932, 0.114193], [-0.292769, 0.114193], [-0.292769, 0.368053], [-0.460066, 0.368053],
                    [-0.460066, 0.114193], [-0.593904, 0.114193], [-0.593904, 0.418242], [-0.786295, 0.418242]]],
                inTangents: [[0.0, 0.0], [0.0, 0.0], [0.0, 0.0], [0.0, 0.0],
                    [0.0, 0.0], [0.0, 0.0], [0.0, 0.0], [0.0, 0.0],
                    [0.0, 0.0], [0.0, 0.0], [0.0, 0.0], [0.0, 0.0],
                    [0.0, 0.0], [0.0, 0.0], [0.0, 0.0], [0.0, 0.0],
                    [0.0, 0.0], [0.0, 0.0], [0.0, 0.0], [0.0, 0.0]],
                outTangents: [[0.0, 0.0], [0.0, 0.0], [0.0, 0.0], [0.0, 0.0],
                    [0.0, 0.0], [0.0, 0.0], [0.0, 0.0], [0.0, 0.0],
                    [0.0, 0.0], [0.0, 0.0], [0.0, 0.0], [0.0, 0.0],
                    [0.0, 0.0], [0.0, 0.0], [0.0, 0.0], [0.0, 0.0],
                    [0.0, 0.0], [0.0, 0.0], [0.0, 0.0], [0.0, 0.0]]};
        case "Fletching":
            return {paths: [[[0.02, -SHAFT_HALF_WIDTH], [-0.43, -0.5], [-1.15, -0.5], [-0.77, 0],
                [-1.15, 0.5], [-0.43, 0.5], [0.02, SHAFT_HALF_WIDTH]]], closed: true, anchor: [0, 0]};
        case "Hexagon":
            var halfWidth = Math.sqrt(3) / 4;
            var fullWidth = 2 * halfWidth;
            return {paths: [[[0, -0.25], [halfWidth, -0.5], [fullWidth, -0.25],
                [fullWidth, 0.25], [halfWidth, 0.5], [0, 0.25]]], closed: true, anchor: [0, 0]};
        case "Capsule":
            var arc = 0.276142;
            return {paths: [[[0, 0], [0.5, -0.5], [1.8, -0.5], [2.3, 0], [1.8, 0.5], [0.5, 0.5]]],
                closed: true, anchor: [0.03, 0],
                inTangents: [[0, arc], [-arc, 0], [0, 0], [0, -arc], [arc, 0], [0, 0]],
                outTangents: [[0, -arc], [0, 0], [arc, 0], [0, arc], [0, 0], [-arc, 0]]};
        case "Spade":
            return {paths: [[[1.22, 0], [0.42, 0.5], [0.26, 0.10], [0, 0.14],
                [0, -0.14], [0.26, -0.10], [0.42, -0.5]]], closed: true, anchor: [0, 0],
                inTangents: [[-0.24, -0.12], [0.25, 0], [-0.24, 0.13], [0, 0],
                    [0, 0], [0, 0], [-0.28, 0]],
                outTangents: [[-0.24, 0.12], [-0.28, 0], [0, 0], [0, 0],
                    [0, 0], [-0.24, -0.13], [0.25, 0]]};
        case "Asterisk":
            var armX = 0.27;
            var armY = 0.46;
            return {paths: [[[-0.54, 0], [0.54, 0]], [[-armX, -armY], [armX, armY]],
                [[-armX, armY], [armX, -armY]]], closed: false, strokeWidth: 0.16, anchor: [0, 0]};
        case "End Bar":
            return {paths: [[[0, -0.5], [0, 0.5]]], closed: false, strokeWidth: 0.16, anchor: [0, 0]};
        case "Pointing Hand":
            // SVG Repo: pointing-free-material
            return {closed: true, anchor: [-0.025,0.19604],
                paths: [
                    [[0.19387,-0.09152],[0.02724,-0.09152],[0.0,-0.06428],[0.0,0.45815],[0.02724,0.48539],[0.19387,0.48539],[0.22116,0.45815],[0.22116,-0.06428]],
                    [[1.41668,-0.18271],[1.11381,-0.18271],[1.04006,-0.18271],[0.80537,-0.18271],[0.76069,-0.20594],[0.75414,-0.25584],[0.81635,-0.42691],[0.8098,-0.47677],[0.76512,-0.5],[0.75692,-0.5],[0.62125,-0.4278],[0.33332,-0.03846],[0.33332,0.36055],[0.59053,0.45914],[0.64062,0.47116],[0.86927,0.5],[1.02451,0.38817],[1.13836,0.04251],[1.16428,0.0238],[1.44095,0.0238],[1.5442,-0.07945]]
                ],
                pathInTangents: [
                    [[0.01508,0.0],[0.0,0.0],[0.0,-0.01503],[0.0,0.0],[-0.01503,0.0],[0.0,0.0],[0.0,0.01503],[0.0,0.0]],
                    [[0.05702,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.01023,0.01456],[-0.00608,0.01673],[0.0,0.0],[0.01018,0.01456],[0.01777,0.0],[0.0,0.0],[0.0304,-0.04515],[0.0,0.0],[0.0,0.0],[0.0,0.0],[-0.01522,-0.0024],[0.0,0.0],[-0.02229,0.06677],[0.0,0.0],[-0.01178,0.0],[0.0,0.0],[0.0,0.05702]]
                ],
                pathOutTangents: [
                    [[0.0,0.0],[-0.01503,0.0],[0.0,0.0],[0.0,0.01503],[0.0,0.0],[0.01508,0.0],[0.0,0.0],[0.0,-0.01503]],
                    [[0.0,0.0],[0.0,0.0],[0.0,0.0],[-0.01777,0.0],[-0.01018,-0.01456],[0.0,0.0],[0.00608,-0.01668],[-0.01023,-0.01456],[0.0,0.0],[-0.05438,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.01565,0.00481],[0.0,0.0],[0.07041,0.0],[0.0,0.0],[0.00368,-0.01112],[0.0,0.0],[0.08153,0.0],[0.0,-0.05702]]
                ]};
        case "Rocket":
            // SVG Repo: rocket-12
            return {closed: true, anchor: [-0.58325,1e-05],
                paths: [
                    [[-0.56681,0.04206],[-0.60888,5e-05],[-0.60888,5e-05],[-0.56681,-0.04203],[-0.12541,-0.04203],[-0.08336,2e-05],[-0.08336,2e-05],[-0.12541,0.04206]],
                    [[-0.05753,-0.27832],[-0.32676,-0.23651],[-0.37993,-0.31513],[-0.58696,-0.32226],[-0.40969,-0.5]],
                    [[-0.05756,0.27838],[-0.32675,0.23655],[-0.37995,0.31513],[-0.58698,0.32226],[-0.40972,0.5]],
                    [[0.56178,0.23003],[0.75662,0.02774],[0.75869,0.02774],[0.96768,1e-05],[0.75869,-0.02777],[0.75662,-0.02777],[0.56205,-0.22998],[0.53622,1e-05]],
                    [[0.46982,2e-05],[0.49811,-0.24953],[0.37452,-0.26376],[-0.37368,-0.17947],[-0.37368,-0.08626],[-0.12541,-0.08629],[-0.0391,1e-05],[-0.12538,0.08629],[-0.37369,0.08629],[-0.37369,0.1795],[0.37452,0.26379],[0.49843,0.24947]],
                    [[0.14897,1e-05],[0.25223,-0.10325],[0.35549,1e-05],[0.25223,0.10328]]
                ],
                pathInTangents: [
                    [[0.0,0.0],[3e-05,0.02317],[0.0,0.0],[-0.02326,-0.0],[0.0,0.0],[-0.0,-0.0232],[0.0,0.0],[0.02323,-3e-05]],
                    [[0.0,0.0],[0.0,0.0],[0.05009,0.0385],[0.02941,-0.00177],[-0.14948,0.03012]],
                    [[0.0,0.0],[0.0,0.0],[0.05012,-0.03852],[0.02947,0.00177],[-0.14945,-0.03009]],
                    [[-0.01627,-0.06947],[-0.01331,0.08717],[-0.00068,3e-05],[0.0,0.01533],[0.1154,-0.0],[0.00071,0.0],[0.10607,0.04086],[-3e-05,-0.08258]],
                    [[6e-05,0.08924],[-0.0182,0.07595],[0.04332,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,-0.04758],[0.04758,-0.0],[0.0,0.0],[0.0,0.0],[-0.14158,-3e-05],[-0.03894,0.00911]],
                    [[-0.0,0.05705],[-0.05705,-0.0],[0.0,-0.05705],[0.05705,0.0]]
                ],
                pathOutTangents: [
                    [[-0.02323,-3e-05],[0.0,0.0],[0.0,-0.02326],[0.0,0.0],[0.02323,3e-05],[0.0,0.0],[0.0,0.0232],[0.0,0.0]],
                    [[0.0,0.0],[0.0,0.0],[-0.07403,-0.05693],[-0.02412,-0.00447],[0.25248,-0.05086]],
                    [[0.0,0.0],[0.0,0.0],[-0.07403,0.05693],[-0.02406,0.00447],[0.25251,0.05089]],
                    [[0.10625,-0.04086],[0.00068,3e-05],[0.11542,3e-05],[-0.0,-0.01533],[-0.00071,0.0],[-0.01329,-0.08708],[-0.01633,0.06953],[0.0,0.0825]],
                    [[3e-05,-0.08915],[-0.03882,-0.00906],[-0.14158,-3e-05],[0.0,0.0],[0.0,0.0],[0.04758,-0.0],[-0.0,0.04758],[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.04344,-0.0],[-0.01819,-0.07601]],
                    [[-0.0,-0.05705],[0.05705,0.0],[-0.0,0.05705],[-0.05705,-0.0]]
                ]};
        case "Scissors":
            // SVG Repo: scissors-9
            return {closed: true, anchor: [-0.55366,0.03195],
                paths: [
                    [[-0.17988,-0.25447],[-0.20149,-0.2844],[-0.19716,-0.3261],[-0.29525,-0.5],[-0.51454,-0.41462],[-0.42918,-0.19533],[-0.30316,-0.19215],[-0.2859,-0.19607],[-0.26285,-0.18654],[-0.17426,-0.10512],[-0.15895,-0.11216],[-0.07752,-0.15079]],
                    [[-0.39842,-0.26532],[-0.44456,-0.38387],[-0.32602,-0.43001],[-0.27985,-0.31147]],
                    [[0.61938,0.28029],[0.54461,0.1934],[0.18731,-0.00011],[0.01686,0.11516],[0.50476,0.28397]],
                    [[-0.1635,0.31683],[-0.17216,0.27581],[-0.15375,0.2438],[-0.03907,0.10409],[0.52013,-0.27708],[0.58548,-0.37131],[0.4711,-0.36303],[-0.14158,-0.07561],[-0.24336,0.18486],[-0.26528,0.19673],[-0.28286,0.19466],[-0.40785,0.21095],[-0.46995,0.43793],[-0.24294,0.5]],
                    [[-0.06688,0.00088],[-0.05515,-0.04206],[-0.01219,-0.03034],[-0.02394,0.01262]],
                    [[-0.28082,0.43359],[-0.40353,0.40004],[-0.36997,0.27733],[-0.24728,0.3109]]
                ],
                pathInTangents: [
                    [[0.03633,0.03429],[0.00182,0.0091],[-0.00201,0.01528],[0.0693,0.03046],[0.03697,-0.08413],[-0.08414,-0.03699],[-0.03939,0.01497],[-0.0069,-6e-05],[-0.00687,-0.00452],[-0.01994,-0.02706],[0.0,0.0],[-0.04549,0.02156]],
                    [[0.04549,0.01998],[-0.01999,0.04548],[-0.04547,-0.01998],[0.01996,-0.04548]],
                    [[-0.01084,0.02472],[0.06636,0.03897],[0.14986,0.0802],[0.03692,-0.02493],[-0.04888,-0.01496]],
                    [[0.01676,0.07009],[-0.00087,0.00924],[-0.00908,0.01056],[-0.024,0.02147],[-0.06194,0.04569],[0.01336,0.02344],[0.07086,-0.03006],[0.0,0.0],[0.15832,-0.12961],[0.00686,-0.00079],[0.00688,0.00182],[0.03947,-0.02253],[-0.04552,-0.07982],[-0.07981,0.04555]],
                    [[0.00861,0.01509],[-0.01512,0.00861],[-0.00863,-0.01511],[0.01509,-0.00861]],
                    [[0.04314,-0.02461],[0.02462,0.04315],[-0.04315,0.02462],[-0.0246,-0.04315]]
                ],
                pathOutTangents: [
                    [[-0.01013,-0.00957],[-0.00184,-0.00908],[0.00936,-0.07147],[-0.08413,-0.037],[-0.03699,0.08414],[0.0416,0.01828],[0.00665,-0.00254],[0.00692,8e-05],[0.04033,0.02652],[0.0,0.0],[0.00504,-0.00239],[-0.02803,-0.02747]],
                    [[-0.04546,-0.01999],[0.02,-0.04547],[0.0455,0.01998],[-0.02,0.04547]],
                    [[0.01087,-0.0247],[-0.03594,-0.02111],[-0.07033,0.04765],[0.17313,0.06081],[0.07362,0.02253]],
                    [[-0.00359,-0.01499],[0.0009,-0.00924],[0.0445,-0.0518],[0.0,0.0],[0.06195,-0.0457],[-0.01338,-0.02344],[-0.07086,0.03008],[0.0,0.0],[-0.00634,0.00519],[-0.00688,0.00081],[-0.04071,-0.01081],[-0.07983,0.04553],[0.04556,0.07983],[0.06575,-0.03751]],
                    [[-0.00863,-0.01511],[0.0151,-0.00862],[0.00861,0.01512],[-0.0151,0.00862]],
                    [[-0.04315,0.02462],[-0.02462,-0.04315],[0.04315,-0.02462],[0.02463,0.04314]]
                ]};
        case "Bee":
            // SVG Repo: bee-1
            return {closed: true, anchor: [-0.87587,0.00269],
                paths: [
                    [[-0.28508,-0.10621],[-0.35588,-0.07914],[-0.35588,0.07914],[-0.28508,0.10622],[-0.19679,0.05906],[-0.16368,0.07527],[-0.15397,0.08847],[-0.13029,0.08034],[-0.13841,0.05667],[-0.1572,0.05873],[-0.18822,0.04356],[-0.17888,1e-05],[-0.18822,-0.04356],[-0.1572,-0.05873],[-0.13841,-0.05666],[-0.13029,-0.08034],[-0.15397,-0.08846],[-0.16368,-0.07527],[-0.19679,-0.05906]],
                    [[-0.41321,-0.14427],[-0.34325,-0.13376],[-0.17888,-0.43593],[-0.25475,-0.5],[-0.44021,-0.37692]],
                    [[-0.41613,-0.10313],[-0.43583,-0.13296],[-0.48085,-0.30453],[-0.47999,-0.32414],[-0.62396,-0.35838],[-0.64419,-0.21507],[-0.452,-0.10465]],
                    [[-0.17888,0.43593],[-0.34325,0.13376],[-0.41321,0.14426],[-0.4402,0.37692],[-0.25475,0.5]],
                    [[-0.48085,0.30453],[-0.43583,0.13296],[-0.41612,0.10313],[-0.452,0.10465],[-0.64418,0.21507],[-0.62396,0.35837],[-0.47998,0.32414]],
                    [[-0.37611,0.0746],[-0.37611,-0.0746],[-0.38624,-0.08472],[-0.45072,-0.08472],[-0.46085,-0.0746],[-0.46085,0.0746],[-0.45072,0.08472],[-0.38624,0.08472]],
                    [[-0.48487,-0.07588],[-0.56326,-0.11659],[-0.56326,0.11659],[-0.48487,0.07588]],
                    [[-0.61636,-0.12859],[-0.66338,-0.12817],[-0.69477,-0.12134],[-0.69477,0.12135],[-0.66338,0.12817],[-0.61636,0.12859]],
                    [[-0.80962,-0.01232],[-0.8718,-0.00311],[-0.87678,0.00269],[-0.8718,0.00848],[-0.80756,0.01799],[-0.74787,0.09571],[-0.74787,-0.09569]]
                ],
                pathInTangents: [
                    [[0.03679,-0.0],[0.01878,-0.01683],[0.0,0.0],[-0.02722,0.0],[-0.01907,0.02843],[0.0,0.0],[-0.00539,-0.00264],[-0.00429,0.00878],[0.00879,0.00429],[0.00519,-0.00412],[0.0,0.0],[0.0,0.01552],[0.00598,0.0133],[0.0,0.0],[-0.00634,0.0031],[0.00431,0.00878],[0.00878,-0.0043],[0.00088,-0.00553],[0.0,0.0]],
                    [[-0.01723,-0.03445],[-0.0205,0.01856],[-0.01516,0.08722],[0.07757,-0.01517],[0.04048,-0.08092]],
                    [[-0.00649,0.00411],[0.00509,0.01019],[0.0,0.07564],[-0.00054,0.00639],[0.03883,-0.02264],[-0.03181,-0.05038],[-0.0337,-0.00675]],
                    [[0.00435,0.02491],[0.05311,0.04805],[0.02023,-0.04045],[-0.04044,-0.08092],[-0.02672,-0.00523]],
                    [[0.0,0.00671],[-0.01057,0.02113],[-0.00829,0.00862],[0.00962,-0.00193],[0.04045,-0.06406],[-0.04047,-0.02361],[-0.04468,0.0421]],
                    [[0.0,0.00558],[0.0,0.0],[0.00559,-0.0],[0.0,0.0],[-0.0,-0.00559],[0.0,0.0],[-0.00559,0.0],[0.0,0.0]],
                    [[0.0,0.0],[0.04109,0.01375],[0.0,0.0],[-0.00625,0.00657]],
                    [[0.0,0.0],[0.01577,-0.00224],[0.00969,-0.00288],[0.0,0.0],[-0.01128,-0.0016],[-0.0154,0.00171]],
                    [[0.00644,-0.0189],[0.0,0.0],[-0.0,-0.0029],[-0.00286,-0.00042],[0.0,0.0],[-0.03501,-0.02505],[0.0,0.0]]
                ],
                pathOutTangents: [
                    [[-0.02722,0.0],[0.0,0.0],[0.01878,0.01683],[0.03679,-0.0],[0.0,0.0],[0.00088,0.00553],[0.00878,0.00429],[0.00431,-0.00878],[-0.00634,-0.00311],[0.0,0.0],[0.00598,-0.01329],[-0.0,-0.01553],[0.0,0.0],[0.00519,0.00412],[0.00879,-0.0043],[-0.00429,-0.00879],[-0.00539,0.00264],[0.0,0.0],[-0.01907,-0.02844]],
                    [[0.02023,0.04046],[0.05311,-0.04805],[0.00435,-0.02491],[-0.02672,0.00523],[-0.04044,0.08092]],
                    [[-0.00828,-0.00863],[-0.01057,-0.02113],[-0.0,-0.0067],[-0.04468,-0.0421],[-0.04047,0.02361],[0.04045,0.06407],[0.00962,0.00192]],
                    [[-0.01516,-0.08722],[-0.0205,-0.01855],[-0.01723,0.03446],[0.04048,0.08093],[0.07756,0.01517]],
                    [[-0.0,-0.07563],[0.00509,-0.01018],[-0.00649,-0.00411],[-0.0337,0.00674],[-0.03181,0.05038],[0.03883,0.02265],[-0.00054,-0.00639]],
                    [[0.0,0.0],[-0.0,-0.00559],[0.0,0.0],[-0.00559,0.0],[0.0,0.0],[0.0,0.00558],[0.0,0.0],[0.00559,-0.0]],
                    [[-0.00625,-0.00657],[0.0,0.0],[0.04109,-0.01375],[0.0,0.0]],
                    [[-0.0154,-0.00171],[-0.01128,0.0016],[0.0,0.0],[0.00969,0.00289],[0.01577,0.00224],[0.0,0.0]],
                    [[0.0,0.0],[-0.00286,0.00043],[0.0,0.0029],[0.0,0.0],[0.00767,0.01997],[0.0,0.0],[-0.03854,0.02761]]
                ]};
        case "Car":
            // SVG Repo: car-top-view
            return {closed: true, anchor: [-2.03723,-4e-05],
                paths: [
                    [[0.0,0.2551],[0.0,-0.25514],[-0.28569,-0.5],[-1.79589,-0.5],[-2.04079,-0.25514],[-2.04079,0.2551],[-1.79589,0.5],[-0.28569,0.5]],
                    [[-0.61564,0.45709],[-1.1218,0.45709],[-1.13703,0.33867],[-0.92849,0.33867]],
                    [[-0.46746,0.39495],[-0.83672,0.29866],[-0.83672,-0.29875],[-0.46746,-0.39517]],
                    [[-0.94216,-0.33737],[-1.13707,-0.33737],[-1.12193,-0.45583],[-0.62926,-0.45583]],
                    [[-1.64619,-0.45583],[-1.19669,-0.45583],[-1.21158,-0.33737],[-1.56721,-0.33737]],
                    [[-1.77393,-0.38827],[-1.62918,-0.29202],[-1.62918,0.30552],[-1.77393,0.40181]],
                    [[-1.55363,0.33867],[-1.21205,0.33867],[-1.19665,0.45709],[-1.63265,0.45709]]
                ],
                pathInTangents: [
                    [[0.0,0.13521],[0.0,0.0],[0.13525,-0.0],[0.0,0.0],[-0.0,-0.13525],[0.0,0.0],[-0.13525,0.0],[0.0,0.0]],
                    [[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0]],
                    [[0.13096,-0.40463],[0.0,0.0],[0.0,0.0],[0.0,0.0]],
                    [[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0]],
                    [[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0]],
                    [[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0]],
                    [[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0]]
                ],
                pathOutTangents: [
                    [[0.0,0.0],[-0.0,-0.13525],[0.0,0.0],[-0.13521,0.0],[0.0,0.0],[0.0,0.13521],[0.0,0.0],[0.13525,-9e-05]],
                    [[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0]],
                    [[-0.16923,-0.04409],[0.0,0.0],[0.0,0.0],[0.0,4e-05]],
                    [[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0]],
                    [[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0]],
                    [[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0]],
                    [[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0]]
                ]};
        case "Scallop":
            return {closed: true, anchor: [-0.02, 0],
                paths: [
                    [[0.0, -0.1], [-0.8, -0.58], [-1.22, -0.38], [-1.1, -0.2],
                     [-1.1, 0.2], [-1.01, 0.65], [-0.75, 0.54], [0.0, 0.1]]
                ],
                pathInTangents: [
                    [[0.0, 0.0], [0.23, 0.18], [-0.02, -0.2], [-0.05, -0.03],
                     [-0.26, -0.05], [-0.2, -0.02], [-0.08, 0.08], [-0.3, 0.0]]
                ],
                pathOutTangents: [
                    [[-0.36, 0.0], [-0.21, -0.19], [0.01, 0.09], [-0.26, 0.05],
                     [-0.2, 0.14], [0.1, 0.02], [0.23, -0.24], [0.0, 0.0]]
                ]};
        case "Lightning":
            return {closed: true, anchor: [-0.02, 0],
                paths: [
                    [[0.0, -0.143564], [-0.360008, -0.143564], [-1.012183, 0.24999], [-0.870008, -0.493564],
                     [-1.896731, 0.270276], [-1.240008, 0.066436], [-1.360008, 0.786436], [-0.360008, 0.145214],
                     [0.0, 0.143564]]
                ],
                pathInTangents: [
                    [[0.0, 0.0], [0.0, 0.0], [0.0, 0.0], [0.0, 0.0],
                     [0.0, 0.0], [0.0, 0.0], [0.0, 0.0], [0.0, 0.0],
                     [0.0, 0.0]]
                ],
                pathOutTangents: [
                    [[0.0, 0.0], [0.0, 0.0], [0.0, 0.0], [0.0, 0.0],
                     [0.0, 0.0], [0.0, 0.0], [0.0, 0.0], [0.0, 0.0],
                     [0.0, 0.0]]
                ]};
        case "Tapered Coil":
            return {closed: true, anchor: [-0.02, 0],
                paths: [
                    [[0.0, -0.282927], [-0.188511, -0.282927], [-0.249897, -0.315294], [-0.800525, -0.587035],
                     [-1.413453, 0.267586], [-1.203245, 0.599663], [-0.94357, 0.708077], [-0.80361, 0.686962],
                     [-0.773865, 0.66013], [-0.831335, 0.637326], [-1.225824, -0.002904], [-0.743725, -0.396757],
                     [-0.395871, -0.121873], [-0.74223, 0.230695], [-0.808081, 0.042253], [-0.724898, 0.028547],
                     [-0.685108, 0.081564], [-0.565508, 0.029481], [-0.629919, -0.159391], [-0.886774, -0.158509],
                     [-0.987957, 0.272411], [-0.265425, 0.306112], [-0.211493, 0.282927], [0.0, 0.282927]]
                ],
                pathInTangents: [
                    [[0.0, 0.0], [0.0, 0.0], [0.01356, 0.020465], [0.216786, -0.020115],
                     [-0.113799, -0.405714], [-0.10209, -0.081583], [-0.095581, -0.009321], [-0.047692, 0.017427],
                     [0.011909, 0.013299], [0.022618, 0.008378], [-0.045668, 0.272214], [-0.234494, -0.018553],
                     [-0.039451, -0.156246], [0.237887, 0.087276], [-0.053754, 0.064826], [-0.02553, -0.018882],
                     [-0.017028, -0.014402], [-0.017635, 0.041402], [0.06122, 0.03752], [0.078765, -0.040082],
                     [-0.083863, -0.143967], [-0.175816, 0.190392], [-0.020401, 0.0], [0.0, 0.0]]
                ],
                pathOutTangents: [
                    [[0.0, 0.0], [-0.02455, 0.0], [-0.1175, -0.177322], [-0.441912, 0.031013],
                     [0.033799, 0.129677], [0.075335, 0.06037], [0.049194, 0.004595], [0.00929, -0.004075],
                     [-0.00769, -0.007756], [-0.269017, -0.097602], [0.038175, -0.225955], [0.160199, 0.009192],
                     [0.060917, 0.222335], [-0.073275, -0.027289], [0.019757, -0.023435], [0.018298, 0.013234],
                     [0.040071, 0.029692], [0.032995, -0.066669], [-0.076091, -0.047495], [-0.160126, 0.080502],
                     [0.153577, 0.265609], [0.01384, -0.014988], [0.0, 0.0], [0.0, 0.0]]
                ]};
        case "Crown":
            return {closed: true, anchor: [-0.02, 0],
                paths: [
                    [[0.0, -0.5], [-0.91, -0.5], [-0.48, -0.21], [-0.96, 0.0],
                     [-0.48, 0.21], [-0.96, 0.5], [0.0, 0.5]]
                ],
                pathInTangents: [
                    [[0.0, 0.0], [0.0, 0.0], [0.0, 0.0], [0.0, 0.0],
                     [0.0, 0.0], [0.0, 0.0], [0.0, 0.0]]
                ],
                pathOutTangents: [
                    [[0.0, 0.0], [0.0, 0.0], [0.0, 0.0], [0.0, 0.0],
                     [0.0, 0.0], [0.0, 0.0], [0.0, 0.0]]
                ]};
        case "Hollow Circle":
            return {closed: true, anchor: [-0.02, 0],
                paths: [
                    [[-0.2, 0.25], [0.0, 0.25], [0.0, -0.25], [-0.2, -0.25]],
                    [[-0.116432, -0.0], [-0.703347, -0.586915], [-1.290261, -0.0], [-0.703347, 0.586915]],
                    [[-0.316432, -0.0], [-0.703347, 0.386915], [-1.090261, -0.0], [-0.703347, -0.386915]],
                    [[-0.514119, -0.0], [-0.703347, -0.189228], [-0.892574, -0.0], [-0.703347, 0.189228]]
                ],
                pathInTangents: [
                    [[0.0, 0.0], [0.0, 0.0], [0.0, 0.0], [0.0, 0.0]],
                    [[-0.0, 0.324144], [0.324144, -0.0], [-0.0, -0.324144], [-0.324144, -0.0]],
                    [[-0.0, -0.213687], [0.213687, -0.0], [-0.0, 0.213687], [-0.213687, -0.0]],
                    [[-0.0, 0.104507], [0.104507, -0.0], [-0.0, -0.104507], [-0.104507, -0.0]]
                ],
                pathOutTangents: [
                    [[0.0, 0.0], [0.0, 0.0], [0.0, 0.0], [0.0, 0.0]],
                    [[0.0, -0.324144], [-0.324144, 0.0], [0.0, 0.324144], [0.324144, 0.0]],
                    [[0.0, 0.213687], [-0.213687, 0.0], [0.0, -0.213687], [0.213687, 0.0]],
                    [[0.0, -0.104507], [-0.104507, 0.0], [0.0, 0.104507], [0.104507, 0.0]]
                ]};
        case "Comb":
            return {closed: true, anchor: [-0.02, 0],
                paths: [
                    [[0.0, -0.42], [-0.2, -0.42], [-0.2, -0.1], [-0.4, -0.1],
                     [-0.4, -0.42], [-0.6, -0.42], [-0.6, -0.1], [-0.8, -0.1],
                     [-0.8, -0.42], [-1.0, -0.42], [-1.0, -0.1], [-1.16, -0.1],
                     [-1.16, 0.1], [-1.0, 0.1], [-1.0, 0.42], [-0.8, 0.42],
                     [-0.8, 0.1], [-0.6, 0.1], [-0.6, 0.42], [-0.4, 0.42],
                     [-0.4, 0.1], [-0.2, 0.1], [-0.2, 0.42], [0.0, 0.42]]
                ],
                pathInTangents: [
                    [[0.0, 0.0], [0.0, -0.14], [0.0, 0.0], [0.0, 0.0],
                     [0.0, 0.0], [0.0, -0.14], [0.0, 0.0], [0.0, 0.0],
                     [0.0, 0.0], [0.0, -0.14], [0.0, 0.0], [0.0, 0.0],
                     [-0.14, 0.0], [0.0, 0.0], [0.0, 0.0], [0.0, 0.14],
                     [0.0, 0.0], [0.0, 0.0], [0.0, 0.0], [0.0, 0.14],
                     [0.0, 0.0], [0.0, 0.0], [0.0, 0.0], [0.0, 0.14]]
                ],
                pathOutTangents: [
                    [[0.0, -0.14], [0.0, 0.0], [0.0, 0.0], [0.0, 0.0],
                     [0.0, -0.14], [0.0, 0.0], [0.0, 0.0], [0.0, 0.0],
                     [0.0, -0.14], [0.0, 0.0], [0.0, 0.0], [-0.14, 0.0],
                     [0.0, 0.0], [0.0, 0.0], [0.0, 0.14], [0.0, 0.0],
                     [0.0, 0.0], [0.0, 0.0], [0.0, 0.14], [0.0, 0.0],
                     [0.0, 0.0], [0.0, 0.0], [0.0, 0.14], [0.0, 0.0]]
                ]};
        case "Spaceship":
            return {closed: true, anchor: [0.0, 0.0],
                paths: [
                    [[0.869839, 0.178942], [0.983337, 0.178942], [1.023339, 0.119492], [1.130696, 0.108245],
                     [1.130696, -0.108245], [1.023339, -0.119492], [0.983337, -0.178943], [0.869839, -0.178943],
                     [0.809836, -0.261832], [-0.020457, -0.261832], [-0.020457, 0.050003], [-0.020457, 0.261832],
                     [0.809836, 0.261832]],
                    [[0.726853, 0.114473], [0.726853, -0.114473], [0.9558, -0.114473], [0.9558, 0.114473]],
                    [[0.311102, -0.396912], [0.229427, -0.396912], [0.229427, -0.439253], [0.147429, -0.439253],
                     [0.147429, -0.479081], [0.093544, -0.479081], [0.093544, -0.532965], [-0.227593, -0.532965],
                     [-0.187591, -0.425197], [-0.105593, -0.425197], [-0.105593, -0.354913], [-0.054328, -0.354913],
                     [-0.054328, -0.292532], [0.401108, -0.292532]],
                    [[0.034974, -0.366627], [0.034974, -0.439253], [0.121658, -0.439253], [0.121658, -0.366627]],
                    [[0.401108, 0.292532], [-0.054328, 0.292532], [-0.054328, 0.354913], [-0.105593, 0.354913],
                     [-0.105593, 0.425197], [-0.187591, 0.425197], [-0.227593, 0.532965], [0.093544, 0.532965],
                     [0.093544, 0.479081], [0.147429, 0.479081], [0.147429, 0.439253], [0.229427, 0.439253],
                     [0.229427, 0.396912], [0.311102, 0.396912]],
                    [[0.121658, 0.366627], [0.121658, 0.439253], [0.034974, 0.439253], [0.034974, 0.366627]]
                ]};
        case "Stagger":
            return {closed: true, anchor: [0.0, 0.0],
                paths: [
                    [[0.027491, -0.317864], [-0.821939, -0.317864], [-0.538796, 0.0], [-0.821939, 0.317864],
                     [0.027491, 0.317864], [0.027491, 0.0]],
                    [[-0.958143, -0.317864], [-1.52443, -0.317864], [-1.241286, 0.0], [-1.52443, 0.317864],
                     [-0.958143, 0.317864], [-0.675, 0.0]],
                    [[-1.660633, -0.317864], [-2.22692, -0.317864], [-1.943777, 0.0], [-2.22692, 0.317864],
                     [-1.660633, 0.317864], [-1.37749, 0.0]]
                ]};
        case "Cascade":
            return {closed: true, anchor: [0.0, 0.0],
                paths: [
                    [[0.025557, -0.317864], [-0.696081, -0.317864], [-0.412938, -0.0], [-0.696081, 0.317864],
                     [0.025557, 0.317864], [0.025557, -0.0]],
                    [[-0.832285, -0.317864], [-1.398572, -0.317864], [-1.115428, -0.0], [-1.398572, 0.317864],
                     [-0.832285, 0.317864], [-0.549142, -0.0]],
                    [[-1.534775, -0.317864], [-2.101062, -0.317864], [-1.817919, -0.0], [-2.101062, 0.317864],
                     [-1.534775, 0.317864], [-1.251632, -0.0]],
                    [[-2.217783, 0.317864], [-1.93464, -0.0], [-2.217783, -0.317864]]
                ]};
        case "Chisel":
            return {closed: true, anchor: [0.0, -0.0],
                paths: [
                    [[1.331718, -0.0], [0.377195, -0.551094], [-0.047345, -0.0], [0.377195, 0.551094]]
                ]};
        case "Leaf":
            return {closed: true, anchor: [0.0, 0.0],
                paths: [
                    [[1.221526, -0.02201], [0.642531, -0.356292], [0.148428, -0.258498], [-0.028251, -0.029152],
                     [-0.028251, 0.029152], [0.148428, 0.258498], [0.642531, 0.356292], [1.221526, 0.02201]]
                ],
                pathInTangents: [
                    [[0.016943, 0.009782], [0.0, 0.0], [0.116935, -0.151793], [0.0, 0.0],
                     [-0.013236, -0.017181], [0.0, 0.0], [-0.16594, 0.095806], [0.0, 0.0]]
                ],
                pathOutTangents: [
                    [[0.0, 0.0], [-0.16594, -0.095806], [0.0, 0.0], [-0.013236, 0.017181],
                     [0.0, 0.0], [0.116935, 0.151793], [0.0, 0.0], [0.016943, -0.009782]]
                ]};
        case "Petal":
            return {closed: true, anchor: [0.0, -0.0],
                paths: [
                    [[-0.023677, -0.0], [0.093991, 0.410452], [1.009677, 0.031348], [1.009677, -0.031348],
                     [0.093991, -0.410452]]
                ],
                pathInTangents: [
                    [[0.0, -0.061595], [0.0, 0.00106], [-0.131292, 0.120575], [0.018393, 0.016892],
                     [0.366055, -0.013843]]
                ],
                pathOutTangents: [
                    [[0.0, 0.089123], [0.366055, 0.013843], [0.018393, -0.016892], [-0.131292, -0.120575],
                     [0.0, -0.00106]]
                ]};
        case "Classic":
            return {closed: true, anchor: [0.0, -0.0],
                paths: [
                    [[-0.035131, 0.050127], [-0.055267, 0.400672], [-0.034434, 0.42496], [0.902577, 0.028262],
                     [0.902577, -0.028262], [-0.034434, -0.42496], [-0.055267, -0.400672], [-0.035131, -0.050127]]
                ],
                pathInTangents: [
                    [[-0.012944, -0.032184], [0.045694, -0.15346], [-0.013728, 0.002015], [-0.189881, 0.220003],
                     [0.013966, 0.016181], [0.302852, 0.044462], [-0.00396, -0.013298], [0.03227, -0.080237]]
                ],
                pathOutTangents: [
                    [[0.03227, 0.080237], [-0.00396, 0.013298], [0.302852, -0.044462], [0.013966, -0.016181],
                     [-0.189881, -0.220003], [-0.013728, -0.002015], [0.045694, 0.15346], [-0.012944, 0.032184]]
                ]};
        case "Concorde":
            return {closed: true, anchor: [0.0, 0.0],
                paths: [
                    [[-0.045342, 0.022495], [-0.052609, 0.418006], [-0.033025, 0.440208], [0.890967, 0.015309],
                     [0.890967, -0.015309], [-0.033025, -0.440208], [-0.052609, -0.418006], [-0.045342, -0.022495]]
                ],
                pathInTangents: [
                    [[-0.008258, -0.013963], [0.054106, -0.180378], [-0.012711, 0.002307], [-0.444094, 0.104907],
                     [0.016229, 0.003834], [0.293976, 0.053364], [-0.003712, -0.012374], [0.049262, -0.083296]]
                ],
                pathOutTangents: [
                    [[0.049262, 0.083296], [-0.003712, 0.012374], [0.293976, -0.053364], [0.016229, -0.003834],
                     [-0.444094, -0.104907], [-0.012711, -0.002307], [0.054106, 0.180378], [-0.008258, 0.013963]]
                ]};
        default:
            throw new Error("Unknown arrowhead style.");
        }
    }

    function addHeadArtwork(contents, artwork, color) {
        if (artwork.ellipse) {
            var circle = contents.addProperty("ADBE Vector Shape - Ellipse");
            circle.name = "Head Circle";
            circle.property("ADBE Vector Ellipse Size").setValue([1, 1]);
        } else {
            for (var i = 0; i < artwork.paths.length; i++) {
                var shape = new Shape();
                var vertices = artwork.paths[i];
                var inTangents = [];
                var outTangents = [];
                for (var j = 0; j < vertices.length; j++) {
                    inTangents.push([0, 0]);
                    outTangents.push([0, 0]);
                }
                shape.vertices = vertices;
                shape.inTangents = artwork.pathInTangents ? artwork.pathInTangents[i] : (artwork.inTangents || inTangents);
                shape.outTangents = artwork.pathOutTangents ? artwork.pathOutTangents[i] : (artwork.outTangents || outTangents);
                shape.closed = artwork.closed;
                addPath(contents, i === 0 ? "Head Path" : "Head Path " + (i + 1), shape);
            }
        }

        if (artwork.strokeWidth) {
            addStroke(contents, color, artwork.strokeWidth);
        } else {
            var fill = contents.addProperty(FILL);
            fill.property(FILL_COLOR).setValue(color);
        }
    }

    function addArtworkGroup(group, style, color, attachment, scale) {
        var artwork = headArtwork(style);
        addHeadArtwork(group.property(CONTENTS), artwork, color);
        var transform = group.property(GROUP_TRANSFORM);
        transform.property("ADBE Vector Anchor").setValue(artwork.anchor);
        transform.property("ADBE Vector Position").setValue(attachment);
        transform.property("ADBE Vector Scale").setValue([scale, scale]);
    }

    function taperScaleResult(strokeReference, end) {
        return [
            "var endpointFactor = 1;",
            "try {",
            '    var taper = ' + strokeReference + '("ADBE Vector Stroke Taper");',
            '    if (taper("ADBE Vector Taper ' + end + ' Length") > 0) {',
            '        endpointFactor = clamp(taper("ADBE Vector Taper ' + end + ' Width"), 0, 100) / 100;',
            "    }",
            "} catch (error) {}",
            "[size * endpointFactor, size * endpointFactor];"
        ].join("\n");
    }

    function addRigContents(contents, sourcePath, shape, time, style, stroke, effects) {
        // Apply the source's nested geometry transforms to both parts of the rig.
        var ancestors = [];
        for (var parent = sourcePath.parentProperty; parent.propertyDepth > 0; parent = parent.parentProperty) {
            if (parent.matchName === GROUP) {
                ancestors.unshift(parent);
            }
        }

        var rigReference = "thisLayer";
        for (var i = 0; i < ancestors.length; i++) {
            var wrapper = contents.addProperty(GROUP);
            wrapper.name = ancestors[i].name;
            var sourceTransform = ancestors[i].property(GROUP_TRANSFORM);
            var targetTransform = wrapper.property(GROUP_TRANSFORM);
            for (var j = 0; j < GROUP_TRANSFORM_PROPERTIES.length; j++) {
                var matchName = GROUP_TRANSFORM_PROPERTIES[j];
                targetTransform.property(matchName).setValue(sourceTransform.property(matchName).valueAtTime(time, false));
            }
            contents = wrapper.property(CONTENTS);
            rigReference += ".content(1)";
        }

        var shaft = contents.addProperty(GROUP);
        shaft.name = "Shaft";
        var shaftContents = shaft.property(CONTENTS);
        var shaftPath = addPath(shaftContents, "Shaft Path", shape);
        var sourceDirection = sourcePath.parentProperty.property(PATH_DIRECTION);
        var shaftDirection = shaftPath.property(PATH_DIRECTION);
        // Normalize the copied vertices so Trim Paths and path expressions use the same order.
        if (sourceDirection && shaftDirection && sourceDirection.value !== shaftDirection.value) {
            shape = reverseOpenShape(shape);
            shaftPath.property(PATH).setValue(shape);
        }
        addStroke(shaftContents, stroke.color, stroke.width).name = "Shaft Stroke";
        var trim = shaftContents.addProperty(TRIM);
        trim.name = "Trim Paths";
        trim.property(TRIM_END).expression = PROGRESS + ";";

        var head = contents.addProperty(GROUP);
        head.name = "Arrowhead";
        if (style) {
            var artwork = head.property(CONTENTS).addProperty(GROUP);
            artwork.name = HEAD_ARTWORK;
            addArtworkGroup(artwork, style, stroke.color, [0, 0], 100);
        }

        var transform = head.property(GROUP_TRANSFORM);
        var strokeReference = rigReference + '.content("Shaft").content("Shaft Stroke")';
        transform.property("ADBE Vector Scale").expression = [
            'var width = ' + strokeReference + '("' + STROKE_WIDTH + '");',
            'var size = width * ' + BASE_HEAD_SCALE + ' * (Math.max(0, effect("Head - Size")(1)) / 100);',
            taperScaleResult(strokeReference, "End")
        ].join("\n");
        ensureSlider(effects, END_OFFSET, 0);
        var expressions = headExpressions(rigReference, PROGRESS + " / 100", END_OFFSET);
        transform.property(HEAD_POSITION).expression = expressions.position;
        var rotation = transform.property(HEAD_ROTATION);
        rotation.setValue(endpointHeading(shape.vertices, shape.inTangents, shape.outTangents, 0));
        rotation.expression = expressions.rotation;
        var shaftStroke = contents.property("Shaft").property(CONTENTS).property("Shaft Stroke");
        var shaftOpacity = shaftStroke.property("ADBE Vector Stroke Opacity");
        var headOpacity = transform.property(HEAD_OPACITY);
        linkStyleControl(effects, shaftOpacity, "Shaft - Opacity");
        linkStyleControl(effects, headOpacity, "Head - Opacity");
        headOpacity.expression = HEAD_OPACITY_EXPRESSION;
        shaftOpacity.expression = 'clamp(effect("Shaft - Opacity")(1), 0, 100);';
        addStrokeControls(effects, shaftStroke);
    }

    function endpointHeading(vertices, inTangents, outTangents, fallback) {
        for (var i = vertices.length - 1; i > 0; i--) {
            var end = vertices[i];
            var previous = vertices[i - 1];
            var controls = [
                [end[0] + inTangents[i][0], end[1] + inTangents[i][1]],
                [previous[0] + outTangents[i - 1][0], previous[1] + outTangents[i - 1][1]],
                previous
            ];
            for (var j = 0; j < controls.length; j++) {
                var dx = end[0] - controls[j][0];
                var dy = end[1] - controls[j][1];
                if (dx !== 0 || dy !== 0) {
                    return Math.atan2(dy, dx) * 180 / Math.PI;
                }
            }
        }
        return fallback;
    }

    function ensureSlider(effects, name, initial) {
        if (!effects.property(name)) {
            var control = effects.addProperty("ADBE Slider Control");
            control.name = name;
            control.property(1).setValue(initial);
        }
    }

    function offsetPositionExpression(name) {
        return [
            "var point = path.pointOnPath(progress);",
            'var offset = effect("' + name + '")(1);',
            'var angle = degreesToRadians(thisProperty.propertyGroup(1)("' + HEAD_ROTATION + '"));',
            "[point[0] + offset * Math.cos(angle), point[1] + offset * Math.sin(angle)];"
        ].join("\n");
    }

    function headExpressions(rigReference, progress, offsetControl) {
        var sample = [
            'var shaft = ' + rigReference + '.content("Shaft");',
            'var path = shaft.content("Shaft Path").path;',
            "var progress = " + progress + ";"
        ].join("\n") + "\n";

        return {position: sample + offsetPositionExpression(offsetControl), rotation: endpointHeading.toString() + "\n" + sample + [
            "var heading;",
            "if (progress >= 0.999999) {",
            "    heading = endpointHeading(path.points(), path.inTangents(), path.outTangents(), value);",
            "} else {",
            "    var tangent = path.tangentOnPath(progress);",
            "    if (tangent[0] === 0 && tangent[1] === 0) {",
            "        var before = path.pointOnPath(Math.max(0, progress - 0.0001));",
            "        var after = path.pointOnPath(Math.min(1, progress + 0.0001));",
            "        tangent = [after[0] - before[0], after[1] - before[1]];",
            "    }",
            "    heading = radiansToDegrees(Math.atan2(tangent[1], tangent[0]));",
            "}",
            "heading;"
        ].join("\n")};
    }

    function findArrow(layer) {
        var effects = layer.property("ADBE Effect Parade");
        var progress = effects && effects.property("Progress");
        if (!progress || progress.matchName !== "ADBE Slider Control") {
            return null;
        }

        var contents = layer.property("ADBE Root Vectors Group");
        var reference = "thisLayer";
        while (contents && contents.numProperties > 0) {
            var shaft = contents.property("Shaft");
            var head = contents.property("Arrowhead");
            if (shaft && shaft.matchName === GROUP && head && head.matchName === GROUP) {
                var shaftContents = shaft.property(CONTENTS);
                var path = shaftContents.property("Shaft Path");
                if (path && path.matchName === PATH_GROUP) {
                    return {
                        contents: contents,
                        shaft: shaftContents,
                        headContents: head.property(CONTENTS),
                        head: head.property(GROUP_TRANSFORM),
                        reference: reference
                    };
                }
            }
            var wrapper = contents.property(1);
            contents = wrapper.matchName === GROUP ? wrapper.property(CONTENTS) : null;
            reference += ".content(1)";
        }
        return null;
    }

    function headPaint(contents) {
        // Older builds put generated paths and their paint directly in Arrowhead.
        var first = contents.numProperties && contents.property(1);
        if (!first || !((first.matchName === PATH_GROUP && first.name === "Head Path") ||
            (first.matchName === "ADBE Vector Shape - Ellipse" && first.name === "Head Circle"))) {
            return null;
        }
        for (var i = 2; i <= contents.numProperties; i++) {
            var item = contents.property(i);
            if (item.matchName === FILL || item.matchName === STROKE) {
                return item;
            }
            if (item.matchName !== PATH_GROUP || item.name !== "Head Path " + i) {
                break;
            }
        }
        return null;
    }

    function customHeadLayer(rig, atStart) {
        var tag = atStart ? CUSTOM_START_TAG : CUSTOM_HEAD_TAG;
        var comp = rig.containingComp;
        for (var i = 1; i <= comp.numLayers; i++) {
            var layer = comp.layer(i);
            if (layer.comment === tag && layer.parent && layer.parent.id === rig.id) {
                return layer;
            }
        }
        return null;
    }

    function chooseCustomHead(comp) {
        var layers = [];
        var labels = [];
        for (var i = 1; i <= comp.numLayers; i++) {
            var layer = comp.layer(i);
            if (layer instanceof AVLayer && layer.hasVideo && !layer.nullLayer &&
                !layer.adjustmentLayer && layer.comment !== CUSTOM_HEAD_TAG && layer.comment !== CUSTOM_START_TAG) {
                layers.push(layer);
                labels.push(i + ". " + layer.name);
            }
        }
        if (!layers.length) {
            alert("Add a visible artwork layer to the active composition.");
            return null;
        }
        var dialog = new Window("dialog", "Custom Arrowhead");
        dialog.add("statictext", undefined, "Choose an artwork layer from this composition.");
        var picker = dialog.add("dropdownlist", undefined, labels);
        picker.selection = 0;
        var buttons = dialog.add("group");
        buttons.add("button", undefined, "Cancel", {name: "cancel"});
        buttons.add("button", undefined, "Use Artwork", {name: "ok"});
        return dialog.show() === 1 ? layers[picker.selection.index] : null;
    }

    function installCustomHead(rig, arrow, source, atStart) {
        var headContents = atStart ? arrow.contents.property(START_SYMBOL).property(CONTENTS) : arrow.headContents;
        var artwork = headContents.property(HEAD_ARTWORK);
        if ((!artwork && headContents.numProperties) || (artwork && artwork.matchName !== GROUP)) {
            throw new Error("Custom artwork requires an empty or grouped arrowhead rig.");
        }
        var artworkOpacity = artwork && artwork.property(GROUP_TRANSFORM).property(HEAD_OPACITY);
        var originalOpacity = artworkOpacity && artworkOpacity.value;
        var previous = customHeadLayer(rig, atStart);
        if (previous && previous.locked) {
            throw new Error("Unlock the existing custom arrowhead layer first.");
        }
        var companion = source.duplicate();
        try {
            companion.locked = false;
            companion.enabled = true;
            companion.autoOrient = AutoOrientType.NO_AUTO_ORIENT;
            companion.name = rig.name + (atStart ? " — Custom Start" : " — Custom Head");
            companion.comment = atStart ? CUSTOM_START_TAG : CUSTOM_HEAD_TAG;
            companion.threeDLayer = rig.threeDLayer;
            companion.setParentWithJump(rig);
            companion.moveBefore(rig);
            companion.startTime += rig.inPoint - companion.inPoint;
            companion.inPoint = rig.inPoint;
            companion.outPoint = rig.outPoint;
            if (companion.hasAudio) {
                companion.audioEnabled = false;
            }
            var transform = companion.property("ADBE Transform Group");
            var position = transform.property("ADBE Position");
            if (position.dimensionsSeparated) {
                position.dimensionsSeparated = false;
            }
            if (rig.threeDLayer) {
                var rotations = ["ADBE Orientation", "ADBE Rotate X", "ADBE Rotate Y"];
                for (var i = 0; i < rotations.length; i++) {
                    var rotation = transform.property(rotations[i]);
                    rotation.expression = "";
                    removeKeys(rotation);
                    rotation.setValue(i === 0 ? [0, 0, 0] : 0);
                }
            }

            // Convert points from the shaft's nested shape groups to rig-layer space.
            var wrapperCount = arrow.reference.split(".content(1)").length - 1;
            var pointTransform = [
                "function rotatePoint(p, degrees) {",
                "    var a = degrees * Math.PI / 180;",
                "    return [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a)];",
                "}",
                "function rigPoint(point) {",
                "    var group = head.propertyGroup(2);",
                "    for (var i = 0; i < " + wrapperCount + "; i++) {",
                "        var t = group.transform;",
                "        var p = point - t.anchorPoint;",
                "        p = [p[0] * t.scale[0] / 100, p[1] * t.scale[1] / 100];",
                "        p = rotatePoint(p, -t(\"ADBE Vector Skew Axis\"));",
                "        p = [p[0] - p[1] * Math.tan(t(\"ADBE Vector Skew\") * Math.PI / 180), p[1]];",
                "        point = rotatePoint(rotatePoint(p, t(\"ADBE Vector Skew Axis\")), t.rotation) + t.position;",
                "        group = group.propertyGroup(2);",
                "    }",
                "    return point;",
                "}"
            ].join("\n") + "\n";
            var rigReference = arrow.reference.replace("thisLayer", "parent");
            var reference = 'var head = ' + rigReference + '.content("' + (atStart ? START_SYMBOL : "Arrowhead") + '");\n';
            var stroke = arrow.shaft.property("Shaft Stroke") || arrow.shaft.property(STROKE);
            if (!stroke) {
                throw new Error("The shaft stroke could not be found.");
            }
            var strokeReference = rigReference + '.content("Shaft").content(' + stroke.propertyIndex + ')';
            var geometry = reference + pointTransform + [
                'var origin = head.transform.position;',
                'var xAxis = rigPoint(origin + rotatePoint([1, 0], head.transform.rotation)) - rigPoint(origin);',
                'var yAxis = rigPoint(origin + rotatePoint([0, 1], head.transform.rotation)) - rigPoint(origin);'
            ].join("\n") + "\n";
            position.expression = reference + pointTransform +
                'var p = rigPoint(head.transform.position);\n' + (rig.threeDLayer ? '[p[0], p[1], 0];' : 'p;');
            transform.property("ADBE Rotate Z").expression = geometry + 'radiansToDegrees(Math.atan2(xAxis[1], xAxis[0]));';
            transform.property("ADBE Scale").expression = geometry + [
                'var artworkHeight = thisLayer.sourceRectAtTime(inPoint, true).height;',
                'var size = ' + CUSTOM_HEAD_SCALE_MULTIPLIER + ' * head.transform.scale[0] / Math.max(1, artworkHeight || thisLayer.height);',
                'var x = length(xAxis) * size;',
                'var y = length(yAxis) * size * (xAxis[0] * yAxis[1] - xAxis[1] * yAxis[0] < 0 ? -1 : 1);',
                rig.threeDLayer ? '[x, y, size];' : '[x, y];'
            ].join("\n");
            transform.property("ADBE Opacity").expression = reference + 'head.transform.opacity;';
            var linkedProperties = ["ADBE Position", "ADBE Rotate Z", "ADBE Scale", "ADBE Opacity"];
            for (var i = 0; i < linkedProperties.length; i++) {
                var linked = transform.property(linkedProperties[i]);
                if (linked.expressionError) {
                    throw new Error(linked.expressionError);
                }
            }
            var fillEffect = companion.property("ADBE Effect Parade").addProperty("ADBE Fill");
            var fillColor = fillEffect.property("ADBE Fill-0002");
            fillColor.expression = strokeReference + '("' + STROKE_COLOR + '");';
            if (fillColor.expressionError) {
                throw new Error(fillColor.expressionError);
            }
            companion.selected = false;
            if (artworkOpacity) {
                artworkOpacity.setValue(0);
            }
            if (previous) {
                previous.remove();
            }
        } catch (error) {
            companion.remove();
            if (artworkOpacity) {
                artworkOpacity.setValue(originalOpacity);
            }
            throw error;
        }
    }

    function applyStartSymbol(layer, arrow, style, time, customSource) {
        var existing = arrow.contents.property(START_SYMBOL);
        var companion = customHeadLayer(layer, true);
        if (layer.locked || (companion && companion.locked)) {
            throw new Error("Unlock the arrow layer and its custom start symbol first.");
        }
        if (existing && customSource) {
            var existingTransform = existing.property(GROUP_TRANSFORM);
            linkStartOpacity(layer, existingTransform);
            linkStartMotion(arrow, existingTransform, layer.property("ADBE Effect Parade"), isWiping(arrow), isTraveling(arrow));
            installCustomHead(layer, arrow, customSource, true);
            return;
        }

        var stroke = arrow.shaft.property("Shaft Stroke") || arrow.shaft.property(STROKE);
        var color = stroke ? stroke.property(STROKE_COLOR).valueAtTime(time, false) : [1, 1, 1];
        var strokeReference = stroke && arrow.reference + '.content("Shaft").content(' + stroke.propertyIndex + ')';
        var width = strokeReference ? strokeReference + '("' + STROKE_WIDTH + '")' : String(DEFAULT_STROKE_WIDTH);
        var wipe = isWiping(arrow);
        var travel = isTraveling(arrow);
        var oldIndex = existing ? existing.propertyIndex : 0;
        var symbol = arrow.contents.addProperty(GROUP);
        var index = symbol.propertyIndex;
        try {
            symbol.name = oldIndex ? "Replacement Start Symbol" : START_SYMBOL;
            var artwork = symbol.property(CONTENTS).addProperty(GROUP);
            artwork.name = HEAD_ARTWORK;
            addArtworkGroup(artwork, customSource ? DEFAULT_HEAD_STYLE : style, color, [0, 0], 100);
            var transform = symbol.property(GROUP_TRANSFORM);
            var effects = layer.property("ADBE Effect Parade");
            if (!effects.property("Tail - Size")) {
                var size = effects.addProperty("ADBE Slider Control");
                size.name = "Tail - Size";
                size.property(1).setValue(100);
            }
            transform.property("ADBE Vector Scale").expression =
                'var size = ' + width + ' * ' + BASE_HEAD_SCALE + ' * Math.max(0, effect("Tail - Size")(1)) / 100;\n' +
                (strokeReference ? taperScaleResult(strokeReference, "Start") : "[size, size];");
            linkStartOpacity(layer, transform);
            linkStartMotion(arrow, transform, effects, wipe, travel);
            if (customSource) {
                installCustomHead(layer, findArrow(layer), customSource, true);
            }
        } catch (error) {
            findArrow(layer).contents.property(index).remove();
            throw error;
        }
        if (oldIndex) {
            var contents = findArrow(layer).contents;
            contents.property(oldIndex).remove();
            contents.property(index - 1).name = START_SYMBOL;
        }
        if (!customSource && companion) {
            companion.remove();
        }
    }

    function linkStartOpacity(layer, transform) {
        var opacity = transform.property(HEAD_OPACITY);
        linkStyleControl(layer.property("ADBE Effect Parade"), opacity, "Tail - Opacity");
        opacity.expression = 'clamp(effect("Tail - Opacity")(1), 0, 100);';
    }

    function isWiping(arrow) {
        var trim = arrow.shaft.property(TRIM);
        return trim && trim.property(TRIM_START).expression === WIPE_START + ";";
    }

    function isTraveling(arrow) {
        var trim = arrow.shaft.property(TRIM);
        return trim && trim.property(TRIM_START).expression === TRAVEL_START + ";";
    }

    function linkStartMotion(arrow, transform, effects, wipe, travel) {
        ensureSlider(effects, START_OFFSET, 0);
        var progress = wipe ? WIPE_START + " / 100" : (travel ? TRAVEL_START + " / 100" : "0");
        var expressions = headExpressions(arrow.reference, progress, START_OFFSET);
        transform.property(HEAD_POSITION).expression = expressions.position;
        transform.property(HEAD_ROTATION).expression = expressions.rotation;
        var opacity = effects.property("Tail - Opacity") ?
            'clamp(effect("Tail - Opacity")(1), 0, 100)' : "value";
        transform.property(HEAD_OPACITY).expression = (wipe ? WIPE_COMPLETE + " ? 0 : " : "") + opacity + ";";
    }

    function removeEndpoint(atStart) {
        var comp = app.project.activeItem;
        var layers = comp instanceof CompItem ? comp.selectedLayers : [];
        var removed = 0;
        var failures = [];
        app.beginUndoGroup(atStart ? "Remove Tail" : "Remove Head");
        try {
            for (var i = 0; i < layers.length; i++) {
                var layer = layers[i];
                var arrow = !layer.locked && findArrow(layer);
                if (!arrow) {
                    continue;
                }
                var companion = customHeadLayer(layer, atStart);
                if (companion && companion.locked) {
                    failures.push(layer.name + ": unlock its custom artwork layer.");
                    continue;
                }
                try {
                    if (atStart) {
                        var symbol = arrow.contents.property(START_SYMBOL);
                        if (!symbol && !companion) {
                            continue;
                        }
                        if (symbol) {
                            symbol.remove();
                        }
                    } else {
                        var contents = arrow.headContents;
                        var artwork = contents.property(HEAD_ARTWORK);
                        var paint = !artwork && headPaint(contents);
                        if (!artwork && !paint && !companion) {
                            continue;
                        }
                        if (artwork) {
                            artwork.remove();
                        } else if (paint) {
                            // Legacy rigs stored head paths and paint directly in the endpoint.
                            for (var j = paint.propertyIndex; j >= 1; j--) {
                                contents.property(j).remove();
                            }
                        }
                    }
                    if (companion) {
                        companion.remove();
                    }
                    removed++;
                } catch (error) {
                    failures.push(layer.name + ": " + error.toString());
                }
            }
        } finally {
            app.endUndoGroup();
        }
        if (failures.length) {
            alert("Could not remove artwork on these layers:\n" + failures.join("\n"));
        } else if (!removed) {
            alert("Select an unlocked Arrow Builder layer with " + (atStart ? "a start symbol." : "an end symbol."));
        }
    }

    function flipSymbolArtwork(arrow, companion, atStart, horizontal) {
        if (companion) {
            var linkedScale = companion.property("ADBE Transform Group").property("ADBE Scale");
            var expression = linkedScale.expression;
            var result = companion.threeDLayer ? "[x, y, size];" : "[x, y];";
            if (companion.locked || expression.slice(-result.length) !== result) {
                throw new Error("Unlock the custom symbol and restore its Arrow Builder scale expression.");
            }
            var flip = horizontal ? "x = -x; // Arrow Builder horizontal flip\n" :
                "y = -y; // Arrow Builder vertical flip\n";
            linkedScale.expression = expression.indexOf(flip) < 0 ?
                expression.slice(0, -result.length) + flip + result : expression.replace(flip, "");
            return true;
        }

        var symbol = atStart && arrow.contents.property(START_SYMBOL);
        var contents = atStart ? (symbol && symbol.property(CONTENTS)) : arrow.headContents;
        var artwork = contents && contents.property(HEAD_ARTWORK);
        if (!artwork || artwork.matchName !== GROUP) {
            return false;
        }
        var scale = artwork.property(GROUP_TRANSFORM).property("ADBE Vector Scale");
        if (scale.expressionEnabled) {
            throw new Error("The symbol artwork has its own scale expression.");
        }
        var axis = horizontal ? 0 : 1;
        if (scale.numKeys) {
            for (var key = 1; key <= scale.numKeys; key++) {
                var keyed = scale.keyValue(key);
                keyed[axis] = -keyed[axis];
                scale.setValueAtKey(key, keyed);
            }
        } else {
            var value = scale.value;
            value[axis] = -value[axis];
            scale.setValue(value);
        }
        return true;
    }

    function flipEndpoint(atStart, horizontal) {
        var comp = app.project.activeItem;
        var layers = comp instanceof CompItem ? comp.selectedLayers : [];
        var flipped = false;
        var failures = [];
        app.beginUndoGroup(horizontal ? "Flip Symbol Horizontally" : "Flip Symbol Vertically");
        try {
            for (var i = 0; i < layers.length; i++) {
                var layer = layers[i];
                var arrow = !layer.locked && findArrow(layer);
                if (!arrow) {
                    continue;
                }
                try {
                    flipped = flipSymbolArtwork(arrow, customHeadLayer(layer, atStart), atStart, horizontal) || flipped;
                } catch (error) {
                    failures.push(layer.name + ": " + error.toString());
                }
            }
        } finally {
            app.endUndoGroup();
        }
        if (failures.length) {
            alert("Could not flip artwork on these layers:\n" + failures.join("\n"));
        } else if (!flipped) {
            alert("Select an unlocked Arrow Builder layer with artwork at the chosen endpoint.");
        }
    }

    function replaceArrowhead(layer, arrow, style, time) {
        var contents = arrow.headContents;
        var existing = contents.property(HEAD_ARTWORK);
        var grouped = existing && existing.matchName === GROUP;
        var paint = headPaint(grouped ? existing.property(CONTENTS) : contents);
        if (layer.locked || (!paint && contents.numProperties)) {
            throw new Error("The layer is locked or its head artwork could not be found.");
        }

        var firstOld = grouped ? existing.propertyIndex : 1;
        var lastOld = grouped ? firstOld : (paint ? paint.propertyIndex : 0);
        var shaftStroke = arrow.shaft.property("Shaft Stroke") || arrow.shaft.property(STROKE);
        var color = paint ? paint.property(paint.matchName === FILL ? FILL_COLOR : STROKE_COLOR).valueAtTime(time, false) :
            (shaftStroke ? shaftStroke.property(STROKE_COLOR).valueAtTime(time, false) : [1, 1, 1]);
        var attachment = grouped ? existing.property(GROUP_TRANSFORM).property(HEAD_POSITION).valueAtTime(time, false) :
            arrow.head.property("ADBE Vector Anchor").valueAtTime(time, false);
        var scale = 100;
        if (!layer.property("ADBE Effect Parade").property("Head - Size")) {
            var stroke = arrow.shaft.property(STROKE);
            var width = stroke ? stroke.property(STROKE_WIDTH).valueAtTime(time, false) : DEFAULT_STROKE_WIDTH;
            scale = width * BASE_HEAD_SCALE;
        }

        var replacementIndex = 0;
        var ready = false;
        try {
            var replacement = contents.addProperty(GROUP);
            replacementIndex = replacement.propertyIndex;
            addArtworkGroup(replacement, style, color, attachment, scale);
            ready = true;
            for (var i = lastOld; i >= firstOld; i--) {
                contents.property(i).remove();
            }
            var newArtwork = contents.property(replacementIndex - (lastOld - firstOld + 1));
            newArtwork.name = HEAD_ARTWORK;
            if (newArtwork.propertyIndex !== firstOld) {
                newArtwork.moveTo(firstOld);
            }
        } catch (error) {
            if (replacementIndex && !ready) {
                contents.property(replacementIndex).remove();
            }
            throw error;
        }
    }

    function removeKeys(property) {
        for (var key = property.numKeys; key > 0; key--) {
            property.removeKey(key);
        }
    }

    function writeLinearKeys(property, times, values) {
        property.expression = "";
        removeKeys(property);
        property.setValuesAtTimes(times, values);
        for (var i = 1; i <= property.numKeys; i++) {
            property.setInterpolationTypeAtKey(i, KeyframeInterpolationType.LINEAR, KeyframeInterpolationType.LINEAR);
        }
    }

    function animateShaft(trim, start, duration) {
        writeLinearKeys(trim.property(TRIM_END), [start, start + duration], [0, 100]);
    }

    function ensureTrim(arrow, trim) {
        if (!trim) {
            trim = arrow.shaft.addProperty(TRIM);
            trim.name = "Trim Paths";
        }
        return trim;
    }

    function restoreProgressLinks(arrow, trim, effects, headProgress, wipe, travel) {
        trim = ensureTrim(arrow, trim);
        var end = trim.property(TRIM_END);
        var position = arrow.head.property(HEAD_POSITION);
        var rotation = arrow.head.property(HEAD_ROTATION);
        removeKeys(end);
        removeKeys(position);
        removeKeys(rotation);
        ensureSlider(effects, END_OFFSET, 0);
        var expressions = headExpressions(arrow.reference, headProgress + " / 100", END_OFFSET);
        end.expression = (travel ? TRAVEL_END : PROGRESS) + ";";
        var trimStart = trim.property(TRIM_START);
        if (wipe || travel || trimStart.expression === WIPE_START + ";" ||
            trimStart.expression === TRAVEL_START + ";") {
            trimStart.expression = "";
            removeKeys(trimStart);
            trimStart.setValue(0);
            if (wipe || travel) {
                trimStart.expression = (travel ? TRAVEL_START : WIPE_START) + ";";
            }
        }
        position.expression = expressions.position;
        rotation.expression = expressions.rotation;
        var hasOpacity = effects.property("Head - Opacity");
        var opacity = travel ? (hasOpacity ? HEAD_OPACITY_CONTROL : "value;") :
            (hasOpacity ? HEAD_OPACITY_EXPRESSION : LEGACY_HEAD_OPACITY);
        arrow.head.property(HEAD_OPACITY).expression = (wipe ? WIPE_COMPLETE + " ? 0 : " : "") + opacity;
        var symbol = arrow.contents.property(START_SYMBOL);
        if (symbol) {
            linkStartMotion(arrow, symbol.property(GROUP_TRANSFORM), effects, wipe, travel);
        }
        return trim;
    }

    function removeGroupKeys(group, time) {
        if (!group) {
            return;
        }
        for (var i = 1; i <= group.numProperties; i++) {
            var child = group.property(i);
            if (child.propertyType !== PropertyType.PROPERTY) {
                removeGroupKeys(child, time);
            } else if (child.numKeys > 0) {
                var value = child.valueAtTime(time, true);
                removeKeys(child);
                child.setValue(value);
            }
        }
    }

    function setAnimationDirection(arrow, reverse) {
        var path = arrow.shaft.property("Shaft Path").property(PATH);
        if (!reverse) {
            if (path.expression === REVERSE_PATH_EXPRESSION) {
                path.expression = "";
            }
            return;
        }

        if (path.expression && path.expression !== REVERSE_PATH_EXPRESSION) {
            throw new Error("The shaft path already has a custom expression.");
        }
        if (!path.canSetExpression) {
            throw new Error("This shaft path cannot be reversed with an expression.");
        }
        var previous = path.expression;
        var wasEnabled = path.expressionEnabled;
        path.expression = REVERSE_PATH_EXPRESSION;
        path.expressionEnabled = true;
        if (path.expressionError) {
            var error = path.expressionError;
            path.expression = previous;
            if (previous) {
                path.expressionEnabled = wasEnabled;
            }
            throw new Error(error);
        }
    }

    function animateArrow(action, name, delayFrames, remaining, duration, reverse) {
        var comp = app.project.activeItem;
        var selection = comp instanceof CompItem ? comp.selectedLayers : [];
        var arrows = [];
        for (var i = 0; i < selection.length; i++) {
            var layer = selection[i];
            if (layer.locked || layer.matchName !== "ADBE Vector Layer") {
                continue;
            }
            var arrow = findArrow(layer);
            if (arrow) {
                arrows.push({layer: layer, arrow: arrow});
            }
        }

        if (!arrows.length) {
            alert("Select one or more unlocked Arrow Builder layers in the active composition.");
            return;
        }

        var failures = [];
        app.beginUndoGroup(name);
        try {
            for (i = 0; i < arrows.length; i++) {
                var entry = arrows[i];
                try {
                    migrateControls(entry.layer);
                    if (action !== "reset") {
                        setAnimationDirection(entry.arrow, reverse);
                    }
                    applyArrowAnimation(entry.layer, entry.arrow, action, (delayFrames || 0) * comp.frameDuration,
                        remaining, duration);
                    orderControls(entry.layer);
                } catch (error) {
                    failures.push(entry.layer.name + ": " + error.toString());
                }
            }
        } finally {
            app.endUndoGroup();
        }
        if (failures.length) {
            alert(name + " could not finish on these layers:\n" + failures.join("\n"));
        }
    }

    function applyArrowAnimation(layer, arrow, action, delay, remaining, duration) {
        var trim = arrow.shaft.property(TRIM);
        var effects = layer.property("ADBE Effect Parade");
        var progress = effects.property("Progress").property(1);
        var start = layer.inPoint;
        var travel = action === "travel" || action === "segment" || (action === "reset" && isTraveling(arrow));
        if (action === "reset") {
            removeGroupKeys(layer, start);
            // Layer transforms and shape contents are named groups.
            removeGroupKeys(layer.property("ADBE Transform Group"), start);
            removeGroupKeys(layer.property("ADBE Root Vectors Group"), start);
            removeGroupKeys(effects, start);
        }

        progress.expression = "";
        removeKeys(progress);
        progress.setValue(travel ? 0 : 100);
        var headProgress = effects.property(HEAD_PROGRESS_CONTROL);
        if (action === "head" && !headProgress) {
            headProgress = effects.addProperty("ADBE Slider Control");
            headProgress.name = HEAD_PROGRESS_CONTROL;
        }

        if (headProgress) {
            var headSlider = headProgress.property(1);
            if (action === "head") {
                writeLinearKeys(headSlider, [start, start + duration], [0, 100]);
            } else {
                headSlider.expression = "";
                removeKeys(headSlider);
                headSlider.setValue(100);
            }
        }
        var headDriver = action === "head" ? 'clamp(effect("' + HEAD_PROGRESS_CONTROL + '")(1), 0, 100)' : PROGRESS;
        var wipe = action === "tail" || action === "both";
        if (wipe) {
            ensureSlider(effects, SHAFT_REMAINING_CONTROL, 0);
            var remainingSlider = effects.property(SHAFT_REMAINING_CONTROL).property(1);
            remainingSlider.expression = "";
            removeKeys(remainingSlider);
            remainingSlider.setValue(remaining);
            ensureSlider(effects, TAIL_PROGRESS_CONTROL, 0);
            var tailStart = start + delay;
            writeLinearKeys(effects.property(TAIL_PROGRESS_CONTROL).property(1), [tailStart, tailStart + duration], [0, 100]);
        } else {
            var tail = effects.property(TAIL_PROGRESS_CONTROL);
            if (tail) {
                var tailSlider = tail.property(1);
                tailSlider.expression = "";
                removeKeys(tailSlider);
                tailSlider.setValue(0);
            }
        }
        if (travel) {
            ensureSlider(effects, SHAFT_LENGTH_CONTROL, 100);
            headDriver = TRAVEL_END;
        }
        trim = restoreProgressLinks(arrow, trim, effects, headDriver, wipe, travel);

        if (action === "progress" || action === "both" || action === "travel") {
            writeLinearKeys(effects.property("Progress").property(1), [start, start + duration], [0, 100]);
        } else if (action === "shaft") {
            animateShaft(trim, start, duration);
        }
    }

    function setSegmentLength(layer, arrow, length) {
        var effects = layer.property("ADBE Effect Parade");
        ensureSlider(effects, SHAFT_LENGTH_CONTROL, 100);
        var slider = effects.property(SHAFT_LENGTH_CONTROL).property(1);
        slider.expression = "";
        removeKeys(slider);
        slider.setValue(length);
        if (!isTraveling(arrow)) {
            applyArrowAnimation(layer, arrow, "segment");
        }
    }

    function applySelectedLength(length) {
        var comp = app.project.activeItem;
        var layers = comp instanceof CompItem ? comp.selectedLayers : [];
        var applied = false;
        var failures = [];
        app.beginUndoGroup("Set Arrow Length");
        try {
            for (var i = 0; i < layers.length; i++) {
                var layer = layers[i];
                var arrow = !layer.locked && findArrow(layer);
                if (!arrow) {
                    continue;
                }
                try {
                    migrateControls(layer);
                    setSegmentLength(layer, arrow, length);
                    orderControls(layer);
                    applied = true;
                } catch (error) {
                    failures.push(layer.name + ": " + error.toString());
                }
            }
        } finally {
            app.endUndoGroup();
        }
        if (failures.length) {
            alert("Could not set length on these layers:\n" + failures.join("\n"));
        } else if (!applied) {
            alert("Select an unlocked Arrow Builder layer to set its length.");
        }
    }

    function addArrowLayer(comp, source, path, shape, time, name, style, stroke, rigs) {
        var rig = comp.layers.addShape();
        rigs.push(rig);
        rig.name = name;
        if (rigs.length === 1) {
            rig.moveBefore(source);
        } else {
            rig.moveAfter(rigs[rigs.length - 2]);
        }
        rig.threeDLayer = source.threeDLayer;
        rig.setParentWithJump(source);
        var transform = rig.property("ADBE Transform Group");
        var origin = rig.threeDLayer ? [0, 0, 0] : [0, 0];
        transform.property("ADBE Anchor Point").setValue(origin);
        transform.property("ADBE Position").setValue(origin);

        var progress = rig.property("ADBE Effect Parade").addProperty("ADBE Slider Control");
        progress.name = "Progress";
        progress.property(1).setValue(100);
        var size = rig.property("ADBE Effect Parade").addProperty("ADBE Slider Control");
        size.name = "Head - Size";
        size.property(1).setValue(100);

        addRigContents(rig.property("ADBE Root Vectors Group"), path, shape, time, style, stroke,
            rig.property("ADBE Effect Parade"));
    }

    function buildArrow(style, atStart, length) {
        var comp = app.project.activeItem;
        if (!(comp instanceof CompItem)) {
            alert("Select shape layers or open Bézier paths in the active composition.");
            return;
        }

        var selection = comp.selectedLayers;
        var sources = [];
        var replacements = [];
        var time = comp.time;
        var customSource = style === CUSTOM_HEAD_STYLE ? chooseCustomHead(comp) : null;
        if (style === CUSTOM_HEAD_STYLE && !customSource) {
            return;
        }
        for (var i = 0; i < selection.length; i++) {
            var source = selection[i];
            if (source.matchName !== "ADBE Vector Layer" ||
                (customSource && source.id === customSource.id)) {
                continue;
            }

            var explicit = selectedPaths(source);
            var arrow = !explicit.length && findArrow(source);
            if (arrow) {
                replacements.push({layer: source, arrow: arrow});
                continue;
            }

            var all = [];
            collectPaths(source.property("ADBE Root Vectors Group"), all);
            var paths = [];
            // Build from the bottom of Contents, regardless of selection order.
            for (var j = all.length - 1; j >= 0; j--) {
                var path = all[j];
                if (!path || (explicit.length && !containsPath(explicit, path))) {
                    continue;
                }
                var shape = path.valueAtTime(time, false);
                if (!shape.closed && shape.vertices.length >= 2) {
                    paths.push({path: path, shape: shape, stroke: sourceStroke(path, time)});
                }
            }
            if (paths.length) {
                sources.push({layer: source, paths: paths, hideLayer: paths.length === all.length,
                    wasEnabled: source.enabled, hiddenPaths: [], layerHidden: false});
            }
        }

        if (!sources.length && !replacements.length) {
            alert("Select shape layers or open Bézier paths with at least two vertices.");
            return;
        }

        var batch = {comp: comp, rigs: [], sources: sources};
        var originalsVisible = false;
        var replacementFailures = [];
        var installedCustomHead = false;
        app.beginUndoGroup(sources.length ? "Build Arrows" : "Replace Arrowheads");
        try {
            for (i = 0; i < sources.length; i++) {
                var entry = sources[i];
                for (j = 0; j < entry.paths.length; j++) {
                    var item = entry.paths[j];
                    var number = batch.rigs.length + 1;
                    var suffix = number < 10 ? "0" + number : String(number);
                    var name = entry.layer.name + "_" + (customSource ? "Custom" : style) + "_" + suffix;
                    addArrowLayer(comp, entry.layer, item.path, item.shape, time, name,
                        (customSource || atStart) ? null : style, item.stroke, batch.rigs);
                    if (atStart || customSource) {
                        var rig = batch.rigs[batch.rigs.length - 1];
                        var newArrow = findArrow(rig);
                        if (atStart) {
                            applyStartSymbol(rig, newArrow, style, time, customSource);
                        } else {
                            installCustomHead(rig, newArrow, customSource);
                        }
                        installedCustomHead = installedCustomHead || !!customSource;
                    }
                    var builtRig = batch.rigs[batch.rigs.length - 1];
                    if (length < 100) {
                        setSegmentLength(builtRig, findArrow(builtRig), length);
                    }
                    orderControls(builtRig);
                }
            }

            for (i = 0; i < sources.length; i++) {
                entry = sources[i];
                if (entry.hideLayer && !entry.layer.locked) {
                    entry.layer.enabled = false;
                    entry.layerHidden = true;
                } else if (entry.wasEnabled) {
                    for (j = 0; j < entry.paths.length; j++) {
                        var group = entry.paths[j].path.parentProperty;
                        if (group.enabled && group.canSetEnabled && !entry.layer.locked) {
                            group.enabled = false;
                            entry.hiddenPaths.push(group);
                        } else if (group.enabled) {
                            originalsVisible = true;
                        }
                    }
                }
            }

            if (batch.rigs.length) {
                for (i = 0; i < selection.length; i++) {
                    selection[i].selected = false;
                }
                for (i = 0; i < batch.rigs.length; i++) {
                    batch.rigs[i].selected = true;
                }
                lastBuild = batch;
                setDeleteLastEnabled(true);
            }

            for (i = 0; i < replacements.length; i++) {
                var replacement = replacements[i];
                try {
                    if (replacement.layer.locked) {
                        throw new Error("Unlock the arrow layer first.");
                    }
                    migrateControls(replacement.layer);
                    if (!atStart) {
                        var endPosition = replacement.arrow.head.property(HEAD_POSITION);
                        var priorExpression = endPosition.expression;
                        var priorPosition = "path.pointOnPath(progress);";
                        if (priorExpression.slice(-priorPosition.length) === priorPosition) {
                            ensureSlider(replacement.layer.property("ADBE Effect Parade"), END_OFFSET, 0);
                            endPosition.expression = priorExpression.slice(0, -priorPosition.length) +
                                offsetPositionExpression(END_OFFSET);
                        }
                    }
                    if (atStart) {
                        applyStartSymbol(replacement.layer, replacement.arrow, style, time, customSource);
                        installedCustomHead = installedCustomHead || !!customSource;
                    } else if (customSource) {
                        installCustomHead(replacement.layer, replacement.arrow, customSource);
                        installedCustomHead = true;
                    } else {
                        var customHead = customHeadLayer(replacement.layer);
                        if (customHead && customHead.locked) {
                            throw new Error("Unlock the existing custom arrowhead layer first.");
                        }
                        replaceArrowhead(replacement.layer, replacement.arrow, style, time);
                        if (customHead) {
                            customHead.remove();
                        }
                    }
                    orderControls(replacement.layer);
                } catch (error) {
                    replacementFailures.push(replacement.layer.name + ": " + error.toString());
                }
            }
            if (installedCustomHead && customSource.enabled) {
                var wasLocked = customSource.locked;
                try {
                    customSource.locked = false;
                    customSource.enabled = false;
                } finally {
                    customSource.locked = wasLocked;
                }
            }
            if (!batch.rigs.length) {
                for (i = 0; i < selection.length; i++) {
                    if (isValid(selection[i])) {
                        selection[i].selected = true;
                    }
                }
            }
        } catch (error) {
            removeBuild(batch);
            alert("Arrow Builder could not finish.\n" + error.toString());
            return;
        } finally {
            app.endUndoGroup();
        }
        if (replacementFailures.length) {
            alert("Arrow Builder could not replace these heads:\n" + replacementFailures.join("\n"));
        }
        if (originalsVisible) {
            alert("Some source paths could not be hidden individually and are still visible under their arrows.");
        }
    }

    function removeBuild(batch) {
        for (var i = batch.rigs.length - 1; i >= 0; i--) {
            if (isValid(batch.rigs[i])) {
                var companion = customHeadLayer(batch.rigs[i]);
                if (companion) {
                    companion.locked = false;
                    companion.remove();
                }
                var customStart = customHeadLayer(batch.rigs[i], true);
                if (customStart) {
                    customStart.locked = false;
                    customStart.remove();
                }
                batch.rigs[i].remove();
            }
        }
        for (i = 0; i < batch.sources.length; i++) {
            var entry = batch.sources[i];
            if (entry.layerHidden && isValid(entry.layer)) {
                entry.layer.enabled = entry.wasEnabled;
            }
            for (var j = 0; j < entry.hiddenPaths.length; j++) {
                if (isValid(entry.hiddenPaths[j])) {
                    entry.hiddenPaths[j].enabled = true;
                }
            }
        }
    }

    function deleteLastArrow() {
        if (!lastBuild) {
            return;
        }
        var batch = lastBuild;
        app.beginUndoGroup("Delete Last Build");
        try {
            removeBuild(batch);
            lastBuild = null;
            setDeleteLastEnabled(false);
            if (isValid(batch.comp) && app.project.activeItem instanceof CompItem &&
                app.project.activeItem.id === batch.comp.id) {
                var selection = batch.comp.selectedLayers;
                for (var i = 0; i < selection.length; i++) {
                    selection[i].selected = false;
                }
                for (i = 0; i < batch.sources.length; i++) {
                    var entry = batch.sources[i];
                    if (isValid(entry.layer)) {
                        entry.layer.selected = true;
                        for (var j = 0; j < entry.paths.length; j++) {
                            if (isValid(entry.paths[j].path)) {
                                entry.paths[j].path.selected = true;
                            }
                        }
                    }
                }
            }
        } catch (error) {
            alert("Arrow Builder could not fully delete the last build.\n" + error.toString());
        } finally {
            app.endUndoGroup();
        }
    }

    function drawHeadIcon(button, artwork, selected) {
        var graphics = button.graphics;
        var width = button.size.width;
        var height = button.size.height;
        var brushType = graphics.BrushType.SOLID_COLOR;
        var penType = graphics.PenType.SOLID_COLOR;
        var foreground = [0.94, 0.94, 0.94, 1];
        graphics.newPath();
        graphics.rectPath(0, 0, width, height);
        graphics.fillPath(graphics.newBrush(brushType, selected ? [0.16, 0.32, 0.48, 1] : [0.24, 0.24, 0.24, 1]));
        graphics.strokePath(graphics.newPen(penType, selected ? [0.48, 0.74, 1, 1] : [0.38, 0.38, 0.38, 1], 1));

        var brush = graphics.newBrush(brushType, foreground);
        if (!artwork) {
            // A small outlined artwork tile with a plus for the custom source.
            var left = width / 2 - 8;
            var top = height / 2 - 7;
            var pen = graphics.newPen(penType, foreground, 1.5);
            graphics.newPath();
            graphics.rectPath(left, top, 16, 14);
            graphics.moveTo(left + 4, top + 7);
            graphics.lineTo(left + 12, top + 7);
            graphics.moveTo(left + 8, top + 3);
            graphics.lineTo(left + 8, top + 11);
            graphics.strokePath(pen);
            return;
        }

        var scale = Math.min(16, height - 8);
        if (artwork.ellipse) {
            graphics.newPath();
            graphics.ellipsePath((width - scale) / 2, (height - scale) / 2, scale, scale);
            graphics.fillPath(brush);
            return;
        }
        var minX = artwork.paths[0][0][0];
        var maxX = minX;
        for (var i = 0; i < artwork.paths.length; i++) {
            for (var j = 0; j < artwork.paths[i].length; j++) {
                minX = Math.min(minX, artwork.paths[i][j][0]);
                maxX = Math.max(maxX, artwork.paths[i][j][0]);
            }
        }
        scale = Math.min(scale, (width - 8) / Math.max(1, maxX - minX));
        var x = (width - (minX + maxX) * scale) / 2;
        var y = height / 2;
        var strokePen = artwork.strokeWidth && graphics.newPen(penType, foreground, artwork.strokeWidth * scale);
        // Fill compound artwork together so windows and handle cutouts stay transparent.
        graphics.newPath();
        for (i = 0; i < artwork.paths.length; i++) {
            var vertices = artwork.paths[i];
            var inTangents = artwork.pathInTangents ? artwork.pathInTangents[i] : artwork.inTangents;
            var outTangents = artwork.pathOutTangents ? artwork.pathOutTangents[i] : artwork.outTangents;
            graphics.moveTo(x + vertices[0][0] * scale, y + vertices[0][1] * scale);
            var segments = artwork.closed ? vertices.length : vertices.length - 1;
            for (j = 0; j < segments; j++) {
                var next = (j + 1) % vertices.length;
                var end = vertices[next];
                if (!inTangents) {
                    graphics.lineTo(x + end[0] * scale, y + end[1] * scale);
                    continue;
                }
                // ScriptUI paths use line segments, so sample each cubic curve.
                var start = vertices[j];
                var outgoing = outTangents[j];
                var incoming = inTangents[next];
                for (var step = 1; step <= 8; step++) {
                    var t = step / 8;
                    var u = 1 - t;
                    var from = u * u * u + 3 * u * u * t;
                    var to = t * t * t + 3 * u * t * t;
                    var px = from * start[0] + to * end[0] +
                        3 * u * t * (u * outgoing[0] + t * incoming[0]);
                    var py = from * start[1] + to * end[1] +
                        3 * u * t * (u * outgoing[1] + t * incoming[1]);
                    graphics.lineTo(x + px * scale, y + py * scale);
                }
            }
            if (artwork.closed) {
                graphics.closePath();
            }
        }
        if (strokePen) {
            graphics.strokePath(strokePen);
        } else {
            graphics.fillPath(brush);
        }
    }

    function selectedEditArrows() {
        var comp = app.project.activeItem;
        var layers = comp instanceof CompItem ? comp.selectedLayers : [];
        var arrows = [];
        for (var i = 0; i < layers.length; i++) {
            var layer = layers[i];
            var arrow = !layer.locked && layer.matchName === "ADBE Vector Layer" && findArrow(layer);
            if (arrow) {
                arrows.push({layer: layer, arrow: arrow, time: comp.time});
            }
        }
        return arrows;
    }

    function editSelectedArrows(label, edit) {
        var arrows = selectedEditArrows();
        var failures = [];
        if (!arrows.length) {
            editStatus.text = "Select an unlocked Arrow Builder layer.";
            return;
        }
        app.beginUndoGroup("Edit " + label);
        try {
            for (var i = 0; i < arrows.length; i++) {
                var entry = arrows[i];
                try {
                    migrateControls(entry.layer);
                    edit(entry);
                } catch (error) {
                    failures.push(entry.layer.name + ": " + error.toString());
                }
            }
        } finally {
            app.endUndoGroup();
        }
        editStatus.text = failures.length ? failures[0] : "";
        editStatus.helpTip = failures.join("\n");
    }

    function editShaftStroke(entry) {
        return entry.arrow.shaft.property("Shaft Stroke") || entry.arrow.shaft.property(STROKE);
    }

    function writeEditValue(property, value, time) {
        if (!property) {
            throw new Error("This control is unavailable on the selected arrow.");
        }
        if (property.canSetExpression && property.expressionEnabled) {
            throw new Error("This property is controlled by an expression.");
        }
        if (property.numKeys) {
            property.setValueAtTime(time, value);
        } else {
            property.setValue(value);
        }
    }

    function editEffect(entry, name) {
        var effects = entry.layer.property("ADBE Effect Parade");
        var control = effects.property(name);
        if (!control) {
            for (var i = 0; i < CONTROL_NAMES.length; i++) {
                var aliases = CONTROL_NAMES[i];
                if (aliases[1] === name) {
                    control = (aliases[2] && effects.property(aliases[2])) ||
                        (aliases[0] && effects.property(aliases[0]));
                    break;
                }
            }
        }
        return control && control.property(1);
    }

    function shaftEditProperty(matchName, controlName) {
        return function (entry) {
            return (controlName && editEffect(entry, controlName)) || editShaftStroke(entry).property(matchName);
        };
    }

    function updateExistingTaperScale(entry, stroke) {
        var reference = entry.arrow.reference + '.content("Shaft").content(' + stroke.propertyIndex + ')';
        var tail = entry.arrow.contents.property(START_SYMBOL);
        var transforms = [entry.arrow.head, tail && tail.property(GROUP_TRANSFORM)];
        var ends = ["End", "Start"];
        var sizeControls = ["Head - Size", "Tail - Size"];
        var result = "[size, size];";
        for (var i = 0; i < transforms.length; i++) {
            var scale = transforms[i] && transforms[i].property("ADBE Vector Scale");
            if (scale && scale.expressionEnabled && scale.expression.slice(-result.length) === result &&
                scale.expression.indexOf('effect("' + sizeControls[i] + '")') !== -1) {
                scale.expression = scale.expression.slice(0, -result.length) + taperScaleResult(reference, ends[i]);
            }
        }
    }

    function taperEditProperty(matchName) {
        return function (entry, writing) {
            var stroke = editShaftStroke(entry);
            var taper = stroke.property("ADBE Vector Stroke Taper");
            if (!taper) {
                return null;
            }
            var units = taper.property("ADBE Vector Taper Length Units");
            // Percentage is the first Length Units option.
            if (units.valueAtTime(entry.time, false) !== 1) {
                if (!writing) {
                    return null;
                }
                writeEditValue(units, 1, entry.time);
            }
            if (writing) {
                updateExistingTaperScale(entry, stroke);
            }
            return taper.property(matchName);
        };
    }

    var panel = host instanceof Panel ? host : new Window(
        "palette", "Arrow Builder", undefined, {resizeable: true}
    );
    panel.orientation = "column";
    panel.alignChildren = ["fill", "top"];
    var tabs = panel.add("tabbedpanel");
    tabs.alignment = ["fill", "fill"];
    var buildTab = tabs.add("tab", undefined, "Build");
    var editTab = tabs.add("tab", undefined, "Edit");
    var animationTab = tabs.add("tab", undefined, "Animate");
    buildTab.orientation = editTab.orientation = animationTab.orientation = "column";
    buildTab.alignChildren = editTab.alignChildren = animationTab.alignChildren = ["fill", "top"];
    tabs.selection = buildTab;

    var iconWidth = 42;
    var gridSpacing = 4;
    var gridMargin = 8;
    var columnGap = 16;
    var endpointRow = buildTab.add("group");
    endpointRow.spacing = columnGap;
    var endpointControls = endpointRow.add("group");
    endpointControls.preferredSize.width = 3 * iconWidth + 2 * gridSpacing + 2 * gridMargin;
    endpointControls.add("statictext", undefined, "Apply to");
    var endpoint = endpointControls.add("dropdownlist", undefined, ["Tail", "Head"]);
    endpoint.selection = 1;

    function addFlipButton(row, horizontal, fixedTail) {
        var button = row.add("button", undefined, "");
        button.preferredSize = [32, 26];
        button.helpTip = horizontal ? "Flip symbol horizontally" : "Flip symbol vertically";
        button.onDraw = function () {
            var g = button.graphics;
            var x = button.size.width / 2;
            var y = button.size.height / 2;
            var ink = [0.94, 0.94, 0.94, 1];
            g.drawOSControl();
            g.newPath();
            g.moveTo(x + (horizontal ? 0 : -9), y + (horizontal ? -9 : 0));
            g.lineTo(x + (horizontal ? 0 : 9), y + (horizontal ? 9 : 0));
            g.strokePath(g.newPen(g.PenType.SOLID_COLOR, ink, 1));
            g.newPath();
            for (var direction = -1; direction <= 1; direction += 2) {
                if (horizontal) {
                    g.moveTo(x + direction * 2, y);
                    g.lineTo(x + direction * 9, y - 5);
                    g.lineTo(x + direction * 9, y + 5);
                } else {
                    g.moveTo(x, y + direction * 2);
                    g.lineTo(x - 5, y + direction * 9);
                    g.lineTo(x + 5, y + direction * 9);
                }
                g.closePath();
            }
            g.fillPath(g.newBrush(g.BrushType.SOLID_COLOR, ink));
        };
        button.onClick = function () {
            flipEndpoint(typeof fixedTail === "boolean" ? fixedTail : endpoint.selection.index === 0, horizontal);
        };
    }

    var flipControls = endpointRow.add("group");
    flipControls.spacing = gridSpacing;
    addFlipButton(flipControls, true);
    addFlipButton(flipControls, false);

    var selectedStyle = DEFAULT_HEAD_STYLE;
    var selectedButton = null;

    function addHeadButton(row, style) {
        var button = row.add("button", undefined, "");
        button.preferredSize = [iconWidth, 30];
        button.maximumSize.width = iconWidth;
        button.alignment = ["fill", "fill"];
        button.helpTip = style;
        var artwork = style === CUSTOM_HEAD_STYLE ? null : headArtwork(style);
        button.onDraw = function () {
            drawHeadIcon(button, artwork, selectedStyle === style);
        };
        button.onClick = function () {
            if (selectedButton === button) {
                return;
            }
            var previous = selectedButton;
            selectedStyle = style;
            selectedButton = button;
            // Invalidate each control so the selection highlight repaints in docked panels.
            previous.visible = false;
            previous.visible = true;
            button.visible = false;
            button.visible = true;
            button.active = true;
        };
        if (style === DEFAULT_HEAD_STYLE) {
            selectedButton = button;
        }
    }

    function addStyleGrid(parent, title, styles) {
        var group = parent.add("panel", undefined, title);
        group.orientation = "column";
        group.margins = [gridMargin, 16, gridMargin, gridMargin];
        group.alignChildren = ["left", "top"];
        var row;
        for (var i = 0; i < styles.length; i++) {
            if (i % 3 === 0) {
                row = group.add("group");
                row.spacing = gridSpacing;
                row.margins = 0;
            }
            addHeadButton(row, styles[i]);
        }
    }

    var styleGroups = buildTab.add("group");
    styleGroups.orientation = "row";
    styleGroups.alignChildren = ["left", "top"];
    styleGroups.spacing = columnGap;
    addStyleGrid(styleGroups, "Head Designs", HEAD_STYLES.concat([CUSTOM_HEAD_STYLE]));
    addStyleGrid(styleGroups, "Tail Designs", START_STYLES);
    function addNumberField(row, label, initial, min, max, readCurrent, wholeNumber) {
        var input = row.add("group");
        input.spacing = 2;
        var field = input.add("edittext", undefined, initial);
        field.characters = 5;
        var buttons = input.add("group");
        buttons.orientation = "column";
        buttons.spacing = 0;

        function addStepButton(direction) {
            var button = buttons.add("button", undefined, "");
            button.preferredSize = button.minimumSize = button.maximumSize = [17, 13];
            button.helpTip = (direction > 0 ? "Increase " : "Decrease ") + label + ". Shift-click steps by 10.";
            button.onDraw = function () {
                var g = button.graphics;
                var x = button.size.width / 2;
                var y = button.size.height / 2;
                g.drawOSControl();
                g.newPath();
                g.moveTo(x, y - direction * 3);
                g.lineTo(x - 4, y + direction * 2);
                g.lineTo(x + 4, y + direction * 2);
                g.closePath();
                g.fillPath(g.newBrush(g.BrushType.SOLID_COLOR, [0.94, 0.94, 0.94, 1]));
            };
            button.onClick = function () {
                var current = field.text.replace(/\s/g, "") ? Number(field.text) : NaN;
                if (!isFinite(current)) {
                    current = readCurrent ? readCurrent() : Number(initial);
                }
                if (!isFinite(current)) {
                    current = 0;
                }
                var step = ScriptUI.environment.keyboardState.shiftKey ? 10 : 1;
                var next = (wholeNumber ? Math.round(current) : current) + direction * step;
                field.text = formatEditNumber(Math.max(min, Math.min(max, next)));
                if (field.onChanging) {
                    field.onChanging();
                }
            };
        }

        addStepButton(1);
        addStepButton(-1);
        return field;
    }

    function readLength(field) {
        var length = Number(field.text);
        if (!isFinite(length) || length < 0.01 || length > 100) {
            alert("Enter a length between 0.01 and 100 percent.");
            return null;
        }
        return length;
    }

    function addLengthControls(tab) {
        var row = tab.add("group");
        row.add("statictext", undefined, "Length (%)");
        var field = addNumberField(row, "length", "100", 0.01, 100);
        var button = row.add("button", undefined, "Apply Length");
        button.helpTip = "Set the length of selected arrows. Use Animate Travel to move the segment.";
        button.onClick = function () {
            var length = readLength(field);
            if (length !== null) {
                applySelectedLength(length);
            }
        };
        return field;
    }

    var lengthField = addLengthControls(buildTab);
    var build = buildTab.add("button", undefined, "Build Arrow");
    build.helpTip = "Select shape layers or open Bézier paths to build one arrow per path. Select Arrow Builder layers to replace their heads.";
    build.onClick = function () {
        var length = readLength(lengthField);
        if (length !== null) {
            buildArrow(selectedStyle, endpoint.selection.index === 0, length);
        }
    };
    var removeRow = buildTab.add("group");
    removeRow.alignChildren = ["fill", "center"];
    var removeStart = removeRow.add("button", undefined, "Remove Tail");
    var removeEnd = removeRow.add("button", undefined, "Remove Head");
    removeStart.preferredSize = removeEnd.preferredSize = [112, 26];
    removeStart.onClick = function () {
        removeEndpoint(true);
    };
    removeEnd.onClick = function () {
        removeEndpoint(false);
    };

    var editLength = addLengthControls(editTab);
    var editStatus = editTab.add("statictext", undefined, "", {truncate: "end"});
    var editReaders = [];

    function addEditSection(parent, label) {
        var section = parent.add("panel", undefined, label);
        section.alignChildren = ["left", "top"];
        section.spacing = 3;
        section.margins = [8, 15, 8, 6];
        return section;
    }

    function formatEditNumber(value) {
        return String(Math.round(value * 1000) / 1000);
    }

    function addEditField(row, label, propertyFor, min, max, color) {
        row.add("statictext", undefined, label);
        var field;
        if (color) {
            field = row.add("edittext", undefined, "");
            field.characters = 7;
        } else {
            field = addNumberField(row, label, "", min, max, function () {
                var entry = selectedEditArrows()[0];
                var property = entry && propertyFor(entry, false);
                return property ? property.valueAtTime(entry.time, false) : 0;
            });
        }
        var appliedText;
        field.onChanging = field.onChange = function () {
            var raw = field.text;
            if (raw === appliedText) {
                return;
            }
            var value;
            if (color) {
                if (!/^#?[0-9a-f]{6}$/i.test(raw)) {
                    return;
                }
                var hex = parseInt(raw.replace("#", ""), 16);
                value = [(hex >> 16) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255, 1];
            } else {
                value = Number(raw);
                if (!/^[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)$/.test(raw) ||
                    !isFinite(value) || value < min || value > max) {
                    return;
                }
            }
            appliedText = raw;
            editSelectedArrows(label, function (entry) {
                writeEditValue(propertyFor(entry, true), value, entry.time);
            });
        };
        editReaders.push(function (entry) {
            var property = entry && propertyFor(entry, false);
            if (!property) {
                field.text = "";
            } else {
                var value = property.valueAtTime(entry.time, false);
                if (color) {
                    var rgb = "";
                    for (var i = 0; i < 3; i++) {
                        var channel = Math.round(Math.max(0, Math.min(1, value[i])) * 255).toString(16);
                        rgb += channel.length === 1 ? "0" + channel : channel;
                    }
                    field.text = "#" + rgb;
                } else {
                    field.text = formatEditNumber(value);
                }
            }
            appliedText = null;
        });
        return field;
    }

    function addEditMenu(row, label, choices, propertyFor) {
        row.add("statictext", undefined, label);
        var menu = row.add("dropdownlist", undefined, choices);
        menu.onChange = function () {
            if (menu.selection) {
                var index = menu.selection.index + 1;
                editSelectedArrows(label, function (entry) {
                    writeEditValue(propertyFor(entry), index, entry.time);
                });
            }
        };
        editReaders.push(function (entry) {
            var prop = entry && propertyFor(entry);
            menu.selection = prop ? prop.valueAtTime(entry.time, false) - 1 : null;
        });
    }

    var shaftPanel = addEditSection(editTab, "Shaft");
    var shaftRow = shaftPanel.add("group");
    addEditField(shaftRow, "Width", shaftEditProperty(STROKE_WIDTH), 0, Infinity);
    addEditField(shaftRow, "Opacity %", shaftEditProperty("ADBE Vector Stroke Opacity", "Shaft - Opacity"), 0, 100);
    addEditField(shaftPanel.add("group"), "Color", shaftEditProperty(STROKE_COLOR), 0, 0, true);
    var capRow = shaftPanel.add("group");
    addEditMenu(capRow, "Cap", ["Butt", "Round", "Projecting"],
        shaftEditProperty("ADBE Vector Stroke Line Cap", "Shaft - Cap"));
    addEditMenu(capRow, "Join", ["Miter", "Round", "Bevel"],
        shaftEditProperty("ADBE Vector Stroke Line Join", "Shaft - Join"));

    var taperPanel = addEditSection(editTab, "Taper (%)");
    var taperColumns = taperPanel.add("group");
    taperColumns.alignChildren = ["left", "top"];
    var taperEnds = ["Start", "End"];
    for (var taperIndex = 0; taperIndex < taperEnds.length; taperIndex++) {
        var taperEnd = taperEnds[taperIndex];
        var taperColumn = taperColumns.add("group");
        taperColumn.orientation = "column";
        taperColumn.alignChildren = ["left", "top"];
        taperColumn.add("statictext", undefined, taperEnd);
        addEditField(taperColumn.add("group"), "Length", taperEditProperty("ADBE Vector Taper " + taperEnd + " Length"), 0, 100);
        addEditField(taperColumn.add("group"), "Width", taperEditProperty("ADBE Vector Taper " + taperEnd + " Width"), 0, 100);
    }

    function addSymbolEditPanel(row, name, atStart) {
        var section = addEditSection(row, name);
        var labels = ["Size", "Opacity", "Offset"];
        for (var i = 0; i < labels.length; i++) {
            addSymbolEditField(section, name, labels[i]);
        }
        var flips = section.add("group");
        addFlipButton(flips, true, atStart);
        addFlipButton(flips, false, atStart);
    }

    function addSymbolEditField(section, name, label) {
        var offset = label === "Offset";
        addEditField(section.add("group"), label + (offset ? "" : " %"), function (entry) {
            return editEffect(entry, name + " - " + label);
        }, offset ? -Infinity : 0, label === "Opacity" ? 100 : Infinity);
    }

    var symbolEdits = editTab.add("group");
    symbolEdits.alignChildren = ["fill", "top"];
    addSymbolEditPanel(symbolEdits, "Head", false);
    addSymbolEditPanel(symbolEdits, "Tail", true);

    function refreshEditControls() {
        var arrows = selectedEditArrows();
        var entry = arrows[0];
        editStatus.text = !entry ? "Select an Arrow Builder layer." :
            (arrows.length > 1 ? "Showing first arrow; edits affect all selected." : "");
        var length = entry && editEffect(entry, SHAFT_LENGTH_CONTROL);
        editLength.text = length ? formatEditNumber(length.valueAtTime(entry.time, false)) : "100";
        for (var i = 0; i < editReaders.length; i++) {
            editReaders[i](entry);
        }
    }

    var refreshEdit = editTab.add("button", undefined, "Read Selection");
    refreshEdit.onClick = refreshEditControls;
    tabs.onChange = function () {
        if (tabs.selection === editTab) {
            refreshEditControls();
        }
    };

    function addAnimationField(label, initial, min, max, wholeNumber) {
        var row = animationTab.add("group");
        row.add("statictext", undefined, label);
        return addNumberField(row, label, initial, min, max, null, wholeNumber);
    }

    var durationField = addAnimationField("Duration (seconds)", "1", 0.01, Infinity);
    durationField.helpTip = "Duration of each animated motion. Animate Both uses this duration for the head and tail.";
    var directionRow = animationTab.add("group");
    directionRow.add("statictext", undefined, "Direction");
    var animationDirection = directionRow.add("dropdownlist", undefined, ["Forward", "Reverse"]);
    animationDirection.selection = 0;
    animationDirection.helpTip = "Forward follows the shaft from its original start. Reverse starts at its opposite end.";

    var delayField = addAnimationField("Both delay (frames)", "15", 0, Infinity, true);
    delayField.helpTip = "Delay measured from the start of the head animation.";
    var remainingField = addAnimationField("Shaft remaining (%)", "0", 0, 100);
    remainingField.helpTip = "Amount left at the head after a tail wipe. Zero hides the shaft and both symbols.";

    function addAnimationButton(label, action) {
        var button = animationTab.add("button", undefined, label);
        button.onClick = function () {
            var duration = Number(durationField.text);
            if (action !== "reset" && (!isFinite(duration) || duration < 0.01)) {
                alert("Enter a duration of at least 0.01 seconds.");
                return;
            }
            var delay = 0;
            var remaining = 0;
            if (action === "both") {
                delay = Number(delayField.text);
                if (!/^[0-9]+$/.test(delayField.text) || !isFinite(delay)) {
                    alert("Enter a nonnegative whole number of delay frames.");
                    return;
                }
            }
            if (action === "tail" || action === "both") {
                remaining = Number(remainingField.text);
                if (!remainingField.text.replace(/\s/g, "") || !isFinite(remaining) || remaining < 0 || remaining > 100) {
                    alert("Enter a shaft remaining percentage between 0 and 100.");
                    return;
                }
            }
            animateArrow(action, label, delay, remaining, duration, animationDirection.selection.index === 1);
        };
    }

    addAnimationButton("Animate Head", "progress");
    addAnimationButton("Animate Tail", "tail");
    addAnimationButton("Animate Both", "both");
    addAnimationButton("Animate Travel", "travel");
    addAnimationButton("Animate Shaft Only", "shaft");
    addAnimationButton("Animate Arrowhead Only", "head");
    addAnimationButton("Remove All Animation", "reset");
    function addDeleteLastButton(tab) {
        var button = tab.add("button", undefined, "Delete Last Build");
        button.helpTip = "Delete the arrows from the last build and restore source visibility.";
        button.enabled = false;
        button.onClick = deleteLastArrow;
        return button;
    }

    var deleteLastButtons = [addDeleteLastButton(buildTab), addDeleteLastButton(animationTab)];

    function setDeleteLastEnabled(enabled) {
        for (var i = 0; i < deleteLastButtons.length; i++) {
            deleteLastButtons[i].enabled = enabled;
        }
    }
    panel.onResizing = panel.onResize = function () {
        this.layout.resize();
    };
    panel.layout.layout(true);
    if (panel instanceof Window) {
        panel.center();
        panel.show();
    }
}(this));
