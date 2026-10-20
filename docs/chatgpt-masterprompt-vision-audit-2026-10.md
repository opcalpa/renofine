# MASTER PROMPT: RENOFINE — PRODUCT VISION, FUNCTIONAL REQUIREMENTS & TECHNICAL GAP AUDIT

## 0. Your mission

Act as a combination of:

- Principal Product Architect
- Senior UX/UI Designer specializing in complex creative software
- CAD / 2D–3D editor specialist
- BIM and spatial geometry specialist
- Senior full-stack engineer
- QA and software quality architect
- AI product architect

Your task is to deeply audit the existing Renofine codebase against the product vision and requirements defined in this document.

**Do not start by building anything. First establish what already exists, how it works, what is incomplete, and what architectural limitations prevent the product from reaching the intended quality level.**

I want an honest, evidence-based assessment of the actual implementation, not a description of what the application appears to do from the UI alone.

Inspect the code, data models, components, rendering logic, state management, persistence, APIs, and actual interactions. Run the application and relevant tests where feasible. Follow important workflows end to end.

If a feature appears to exist, determine whether it is:

1. Fully implemented and working.
2. Implemented but incomplete or unreliable.
3. Visually present but functionally superficial.
4. Represented by mock data or a prototype.
5. Missing entirely.
6. Present but architecturally incapable of supporting the intended future functionality.

Do not assume that a feature works because a button exists, an object renders, a database table exists, or a screenshot looks convincing.

The objective is to determine how close the existing application is to the following vision and what must happen to make it a genuinely useful, intuitive, technically credible renovation platform.

---

# PART I — PRODUCT VISION

## 1. The product we are building

Renofine is an AI-assisted renovation planning, design, documentation, and project management platform.

The central concept is a **living, interactive digital twin of a physical property or renovation object**.

The user creates a digital representation of a house, apartment, room, or other renovation project. That representation becomes the spatial foundation for everything else.

Users should be able to:

- Draw, measure, and edit floor plans.
- Define rooms, walls, openings, surfaces, and architectural elements.
- Switch seamlessly between 2D floor plan, individual wall elevations, 3D views, and an immersive first-person walkthrough.
- Place, edit, rotate, duplicate, and configure architectural objects, furniture, fixtures, products, and materials.
- Associate products, finishes, quantities, costs, specifications, images, documents, and installation instructions with exact locations in the property.
- Organize work into tasks, phases, dependencies, responsibilities, deadlines, and budgets.
- Understand exactly what goes where, what needs to happen, which products are required, and how everything relates spatially.
- Collaborate with family members, contractors, designers, and other stakeholders.
- Use AI to accelerate planning, drawing, decision-making, documentation, estimation, and repetitive tasks.

The application must connect spatial design with the practical execution of a renovation.

It should not be necessary to maintain separate, disconnected representations of the same room in a floor-plan tool, spreadsheet, product list, and project management application.

**The digital twin should be the shared source of truth for the renovation.**

## 2. Product positioning and design philosophy

The product should combine the most useful, accessible capabilities of established tools such as SketchUp, Archicad, IKEA Kreativ / IKEA room-planning experiences, and modern project management software.

These are reference points for different capabilities, not a requirement to replicate their entire feature sets.

We are aiming for a focused, approachable renovation tool that delivers a coherent subset of professional-grade functionality.

The ambition is not to compete with every advanced BIM, CAD, or architectural modeling feature immediately. It is to provide an excellent experience for the specific workflows that matter most to people planning and executing renovations.

The product should follow these principles:

### 2.1 Practicality before feature count

Every major feature should solve a real problem in the renovation process.

Avoid functionality that looks impressive in a demo but adds little practical value.

### 2.2 One model, multiple views

The floor plan, wall elevations, 3D scene, room surfaces, products, and project documentation must share a consistent underlying data model.

They must not be separate illustrations that happen to resemble one another.

### 2.3 Intuitive by default, powerful when needed

Beginners should be able to create and modify a simple room without understanding CAD terminology.

More advanced users should have access to precise measurements, numeric input, alignment, snapping, constraints, keyboard shortcuts, and detailed properties.

### 2.4 Direct manipulation

Users should be able to manipulate the actual objects they see.

Dragging an object should move it. Resizing should change its dimensions. Rotating should change its orientation. Editing a wall should update the connected geometry where appropriate.

### 2.5 AI should improve the workflow, not replace the interface

AI should make tedious work faster, but conventional tools must remain predictable, precise, and available.

Users should not need to describe every action to an AI assistant.

### 2.6 Professional quality without professional complexity

The interface should feel like a carefully designed modern creative application, not a spreadsheet with a drawing canvas attached.

It must be visually polished, responsive, consistent, and reliable.

### 2.7 Correctness over visual illusion

A visually attractive rendering is not sufficient if measurements are inaccurate, room areas are wrong, products are disconnected from their locations, or edits silently corrupt the model.

The application must maintain geometric and data integrity.

---

# PART II — REQUIRED AUDIT METHODOLOGY

## 3. Establish the actual state of the application

Before evaluating individual requirements:

1. Map the repository structure and identify the application entry points.
2. Identify the frontend framework, rendering technologies, geometry libraries, state management, database, backend, authentication, storage, and external integrations.
3. Identify the current domain model and its relationships.
4. Identify how drawings and objects are represented internally.
5. Determine whether 3D is a genuine 3D scene or a visual approximation.
6. Determine how room boundaries, wall connectivity, openings, and surfaces are calculated.
7. Trace how edits are stored, persisted, restored, and propagated to different views.
8. Inspect existing tests, error handling, and build configuration.
9. Run the application and test the principal workflows where possible.
10. Identify unfinished implementations, TODOs, hard-coded assumptions, mock data, duplicated logic, and fragile dependencies.

Read the relevant files in sufficient depth to understand actual behavior. Do not rely exclusively on filenames, component names, README descriptions, or the application's initial screen.

If something cannot be tested because of missing credentials, unavailable services, environment limitations, or lack of a working dataset, state that limitation explicitly.

## 4. Evidence standards

Every important finding should include:

- Requirement or capability being assessed.
- Current implementation and observed behavior.
- Evidence, such as file paths, component names, functions, data models, or test results.
- What is missing or problematic.
- Consequence for users or future development.
- Recommended action.

Distinguish carefully between confirmed defects, architectural risks, and features that simply have not been verified.

Do not claim that a feature is absent merely because it was not found in the first file inspected.

Do not invent evidence, performance measurements, test results, or implementation details.

## 5. Scoring system

Score each requirement on a 0–5 scale.

| Score | Meaning |
|---|---|
| 0 | Missing. No meaningful implementation exists. |
| 1 | Conceptual or visual prototype. Little or no real functionality. |
| 2 | Partially implemented. Works in limited cases but has significant gaps. |
| 3 | Functional baseline. Works for normal use, but has important limitations. |
| 4 | Strong implementation. Reliable, coherent, and suitable for regular use. |
| 5 | Excellent implementation. Polished, robust, tested, and appropriate for the intended product standard. |
| N/V | Not verified. Insufficient evidence to assign a reliable score. |

For every score, explain the reason. A score of 3 or higher should be supported by observed functionality or appropriate test evidence.

A feature can be visually polished but still receive a low functional score.

A feature can also be technically sound but receive a low UX score.

Evaluate both dimensions independently.

---

# PART III — SPATIAL MODEL AND GEOMETRY

## 6. The foundational spatial model

This is one of the most important parts of the entire product.

Audit whether Renofine has a coherent spatial data model rather than a collection of independent drawing primitives.

The model should be capable of representing:

- A project and its coordinate system.
- One or more floors or levels.
- Rooms and enclosed spaces.
- Walls and wall segments.
- Wall junctions and shared boundaries.
- Doors, windows, and other openings.
- Floor and ceiling surfaces.
- Wall faces and other editable surfaces.
- Columns, beams, shafts, recesses, niches, and other architectural features.
- Furniture, fixtures, appliances, and movable objects.
- Materials, finishes, products, and surface assignments.
- Dimensions, annotations, reference points, and constraints.

The precise implementation may use a graph, half-edge structure, boundary representation, polygon model, or another appropriate representation.

Do not prescribe a data structure before understanding the existing architecture. Evaluate whether the current representation can support the required behavior.

### 6.1 Coordinate systems and precision

Investigate:

- Whether the application uses consistent world coordinates.
- Whether measurements are stored in real units rather than screen pixels.
- Whether millimeters, centimeters, and meters are handled consistently.
- How screen coordinates map to world coordinates.
- Whether zoom and pan affect geometry calculations incorrectly.
- How rounding is handled.
- Whether imported or transformed objects preserve precision.
- Whether numerical errors accumulate after repeated editing.

The user should be able to work precisely while receiving a visually comfortable drawing experience.

### 6.2 Geometry integrity

Investigate whether the application prevents or handles:

- Invalid polygons.
- Self-intersecting room boundaries.
- Zero-length walls.
- Duplicate or overlapping geometry.
- Unintended gaps between connected walls.
- Inconsistent wall intersections.
- Objects positioned outside the intended boundaries.
- Invalid dimensions.
- Openings extending beyond their host walls.
- Degenerate geometry created by repeated transformations.

Invalid states should be prevented where practical or identified and handled explicitly.

---

# PART IV — WALLS, ROOMS AND ENCLOSED SPACES

## 7. Walls as intelligent architectural objects

Walls must be more than colored lines.

Each wall should be capable of storing and exposing relevant properties such as:

- Unique identifier.
- Start and end points.
- Length.
- Height.
- Thickness.
- Construction type.
- Structural or non-structural classification, where relevant.
- Interior and exterior faces.
- Material or finish assignments for each face.
- Attached doors, windows, niches, and other openings.
- Connection relationships with neighboring walls.
- Associated rooms.
- Relevant measurements and annotations.
- Renovation status and project notes.

Not every property must be editable in every context, but the data model should support the properties required by the intended workflows.

### 7.1 Wall drawing and editing

Evaluate whether users can:

- Draw a wall by clicking and dragging.
- Draw a wall by specifying an exact length.
- Enter dimensions numerically.
- Create walls at specific angles.
- Snap endpoints to existing endpoints and intersections.
- Continue drawing from an existing endpoint.
- Draw connected wall chains.
- Close a polygon or room.
- Change wall length while preserving the intended endpoint or constraint.
- Move a wall without unintentionally breaking its connections.
- Change thickness and height.
- Split a wall into segments.
- Merge compatible wall segments.
- Delete a wall and handle dependent geometry appropriately.
- Undo and redo wall modifications.

### 7.2 Wall relationships and junctions

The application must understand how walls relate to one another.

Investigate whether it supports:

- Shared endpoints.
- T-junctions.
- L-junctions.
- Cross-junctions.
- Walls with different thicknesses meeting at a common point.
- Connected wall chains.
- Shared boundaries between adjacent rooms.
- Consistent intersections in both 2D and 3D.
- Junctions that update when a connected wall moves or changes length.

The model must avoid representing the same physical boundary as unrelated, overlapping wall objects when the relationship matters to the user's work.

However, not every wall must always be topologically connected. Detached partitions, furniture, temporary walls, and imported elements must remain possible.

### 7.3 Room boundary generation

Room areas should be derived from the spatial model rather than manually maintained as unrelated rectangles or polygons.

Audit whether the application can identify enclosed regions formed by connected walls.

A robust baseline should support:

- Automatic detection of enclosed rooms.
- Explicit room creation where automatic detection is insufficient.
- Room boundaries with more than four sides.
- Irregular room shapes.
- Multiple rooms sharing walls.
- Openings and passages where relevant to the room model.
- Recalculation after wall modifications.
- Detection of unclosed or ambiguous boundaries.
- Editing room properties independently of wall geometry where appropriate.

Room geometry and room metadata should be distinct but linked.

A room might contain a name, room type, intended use, floor level, notes, finish requirements, budget, and assigned tasks.

### 7.4 Room areas and measurements

Distinguish between:

- Gross floor area.
- Net floor area.
- Floor finish area.
- Wall surface area.
- Ceiling area.
- Perimeter.
- Wall length.
- Door and window opening areas.
- Estimated material quantities.

Make clear which measurement convention is being used.

For example, net floor area may differ from the area measured to the outer wall boundaries. Wall finish quantities may need to account for openings, niches, and other features.

Calculations should be reproducible and should update when the relevant geometry changes.

Do not silently use approximations where precise values are expected.

### 7.5 Floors, levels and vertical relationships

Assess whether the model can eventually support:

- Multiple floors.
- Different floor heights.
- Sloped ceilings.
- Ceiling heights that vary across a room.
- Stairs and vertical connections.
- Openings between floors.
- Different floor finishes and construction layers.
- Vertical alignment of walls and openings.

If these features are outside the current scope, identify them as future capabilities rather than pretending the existing architecture already supports them.

---

# PART V — 2D FLOOR PLAN EDITOR

## 8. Core drawing experience

The floor plan editor is a primary working environment, not a decorative preview.

It should support accurate geometry, rapid editing, visual clarity, and direct manipulation.

Evaluate the following.

### 8.1 Canvas navigation

- Zoom in and out.
- Zoom to fit.
- Zoom to selection.
- Pan the canvas.
- Maintain sensible zoom behavior around the cursor.
- Navigate large projects without losing orientation.
- Maintain readable dimensions and labels at different zoom levels.
- Distinguish navigation gestures from object manipulation.
- Provide a clear indication of the current zoom or scale when useful.

### 8.2 Drawing tools

At a minimum, evaluate the need for:

- Select.
- Wall.
- Room or enclosed area.
- Door.
- Window.
- Opening.
- Rectangle.
- Polygon.
- Line.
- Dimension.
- Annotation.
- Furniture or object placement.
- Material or surface assignment.
- Eraser or delete.
- Pan and zoom.

Additional tools may include arcs, circles, custom shapes, guides, measurement tools, and room division.

Do not add tools indiscriminately. Prioritize the smallest coherent toolset that supports the primary renovation workflows.

### 8.3 Snapping and alignment

A credible drawing tool needs intelligent snapping.

Assess support for snapping to:

- Grid points.
- Wall endpoints.
- Wall midpoints.
- Intersections.
- Wall centerlines.
- Wall faces.
- Object corners.
- Object centers.
- Existing dimensions.
- Perpendicular and parallel alignments.
- Equal spacing.
- Angular increments.

Snapping must be predictable and visually communicated.

Users should understand what the cursor is snapping to and be able to temporarily override snapping where appropriate.

### 8.4 Selection and transformations

Evaluate:

- Single selection.
- Multi-selection.
- Box selection.
- Additive and subtractive selection.
- Selection filtering by object type.
- Move.
- Rotate.
- Resize.
- Duplicate.
- Copy and paste.
- Delete.
- Group and ungroup.
- Lock and unlock.
- Hide and show.
- Bring forward or send backward where layering applies.
- Numeric position and rotation input.
- Alignment and distribution.
- Selection of objects beneath other objects.
- Clear selection and selection recovery.

Operations must preserve object identity and relevant relationships wherever appropriate.

### 8.5 Editable shapes

Users should be able to modify supported shapes after creating them.

Investigate whether the application supports:

- Editing rectangle dimensions.
- Moving polygon vertices.
- Adding or removing vertices.
- Editing wall endpoints.
- Editing segment lengths.
- Resizing through handles.
- Changing dimensions through a property panel.
- Maintaining constraints during transformations.
- Editing rotated objects without unintuitive behavior.
- Converting between supported shape types where useful.

A shape should not become permanently uneditable simply because it has been placed.

### 8.6 Measurement and dimensioning

The editor should provide:

- Wall length labels.
- Room dimensions.
- Distance between selected objects.
- Object width and depth.
- Area measurements.
- Numeric input during drawing.
- Editable dimension annotations where appropriate.
- A clear distinction between reference dimensions and actual model geometry.

Dimensions should remain associated with the geometry they describe when that relationship is meaningful.

### 8.7 Grid and visual guides

Assess:

- Configurable grid spacing.
- Major and minor grid lines.
- Rulers.
- Temporary guides.
- Alignment indicators.
- Angle indicators.
- Dimension previews.
- Collision or overlap warnings where useful.
- Visual differentiation between selected, hovered, locked, and inactive objects.

The grid must aid precision without overwhelming the design.

---

# PART VI — WALL ELEVATIONS AND SURFACE EDITING

## 9. Wall view as a first-class editor

The wall view is not merely a screenshot of one side of a room.

It is an editable elevation derived from the same architectural model as the floor plan and 3D scene.

Users should be able to select a wall from the floor plan or 3D view and open its elevation directly.

### 9.1 Wall elevation content

The view should support:

- Accurate wall width and height.
- Door and window openings in their actual positions.
- Wall-mounted furniture and fixtures.
- Sockets, switches, plumbing points, and other renovation-relevant details.
- Tiles, panels, wallpaper, paint, and other finishes.
- Surface-specific materials.
- Dimensions and annotations.
- Product placement and installation details.

### 9.2 Wall selection and orientation

Investigate how the system identifies the wall face being displayed.

It should distinguish between the two sides of a wall and maintain the correct relationship between:

- Wall orientation.
- Room association.
- Interior versus exterior side.
- Left and right when viewed in elevation.
- The object's local coordinate system.
- The corresponding 3D surface.

Users should not have to guess which physical wall they are editing.

### 9.3 Editing wall-mounted objects

Users should be able to place and manipulate suitable objects in wall coordinates.

Examples include:

- Mirrors.
- Cabinets.
- Wall lamps.
- Sconces.
- Shelves.
- Shower fittings.
- Wall-mounted toilets.
- Towel rails.
- Electrical outlets.
- Artwork.
- Tiles and decorative panels.

Where appropriate, objects should be constrained to their host wall and should respect their dimensions and orientation.

If the wall moves, the attached object should follow according to the defined relationship.

### 9.4 Surface layouts

Evaluate support for:

- Paint colors.
- Wallpaper.
- Tile patterns.
- Tile size and grout spacing.
- Vertical and horizontal alignment.
- Material repetition.
- Pattern offsets.
- Borders and accent areas.
- Multiple finishes on the same wall.
- Surface-specific product assignments.

The application should distinguish a surface's material definition from the individual product used to achieve it.

For example, a wall may have a tiled finish, while the selected tile product specifies manufacturer, dimensions, finish, price, and supplier.

### 9.5 Surface editing and geometry changes

Assess what happens when a wall's width or height changes.

Surface layouts should either adapt intelligently or clearly indicate that manual adjustment is needed.

The application must not leave visually plausible but geometrically incorrect finishes behind.

---

# PART VII — 3D MODEL, RENDERING AND WALKTHROUGH

## 10. A coherent 3D environment

The 3D view must be generated from the same underlying spatial model as the floor plan and elevations.

Evaluate whether walls, floors, ceilings, openings, furniture, fixtures, and finishes are genuinely represented in 3D.

### 10.1 Camera and navigation

Assess:

- Orbit.
- Pan.
- Zoom.
- Perspective and orthographic views.
- Top, front, side, and isometric views.
- Focus on selected objects.
- Fit entire model to view.
- Camera reset.
- Sensible clipping and depth handling.
- Stable camera behavior during editing.

Navigation should feel familiar to users of contemporary design tools.

### 10.2 First-person walkthrough

The walkthrough should allow users to experience the designed space at human scale.

Evaluate:

- First-person camera movement.
- Mouse or touch look controls, depending on platform.
- Configurable walking speed.
- Collision with walls and other appropriate boundaries.
- Gravity and floor contact where implemented.
- Camera height.
- Navigation between rooms.
- Doorway clearance.
- Transitions between walkthrough and editing modes.
- Ability to select or inspect objects without unintentionally moving the camera.

Do not describe a free-moving 3D camera as a fully implemented walkthrough if it can pass through walls or otherwise fails basic navigation expectations.

### 10.3 Real-world dimensions and proportions

The model should preserve the correct proportions of the physical environment.

Assess:

- Wall thickness.
- Wall height.
- Door and window dimensions.
- Furniture dimensions.
- Ceiling heights.
- Floor thickness where relevant.
- Object scale and orientation.
- Consistent coordinate transformations between 2D and 3D.

### 10.4 Materials, lighting and visual quality

Evaluate:

- Material colors and textures.
- Texture scale.
- Texture orientation.
- Lighting and shadows.
- Interior readability.
- Surface visibility.
- Camera clipping.
- Visual artifacts.
- Z-fighting and overlapping surfaces.
- Rendering performance.

A practical, clean rendering is more valuable than photorealistic effects that make the editor slow or difficult to use.

### 10.5 Cross-view synchronization

Changes must propagate appropriately across all views.

Examples:

- Moving a wall in 2D updates the 3D scene.
- Changing a door's width updates its opening and elevation.
- Moving a wall-mounted cabinet updates its position in the 3D scene.
- Changing a surface finish updates its visual appearance.
- Deleting a room handles associated surfaces and room-specific data correctly.
- Selecting an object in 3D identifies the same object in the floor plan or elevation when applicable.

Document any current synchronization gaps.

---

# PART VIII — OBJECT AND PRODUCT LIBRARY

## 11. A structured library, not a collection of icons

The library is a critical part of the user experience.

Users need to find real objects, place them accurately, edit them, and associate them with practical renovation information.

Assess the current library's architecture, data model, interaction patterns, and extensibility.

### 11.1 Object categories

Evaluate support for relevant categories, including:

- Doors and windows.
- Walls and partitions.
- Structural and architectural elements.
- Flooring and wall finishes.
- Tiles.
- Paint and wallpaper.
- Kitchen cabinets and appliances.
- Bathroom fixtures.
- Toilets, sinks, taps, and showers.
- Furniture.
- Lighting.
- Electrical components.
- Plumbing components.
- Storage.
- Heating and ventilation elements.
- Decorative objects.
- Custom user-defined objects.

A category should only be considered implemented if it has a functional and coherent representation.

### 11.2 Object metadata

An object definition may include:

- Name.
- Category and subcategory.
- Manufacturer.
- Product identifier.
- Description.
- Image or preview.
- Width, height, depth, and other relevant dimensions.
- Default placement behavior.
- Supported orientations.
- Anchor or insertion point.
- Host requirements, such as a wall or floor.
- Material and finish options.
- Price and currency.
- Supplier.
- Product URL.
- Installation documentation.
- Technical specifications.
- Model or geometry reference.
- Tags and search terms.

Distinguish reusable product definitions from placed instances.

A product in the library is a reusable definition. An object placed in a particular room is an instance with its own position, orientation, configuration, and contextual information.

### 11.3 Placement and manipulation

Evaluate whether users can:

- Drag an object from the library into the canvas.
- Place an object by clicking a target position.
- Preview placement before confirming.
- Rotate before placement.
- Enter exact dimensions.
- Snap to walls, floors, corners, and alignment points.
- Attach objects to walls or other valid hosts.
- Duplicate existing objects.
- Replace an object with another compatible product.
- Preserve placement where dimensions and attachment rules allow.
- Move an object between rooms.
- Delete an instance without deleting the library definition.

### 11.4 Product discovery and filtering

Assess:

- Search by name.
- Search by category.
- Search by manufacturer.
- Filter by dimensions.
- Filter by price.
- Filter by material and finish.
- Favorites.
- Recently used objects.
- Project-specific objects.
- Custom objects.
- Recently placed products.

Search should remain fast and usable as the library grows.

### 11.5 Custom objects and geometry

Users should eventually be able to define their own objects when a suitable library item does not exist.

Investigate what the current architecture permits:

- Basic parametric shapes.
- Editable dimensions.
- Custom geometry.
- Imported models.
- Custom thumbnails.
- User-defined metadata.
- Reusable object templates.

The system should distinguish a generic placeholder shape from a real product model with actual dimensions and specifications.

### 11.6 Object behavior and constraints

Objects should be able to express basic rules.

Examples:

- A mirror attaches to a wall.
- A cabinet rests on the floor or attaches to a wall.
- A door is hosted by a wall opening.
- A light fixture attaches to a ceiling or wall.
- A tile finish is applied to a surface rather than floating independently in space.

Investigate whether these are genuine relationships or merely visual positioning conventions.

---

# PART IX — THE DIGITAL TWIN AND DATA RELATIONSHIPS

## 12. Connect spatial objects to renovation information

The core value of Renofine is that the design model and the practical renovation plan are connected.

Audit whether every relevant entity can be traced through its relationships.

A typical chain might look like:

Project → Floor → Room → Wall → Surface → Finish → Product → Supplier → Cost → Installation task → Instructions → Documentation.

This is an example of the intended conceptual relationship, not a requirement that every entity must be implemented as a literal relational database table.

### 12.1 Object-level information

A placed object or architectural element should be capable of holding or referencing relevant information such as:

- Specifications.
- Product details.
- Dimensions.
- Finish.
- Quantity.
- Cost.
- Supplier.
- Delivery status.
- Installation instructions.
- Photos.
- Files.
- Notes.
- Related tasks.
- Responsible person.
- Renovation status.

Avoid creating independent copies of the same information in multiple parts of the application.

### 12.2 Spatially contextualized tasks

A task should be able to reference a specific location or object.

Examples:

- Remove existing tiles on the bathroom north wall.
- Install waterproofing on the shower wall.
- Fit a particular cabinet in the kitchen.
- Paint the bedroom ceiling.
- Install a specific flooring product in the hallway.

Users should be able to navigate from the task to the relevant location in the model.

Where possible, selecting the location should reveal the associated task, products, and instructions.

### 12.3 Information consistency

Investigate how the system handles changes.

If a product's price changes, the relevant budget calculations should update according to the intended pricing model.

If an object is moved to another room, its location-dependent relationships should update.

If a wall is deleted, the application should not silently orphan its surfaces, attachments, tasks, or documentation.

Define which data should be preserved, which should be recalculated, and which should require explicit user confirmation.

### 12.4 Traceability and provenance

The user should be able to distinguish:

- Measured dimensions.
- User-entered estimates.
- Automatically calculated quantities.
- AI-generated suggestions.
- Imported specifications.
- Confirmed product information.

Critical measurements and costs should not silently become authoritative simply because an AI generated them.

---

# PART X — RENOVATION PROJECT MANAGEMENT

## 13. From design to execution

The application must support the practical work required to complete a renovation.

Evaluate whether the project management functionality is connected to the spatial model or exists as an independent task list.

### 13.1 Tasks and work packages

Assess support for:

- Task creation.
- Titles and descriptions.
- Status.
- Priority.
- Assignee.
- Due dates.
- Start dates.
- Dependencies.
- Estimated duration.
- Estimated cost.
- Actual cost.
- Checklists.
- Attachments.
- Notes.
- Comments.
- Relevant rooms, walls, surfaces, and objects.

### 13.2 Phases and dependencies

Renovations involve sequences of work.

Examples include demolition, structural work, electrical and plumbing, surface preparation, waterproofing, installation, painting, and finishing.

Assess whether the system supports:

- Phases.
- Task grouping.
- Dependencies.
- Blocked tasks.
- Milestones.
- Progress tracking.
- Basic timeline or Gantt-style views.
- Warnings about conflicting or incomplete prerequisites.

The application should avoid implying that a renovation schedule is valid when dependencies are missing or contradictory.

### 13.3 Materials and quantity planning

Assess whether the application can derive material quantities from the spatial model.

Examples include:

- Floor area for flooring.
- Wall area for paint or wallpaper.
- Tile counts based on surface dimensions and tile size.
- Quantities of cabinets, fixtures, and appliances.
- Estimated quantities of installation materials.
- Waste allowances.
- Pack sizes.
- Minimum purchase quantities.

For each calculation, determine whether the result is geometrically accurate, a reasonable estimate, or simply manually entered.

Material calculations should expose their assumptions and allow manual adjustment.

### 13.4 Budgeting

Assess support for:

- Estimated product costs.
- Labor costs.
- Quantity-based calculations.
- Supplier pricing.
- Taxes where applicable.
- Waste and contingency.
- Actual expenditure.
- Budget versus actual comparison.
- Room-level and project-level totals.
- Cost allocation across tasks.
- Exportable cost breakdowns.

Avoid double-counting products when the same item is referenced by several tasks.

### 13.5 Documentation and handover

The platform should make the project useful outside the application.

Evaluate the ability to produce or share:

- Project summaries.
- Room specifications.
- Product lists.
- Material takeoffs.
- Task lists.
- Installation instructions.
- Measurement sheets.
- Reference images.
- Annotated drawings.
- Contractor handover packages.

Consider printable and exportable PDF reports as well as structured data exports.

The exported information should reflect the actual current project state.

---

# PART XI — UI AND UX DESIGN STANDARD

## 14. Overall application experience

The interface should feel like a premium, modern design tool built for normal people.

It should be visually appealing, calm, purposeful, and efficient.

The application should avoid:

- Excessive borders and nested cards.
- Unnecessary dashboards.
- Decorative controls with no clear purpose.
- Excessive modal dialogs.
- Dense forms that overwhelm beginners.
- Inconsistent spacing and typography.
- Excessive use of accent colors.
- Tiny controls that are difficult to select.
- Large empty areas that waste valuable workspace.
- Unexplained icons.
- Important information hidden behind too many clicks.

Assess the actual implementation against these expectations.

### 14.1 Workspace structure

Evaluate whether the application has a coherent hierarchy consisting of:

- Project navigation.
- Main working canvas.
- Tool selection.
- Context-sensitive properties.
- Object or product library.
- Relevant project information.
- View switching.
- Save and status indicators.

The exact arrangement may vary, but the canvas should receive sufficient space.

### 14.2 Context-sensitive interface

Controls should change according to the selected object and current mode.

Selecting a wall should reveal wall-specific properties.

Selecting a cabinet should reveal its dimensions, orientation, attachment, and product details.

Selecting a room should reveal room properties, area, finishes, and tasks.

Selecting a surface should reveal relevant finish and material controls.

Avoid presenting every possible property at once.

### 14.3 Progressive disclosure

Basic actions should be easy to discover.

Advanced settings should be accessible when needed without cluttering the default interface.

For example, moving an object should be straightforward, while precise coordinates, rotation constraints, attachment settings, and advanced geometry properties can live in a contextual inspector.

### 14.4 Visual hierarchy and design system

Inspect:

- Typography.
- Spacing.
- Color system.
- Contrast.
- Iconography.
- Button hierarchy.
- Input consistency.
- Selection states.
- Hover and focus states.
- Empty states.
- Loading states.
- Error messages.
- Confirmation dialogs.
- Responsive behavior.

Identify duplicated or inconsistent UI patterns.

### 14.5 Onboarding and discoverability

A first-time user should understand how to start a project and create a simple room without needing a tutorial video.

Assess whether the application offers:

- Useful starter templates.
- A guided initial workflow.
- Clear empty states.
- Contextual tips.
- Discoverable tools.
- Undo and recovery.
- Helpful validation messages.
- A clear distinction between required and optional information.

Avoid forcing users through lengthy onboarding before they can begin drawing.

### 14.6 Interaction feedback

Every meaningful action should have appropriate feedback.

Examples:

- Visual preview during drawing.
- Selected-object highlighting.
- Snap indicators.
- Dimension previews.
- Clear confirmation after successful operations.
- Visible save status.
- Loading feedback for expensive operations.
- Actionable errors when operations fail.

### 14.7 Accessibility and input support

Assess:

- Keyboard navigation.
- Visible focus states.
- Sufficient contrast.
- Readable labels.
- Tooltips for unfamiliar icons.
- Keyboard shortcuts.
- Appropriate touch targets.
- Reduced-motion considerations where relevant.

Do not treat accessibility as a final cosmetic task.

---

# PART XII — SMART SHORTCUTS AND EDITING EFFICIENCY

## 15. Professional-grade editing workflows

The application should make frequent operations fast.

Evaluate both the individual shortcuts and the consistency of their behavior across different views.

### 15.1 Essential keyboard shortcuts

Consider a coherent shortcut system for:

- Select.
- Escape or cancel.
- Undo.
- Redo.
- Copy.
- Cut.
- Paste.
- Duplicate.
- Delete.
- Group.
- Ungroup.
- Zoom in and out.
- Zoom to fit.
- Pan.
- Toggle grid.
- Toggle snapping.
- Switch tools.
- Switch views.
- Save.

Use familiar conventions where practical.

Avoid conflicts with browser shortcuts and native text editing. Shortcuts should not unexpectedly delete text or trigger canvas actions while a text field is focused.

### 15.2 Copy, cut, paste and duplicate

Audit these as real object operations, not merely UI controls.

The application should define how these actions behave for:

- Individual objects.
- Multiple selections.
- Groups.
- Wall-mounted objects.
- Product instances.
- Surface assignments.
- Tasks and associated metadata.

For example, duplicating a cabinet should generally create a new placed instance while preserving the reusable product reference.

Duplicating a wall should not automatically create duplicate rooms or corrupt shared boundaries.

The behavior must be deliberate and predictable.

### 15.3 Transformations

Assess:

- Drag to move.
- Numeric positioning.
- Rotation handles.
- Numeric rotation.
- Resizing handles.
- Numeric dimensions.
- Alignment.
- Distribution.
- Mirroring where supported.
- Constrained movement.
- Multi-object transformations.
- Repeated duplication.
- Snapping during transformations.

### 15.4 Selection and keyboard focus

Investigate whether the application distinguishes between:

- Selecting a canvas object.
- Editing text.
- Entering numeric values.
- Navigating menus.
- Operating the 3D camera.
- Using keyboard shortcuts.

Many subtle UX defects originate from poorly managed focus and input states.

### 15.5 Undo and redo

Undo and redo are essential for an editing tool.

Assess whether they cover the entire meaningful editing workflow.

Examples include drawing, deleting, moving, rotating, resizing, changing properties, assigning materials, placing products, and modifying connected geometry.

Undo must restore the correct state, including relevant relationships and metadata.

Investigate whether operations are grouped into sensible history steps and whether undo remains reliable after persistence or view changes.

---

# PART XIII — AI-ASSISTED WORKFLOWS

## 16. AI as a practical productivity layer

AI should help users complete real tasks more quickly.

Evaluate existing AI functionality and identify opportunities that are genuinely supported by the application's data model.

### 16.1 Natural-language project editing

Potential examples:

- "Create a rectangular bedroom measuring 3.5 by 4 meters."
- "Add a 90-centimeter door to the left side of this wall."
- "Put a 120-centimeter vanity on the wall opposite the entrance."
- "Change the bathroom floor to these tiles."
- "Create a shopping list for the selected room."
- "Generate a preliminary task sequence for renovating this bathroom."

Determine whether the architecture can translate these requests into validated model operations.

AI should not directly mutate arbitrary application state without validation.

### 16.2 AI-assisted measurements and planning

Potential capabilities include:

- Interpreting uploaded floor plans.
- Extracting dimensions from drawings.
- Suggesting room layouts.
- Identifying missing information.
- Suggesting products based on dimensions and constraints.
- Estimating material quantities.
- Drafting task plans.
- Generating room-specific installation summaries.
- Detecting inconsistencies in project documentation.

Clearly distinguish verified measurements from estimates and AI suggestions.

### 16.3 AI and the spatial model

Investigate whether AI can access structured project context.

It should ideally understand the relevant objects, dimensions, room boundaries, products, tasks, and constraints rather than receiving only a screenshot.

Where appropriate, AI should operate through explicit, validated tools or commands such as:

- Create room.
- Modify wall.
- Place object.
- Change material.
- Retrieve dimensions.
- Calculate quantities.
- Create task.
- Update product assignment.

This creates a safer and more maintainable foundation than allowing an AI model to generate arbitrary geometry or application code at runtime.

### 16.4 Confirmation and reversibility

For consequential edits:

- Preview proposed changes.
- Explain important assumptions.
- Validate dimensions and constraints.
- Request confirmation when appropriate.
- Preserve undo capability.
- Provide a clear result summary.

AI-generated suggestions should never silently overwrite important user work.

### 16.5 AI feature prioritization

Rank possible AI features by:

- User value.
- Implementation complexity.
- Data quality requirements.
- Reliability.
- Cost.
- Frequency of use.
- Risk of misleading the user.

Do not recommend AI for workflows that deterministic software can perform more accurately and cheaply.

---

# PART XIV — TECHNICAL ARCHITECTURE AND RELIABILITY

## 17. Frontend architecture

Inspect:

- Component structure.
- Separation of domain logic and presentation.
- State ownership.
- Derived state.
- Event handling.
- Rendering performance.
- Re-render frequency.
- Error boundaries.
- Type safety.
- Validation.
- Reusable UI primitives.
- Separation between 2D, 3D, and domain logic.

Determine whether geometry calculations are duplicated across components.

A geometry change should not require unrelated UI components to implement their own versions of wall intersection or room area calculations.

Recommend a shared domain layer where appropriate.

## 18. State management and data integrity

Investigate:

- The authoritative source of project state.
- How editing operations are applied.
- How state is shared between views.
- How derived geometry is calculated.
- How concurrent edits are handled, if applicable.
- How invalid updates are prevented.
- How stale references are avoided.
- How undo and redo interact with persistence.
- How deleted objects and their dependent data are handled.

Avoid unnecessary duplication of derived data.

For example, room area should generally be derived from authoritative room geometry rather than independently maintained in several components.

If computed values are cached, assess how cache invalidation is handled.

## 19. Persistence and project recovery

Evaluate whether users can trust the application with substantial work.

Test or inspect:

- Save behavior.
- Autosave.
- Reload and restore.
- Database persistence.
- Error handling during save.
- Handling of interrupted sessions.
- Unsaved-change warnings.
- Project duplication.
- Versioning or migration strategy.
- Large project handling.
- Recovery after failed edits.

A successful save indicator must mean the data was actually persisted.

## 20. Performance and scalability

Assess likely behavior as projects become more complex.

Consider:

- Hundreds of objects.
- Large product libraries.
- Complex wall networks.
- Multiple rooms.
- Multiple floors.
- Large textures and models.
- Repeated edits.
- Expensive geometry recomputation.
- Large undo histories.

Identify performance risks in the current architecture.

Do not claim specific frame rates or loading times unless measured.

Recommend profiling before speculative optimization.

## 21. Security and data handling

Inspect:

- Authentication and authorization.
- Project ownership.
- Access controls.
- Database security policies.
- File upload handling.
- API key handling.
- External service permissions.
- Exposure of private project data.
- Validation of untrusted input.
- Safe handling of AI-generated actions.

Clearly distinguish confirmed vulnerabilities from areas requiring further testing.

---

# PART XV — TESTING AND QUALITY ASSURANCE

## 22. Functional correctness

Develop a testing strategy around actual user workflows.

The most important tests should cover complete operations rather than isolated component rendering.

Examples:

1. Create a project.
2. Draw four connected walls.
3. Verify that a room is created.
4. Check room dimensions and area.
5. Add a door and a window.
6. Open the wall elevation.
7. Place a wall-mounted cabinet.
8. Switch to 3D.
9. Verify geometry and placement.
10. Change a wall dimension.
11. Verify that dependent geometry updates.
12. Assign a finish to a surface.
13. Associate a real product with the finish.
14. Create an installation task.
15. Save, reload, and verify that the project remains consistent.

Include tests for deletion, undo, redo, invalid geometry, copy/paste, object transformations, and disconnected wall segments.

### 22.1 Geometry testing

Test:

- Rectangle rooms.
- Irregular polygons.
- L-, T-, and cross-junctions.
- Different wall thicknesses.
- Doors and windows.
- Wall movement.
- Wall resizing.
- Room merging and splitting.
- Invalid boundaries.
- Surface recalculation.
- Repeated transformations.

### 22.2 Cross-view testing

Test whether the same object retains its identity and meaningful properties when edited across 2D, elevation, and 3D.

### 22.3 Persistence testing

Verify that save and reload preserve:

- Geometry.
- Dimensions.
- Object placement.
- Product assignments.
- Surface finishes.
- Tasks.
- Metadata.
- Relationships.
- Relevant editing state.

### 22.4 UX testing

Assess whether a new user can complete core tasks without unnecessary confusion.

Look for:

- Ambiguous controls.
- Hidden requirements.
- Unclear modes.
- Accidental selections.
- Unexpected snapping.
- Lost work.
- Confusing errors.
- Excessive interaction steps.

Do not claim that usability has been validated with real users unless such testing has actually occurred.

---

# PART XVI — PRIORITIZATION AND DELIVERY STRATEGY

## 23. Prioritize by user value and architectural importance

Do not produce a flat list of hundreds of features without prioritization.

Classify findings into:

### P0 — Critical

Issues that prevent trustworthy use of the application, corrupt project data, break essential workflows, or make the core product concept impossible.

### P1 — Core product foundation

Missing or weak capabilities that must be addressed for the application to function as a credible renovation planning and design tool.

Examples may include a coherent spatial model, reliable room geometry, persistent editing, and synchronized views.

### P2 — High-value product capabilities

Features that significantly improve the practical value of the application, such as better object placement, product relationships, material calculations, and renovation documentation.

### P3 — Advanced capabilities

Features that improve the experience or expand the product's scope, such as advanced 3D presentation, complex object libraries, more sophisticated AI interactions, and advanced collaboration.

Use these classifications only after examining the current application. Do not automatically assign every foundational-sounding item to P0.

## 24. Distinguish architectural work from feature work

For each major gap, identify whether it requires:

- A local bug fix.
- A UI improvement.
- A new feature.
- A domain model change.
- A geometry-engine change.
- A database migration.
- A rendering architecture change.
- A broader refactor.

Explain when an apparently small feature depends on deeper architectural work.

For example, reliable automatic room detection may require changes to wall connectivity and geometry representation rather than a new room-drawing component.

## 25. Roadmap

Propose a phased roadmap that preserves working functionality.

Use the following conceptual phases as a starting point, adjusting them to the actual codebase.

**Phase A — Stabilize the foundation**

Address data integrity, essential geometry defects, persistence, and critical UX problems.

**Phase B — Establish a reliable 2D spatial editor**

Complete wall drawing, room generation, dimensions, snapping, object transformations, and undo/redo.

**Phase C — Synchronize architectural views**

Establish reliable wall elevations, surface assignments, and a coherent 3D model.

**Phase D — Connect the renovation workflow**

Connect products, materials, quantities, costs, tasks, and documentation to the spatial model.

**Phase E — Improve professional polish and efficiency**

Refine the interface, shortcuts, object library, onboarding, performance, and export workflows.

**Phase F — Add intelligent AI workflows**

Introduce validated AI operations and assistance based on the reliable underlying model.

These phases are provisional. Reorder them according to the existing implementation and dependency graph.

For each proposed phase, identify:

- Goals.
- Dependencies.
- Scope.
- Expected user value.
- Main technical risks.
- Acceptance criteria.
- What should explicitly remain out of scope.

Avoid arbitrary time estimates unsupported by an understanding of the codebase.

---

# PART XVII — REQUIRED AUDIT DELIVERABLES

## 26. Deliverable 1: Executive assessment

Provide a concise but substantive overview of:

- What Renofine actually is today.
- Its strongest existing capabilities.
- Its most important weaknesses.
- Its readiness for real users.
- The largest gap between the current product and the vision.
- The three to five most important next decisions.

Do not confuse the quality of the current UI with the maturity of the underlying product.

## 27. Deliverable 2: Repository and architecture map

Document the relevant architecture, including:

- Application structure.
- Key components.
- Domain models.
- Geometry implementation.
- Rendering stack.
- State management.
- Persistence.
- API and integration layer.
- Existing testing infrastructure.

Reference actual file paths and symbols.

Identify important dependencies and architectural bottlenecks.

## 28. Deliverable 3: Capability scorecard

Create a detailed scorecard grouped by the following domains:

1. Spatial model and geometry.
2. Walls and room topology.
3. 2D drawing and editing.
4. Wall elevations.
5. 3D modeling and walkthrough.
6. Object and product library.
7. Digital twin and data relationships.
8. Project management.
9. UI and UX.
10. Shortcuts and editing efficiency.
11. AI functionality.
12. Persistence and reliability.
13. Performance and scalability.
14. Testing and quality assurance.

For each domain, include:

- Overall score.
- Most important findings.
- Verified capabilities.
- Missing or incomplete functionality.
- Technical risks.
- Priority.

Also include a more granular requirement-by-requirement scorecard for the important items in this specification.

## 29. Deliverable 4: Detailed gap register

Create a prioritized list of specific gaps.

Each gap should include:

- ID.
- Category.
- Requirement.
- Current state.
- Evidence.
- Severity.
- User impact.
- Technical implications.
- Recommended solution.
- Dependencies.
- Acceptance criteria.
- Confidence level.

Separate confirmed defects from inferred risks and unverified capabilities.

## 30. Deliverable 5: Architecture recommendations

Identify the most important architectural decisions needed to support the vision.

Discuss, where relevant:

- Spatial data representation.
- Wall and room relationships.
- Shared geometry services.
- Object instances and product definitions.
- Surface and material assignments.
- Cross-view synchronization.
- Undo/redo.
- Persistence.
- Derived calculations.
- Rendering architecture.
- AI tool interfaces.

For every proposed architectural change, explain the problem it solves, why the current approach is insufficient if applicable, and the trade-offs involved.

Do not recommend a wholesale rewrite unless the evidence strongly supports it.

## 31. Deliverable 6: Prioritized implementation roadmap

Produce an actionable roadmap with dependencies and acceptance criteria.

Identify which items can be implemented independently and which require foundational changes.

Distinguish quick wins from structural investments.

Include a proposed definition of done for each phase.

## 32. Deliverable 7: Core end-to-end acceptance tests

Specify the workflows that must work before Renofine can credibly be considered a functional renovation design tool.

At a minimum, cover:

- Creating and editing a room.
- Connecting and modifying walls.
- Generating and updating room areas.
- Adding openings.
- Editing a wall elevation.
- Placing and transforming objects.
- Switching between 2D and 3D.
- Assigning products and finishes.
- Connecting products to quantities and tasks.
- Saving and restoring a project.
- Undoing and redoing edits.
- Handling invalid or ambiguous geometry.

For each workflow, describe the setup, user actions, expected outcome, and failure conditions.

## 33. Deliverable 8: Final product-readiness verdict

End with a candid assessment answering these questions:

1. How far is the current application from the intended vision?
2. Which parts are already strong enough to build upon?
3. Which weaknesses are primarily UX problems?
4. Which weaknesses require deeper architectural changes?
5. What are the biggest risks if development continues without addressing the foundation?
6. What is the smallest credible product scope that would already provide substantial real-world value?
7. What should be built next, and why?
8. Which attractive features should deliberately be postponed?
9. What objective criteria would demonstrate that the application has reached its next maturity level?

Do not invent a percentage-complete estimate unless you define a transparent weighting method and have enough evidence to support it.

---

# PART XVIII — RULES FOR EXECUTION

## 34. Work carefully and do not modify the project during the audit

During the initial audit:

- Do not rewrite files.
- Do not refactor the application.
- Do not install dependencies without a clear need and authorization.
- Do not change the database schema.
- Do not introduce a new rendering or geometry library.
- Do not replace working implementations merely because another approach is theoretically better.
- Do not create new features to conceal existing weaknesses.
- Do not claim that the application passes tests that were not executed.

You may run existing tests, inspect the application, perform non-destructive checks, and create temporary diagnostic artifacts if they do not modify project data or production behavior.

If a destructive or potentially disruptive test is necessary, describe it and obtain authorization before proceeding.

## 35. Be specific and technically grounded

Avoid generic recommendations such as:

- "Improve the UX."
- "Make the editor more robust."
- "Add better AI."
- "Optimize the rendering."
- "Improve the data model."

Instead, explain exactly what is wrong, how it manifests, what must change, and how success can be verified.

## 36. Respect the intended product scope

Do not turn Renofine into a full architectural BIM suite simply because the reference applications contain advanced features.

Focus on the subset of capabilities needed to make renovation planning and execution excellent.

Prioritize coherence over breadth.

A smaller number of deeply integrated, reliable capabilities is more valuable than many disconnected features.

## 37. Final instruction

Begin by inspecting the repository and establishing the actual implementation state.

Then perform the audit in the order defined above.

Present the findings in a structured report with evidence and explicit priorities.

**Your job is to tell me the truth about the product I have, compare it against the product I want, and give me the clearest possible path from one to the other.**

Do not start implementing the roadmap until the audit is complete and I have reviewed the findings.
