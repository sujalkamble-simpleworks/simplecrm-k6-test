import { buildAttributes } from './field-values.js';

// Every test lead's last name starts with this. The cleanup script searches for it.
export function leadName(marker) {
  return `LoadTest ${marker}`;
}

// Builds the lead from the fields the CRM's own form returned.
// The marker goes into the last name so test leads can be found and deleted later.
// Returns null when the form has no last_name, because the lead could not be marked.
export function buildLead(fields, marker) {
  const attributes = buildAttributes(fields, marker);
  if (attributes.last_name === undefined) {
    return null;
  }
  attributes.last_name = leadName(marker);
  if (attributes.description !== undefined) {
    attributes.description = `Load test record ${marker}. Safe to delete.`;
  }
  return attributes;
}
