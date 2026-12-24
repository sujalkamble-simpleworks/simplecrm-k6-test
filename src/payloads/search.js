import { pick } from '../lib/random.js';
import { enumOptions } from './field-values.js';
import { layoutFields } from './layout.js';

// Ported from _build_search_filter_query in Locust's self_harvesting.py.
const TEXT_TYPES = ['varchar', 'name', 'char', 'phone'];
const DROPDOWN_TYPES = ['multienum', 'enum', 'dynamicenum', 'radioenum'];
const TERMS = ['a', 'e', 's', 'm', 't', 'corp', 'test'];

// Returns the fields of a search panel that k6 can search: text fields, and dropdowns with options.
export function searchableFields(body) {
  return panelFields(body).filter(
    (field) =>
      field.name &&
      (TEXT_TYPES.includes(field.type) ||
        (DROPDOWN_TYPES.includes(field.type) && enumOptions(field).length > 0))
  );
}

// Half of the searches use a dropdown and half a text field, when the panel has both.
export function buildFilter(fields) {
  const dropdowns = fields.filter((field) => DROPDOWN_TYPES.includes(field.type));
  const texts = fields.filter((field) => TEXT_TYPES.includes(field.type));

  if (texts.length === 0 || (dropdowns.length > 0 && Math.random() < 0.5)) {
    const field = pick(dropdowns);
    return { field: field.name, operator: 'eq', value: pick(enumOptions(field)) };
  }
  return { field: pick(texts).name, operator: 'like', value: pick(TERMS) };
}

// The first shape is the one baseline-dev returns. Locust does not know it, so there it always searches
// `name` for "a". Its advanced_search part holds controls such as sorting, not fields of a record.
// The other shapes are the ones Locust accepts, in the same order.
function panelFields(body) {
  const data = body.data;
  const byName = (fields) =>
    Object.entries(fields || {})
      .filter(([, field]) => field && typeof field === 'object')
      .map(([name, field]) => ({ name, ...field }));

  const shapes = [
    byName(data?.attributes?.basic_search),
    byName(data?.attributes?.tableMetaData?.recordMetaData),
    layoutFields(body),
    Array.isArray(data) ? data.filter((field) => field?.name) : [],
    byName(data?.attributes),
  ];
  return shapes.find((fields) => fields.length > 0) || [];
}
