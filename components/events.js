/* What's on and coming up: event start times in the reader's own time zone. No UI here;
   header.js draws it.

   The wiki lists the events; their start times follow two fixed schedules (Events page and
   hub): Admin Abuse runs at 01:00 UTC on Sunday (Saturday 8 PM EST / 9 PM EDT) and reruns at
   15:00 UTC Sunday (10 AM EST / 11 AM EDT); the game keeps them fixed in UTC, so in Eastern
   time they move an hour with daylight saving (user, 2026-11-07). The Admin Pond runs twice a
   week for 48 hours (since 2026-10-06; see below). Eastern time is converted with the
   browser's own time-zone data, so daylight saving is handled on both ends.

   upcomingTimes( events, now, { mini, base } )  the start times to show, soonest first
   sortEvents( all, now )  splits them into what goes where on the page */
const ET = 'America/New_York';

/** The moment a wall-clock time in a time zone happens. */
function zoned( y, mo, d, h, mi, tz ) {
	const guess = Date.UTC( y, mo - 1, d, h, mi );
	const parts = {};
	new Intl.DateTimeFormat( 'en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric',
		day: 'numeric', hour: 'numeric', minute: 'numeric' } ).formatToParts( new Date( guess ) ).forEach( ( p ) => {
		parts[ p.type ] = p.value;
	} );
	const shown = Date.UTC( +parts.year, +parts.month - 1, +parts.day, +parts.hour % 24, +parts.minute );
	return new Date( guess - ( shown - guess ) );
}

function isoParts( iso ) {
	const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec( iso || '' );
	return m ? [ +m[ 1 ], +m[ 2 ], +m[ 3 ] ] : null;
}

/**
 * The mini events (data.miniEvents on the wiki): a fixed rotation that runs all day, the
 * same for everyone. order[0] started at anchor; one starts every `every` minutes and runs
 * for `runs`. Returns the one on now, if any, and the next one.
 */
function miniTimes( mini, now ) {
	if ( !mini || !Array.isArray( mini.order ) || !mini.order.length || !( mini.every > 0 ) || !( mini.runs > 0 ) ) {
		return [];
	}
	const anchor = Date.parse( mini.anchor );
	if ( isNaN( anchor ) ) {
		return [];
	}
	const slot = mini.every * 60000, n = mini.order.length;
	const k = Math.floor( ( now.getTime() - anchor ) / slot );
	const out = [];
	for ( let i = k; i <= k + 2 && out.length < 2; i++ ) {
		const start = new Date( anchor + i * slot ), ends = new Date( start.getTime() + mini.runs * 60000 );
		if ( ends > now ) {
			out.push( { name: mini.order[ ( ( i % n ) + n ) % n ] + ' mini event', when: start, ends,
				note: mini.runs + ' min', mini: true } );
		}
	}
	return out;
}

/**
 * The Admin Base (data.adminBase on the wiki). Since Nov 17, 2026 a weekly schedule, fixed in
 * UTC: within each window it opens every `every` minutes for `runs`; a window starts on UTC
 * weekday `day` (0 = Sunday) at `start` and has `count` openings. Plus one-off `openings`
 * players report: { start, minutes (how long it stayed open, or null) }. Shows the one that's
 * on and the next one. For a one-off of unknown length: "started X min ago", then "may have
 * ended" past `runs` (user, 2026-11-17); it goes after an hour.
 */
const BASE_SHOW = 60; // minutes after the start an opening of unknown length still shows
function baseTimes( base, now ) {
	if ( !base ) {
		return [];
	}
	const runs = base.runs > 0 ? base.runs : 30;
	const all = [];
	const since = isoParts( base.since );
	const from = since ? Date.UTC( since[ 0 ], since[ 1 ] - 1, since[ 2 ] ) : 0;
	if ( base.every > 0 && Array.isArray( base.windows ) ) {
		// Sunday 00:00 UTC of this week; last week's windows may still run into this one
		const today = new Date( Date.UTC( now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() ) );
		const week = today.getTime() - today.getUTCDay() * 86400000;
		base.windows.forEach( ( w ) => {
			const m = /^(\d{2}):(\d{2})$/.exec( w && w.start || '' );
			if ( !m || !( w.day >= 0 && w.day <= 6 ) || !( w.count > 0 ) ) {
				return;
			}
			for ( let wk = -1; wk <= 1; wk++ ) {
				const first = week + ( wk * 7 + w.day ) * 86400000 + ( +m[ 1 ] * 60 + +m[ 2 ] ) * 60000;
				for ( let k = 0; k < w.count; k++ ) {
					const st = first + k * base.every * 60000;
					if ( st >= from ) {
						all.push( { start: st, minutes: runs } );
					}
				}
			}
		} );
	}
	( Array.isArray( base.openings ) ? base.openings : [] ).forEach( ( o ) => {
		const st = Date.parse( o && o.start );
		if ( !isNaN( st ) ) {
			all.push( { start: st, minutes: o.minutes > 0 ? o.minutes : null } );
		}
	} );
	all.sort( ( a, b ) => a.start - b.start );
	const out = [];
	let next = false;
	all.forEach( ( o ) => {
		const st = new Date( o.start ), known = !!o.minutes;
		const ends = new Date( o.start + ( known ? o.minutes : runs ) * 60000 );
		if ( known ? ends <= now : o.start + BASE_SHOW * 60000 <= now.getTime() ) {
			return;
		}
		if ( st > now ) {
			if ( next ) {
				return; // only the next one that hasn't started
			}
			next = true;
		}
		out.push( { name: 'Admin Base', when: st, ends, note: '', base: true, exact: known, usual: runs } );
	} );
	return out;
}

/** What the Admin Base's line says once it has started. */
export function baseText( x, now ) {
	const mins = Math.max( 0, Math.floor( ( now - x.when ) / 60000 ) );
	const ago = mins < 1 ? 'just started' : 'started ' + mins + 'm ago';
	if ( x.exact ) {
		return ago + ' · ends ' + countdown( x.ends, now );
	}
	return ago + ( now < x.ends ? ' · usually open about ' + x.usual + ' min' : ' · may have ended' );
}

/** The start times to show, soonest first: { name, when (Date), note }. */
export function upcomingTimes( events, now, { mini, base } = {} ) {
	let out = [];
	( events || [] ).forEach( ( e ) => {
		const d = isoParts( e.from );
		// an exact start time, when the wiki has one, beats the schedule
		if ( typeof e.start === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test( e.start ) ) {
			const st = new Date( e.start ), to = isoParts( e.to );
			let ends = null;
			if ( to ) {
				ends = new Date( Date.UTC( to[ 0 ], to[ 1 ] - 1, to[ 2 ], st.getUTCHours(), st.getUTCMinutes() ) );
			} else if ( e.type === 'abuse' ) {
				// one Admin Abuse run at its own time (Halloween 2026: two on Saturday)
				ends = new Date( st.getTime() + 45 * 60000 );
			}
			out.push( { name: e.name, when: st, ends: ends && ends > st ? ends : null, note: '', abuse: e.type === 'abuse', mutation: e.mutation } );
			return;
		}
		if ( !d ) {
			return;
		}
		if ( e.type === 'abuse' && new Date( Date.UTC( d[ 0 ], d[ 1 ] - 1, d[ 2 ] ) ).getUTCDay() === 6 ) {
			// each run lasts 45 minutes (admins join 15 minutes before)
			// fixed in UTC: 01:00 and 15:00 on the Sunday after the Saturday date
			const main = new Date( Date.UTC( d[ 0 ], d[ 1 ] - 1, d[ 2 ] + 1, 1, 0 ) ), rerun = new Date( Date.UTC( d[ 0 ], d[ 1 ] - 1, d[ 2 ] + 1, 15, 0 ) );
			out.push( { name: e.name, when: main, ends: new Date( main.getTime() + 45 * 60000 ), note: 'main run', abuse: true, mutation: e.mutation } );
			out.push( { name: e.name, when: rerun, ends: new Date( rerun.getTime() + 45 * 60000 ), note: 'rerun', abuse: true, mutation: e.mutation } );
		} else {
			// no known start time (a weekend Admin Pond, a mini event): the day only
			out.push( { name: e.name, day: new Date( Date.UTC( d[ 0 ], d[ 1 ] - 1, d[ 2 ], 12 ) ), note: '' } );
		}
	} );
	// the Admin Pond, twice a week for 48 hours since October 6, 2026 (announcement; times
	// 2 AM / 2 PM Mountain): midweek from Tuesday 4 AM Eastern, weekend from Friday 4 PM
	// Eastern. For each, the run that's on now (it may have started up to 2 days ago) or the next.
	[ [ 'Tue', 4, 'Admin Pond (midweek)' ], [ 'Fri', 16, 'Admin Pond (weekend)' ] ].forEach( ( w ) => {
		for ( let i = -2; i < 8; i++ ) {
			const t = new Date( now.getTime() + i * 86400000 );
			const p = {};
			new Intl.DateTimeFormat( 'en-US', { timeZone: ET, weekday: 'short', year: 'numeric', month: 'numeric', day: 'numeric' } ).formatToParts( t ).forEach( ( x ) => {
				p[ x.type ] = x.value;
			} );
			if ( p.weekday === w[ 0 ] ) {
				const start = zoned( +p.year, +p.month, +p.day, w[ 1 ], 0, ET );
				const stop = new Date( start.getTime() + 2 * 86400000 );
				if ( stop > now ) {
					out.push( { name: w[ 2 ], when: start, ends: stop, note: '48 hours' } );
					return;
				}
			}
		}
	} );
	out = out.concat( baseTimes( base, now ) );
	// the mini events don't run during an Admin Abuse (user, 2026-10-23)
	const runs = out.filter( ( x ) => x.abuse && x.when && x.ends );
	out = out.concat( miniTimes( mini, now ).filter( ( m ) => !runs.some( ( r ) => m.when < r.ends && m.ends > r.when ) ) );
	return out.filter( ( x ) => {
		if ( x.base ) {
			return true; // baseTimes already dropped the ones that are over
		}
		if ( x.ends ) {
			return x.ends.getTime() > now.getTime();
		}
		// no known end: a run that started less than an hour ago still shows
		return x.when ? x.when.getTime() > now.getTime() - 3600000 : x.day.getTime() > now.getTime() - 86400000;
	} ).map( ( x ) => {
		// an Admin Base past its usual length isn't "live", only maybe on
		x.live = !!( x.when && x.ends && x.when <= now && ( !x.base || x.exact || now < x.ends ) );
		x.started = !!( x.base && x.when <= now );
		return x;
	} ).sort( ( a, b ) => {
		// what's on now first (ending soonest first), then what's next
		if ( a.live !== b.live ) {
			return a.live ? -1 : 1;
		}
		return a.live ? a.ends - b.ends : ( a.when || a.day ) - ( b.when || b.day );
	} ).slice( 0, 5 );
}

export function isPond( x ) {
	return x.live && /^Admin Pond/.test( x.name );
}

// the Admin Base moves up beside the mutation from 5 minutes before it opens until it closes
// (user, 2026-11-26), and leaves the list
export const BASE_HEAD = 5;

/**
 * Where each event goes: the Admin Abuse on now and the mini events beside the site name,
 * the Admin Pond under the tagline, the Admin Base beside the mutation, everything else in
 * the banner (items).
 */
export function sortEvents( all, now ) {
	const abuse = all.filter( ( x ) => x.abuse && x.live )[ 0 ] || null;
	const minis = all.filter( ( x ) => x.mini );
	const pond = all.filter( isPond )[ 0 ] || null;
	const baseHead = all.filter( ( x ) => x.base && x.when.getTime() - now.getTime() <= BASE_HEAD * 60000 && now < x.ends )[ 0 ] || null;
	const items = all.filter( ( x ) => !x.mini && !isPond( x ) && x !== abuse && x !== baseHead );
	return { abuse, minis, pond, baseHead, items };
}

export function countdown( when, now ) {
	const mins = Math.round( ( when - now ) / 60000 );
	if ( mins <= 0 ) {
		return 'on now';
	}
	const d = Math.floor( mins / 1440 ), h = Math.floor( ( mins % 1440 ) / 60 ), m = mins % 60;
	return 'in ' + ( d ? d + 'd ' : '' ) + ( d || h ? h + 'h ' : '' ) + ( d ? '' : m + 'm' );
}

export function whenText( x ) {
	return x.when ?
		x.when.toLocaleString( [], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' } ) :
		x.day.toLocaleDateString( [], { weekday: 'short', month: 'short', day: 'numeric' } ) + ' · time not announced';
}

/** The reader's time zone, short ("MDT"), or its region when there's no short name. */
export function zoneName( now ) {
	try {
		let tz = '';
		new Intl.DateTimeFormat( [], { timeZoneName: 'short' } ).formatToParts( now ).forEach( ( p ) => {
			if ( p.type === 'timeZoneName' ) {
				tz = p.value;
			}
		} );
		if ( /^(GMT|UTC)[+-]/.test( tz ) ) {
			const region = Intl.DateTimeFormat().resolvedOptions().timeZone;
			tz = region ? region.replace( /^.*\//, '' ).replace( /_/g, ' ' ) + ' time, ' + tz : tz;
		}
		return tz;
	} catch ( err ) {
		return '';
	}
}

export function clock( d ) {
	return d.toLocaleTimeString( [], { hour: 'numeric', minute: '2-digit' } );
}
