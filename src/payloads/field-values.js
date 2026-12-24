// Generates a value for each field of a CreateView form. Ported from Locust's faker_utils.py.
// Deliberate differences from Locust:
// - emails and URLs always use example.com, and phone numbers start with 000
// - type is checked before name, so a checkbox called email_opt_out stays a checkbox
// - number words must match a whole part of the name, so "corporate" no longer matches "rate"
// - start dates are generated first, so an end date is always later
// - a currency that comes with options is one of those options, not an amount
import { pick, randomInt } from '../lib/random.js';

// These need a real related record, an upload, or a value computed by the server.
const SKIPPED_TYPES = [
  'relate', 'parent', 'link', 'id', 'image', 'file', 'html', 'iframe', 'line_item', 'function', 'readonly',
];
const USER_FIELDS = ['assigned_user_name', 'modified_by_name', 'created_by_name'];
const NUMBER_WORDS = [
  'amount', 'price', 'cost', 'discount', 'tax', 'shipping', 'rate', 'total', 'subtotal', 'unit',
];

const FIRST_NAMES = ['Asha', 'Daniel', 'Grace', 'Imran', 'Maria', 'Noah', 'Priya', 'Tomas'];
const LAST_NAMES = ['Carter', 'Fernandes', 'Iyer', 'Khan', 'Lopez', 'Novak', 'Patel', 'Reed'];
const CITIES = ['Lakeside', 'Northfield', 'Riverton', 'Springdale'];
const STATES = ['Colorado', 'Ohio', 'Oregon', 'Texas'];
const COUNTRIES = ['Canada', 'India', 'Kenya', 'Spain'];
const WORDS = ['amber', 'branch', 'copper', 'delta', 'harbor', 'meadow', 'orbit', 'signal', 'timber', 'velvet'];

const DAY = 24 * 60 * 60 * 1000;

// Returns { fieldName: value }, leaving out fields that have no usable value.
// `marker` is the unique ID of this record; it keeps email addresses unique.
export function buildAttributes(fields, marker) {
  const isStart = (field) => nameOf(field).includes('start');
  const ordered = [...fields.filter(isStart), ...fields.filter((field) => !isStart(field))];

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

function generateValue(field, context) {
  const name = nameOf(field);
  const type = field.type;

  if (USER_FIELDS.includes(name)) {
    return { id: '1', value: 'admin' };
  }
  if (SKIPPED_TYPES.includes(type)) {
    return null;
  }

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
    case 'currency':
      return field.options ? pick(enumOptions(field)) : randomAmount();
    case 'int':
      return randomInt(1, 10000);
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
  if (name.includes('address_')) {
    return addressValue(name); // the convert screen gives these the type varchar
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
export function enumOptions(field) {
  const raw = field.options || [];
  const values = Array.isArray(raw)
    ? raw.map((item) => (item && typeof item === 'object' ? item.value : item))
    : Object.keys(raw);
  return values.filter((value) => value !== '' && value !== null && value !== undefined);
}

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

function addressValue(name) {
  if (name.includes('city')) return pick(CITIES);
  if (name.includes('state')) return pick(STATES);
  if (name.includes('postalcode') || name.includes('zip')) return String(randomInt(10000, 99999));
  if (name.includes('country')) return pick(COUNTRIES);
  return `${randomInt(1, 999)} Example Street`;
}

function nameOf(field) {
  return (field.name || '').toLowerCase();
}

function randomAmount() {
  return randomInt(1000, 1000000) / 100; // 10.00 to 10000.00
}

function sentence() {
  return `Test text: ${Array.from({ length: 8 }, () => pick(WORDS)).join(' ')}.`;
}
