import { request } from '../lib/http-client.js';

// The user whose calendar is opened. Locust always uses 1, which is the CRM's first user (admin).
const USER_ID = 1;

export function getCalendarWeek(headers, startDate, endDate) {
  return request(
    'GET',
    `/Api/V8/calendarlayout/calendarview/1?startdate=${startDate}&enddate=${endDate}` +
      `&calendarType=agendaWeek&userData%5B%5D=${USER_ID}&timestamp=${Date.now()}`,
    { name: 'GET /calendarlayout/calendarview', headers }
  );
}
