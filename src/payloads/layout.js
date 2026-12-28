// Flattens a CreateView response into a list of field definitions.
// Shape: data.templateMeta.data[] (panels) -> attributes[] (rows) -> fields
export function layoutFields(body) {
  const panels = body?.data?.templateMeta?.data;
  if (!Array.isArray(panels)) {
    return [];
  }
  return panels
    .flatMap((panel) => (Array.isArray(panel?.attributes) ? panel.attributes : []))
    .flatMap((row) => (Array.isArray(row) ? row : []))
    .filter((field) => field && typeof field === 'object');
}

// Returns the records of a ListView response, or null when it has an unknown shape.
export function listRecords(body) {
  // Records are either nested under templateMeta, like CreateView fields, or directly in data.
  const data = body?.data;
  if (Array.isArray(data?.templateMeta?.data)) {
    return data.templateMeta.data;
  }
  return Array.isArray(data) ? data : null;
}
