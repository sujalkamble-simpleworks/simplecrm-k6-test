import { buildRecord, nameField } from './record.js';

// What a lead is converted into. The convert screen also offers a note, a call, a meeting and a task.
// Like Locust, those stay empty, so the CRM does not create them.
export const CONVERTED_TO = ['Contacts', 'Accounts', 'Opportunities'];

// Fills in the CRM's own convert screen for a lead.
// Returns { conversion, problem }. When problem is not null, the conversion must not be sent.
export function buildConversion(screenFields, leadId, marker) {
  const values = Object.fromEntries(screenFields.filter((field) => field.name).map((field) => [field.name, '']));
  const problems = [];

  for (const module of CONVERTED_TO) {
    const { attributes, problem } = fillSection(screenFields, module, marker);
    if (problem) {
      problems.push(`${module}: ${problem}`);
    } else {
      Object.assign(values, attributes, { [`new${module}`]: 'on', [`convert_create_${module}`]: 'true' });
    }
  }

  return {
    conversion: { module: 'Leads', record: leadId, action: 'ConvertLead', ...values },
    problem: problems.join('; ') || null,
  };
}

// The screen puts the module in front of each field name: Contactslast_name is the contact's last_name.
function fillSection(screenFields, module, marker) {
  const fields = screenFields
    .filter((field) => field.name?.startsWith(module))
    .map((field) => ({ ...field, name: field.name.slice(module.length) }));

  // Keep what the screen copied from the lead, as a browser does. Names and descriptions are always ours.
  const ours = [nameField(fields), 'description'];
  const prefilled = fields.filter((field) => hasValue(field) && !ours.includes(field.name));
  const { attributes, problem } = buildRecord(
    fields.filter((field) => !prefilled.includes(field)),
    marker
  );
  if (problem) {
    return { problem };
  }

  const dateFields = fields.filter((field) => field.type === 'date').map((field) => field.name);
  const generated = Object.entries(attributes).map(([name, value]) => [
    `${module}${name}`,
    dateFields.includes(name) ? dayFirst(value) : asText(value),
  ]);
  const copied = prefilled.map((field) => [`${module}${field.name}`, field.value]);
  return { attributes: Object.fromEntries([...generated, ...copied]), problem: null };
}

function hasValue({ value }) {
  return (typeof value === 'string' && value.trim() !== '') || typeof value === 'number';
}

// 2026-12-24 becomes 24/12/2026. This screen is the only one that uses that format.
function dayFirst(date) {
  return date.split('-').reverse().join('/');
}

// Locust sends the numbers on this screen as text.
function asText(value) {
  return typeof value === 'number' ? String(value) : value;
}
