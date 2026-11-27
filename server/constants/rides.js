// Ski carpool option lists — dependency-free so the client and web test suites can require
// this file directly and check that their copies stay in sync.
//
// Stored values are stable slugs; every client maps them to display labels itself.

// Group features an admin can switch on per group (Group.features)
const GROUP_FEATURES = ['rideshare'];

// Departure areas (Greater Toronto Area and the nearby cities ski trips start from)
const RIDE_AREAS = [
  'downtown_toronto', 'north_york', 'richmond_hill', 'markham', 'vaughan', 'scarborough',
  'mississauga', 'oakville', 'etobicoke', 'milton', 'newmarket', 'aurora',
  'waterloo', 'hamilton', 'barrie', 'london',
];

// Destinations — Ontario resorts first, then the Quebec trips
const RIDE_RESORTS = [
  'blue_mountain', 'horseshoe', 'mount_st_louis', 'snow_valley', 'lakeridge',
  'tremblant', 'mont_sainte_anne',
];

const RIDE_ROLES = ['driver', 'passenger'];
const RIDE_STATUSES = ['open', 'full', 'closed'];

const RIDE_LIMITS = {
  seatsMax: 8,
  gearMax: 8,         // skis / luggage counts
  priceMax: 999,      // CAD per seat
  noteMax: 500,
  spotMax: 100,
  daysAhead: 180,     // how far ahead a trip may be posted
  returnDaysMax: 14,  // return trip must be within this many days of departure
  openPerUser: 10,    // open posts one user may hold in one group
};

module.exports = { GROUP_FEATURES, RIDE_AREAS, RIDE_RESORTS, RIDE_ROLES, RIDE_STATUSES, RIDE_LIMITS };
