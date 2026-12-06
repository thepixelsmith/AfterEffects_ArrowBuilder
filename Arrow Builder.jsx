// Arrow Builder.jsx
// Creation date: 2026-11-29
// Version: 1.0
// Modification number: 43
//
// Features
// - Dockable After Effects ScriptUI panel with a floating palette fallback.
// - Editable shaft, 14 built-in arrowhead styles, and custom artwork from layers in the active composition.
// - Replaces the head artwork in a selected Arrow Builder layer.
// - Matches the source path's solid stroke color when available.
// - Keyframeable Arrowhead Size slider relative to shaft stroke width, defaulting to 100%.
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
    var CUSTOM_HEAD_SCALE_MULTIPLIER = 2.10;
    var CUSTOM_HEAD_TAG = "Arrow Builder: Custom Arrowhead";
    var HEAD_ARTWORK = "Arrowhead Artwork";
    var FILL = "ADBE Vector Graphic - Fill";
    var FILL_COLOR = "ADBE Vector Fill Color";
    var DEFAULT_HEAD_STYLE = "Triangle";
    var CUSTOM_HEAD_STYLE = "Custom Arrowhead…";
    var HEAD_STYLES = [
        "Asterisk", "Capsule", "Circle", "Curved Arrowhead", "Dart",
        "Diamond", "End Bar", "Harpoon", "Hexagon", "Pentagon", "Spade",
        "Square", "Stealth", DEFAULT_HEAD_STYLE
    ];
    var TRIM = "ADBE Vector Filter - Trim";
    var TRIM_END = "ADBE Vector Trim End";
    var HEAD_POSITION = "ADBE Vector Position";
    var HEAD_ROTATION = "ADBE Vector Rotation";
    var HEAD_OPACITY = "ADBE Vector Group Opacity";
    var PROGRESS = 'clamp(effect("Progress")(1), 0, 100)';
    var HEAD_PROGRESS_CONTROL = "Arrowhead Progress";
    var LEGACY_HEAD_OPACITY = 'effect("Progress")(1) > 0 ? value : 0;';
    var HEAD_OPACITY_CONTROL = 'clamp(effect("Opacity - Arrowhead")(1), 0, 100);';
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

    function addStrokeControls(effects, stroke) {
        linkStyleControl(effects, stroke.property("ADBE Vector Stroke Line Cap"), "Stroke - Cap", ["Butt", "Round", "Projecting"]);
        linkStyleControl(effects, stroke.property("ADBE Vector Stroke Line Join"), "Stroke - Join", ["Miter", "Round", "Bevel"]);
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
        case "Hexagon":
            return {paths: [[[0, -0.25], [0.53, -0.5], [1.06, -0.25],
                [1.06, 0.25], [0.53, 0.5], [0, 0.25]]], closed: true, anchor: [0, 0]};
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
                shape.inTangents = artwork.inTangents || inTangents;
                shape.outTangents = artwork.outTangents || outTangents;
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
        var artwork = head.property(CONTENTS).addProperty(GROUP);
        artwork.name = HEAD_ARTWORK;
        addArtworkGroup(artwork, style, stroke.color, [0, 0], 100);

        var transform = head.property(GROUP_TRANSFORM);
        transform.property("ADBE Vector Scale").expression = [
            'var width = ' + rigReference + '.content("Shaft").content("Shaft Stroke")("' + STROKE_WIDTH + '");',
            'var size = width * ' + BASE_HEAD_SCALE + ' * (Math.max(0, effect("Arrowhead Size")(1)) / 100);',
            '[size, size];'
        ].join("\n");
        var expressions = headExpressions(rigReference, PROGRESS + " / 100");
        transform.property(HEAD_POSITION).expression = expressions.position;
        var rotation = transform.property(HEAD_ROTATION);
        rotation.setValue(endpointHeading(shape.vertices, shape.inTangents, shape.outTangents, 0));
        rotation.expression = expressions.rotation;
        var shaftStroke = contents.property("Shaft").property(CONTENTS).property("Shaft Stroke");
        var shaftOpacity = shaftStroke.property("ADBE Vector Stroke Opacity");
        var headOpacity = transform.property(HEAD_OPACITY);
        linkStyleControl(effects, shaftOpacity, "Opacity - Shaft");
        linkStyleControl(effects, headOpacity, "Opacity - Arrowhead");
        headOpacity.expression = HEAD_OPACITY_EXPRESSION;
        shaftOpacity.expression = 'clamp(effect("Opacity - Shaft")(1), 0, 100);';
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

    function headExpressions(rigReference, progress) {
        var sample = [
            'var shaft = ' + rigReference + '.content("Shaft");',
            'var path = shaft.content("Shaft Path").path;',
            "var progress = " + progress + ";"
        ].join("\n") + "\n";

        return {position: sample + "path.pointOnPath(progress);", rotation: endpointHeading.toString() + "\n" + sample + [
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

    function customHeadLayer(rig) {
        var comp = rig.containingComp;
        for (var i = 1; i <= comp.numLayers; i++) {
            var layer = comp.layer(i);
            if (layer.comment === CUSTOM_HEAD_TAG && layer.parent && layer.parent.id === rig.id) {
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
                !layer.adjustmentLayer && layer.comment !== CUSTOM_HEAD_TAG) {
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

    function installCustomHead(rig, arrow, source) {
        var artwork = arrow.headContents.property(HEAD_ARTWORK);
        if (!artwork || artwork.matchName !== GROUP) {
            throw new Error("Custom artwork requires a grouped Arrowhead Artwork rig.");
        }
        var artworkOpacity = artwork.property(GROUP_TRANSFORM).property(HEAD_OPACITY);
        var originalOpacity = artworkOpacity.value;
        var previous = customHeadLayer(rig);
        if (previous && previous.locked) {
            throw new Error("Unlock the existing custom arrowhead layer first.");
        }
        var companion = source.duplicate();
        try {
            companion.locked = false;
            companion.enabled = true;
            companion.autoOrient = AutoOrientType.NO_AUTO_ORIENT;
            companion.name = rig.name + " — Custom Head";
            companion.comment = CUSTOM_HEAD_TAG;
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
            var reference = 'var head = ' + rigReference + '.content("Arrowhead");\n';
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
            artworkOpacity.setValue(0);
            if (previous) {
                previous.remove();
            }
        } catch (error) {
            companion.remove();
            artworkOpacity.setValue(originalOpacity);
            throw error;
        }
    }

    function replaceArrowhead(layer, arrow, style, time) {
        var contents = arrow.headContents;
        var existing = contents.property(HEAD_ARTWORK);
        var grouped = existing && existing.matchName === GROUP;
        var paint = headPaint(grouped ? existing.property(CONTENTS) : contents);
        if (layer.locked || !paint) {
            throw new Error("The layer is locked or its head artwork could not be found.");
        }

        var firstOld = grouped ? existing.propertyIndex : 1;
        var lastOld = grouped ? firstOld : paint.propertyIndex;
        var color = paint.property(paint.matchName === FILL ? FILL_COLOR : STROKE_COLOR).valueAtTime(time, false);
        var attachment = grouped ? existing.property(GROUP_TRANSFORM).property(HEAD_POSITION).valueAtTime(time, false) :
            arrow.head.property("ADBE Vector Anchor").valueAtTime(time, false);
        var scale = 100;
        if (!layer.property("ADBE Effect Parade").property("Arrowhead Size")) {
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

    function animateShaft(trim, start) {
        writeLinearKeys(trim.property(TRIM_END), [start, start + 1], [0, 100]);
    }

    function ensureTrim(arrow, trim) {
        if (!trim) {
            trim = arrow.shaft.addProperty(TRIM);
            trim.name = "Trim Paths";
        }
        return trim;
    }

    function restoreProgressLinks(arrow, trim, effects, headProgress) {
        trim = ensureTrim(arrow, trim);
        var end = trim.property(TRIM_END);
        var position = arrow.head.property(HEAD_POSITION);
        var rotation = arrow.head.property(HEAD_ROTATION);
        removeKeys(end);
        removeKeys(position);
        removeKeys(rotation);
        var expressions = headExpressions(arrow.reference, headProgress + " / 100");
        end.expression = PROGRESS + ";";
        position.expression = expressions.position;
        rotation.expression = expressions.rotation;
        arrow.head.property(HEAD_OPACITY).expression = effects.property("Opacity - Arrowhead") ?
            HEAD_OPACITY_EXPRESSION : LEGACY_HEAD_OPACITY;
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

    function animateArrow(action, name) {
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
                    applyArrowAnimation(entry.layer, entry.arrow, action);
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

    function applyArrowAnimation(layer, arrow, action) {
        var trim = arrow.shaft.property(TRIM);
        var effects = layer.property("ADBE Effect Parade");
        var progress = effects.property("Progress").property(1);
        var start = layer.inPoint;
        if (action === "reset") {
            removeGroupKeys(layer, start);
            // Layer transforms and shape contents are named groups.
            removeGroupKeys(layer.property("ADBE Transform Group"), start);
            removeGroupKeys(layer.property("ADBE Root Vectors Group"), start);
            removeGroupKeys(effects, start);
        }

        progress.expression = "";
        removeKeys(progress);
        progress.setValue(100);
        var headProgress = effects.property(HEAD_PROGRESS_CONTROL);
        if (action === "head" && !headProgress) {
            headProgress = effects.addProperty("ADBE Slider Control");
            headProgress.name = HEAD_PROGRESS_CONTROL;
        }

        if (headProgress) {
            var headSlider = headProgress.property(1);
            if (action === "head") {
                writeLinearKeys(headSlider, [start, start + 1], [0, 100]);
            } else {
                headSlider.expression = "";
                removeKeys(headSlider);
                headSlider.setValue(100);
            }
        }
        var headDriver = action === "head" ? 'clamp(effect("' + HEAD_PROGRESS_CONTROL + '")(1), 0, 100)' : PROGRESS;
        trim = restoreProgressLinks(arrow, trim, effects, headDriver);

        if (action === "progress") {
            writeLinearKeys(progress, [start, start + 1], [0, 100]);
        } else if (action === "shaft") {
            animateShaft(trim, start);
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
        size.name = "Arrowhead Size";
        size.property(1).setValue(100);

        addRigContents(rig.property("ADBE Root Vectors Group"), path, shape, time, style, stroke,
            rig.property("ADBE Effect Parade"));
    }

    function buildArrow(style) {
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
                    addArrowLayer(comp, entry.layer, item.path, item.shape, time, name, customSource ? DEFAULT_HEAD_STYLE : style,
                        item.stroke, batch.rigs);
                    if (customSource) {
                        var rig = batch.rigs[batch.rigs.length - 1];
                        installCustomHead(rig, findArrow(rig), customSource);
                        installedCustomHead = true;
                    }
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
                deleteLast.enabled = true;
            }

            for (i = 0; i < replacements.length; i++) {
                var replacement = replacements[i];
                try {
                    if (customSource) {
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
            deleteLast.enabled = false;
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
        for (i = 0; i < artwork.paths.length; i++) {
            var vertices = artwork.paths[i];
            graphics.newPath();
            graphics.moveTo(x + vertices[0][0] * scale, y + vertices[0][1] * scale);
            var segments = artwork.closed ? vertices.length : vertices.length - 1;
            for (j = 0; j < segments; j++) {
                var next = (j + 1) % vertices.length;
                var end = vertices[next];
                if (!artwork.inTangents) {
                    graphics.lineTo(x + end[0] * scale, y + end[1] * scale);
                    continue;
                }
                // ScriptUI paths use line segments, so sample each cubic curve.
                var start = vertices[j];
                var outgoing = artwork.outTangents[j];
                var incoming = artwork.inTangents[next];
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
            if (strokePen) {
                graphics.strokePath(strokePen);
            } else {
                graphics.fillPath(brush);
            }
        }
    }

    var panel = host instanceof Panel ? host : new Window(
        "palette", "Arrow Builder", undefined, {resizeable: true}
    );
    panel.orientation = "column";
    panel.alignChildren = ["fill", "top"];
    var selectedStyle = DEFAULT_HEAD_STYLE;
    var selectedButton = null;
    var styles = HEAD_STYLES.concat([CUSTOM_HEAD_STYLE]);
    var styleRow;

    function addHeadButton(row, style) {
        var button = row.add("button", undefined, "");
        button.preferredSize = [42, 30];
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

    for (var styleIndex = 0; styleIndex < styles.length; styleIndex++) {
        if (styleIndex % 5 === 0) {
            styleRow = panel.add("group");
            styleRow.margins = 0;
            styleRow.spacing = 4;
            styleRow.alignChildren = ["fill", "fill"];
        }
        addHeadButton(styleRow, styles[styleIndex]);
    }
    var build = panel.add("button", undefined, "Build Arrow");
    build.helpTip = "Select shape layers or open Bézier paths to build one arrow per path. Select Arrow Builder layers to replace their heads.";
    build.onClick = function () {
        buildArrow(selectedStyle);
    };
    function addAnimationButton(label, action) {
        var button = panel.add("button", undefined, label);
        button.onClick = function () {
            animateArrow(action, label);
        };
    }

    addAnimationButton("Animate Progress", "progress");
    addAnimationButton("Animate Shaft Only", "shaft");
    addAnimationButton("Animate Arrowhead Only", "head");
    addAnimationButton("Remove All Animation", "reset");
    var deleteLast = panel.add("button", undefined, "Delete Last Build");
    deleteLast.helpTip = "Delete the arrows from the last build and restore source visibility.";
    deleteLast.enabled = false;
    deleteLast.onClick = deleteLastArrow;
    panel.onResizing = panel.onResize = function () {
        this.layout.resize();
    };
    panel.layout.layout(true);
    if (panel instanceof Window) {
        panel.center();
        panel.show();
    }
}(this));
