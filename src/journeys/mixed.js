import { pick } from '../lib/random.js';
import { viewCalendar } from './calendar.js';
import { convertLead } from './convert-lead.js';
import { createRecord } from './create-record.js';
import { filteredSearch } from './filtered-search.js';
import { listRecords } from './list-records.js';
import { massExport } from './mass-export.js';
import { readRecord } from './read-record.js';
import { searchPanel } from './search-panel.js';
import { updateRecord } from './update-record.js';

// The task weights of Locust's SelfHarvestingTaskSet: out of 21 tasks, 6 read a record.
// Its mass update and conversion of existing leads (weight 1 each) are not migrated yet.
const TASKS = [
  { task: readRecord, weight: 6 },
  { task: listRecords, weight: 4 },
  { task: searchPanel, weight: 3 },
  { task: filteredSearch, weight: 2 },
  { task: updateRecord, weight: 2 },
  { task: createRecord, weight: 1 },
  { task: convertLead, weight: 1 },
  { task: viewCalendar, weight: 1 },
  { task: massExport, weight: 1 },
];
const deck = TASKS.flatMap(({ task, weight }) => Array(weight).fill(task));

// Do one random task, like a normal working day in the CRM. Use this journey to test the whole instance.
export async function mixed() {
  await pick(deck)();
}
