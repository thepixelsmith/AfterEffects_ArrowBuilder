// Arrow Builder.jsx
// Creation date: 2026-11-29
// Version: 1.0
// Modification number: 21
//
// Features
// - Dockable After Effects ScriptUI panel with a floating palette fallback.
// - Editable shaft and eight built-in arrowhead styles.
// - Replaces the head artwork in a selected Arrow Builder layer.
// - Matches the source path's solid stroke color when available.
// - Keyframeable Arrowhead Size slider relative to shaft stroke width, defaulting to 157.3%.
// - Keyframeable Progress slider that drives Trim Paths End.
// - Arrowhead follows the visible stroke endpoint and rotates along its tangent.
// - Builds in the direction set by the source path's Reverse Path Direction switch.
// - Exposes shaft and head opacity, wave, dashes, caps, and joins in Effect Controls.
// - Each build uses one undo step.
// - Deletes the latest arrow built in this panel and reselects its source path.
// - Hides the source layer during build and restores its visibility on deletion.
// - Keys one-second shaft and arrowhead animations from the arrow layer's In Point.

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
    var DEFAULT_HEAD_SIZE = 157.3;
    var HEAD_ARTWORK = "Arrowhead Artwork";
    var FILL = "ADBE Vector Graphic - Fill";
    var FILL_COLOR = "ADBE Vector Fill Color";
    var HEAD_STYLES = [
        "Triangle", "Circle", "Chevron", "Open Triangle", "Dart",
        "Diamond", "End Bar", "Double Chevron"
    ];
    var TRIM = "ADBE Vector Filter - Trim";
    var TRIM_END = "ADBE Vector Trim End";
    var HEAD_POSITION = "ADBE Vector Position";
    var HEAD_ROTATION = "ADBE Vector Rotation";
    var HEAD_OPACITY = "ADBE Vector Group Opacity";
    var PROGRESS = 'clamp(effect("Progress")(1), 0, 100)';
    var LEGACY_HEAD_OPACITY = 'effect("Progress")(1) > 0 ? value : 0;';
    var HEAD_OPACITY_CONTROL = 'clamp(effect("Opacity - Arrowhead")(1), 0, 100);';
    var HEAD_OPACITY_EXPRESSION = 'effect("Progress")(1) > 0 ? ' + HEAD_OPACITY_CONTROL.slice(0, -1) + ' : 0;';
    var lastBuild = null;
    var GROUP_TRANSFORM_PROPERTIES = [
        "ADBE Vector Anchor", "ADBE Vector Position", "ADBE Vector Scale",
        "ADBE Vector Skew", "ADBE Vector Skew Axis", "ADBE Vector Rotation"
    ];

    function selectedPath(layer) {
        var properties = layer.selectedProperties;
        var path = null;

        for (var i = 0; i < properties.length; i++) {
            var candidate = properties[i];
            if (candidate.matchName === PATH_GROUP) {
                candidate = candidate.property(PATH);
            }
            if (candidate.matchName === PATH && candidate.parentProperty.matchName === PATH_GROUP) {
                if (path && (path.propertyIndex !== candidate.propertyIndex ||
                    !sameGroup(path.parentProperty, candidate.parentProperty))) {
                    return false;
                }
                path = candidate;
            }
        }
        return path;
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

    function linkStyleControl(effects, property, name, options, initial) {
        if (!property || !property.canSetExpression) {
            return;
        }

        if (!effects.property(name)) {
            var defaultValue = typeof initial === "number" ? initial : property.value;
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

    function addStrokeControls(effects, stroke, dashed) {
        var wave = stroke.property("ADBE Vector Stroke Wave");
        if (wave) {
            var waveUnits = wave.property("ADBE Vector Taper Wave Units");
            var waveDefault = waveUnits.value;
            linkStyleControl(effects, wave.property("ADBE Vector Taper Wave Amount"), "Wave - Amount");
            waveUnits.setValue(1);
            linkStyleControl(effects, wave.property("ADBE Vector Taper Wavelength"), "Wave - Wavelength (px)");
            waveUnits.setValue(2);
            linkStyleControl(effects, wave.property("ADBE Vector Taper Wave Cycles"), "Wave - Cycles");
            waveUnits.setValue(waveDefault);
            linkStyleControl(effects, waveUnits, "Wave - Units", ["Pixels", "Cycles"]);
            linkStyleControl(effects, wave.property("ADBE Vector Taper Wave Phase"), "Wave - Phase");
        }

        var dashes = dashed ? stroke.property("ADBE Vector Stroke Dashes") : null;
        var dashName = "ADBE Vector Stroke Dash 1";
        var gapName = "ADBE Vector Stroke Gap 1";
        if (dashes && dashes.canAddProperty(dashName)) {
            dashes.addProperty(dashName);
            if (dashes.canAddProperty(gapName)) {
                dashes.addProperty(gapName);
            }
            linkStyleControl(effects, dashes.property(dashName), "Dashes - Dash Length", null, 12);
            linkStyleControl(effects, dashes.property(gapName), "Dashes - Gap Length", null, 0);
            linkStyleControl(effects, dashes.property("ADBE Vector Stroke Offset"), "Dashes - Offset", null, 0);
        }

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
                closed: true, anchor: [-90 / DEFAULT_HEAD_SIZE, 0]};
        case "Open Triangle":
            var outlineWidth = 0.12;
            var halfSide = (1 - outlineWidth) / 2;
            var height = halfSide * Math.sqrt(3);
            return {paths: [[[-height, -halfSide], [0, 0], [-height, halfSide]]],
                closed: true, strokeWidth: outlineWidth, anchor: [-height, 0]};
        case "Dart":
            return {paths: [[[0, 0], [-0.73, 0.5], [-0.56, 0], [-0.73, -0.5]]],
                closed: true, anchor: [-0.52, 0]};
        case "Diamond":
            return {paths: [[[0, 0], [-0.55, 0.5], [-1.1, 0], [-0.55, -0.5]]],
                closed: true, anchor: [-0.55, 0]};
        case "End Bar":
            return {paths: [[[0, -0.5], [0, 0.5]]], closed: false, strokeWidth: 0.16, anchor: [0, 0]};
        case "Chevron":
        case "Double Chevron":
            // Include the butt-capped stroke's contribution to the span at the wing tips.
            var factor = 1 / (20 + 4 * 18 / Math.sqrt(18 * 18 + 10 * 10));
            var x = -18 * factor;
            var y = 10 * factor;
            var paths = [[[x, -y], [0, 0], [x, y]]];
            if (style === "Double Chevron") {
                var gap = 0.45;
                paths.push([[x - gap, -y], [-gap, 0], [x - gap, y]]);
            }
            return {paths: paths, closed: false, strokeWidth: 4 * factor, anchor: [-60 / DEFAULT_HEAD_SIZE, 0]};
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
                shape.inTangents = inTangents;
                shape.outTangents = outTangents;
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
        addStroke(shaftContents, stroke.color, stroke.width).name = "Dashed Shaft Stroke";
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
            'var size = width * Math.max(0, effect("Arrowhead Size")(1));',
            '[size, size];'
        ].join("\n");
        var expressions = headExpressions(rigReference, PROGRESS + " / 100");
        transform.property(HEAD_POSITION).expression = expressions.position;
        var rotation = transform.property(HEAD_ROTATION);
        rotation.setValue(endpointHeading(shape.vertices, shape.inTangents, shape.outTangents, 0));
        rotation.expression = expressions.rotation;
        var shaftStroke = contents.property("Shaft").property(CONTENTS).property("Shaft Stroke");
        var dashedStroke = shaftStroke.parentProperty.property("Dashed Shaft Stroke");
        var shaftOpacity = shaftStroke.property("ADBE Vector Stroke Opacity");
        var headOpacity = transform.property(HEAD_OPACITY);
        linkStyleControl(effects, shaftOpacity, "Opacity - Shaft");
        linkStyleControl(effects, headOpacity, "Opacity - Arrowhead");
        headOpacity.expression = HEAD_OPACITY_EXPRESSION;
        // Keep the zero-gap shaft solid and apply native dashes on a separate stroke.
        addStrokeControls(effects, shaftStroke, false);
        addStrokeControls(effects, dashedStroke, true);
        var opacity = 'clamp(effect("Opacity - Shaft")(1), 0, 100)';
        if (effects.property("Dashes - Gap Length")) {
            var useDashes = 'effect("Dashes - Gap Length")(1) > 0';
            shaftOpacity.expression = useDashes + " ? 0 : " + opacity + ";";
            dashedStroke.property("ADBE Vector Stroke Opacity").expression = useDashes + " ? " + opacity + " : 0;";
        } else {
            shaftOpacity.expression = opacity + ";";
            dashedStroke.property("ADBE Vector Stroke Opacity").setValue(0);
        }
        var strokeReference = rigReference + '.content("Shaft").content("Shaft Stroke")';
        dashedStroke.property(STROKE_WIDTH).expression = strokeReference + '("' + STROKE_WIDTH + '");';
        dashedStroke.property(STROKE_COLOR).expression = strokeReference + '("' + STROKE_COLOR + '");';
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

    function replaceArrowhead(layer, arrow, style, time) {
        var contents = arrow.headContents;
        var existing = contents.property(HEAD_ARTWORK);
        var grouped = existing && existing.matchName === GROUP;
        var paint = headPaint(grouped ? existing.property(CONTENTS) : contents);
        if (layer.locked || !paint) {
            alert("Select an unlocked Arrow Builder layer with recognizable head artwork.");
            return;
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
            scale = width * DEFAULT_HEAD_SIZE;
        }

        app.beginUndoGroup("Replace Arrowhead");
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
            alert("Arrow Builder could not replace the head.\n" + error.toString());
        } finally {
            app.endUndoGroup();
        }
    }

    function writeLinearKeys(property, times, values) {
        property.expression = "";
        for (var key = property.numKeys; key > 0; key--) {
            property.removeKey(key);
        }
        property.setValuesAtTimes(times, values);
        for (var i = 1; i <= property.numKeys; i++) {
            property.setInterpolationTypeAtKey(i, KeyframeInterpolationType.LINEAR, KeyframeInterpolationType.LINEAR);
            if (property.isSpatial) {
                property.setSpatialAutoBezierAtKey(i, false);
                property.setSpatialContinuousAtKey(i, false);
                property.setSpatialTangentsAtKey(i, [0, 0], [0, 0]);
            }
        }
    }

    function animateShaft(arrow, trim, start) {
        // Rigs built by earlier versions still point the head at Trim Paths End.
        var formerLink = 'shaft.content("Trim Paths")("ADBE Vector Trim End") / 100';
        var names = [HEAD_POSITION, HEAD_ROTATION];
        for (var i = 0; i < names.length; i++) {
            var property = arrow.head.property(names[i]);
            if (property.expressionEnabled && property.expression.indexOf(formerLink) !== -1) {
                property.expression = property.expression.replace(formerLink, PROGRESS + " / 100");
            }
        }
        if (!trim) {
            trim = arrow.shaft.addProperty(TRIM);
            trim.name = "Trim Paths";
        }
        writeLinearKeys(trim.property(TRIM_END), [start, start + 1], [0, 100]);
    }

    function animateHead(arrow, start, frameDuration) {
        var position = arrow.head.property(HEAD_POSITION);
        var rotation = arrow.head.property(HEAD_ROTATION);
        var originalPosition = position.expression;
        var originalRotation = rotation.expression;
        var positionWasEnabled = position.expressionEnabled;
        var rotationWasEnabled = rotation.expressionEnabled;
        var sample = headExpressions(arrow.reference, "clamp(time - (" + start + "), 0, 1)");
        var times = [];
        var positions = [];
        var rotations = [];
        // Sample at least once per frame, with an exact one-second endpoint.
        var steps = Math.ceil(1 / frameDuration - 0.000001);

        try {
            position.expression = sample.position;
            rotation.expression = sample.rotation;
            for (var i = 0; i <= steps; i++) {
                var time = start + i / steps;
                var point = position.valueAtTime(time, false);
                var angle = i < steps ? rotation.valueAtTime(time, false) :
                    finalHeadAngle(position, time, point, positions, rotations[i - 1]);
                if (position.expressionError || rotation.expressionError) {
                    throw new Error(position.expressionError || rotation.expressionError);
                }
                if (i > 0) {
                    angle += 360 * Math.round((rotations[i - 1] - angle) / 360);
                }
                times.push(time);
                positions.push(point);
                rotations.push(angle);
            }
        } finally {
            position.expression = originalPosition;
            rotation.expression = originalRotation;
            position.expressionEnabled = positionWasEnabled;
            rotation.expressionEnabled = rotationWasEnabled;
        }

        writeLinearKeys(position, times, positions);
        writeLinearKeys(rotation, times, rotations);
        var opacity = arrow.head.property(HEAD_OPACITY);
        if (opacity.expression === HEAD_OPACITY_EXPRESSION) {
            opacity.expression = HEAD_OPACITY_CONTROL;
        } else if (opacity.expression === LEGACY_HEAD_OPACITY) {
            opacity.expression = "";
        }
    }

    function finalHeadAngle(position, endTime, endpoint, earlierPoints, previousAngle) {
        // Derive the final key from incoming motion, independent of the endpoint rotation expression.
        var approach = position.valueAtTime(endTime - 0.0001, false);
        for (var i = earlierPoints.length - 1; i >= -1; i--) {
            var dx = endpoint[0] - approach[0];
            var dy = endpoint[1] - approach[1];
            if (dx * dx + dy * dy > 0.000000000001) {
                return Math.atan2(dy, dx) * 180 / Math.PI;
            }
            if (i >= 0) {
                approach = earlierPoints[i];
            }
        }
        return previousAngle;
    }

    function animateArrow(shaftOnly) {
        var comp = app.project.activeItem;
        if (!(comp instanceof CompItem) || comp.selectedLayers.length !== 1) {
            alert("Select one Arrow Builder layer in the active composition.");
            return;
        }
        var layer = comp.selectedLayers[0];
        var arrow = findArrow(layer);
        if (!arrow || layer.locked) {
            alert("Select an unlocked Arrow Builder layer in the active composition.");
            return;
        }

        var trim = arrow.shaft.property(TRIM);
        var start = layer.inPoint;
        var name = shaftOnly ? "Animate Shaft" : "Animate Arrowhead";
        app.beginUndoGroup(name);
        try {
            if (shaftOnly) {
                animateShaft(arrow, trim, start);
            } else {
                animateHead(arrow, start, comp.frameDuration);
            }
        } catch (error) {
            alert(name + " could not finish.\n" + error.toString());
        } finally {
            app.endUndoGroup();
        }
    }

    function buildArrow(style) {
        var comp = app.project.activeItem;
        if (!(comp instanceof CompItem) || comp.selectedLayers.length !== 1 ||
            comp.selectedLayers[0].matchName !== "ADBE Vector Layer") {
            alert("Select one open Bézier Path on a shape layer in the active composition.");
            return;
        }

        var source = comp.selectedLayers[0];
        var path = selectedPath(source);
        if (path === null) {
            var arrow = findArrow(source);
            if (arrow) {
                replaceArrowhead(source, arrow, style, comp.time);
                return;
            }
        }
        if (!path) {
            alert("Select one Bézier Path to build an arrow, or select an Arrow Builder layer to replace its head.");
            return;
        }
        var time = comp.time;
        var shape = path.valueAtTime(time, false);
        if (shape.closed || shape.vertices.length < 2) {
            alert("Select an open Bézier Path with at least two vertices.");
            return;
        }

        var stroke = sourceStroke(path, time);
        var sourceWasEnabled = source.enabled;
        var rig = null;
        app.beginUndoGroup("Build Arrow");
        try {
            rig = comp.layers.addShape();
            rig.name = source.name + "_" + style;
            rig.moveBefore(source);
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
            size.property(1).setValue(DEFAULT_HEAD_SIZE);

            addRigContents(rig.property("ADBE Root Vectors Group"), path, shape, time, style, stroke,
                rig.property("ADBE Effect Parade"));
            source.selected = false;
            rig.selected = true;
            source.enabled = false;
            lastBuild = {rig: rig, source: source, path: path, sourceWasEnabled: sourceWasEnabled};
            deleteLast.enabled = true;
        } catch (error) {
            if (rig) {
                rig.remove();
            }
            alert("Arrow Builder could not finish.\n" + error.toString());
        } finally {
            app.endUndoGroup();
        }
    }

    function deleteLastArrow() {
        if (!lastBuild || !isValid(lastBuild.rig)) {
            lastBuild = null;
            deleteLast.enabled = false;
            return;
        }

        var buildToDelete = lastBuild;
        var comp = buildToDelete.rig.containingComp;
        app.beginUndoGroup("Delete Last Arrow");
        try {
            buildToDelete.rig.remove();
            lastBuild = null;
            deleteLast.enabled = false;

            var sourceIsValid = isValid(buildToDelete.source);
            if (sourceIsValid) {
                buildToDelete.source.enabled = buildToDelete.sourceWasEnabled;
            }
            var activeComp = app.project.activeItem;
            if (sourceIsValid && activeComp instanceof CompItem && activeComp.id === comp.id) {
                var selection = comp.selectedLayers;
                for (var i = 0; i < selection.length; i++) {
                    selection[i].selected = false;
                }
                buildToDelete.source.selected = true;
                if (isValid(buildToDelete.path)) {
                    buildToDelete.path.selected = true;
                }
            }
        } catch (error) {
            var message = lastBuild ? "Arrow Builder could not delete the last arrow." :
                "The last arrow was deleted, but Arrow Builder could not fully restore the source layer.";
            alert(message + "\n" + error.toString());
        } finally {
            app.endUndoGroup();
        }
    }

    var panel = host instanceof Panel ? host : new Window(
        "palette", "Arrow Builder", undefined, {resizeable: true}
    );
    panel.orientation = "column";
    panel.alignChildren = ["fill", "top"];
    var headOptions = panel.add("group");
    headOptions.add("statictext", undefined, "Arrowhead");
    var headStyle = headOptions.add("dropdownlist", undefined, HEAD_STYLES);
    headStyle.alignment = ["fill", "center"];
    headStyle.selection = 2;
    var build = panel.add("button", undefined, "Build Arrow");
    build.helpTip = "Select a Bézier Path to build an arrow, or select an Arrow Builder layer to replace its head.";
    build.onClick = function () {
        buildArrow(headStyle.selection.text);
    };
    var shaftAnimation = panel.add("button", undefined, "Animate Shaft");
    shaftAnimation.onClick = function () {
        animateArrow(true);
    };
    var headAnimation = panel.add("button", undefined, "Animate Arrowhead");
    headAnimation.onClick = function () {
        animateArrow(false);
    };
    var deleteLast = panel.add("button", undefined, "Delete Last Arrow");
    deleteLast.helpTip = "Delete the latest arrow built in this panel.";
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
