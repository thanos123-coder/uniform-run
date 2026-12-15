# Changes

## 0.2.0 · 15 December 2026

A separate full-demand replay calculates the minimum clean inventory for each kit and wash calendar.

The regular calendar needs three shirts by June 3. Including the trial wash reduces the starting requirement to two.

A wash comparison finds garments sent away past the first peak that could return sooner in unused slots on a later wash.

Two units sent in Monday’s slow wash can each use a different fast wash slot before the trial peak. Returning Monday’s batch on the peak morning removes both suggestions.

Added file column mapping, row-level comparisons, redo, sortable results, static HTML reports and CLI comparisons. The original workspace schema is unchanged.

## 0.1.0 · Initial local edition

Find when the family will run out of clean school or work clothing under its actual wash and return calendar. Includes offline editing, example inputs, CLI, result exports and automated checks.
