import { testDescription, testName } from '../lib/unique.js';
import { buildAttributes } from './field-values.js';

// The fields that can hold a record's name. People have no `name`, only a last name.
const NAME_FIELDS = ['last_name', 'document_name', 'name'];

// Returns the name field of a module's form, or null when it has none.
export function nameField(fields) {
  return NAME_FIELDS.find((name) => fields.some((field) => field.name === name)) || null;
}

// Builds a record for any module from the fields that the CRM's own form returned.
// The marker goes into its name so that the cleanup script can find it.
// Returns { attributes, problem }. When problem is not null, the record must not be saved.
export function buildRecord(fields, marker) {
  const name = nameField(fields);
  if (!name) {
    return { attributes: null, problem: 'its form has no name field, so cleanup could not find the record' };
  }

  const attributes = buildAttributes(fields, marker);
  attributes[name] = testName(marker);
  if (attributes.description !== undefined) {
    attributes.description = testDescription(marker);
  }

  // For example a file, or a link to another record.
  const missing = fields.filter((field) => isRequired(field) && attributes[field.name] === undefined);
  const names = missing.map((field) => field.name).join(', ');
  return { attributes, problem: names ? `k6 cannot fill in its required field: ${names}` : null };
}

function isRequired(field) {
  return [true, 'true', 1, '1'].includes(field.required);
}
