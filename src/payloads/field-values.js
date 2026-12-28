// Generates a value for each field of a CreateView form. Ported from Locust's faker_utils.py.
// Deliberate differences from Locust:
// - emails and URLs always use example.com, and phone numbers start with 000
// - type is checked before name, so a checkbox called email_opt_out stays a checkbox
// - number words must match a whole part of the name, so "corporate" no longer matches "rate"
// - start dates are generated first, so an end date is always later

// These need a real related record, an upload, or a value computed by the server.
const SKIPPED_TYPES = [
  'relate', 'parent', 'link', 'id', 'image', 'file', 'html', 'iframe', 'line_item', 'function', 'readonly',
];
// User fields are set to the admin user, as in Locust.
const USER_FIELDS = ['assigned_user_name', 'modified_by_name', 'created_by_name'];
// A text field whose name contains one of these words gets a number.
const NUMBER_WORDS = [
  'amount', 'price', 'cost', 'discount', 'tax', 'shipping', 'rate', 'total', 'subtotal', 'unit',
];

// Fake values to pick from.
const FIRST_NAMES = ['Asha', 'Daniel', 'Grace', 'Imran', 'Maria', 'Noah', 'Priya', 'Tomas'];
const LAST_NAMES = ['Carter', 'Fernandes', 'Iyer', 'Khan', 'Lopez', 'Novak', 'Patel', 'Reed'];
const CITIES = ['Lakeside', 'Northfield', 'Riverton', 'Springdale'];
const STATES = ['Colorado', 'Ohio', 'Oregon', 'Texas'];
const COUNTRIES = ['Canada', 'India', 'Kenya', 'Spain'];
const WORDS = ['amber', 'branch', 'copper', 'delta', 'harbor', 'meadow', 'orbit', 'signal', 'timber', 'velvet'];

// One day in milliseconds.
const DAY = 24 * 60 * 60 * 1000;

// Returns { fieldName: value }, leaving out fields that have no usable value.
// `marker` is the unique ID of this record; it keeps email addresses unique.
export function buildAttributes(fields, marker) {
  // Start fields go first, so end dates can be set after them.
  const isStart = (field) => nameOf(field).includes('start');
  const ordered = [...fields.filter(isStart), ...fields.filter((field) => !isStart(field))];

  // `context` carries values from one field to the next: the marker and the chosen start date and time.
  const context = { marker, startDate: null, startTime: null };
  const attributes = {};
  for (const field of ordered) {
    const value = field.name ? generateValue(field, context) : null;
    if (value !== null) {
      attributes[field.name] = value;
    }
  }
  return attributes;
}

// Returns a value for one field, or null to leave it out.
// Tried in this order: user fields, skipped types, typed fields, the field's name, the remaining types.
function generateValue(field, context) {
  const name = nameOf(field);
  const type = field.type;

  if (USER_FIELDS.includes(name)) {
    return { id: '1', value: 'admin' };
  }
  if (SKIPPED_TYPES.includes(type)) {
    return null;
  }

  // Types that decide the value on their own, whatever the field is called.
  switch (type) {
    case 'bool':
      return Math.random() < 0.5;
    case 'enum':
    case 'dynamicenum':
    case 'radioenum':
      return pick(enumOptions(field));
    case 'multienum': {
      const option = pick(enumOptions(field));
      return option === null ? null : [option];
    }
    case 'int':
      return randomInt(1, 10000);
    case 'currency':
    case 'decimal':
    case 'float':
      return randomAmount();
    case 'date':
      return dateValue(name, context).toISOString().slice(0, 10);
    case 'datetime':
    case 'datetimecombo':
      return dateTimeValue(name, context).toISOString().slice(0, 19).replace('T', ' ');
  }

  // Free-text fields: the name says what belongs in them.
  if (name.split('_').some((part) => NUMBER_WORDS.includes(part))) {
    return randomAmount();
  }
  if (name.includes('email')) {
    return `${context.marker}@example.com`;
  }
  if (name.includes('phone') || name.includes('mobile') || type === 'phone') {
    return `000${String(randomInt(0, 9999999)).padStart(7, '0')}`;
  }
  if (name === 'first_name') {
    return pick(FIRST_NAMES);
  }
  if (name.includes('name') || type === 'name') {
    return `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`;
  }
  if (name.includes('url') || name.includes('link') || type === 'url') {
    return `https://example.com/${pick(WORDS)}`;
  }

  // Nothing in the name matched: fall back to the field's type.
  switch (type) {
    case 'text':
    case 'textarea':
      return sentence();
    case 'wysiwyg':
      return `<p>${sentence()}</p>`;
    case 'address':
      return addressValue(name);
    case 'varchar':
    case 'char':
      return pick(WORDS);
    default:
      return null; // unknown type: leave it out, as Locust does
  }
}

// Options arrive as { key: label }, as [{ value, label }] or as [value]. Blank entries are placeholders.
function enumOptions(field) {
  const raw = field.options || [];
  const values = Array.isArray(raw)
    ? raw.map((item) => (item && typeof item === 'object' ? item.value : item))
    : Object.keys(raw);
  return values.filter((value) => value !== '' && value !== null && value !== undefined);
}

// Start: within 30 days. Due or end: 1-14 days after the start. Any other date: within 30 days.
function dateValue(name, context) {
  if (name.includes('start')) {
    context.startDate = Date.now() + randomInt(0, 30) * DAY;
    return new Date(context.startDate);
  }
  if (/due|end|finish/.test(name) && context.startDate) {
    return new Date(context.startDate + randomInt(1, 14) * DAY);
  }
  return new Date(Date.now() + randomInt(1, 30) * DAY);
}

// Start: within 30 days. End: 30 minutes to 4 hours after the start. Any other: within the past year.
function dateTimeValue(name, context) {
  if (name.includes('start')) {
    context.startTime = Date.now() + randomInt(1, 30 * 24 * 60) * 60 * 1000;
    return new Date(context.startTime);
  }
  if (/end|finish/.test(name)) {
    return new Date((context.startTime || Date.now()) + randomInt(30, 240) * 60 * 1000);
  }
  return new Date(Date.now() - randomInt(0, 365) * DAY);
}

// One part of an address, chosen by the field name. Anything else gets a street.
function addressValue(name) {
  if (name.includes('city')) return pick(CITIES);
  if (name.includes('state')) return pick(STATES);
  if (name.includes('postalcode') || name.includes('zip')) return String(randomInt(10000, 99999));
  if (name.includes('country')) return pick(COUNTRIES);
  return `${randomInt(1, 999)} Example Street`;
}

// Small helpers: the field name in lowercase, a random item, a random whole number, an amount, a sentence.
function nameOf(field) {
  return (field.name || '').toLowerCase();
}

function pick(list) {
  return list.length > 0 ? list[randomInt(0, list.length - 1)] : null;
}

function randomInt(min, max) {
  return min + Math.floor(Math.random() * (max - min + 1));
}

function randomAmount() {
  return randomInt(1000, 1000000) / 100; // 10.00 to 10000.00
}

function sentence() {
  return `Test text: ${Array.from({ length: 8 }, () => pick(WORDS)).join(' ')}.`;
}
