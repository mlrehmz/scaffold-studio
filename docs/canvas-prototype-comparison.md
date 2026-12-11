# Canvas layout prototype comparison

The prototype compared two left-inspector patterns on the same checkout activity diagram. A keeps the block palette and property inspector in a persistent dock. B keeps a narrow tool rail and opens a selection inspector over the canvas only after a node or flow is selected.

## Same browser task

The prior successful Playwright run started each variant with the same 10-node, 10-flow checkout workflow. It placed a `Review refund` action, connected it to `Finish`, changed the new flow guard to `approved`, panned, zoomed, and undid the guard edit. Both runs verified 11 nodes and 11 flows after the edit, camera movement after pan and zoom, and an empty guard after Undo.

At a 1440×960 viewport, the recorded canvas widths were 1016 px for A and 1192 px for B while no inspector selection was open. B showed 176 px more viewport width in that state. Its 228 px inspector floats over the canvas once selected, so the raw viewport comparison does not say whether the panel obscures active diagram content. The measurement record is in [canvas-prototype-measurements.json](canvas-prototype-measurements.json).

## Reconstructed layout images

The temporary prototype workspace and its original PNG captures were lost after a session interruption. These two images are reconstructed illustrations of the compared layouts using the recorded dimensions and task outcome. They are not fresh browser screenshots.

### A · Persistent left inspector

![Reconstructed layout A with its persistent left inspector](images/canvas-layout-a.png)

### B · Selection-driven inspector

![Reconstructed layout B with its selection inspector open](images/canvas-layout-b.png)

## Decision and limits

The earlier design selection favored B because the unselected canvas keeps 176 px more horizontal space. The comparison exercised the same basic placement, connection, guard-edit, pan, zoom, and undo sequence in both layouts. It did not measure frame intervals, dropped frames, the 100-node/150-flow workload, or user preference. B's overlay should be checked against dense diagrams before treating the layout choice as final.
