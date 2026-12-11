/* The site's header and the "what's on" banner (user, 2026-10-23): the mutation mini event's
   icon beside the site name, the Admin Base beside it when it's about to open or open, and
   while the Admin Pond is on, a label under the tagline with its traits floating around the
   name, as they float around the pond in the game. Everything else (the Admin Abuse runs and
   other events) rotates in a one-line banner at the top of the page; tapping it opens the
   full list. The times come from events.js.

   SiteHeader / EventBanner props:
     figures   { catalog, events, mini, base } from the wiki (null until they arrive)
     open      which card is open: 'pond', 'base', 'mut', 'upcoming' or null (one at a time)
     setOpen   function ( id or null ) */
import { html } from 'ffb/ui';
import { useState, useEffect, useRef } from 'preact/hooks';
import { upcomingTimes, sortEvents, baseText, countdown, whenText, zoneName, clock } from 'ffb/events';

const WIKI = 'https://fortnite-creator-islands.fandom.com';
const HUB = 'Fish for Brainrots';
const EVENTS_PAGE = WIKI + '/wiki/' + encodeURIComponent( ( HUB + ' - Events' ).replace( / /g, '_' ) );
const ICON_PATH = /^[0-9a-f]\/[0-9a-f]{2}\/[A-Za-z0-9_&.,()'+-]+\.png$/;
const COLOR = /^#[0-9a-fA-F]{3,8}$/;

// a click inside a card or on its button shouldn't reach the page (which closes the cards)
const stop = ( e ) => e.stopPropagation();
const toggle = ( id, open, setOpen ) => ( e ) => {
	e.stopPropagation();
	setOpen( open === id ? null : id );
};

/** The time now, moving on every `ms`. */
export function useNow( ms ) {
	const [ now, setNow ] = useState( () => new Date() );
	useEffect( () => {
		const t = setInterval( () => setNow( new Date() ), ms );
		return () => clearInterval( t );
	}, [ ms ] );
	return now;
}

/** The events, worked out for now, and where each goes (events.js sortEvents). */
function useEvents( figures, ms ) {
	const now = useNow( ms );
	const all = figures ? upcomingTimes( figures.events, now, figures ) : [];
	return { now, all, ...sortEvents( all, now ) };
}

// ---- mutations and traits: their game icons, or a square in their colour ----------------
function mutationIconPath( cat, name ) {
	const path = cat && cat.mutationIcons && cat.mutationIcons[ name ];
	return typeof path === 'string' && ICON_PATH.test( path ) ? path : null;
}
function mutationColor( cat, name ) {
	const c = cat && cat.mutationColors && cat.mutationColors[ name ];
	return typeof c === 'string' && COLOR.test( c ) ? c : undefined;
}
function mutationMult( cat, name ) {
	const m = ( cat && Array.isArray( cat.mutations ) ? cat.mutations : [] ).filter( ( x ) => x[ 0 ] === name ).pop();
	return m ? m[ 1 ] : null;
}
/** The mutation an Admin Abuse is for: the wiki's field, else read off its name. */
function abuseMutation( cat, x ) {
	if ( typeof x.mutation === 'string' && x.mutation ) {
		return x.mutation;
	}
	let best = '';
	( cat && Array.isArray( cat.mutations ) ? cat.mutations : [] ).forEach( ( m ) => {
		if ( String( m[ 0 ] ).length > best.length && x.name.indexOf( m[ 0 ] ) === 0 ) {
			best = m[ 0 ];
		}
	} );
	return best || x.name.replace( /\s*\(.*?\)/g, '' ).replace( /\s*Admin Abuse.*$/, '' ).trim() || x.name;
}
/** A mutation's game icon, or a square in its colour with its first letter. */
function MutationMark( { cat, name, cls } ) {
	const path = mutationIconPath( cat, name );
	if ( path ) {
		return html`<img class=${ cls } src=${ window.ffbIconUrl( path, 80 ) } alt="" referrerpolicy="no-referrer" />`;
	}
	return html`<span class=${ cls + ' site-mut-letter' } style=${ { background: mutationColor( cat, name ) } }>${ name.charAt( 0 ) }</span>`;
}
/**
 * A mutation with no game icon yet (a new one at its Admin Abuse): its name on a tile in its
 * colour, or the admin purple, with NEW when the wiki doesn't have it yet.
 */
function MutationTile( { cat, name, cls } ) {
	return html`<span class=${ cls + ' site-mut-nametile' } style=${ { background: mutationColor( cat, name ) } }>
		<span class="site-mut-nametile-name">${ name }</span>
		${ mutationMult( cat, name ) === null && html`<span class="site-mut-new">New</span>` }
	</span>`;
}
/** A trait's game icon (or its emoji, or nothing) and, with `named`, its name. */
function TraitMark( { cat, name, named } ) {
	const path = cat && cat.traitIcons && cat.traitIcons[ name ];
	const emoji = cat && cat.traitEmoji && cat.traitEmoji[ name ];
	return html`<span class="site-pond-trait">
		${ typeof path === 'string' && ICON_PATH.test( path ) ?
		// Fandom serves a placeholder picture instead unless no referrer is sent (as in calc.js)
		html`<img class="site-pond-icon" src=${ window.ffbIconUrl( path, 40 ) } alt=${ named ? '' : name } title=${ name } referrerpolicy="no-referrer" />` :
		emoji ? emoji + ' ' : '' }${ named ? name : '' }</span>`;
}
function TzNote( { now } ) {
	const z = zoneName( now );
	return html`<p class="site-mut-note site-tz-note">Times are in your time zone${ z ? ' (' + z + ')' : '' }.</p>`;
}

// ---- Admin Pond traits, reported by players on a wiki page ------------------------------
// The traits over the Admin Pond change every 30 minutes: up to 3, picked at random (user,
// 2026-10-14). Anyone with a wiki account can report the current ones by editing one short
// wiki page; the page's last save time says how fresh they are. Only real trait names count,
// and a report shows only while it's from this pond and from the current 30 minutes.
const POND_PAGE = HUB + ' - Admin Pond traits';
// the traits change on the clock, at :00 and :30 (user, 2026-10-14), so a report counts
// until the next change and no longer
const POND_SLOT = 30 * 60000;
const slotStart = ( now ) => new Date( Math.floor( now.getTime() / POND_SLOT ) * POND_SLOT );
const hhmm = ( d ) => d.toLocaleTimeString( [], { hour: 'numeric', minute: '2-digit' } );
// Leaf and Snow left the Admin Pond's trait rotation (November 10th Patch)
const NOT_IN_POND = [ 'Leaf', 'Snow' ];

/**
 * The wiki's "new section" editor with the picked traits already in as its heading, so
 * reporting is one tap on Save. (A normal edit can't be pre-filled from another site: a
 * cross-site POST arrives logged out.)
 */
function pondReportUrl( traits ) {
	return WIKI + '/index.php?title=' + encodeURIComponent( POND_PAGE.replace( / /g, '_' ) ) +
		'&action=edit&section=new&preloadtitle=' + encodeURIComponent( traits.join( ', ' ) );
}
function pondTraitNames( cat, text ) {
	const known = {}, out = [];
	( cat && Array.isArray( cat.traits ) ? cat.traits : [] ).forEach( ( t ) => {
		known[ String( t[ 0 ] ).toLowerCase() ] = t[ 0 ];
	} );
	text = String( text ).replace( /<!--[\s\S]*?-->/g, '' );
	// each report is a new section whose heading is the list; the newest is last. A page
	// edited by hand (a plain list, no headings) still works.
	const heads = text.match( /^=+[^=\n].*?=+\s*$/gm );
	if ( heads ) {
		text = heads[ heads.length - 1 ].replace( /^=+|=+\s*$/g, '' );
	}
	text.split( /[,;\n]+/ ).forEach( ( w ) => {
		const n = known[ w.replace( /[*#'\[\]]/g, '' ).trim().toLowerCase() ];
		if ( n && out.indexOf( n ) === -1 && out.length < 3 ) {
			out.push( n );
		}
	} );
	return out;
}
/** The pond's last report, checked every 2 minutes (and on coming back) while a pond is on. */
function usePondReport( cat, live ) {
	const [ report, setReport ] = useState( null );
	useEffect( () => {
		if ( !live || !cat ) {
			return undefined;
		}
		const load = () => {
			if ( document.hidden ) {
				return;
			}
			fetch( WIKI + '/api.php?action=query&format=json&formatversion=2&origin=*&prop=revisions&rvprop=content|timestamp&rvslots=main&titles=' +
				encodeURIComponent( POND_PAGE ) ).then( ( r ) => {
				if ( !r.ok ) {
					throw new Error( 'HTTP ' + r.status );
				}
				return r.json();
			} ).then( ( res ) => {
				const page = res.query.pages[ 0 ], rev = page && page.revisions && page.revisions[ 0 ];
				setReport( rev ? { traits: pondTraitNames( cat, rev.slots.main.content ), at: new Date( rev.timestamp ) } : null );
			} ).catch( () => {} );
		};
		load();
		const t = setInterval( load, 120000 );
		document.addEventListener( 'visibilitychange', load );
		return () => {
			clearInterval( t );
			document.removeEventListener( 'visibilitychange', load );
		};
	}, [ cat, live ] );
	return report;
}
/** The live Admin Pond's current traits, or [] when nobody has reported them since the last change. */
function pondTraits( report, pond, now ) {
	const r = report;
	return pond && r && r.traits.length && !isNaN( r.at ) && r.at >= pond.when && r.at >= slotStart( now ) ? r.traits : [];
}

/** The report form: tap up to 3 traits, then send them to the wiki. */
function PondForm( { cat, onSent, onCancel } ) {
	const [ pick, setPick ] = useState( [] );
	const traits = ( cat && Array.isArray( cat.traits ) ? cat.traits : [] )
		.filter( ( t ) => NOT_IN_POND.indexOf( t[ 0 ] ) === -1 || pick.indexOf( t[ 0 ] ) !== -1 )
		.slice().sort( ( a, b ) => b[ 1 ] - a[ 1 ] );
	const flip = ( name ) => setPick( pick.indexOf( name ) === -1 ? ( pick.length < 3 ? pick.concat( [ name ] ) : pick ) : pick.filter( ( x ) => x !== name ) );
	return html`<div class="site-pond-form">
		<div class="site-pond-form-title">Which traits are over the pond now? Pick up to 3.</div>
		<div class="site-pond-chips">${ traits.map( ( t ) => {
		const on = pick.indexOf( t[ 0 ] ) !== -1;
		return html`<button type="button" key=${ t[ 0 ] } class="site-pond-chip" aria-pressed=${ on ? 'true' : 'false' } disabled=${ !on && pick.length >= 3 }
				onClick=${ ( e ) => {
		e.stopPropagation();
		flip( t[ 0 ] );
	} }><${ TraitMark } cat=${ cat } name=${ t[ 0 ] } named=${ true } /></button>`;
	} ) }</div>
		<div class="site-pond-actions">
			<button type="button" class="site-pond-send" disabled=${ !pick.length } onClick=${ ( e ) => {
		e.stopPropagation();
		window.open( pondReportUrl( pick ), '_blank', 'noopener' );
		onSent();
	} }>${ pick.length ? 'Send ' + pick.length + ' to the wiki' : 'Send to the wiki' }</button>
			<button type="button" class="site-pond-cancel" onClick=${ ( e ) => {
		e.stopPropagation();
		onCancel();
	} }>Cancel</button>
		</div>
		<div class="site-pond-form-note">The wiki opens with your traits filled in: tap Save there. You need a free Fandom account, logged in.</div>
	</div>`;
}

/** The traits line in the Admin Pond card. */
function PondLine( { cat, pond, report, now } ) {
	const [ form, setForm ] = useState( false );
	const [ sent, setSent ] = useState( 0 );
	const traits = pondTraits( report, pond, now );
	return html`<div class="site-pond">
		<span class="site-pond-label">Traits over the pond:</span>
		${ traits.length ? html`
			${ traits.map( ( t ) => html`<${ TraitMark } key=${ t } cat=${ cat } name=${ t } named=${ true } />` ) }
			<span class="site-pond-age">reported ${ minsAgo( report.at, now ) } · they change at ${ hhmm( new Date( slotStart( now ).getTime() + POND_SLOT ) ) }</span>` :
		html`<span class="site-pond-age">nobody has reported them since they changed at ${ hhmm( slotStart( now ) ) }</span>` }
		${ !!sent && now - sent < 5 * 60000 && !( traits.length && report.at >= sent - 60000 ) &&
			html`<span class="site-pond-note">Thanks! Tap Save on the wiki page; your report shows here within 2 minutes.</span>` }
		${ form ?
		html`<${ PondForm } cat=${ cat } onSent=${ () => {
			setSent( Date.now() );
			setForm( false );
		} } onCancel=${ () => setForm( false ) } />` :
		html`<button type="button" class="site-pond-open" onClick=${ ( e ) => {
			e.stopPropagation();
			setForm( true );
		} }>${ traits.length ? 'Changed? Report the new traits' : 'Seen them? Report the traits' }</button>` }
	</div>`;
}
function minsAgo( at, now ) {
	const m = Math.max( 0, Math.round( ( now - at ) / 60000 ) );
	return m < 1 ? 'just now' : m + ' min ago';
}

// ---- the traits floating out from the site name -------------------------------------------
// The pond's reported traits, or during an Admin Abuse, when most traits are on at once,
// every trait in turn (user, 2026-10-23), with any reported ones coming round more often and
// a little bigger. Floats is keyed by its list, so the animation only restarts when that changes.
// where each floater drifts: [ side, how far up (-) or down (+) ]
const FLOAT_PATHS = [ [ -1, -0.2 ], [ 1, -0.35 ], [ -1, 0.3 ], [ 1, 0.25 ], [ -1, -0.6 ], [ 1, 0.55 ], [ -1, 0.05 ], [ 1, -0.05 ] ];
const FLOAT_TRIP = 9; // seconds, as the CSS animation
function Floats( { cat, all, reported } ) {
	const queue = [];
	if ( all.length ) {
		// every trait once, a reported one after every third
		all.forEach( ( t, i ) => {
			queue.push( { name: t, hot: false } );
			if ( reported.length && i % 3 === 2 ) {
				queue.push( { name: reported[ ( i / 3 | 0 ) % reported.length ], hot: true } );
			}
		} );
	} else {
		reported.forEach( ( t ) => queue.push( { name: t, hot: false } ) );
	}
	const next = useRef( 0 );
	if ( !queue.length ) {
		return null;
	}
	// the pond's few traits: each twice, once drifting each way; every trait: 8 in the air
	// at once, each taking the next one on each trip
	const n = all.length ? FLOAT_PATHS.length : Math.min( FLOAT_PATHS.length, queue.length * 2 );
	const len = queue.length;
	const take = () => {
		// the sides alternate left, right, …, so with an even number of traits the second
		// round starts one along, or each trait would always drift the same way (user,
		// 2026-11-10: Golden Dice always left, Ghost always right)
		const k = next.current++;
		return queue[ ( k + ( len % 2 === 0 && len <= n ? Math.floor( k / len ) : 0 ) ) % len ];
	};
	return FLOAT_PATHS.slice( 0, n ).map( ( p, i ) => html`<${ Floater } key=${ i } cat=${ cat } take=${ take } turns=${ len > n }
		style=${ { '--dx': p[ 0 ], '--dy': p[ 1 ], animationDelay: ( -i * FLOAT_TRIP / n ).toFixed( 2 ) + 's' } } />` );
}
function Floater( { cat, take, turns, style } ) {
	const [ q, setQ ] = useState( take );
	return html`<span class=${ 'site-float' + ( q.hot ? ' site-float-hot' : '' ) } style=${ style }
		onAnimationIteration=${ turns ? () => setQ( take() ) : undefined }><${ TraitMark } cat=${ cat } name=${ q.name } /></span>`;
}

// ---- the header ---------------------------------------------------------------------------
export function SiteHeader( { figures, open, setOpen } ) {
	const cat = figures && figures.catalog;
	const { now, abuse, minis, pond, baseHead } = useEvents( figures, 60000 );
	const report = usePondReport( cat, !!pond );
	const reported = pond ? pondTraits( report, pond, now ) : [];
	// every trait with a picture to float (an icon or an emoji)
	const everyTrait = abuse && cat && Array.isArray( cat.traits ) ? cat.traits.map( ( t ) => t[ 0 ] )
		.filter( ( t ) => !!( ( cat.traitIcons && cat.traitIcons[ t ] ) || ( cat.traitEmoji && cat.traitEmoji[ t ] ) ) ) : [];
	const floatKey = ( abuse ? 'abuse:' + everyTrait.length + ':' : '' ) + reported.join( '|' );
	// a card whose button is gone (the event ended) stays shut
	const shown = { pond: !!pond, base: !!baseHead, mut: !!( abuse || minis[ 0 ] ) };
	const isOpen = ( id ) => open === id && shown[ id ];
	return html`<header class="site-head">
		<div class="site-top">
			<div class="site-title">
				<!-- the Admin Pond's traits float out from the name, as around the pond in the game;
					 tapping one opens the pond's card (or during an Admin Abuse, the mutation's) -->
				<div class="site-floats" id="pond-float" aria-hidden="true" onClick=${ toggle( pond ? 'pond' : 'mut', open, setOpen ) }>
					<${ Floats } key=${ floatKey } cat=${ cat } all=${ everyTrait } reported=${ reported } />
				</div>
				<h1>Reel Value</h1>
				<p class="mk-tagline">Fan-made tools for Fish for Brainrots</p>
				${ pond && html`<button type="button" class="site-pondtag" id="pond-now" aria-expanded=${ isOpen( 'pond' ) ? 'true' : 'false' } aria-controls="pond-card"
					onClick=${ toggle( 'pond', open, setOpen ) }>
					<span class="site-pondtag-live">Admin Pond on</span>
					<span class="site-pondtag-when">${ reported.length || abuse ? 'ends ' + countdown( pond.ends, now ) : 'Traits? Tap to add them' }</span>
				</button>` }
				${ pond && isOpen( 'pond' ) && html`<div class="site-upcoming site-pond-card" id="pond-card" onClick=${ stop }>
					<div class="site-upcoming-title">Admin Pond · on now</div>
					<div class="site-upcoming-when">until ${ whenText( { when: pond.ends } ) } · ends ${ countdown( pond.ends, now ) }</div>
					<${ PondLine } cat=${ cat } pond=${ pond } report=${ report } now=${ now } />
				</div>` }
			</div>
			<div class="site-mut-wrap">
				${ baseHead && html`<${ BaseHead } x=${ baseHead } now=${ now } on=${ isOpen( 'base' ) } onToggle=${ toggle( 'base', open, setOpen ) } />` }
				${ shown.mut && html`<${ MutationHead } cat=${ cat } abuse=${ abuse } minis=${ minis } mini=${ figures.mini } now=${ now }
					on=${ isOpen( 'mut' ) } onToggle=${ toggle( 'mut', open, setOpen ) } />` }
			</div>
		</div>
	</header>`;
}

/**
 * The mutation mini event beside the site name: the one on now with the time left under it,
 * or between them the next one, faded, with when it starts. Tapping it opens a card with the
 * name, multiplier and times. During an Admin Abuse, its mutation instead.
 */
function MutationHead( { cat, abuse, minis, mini, now, on, onToggle } ) {
	const x = abuse || minis[ 0 ];
	// within half a minute of its start counts as on (countdown would say 'on now')
	const live = x.when.getTime() <= now.getTime() + 30000;
	const name = abuse ? abuseMutation( cat, abuse ) : x.name.replace( / mini event$/, '' ), mult = mutationMult( cat, name );
	const left = live ? countdown( x.ends, now ).replace( /^in /, '' ) : countdown( x.when, now );
	const icon = !!mutationIconPath( cat, name );
	const nx = !abuse && minis[ 1 ];
	const n2 = nx && nx.name.replace( / mini event$/, '' );
	return html`
		<button type="button" id="mut-btn" aria-expanded=${ on ? 'true' : 'false' } aria-controls="mut-card" onClick=${ onToggle }
			class=${ 'site-mutbtn' + ( live ? '' : ' site-mutbtn-next' ) + ( abuse ? ' site-mutbtn-abuse' : '' ) + ( icon ? '' : ' site-mutbtn-wide' ) }
			aria-label=${ abuse ? name + ' Admin Abuse, ' + left + ' left' : live ? 'Mutation now: ' + name + ', ' + left + ' left' : 'Next mutation: ' + name + ', ' + left }>
			${ icon ? html`<${ MutationMark } cat=${ cat } name=${ name } cls="site-mutbtn-icon" />` : html`<${ MutationTile } cat=${ cat } name=${ name } cls="site-mutbtn-tile" />` }
			<span class="site-mutbtn-when">${ left.replace( /^in /, '' ) }</span>
		</button>
		${ on && html`<div class="site-upcoming site-mut-card" id="mut-card" onClick=${ stop }>
			<div class="site-upcoming-title">${ abuse ? 'Admin Abuse · on now' : live ? 'Mutation mini event · on now' : 'Next mutation mini event' }</div>
			<div class="site-mut-row">
				${ icon ? html`<${ MutationMark } cat=${ cat } name=${ name } cls="site-mut-big" />` : html`<${ MutationTile } cat=${ cat } name=${ name } cls="site-mut-bigtile" />` }
				<div class="site-mut-text">
					<strong>${ name + ( mult ? ' ×' + mult : '' ) }</strong>
					${ abuse && html`<span class="site-upcoming-when">${ abuse.name + ( abuse.note ? ' (' + abuse.note + ')' : '' ) }</span>` }
					<span class="site-upcoming-when">${ live ? clock( x.when ) + ' to ' + clock( x.ends ) + ' · ' + left + ' left' : 'starts ' + clock( x.when ) + ' · ' + left }</span>
				</div>
			</div>
			${ abuse && mult === null && html`<p class="site-mut-note">New mutation: its multiplier isn't known yet.</p>` }
			${ abuse && html`<p class="site-mut-note">Most traits are active during the Admin Abuse. Mini events pause until it ends.</p>` }
			${ nx && html`<div class="site-mut-row site-mut-row-next">
				<${ MutationMark } cat=${ cat } name=${ n2 } cls="site-mut-small" />
				<span>Then ${ n2 + ( mutationMult( cat, n2 ) ? ' ×' + mutationMult( cat, n2 ) : '' ) } at ${ clock( nx.when ) }</span>
			</div>` }
			${ !abuse && mini && mini.runs > 0 && mini.every > 0 && html`<p class="site-mut-note">Mini events run all day, the same for everyone: each lasts ${ mini.runs } minutes and a new one starts every ${ mini.every }.</p>` }
			<${ TzNote } now=${ now } />
		</div>` }`;
}

/**
 * The Admin Base in the header (user, 2026-11-26): its icon beside the mutation, faded with a
 * countdown for the 5 minutes before it opens (the game warns 5 minutes ahead too), then with
 * the time left while it's open. Tapping it opens a card with the times.
 */
function BaseHead( { x, now, on, onToggle } ) {
	const live = x.when.getTime() <= now.getTime() + 30000;
	const left = ( live ? countdown( x.ends, now ) : countdown( x.when, now ) ).replace( /^in /, '' );
	return html`
		<button type="button" id="base-btn" class=${ 'site-mutbtn site-basebtn' + ( live ? '' : ' site-mutbtn-next' ) } aria-expanded=${ on ? 'true' : 'false' } aria-controls="base-card"
			aria-label=${ live ? 'Admin Base open now, ' + left + ' left' : 'Admin Base opens in ' + left } onClick=${ onToggle }>
			<img class="site-mutbtn-icon" src="admin-base.png" alt="" />
			<span class="site-mutbtn-when">${ left }</span>
		</button>
		${ on && html`<div class="site-upcoming site-mut-card" id="base-card" onClick=${ stop }>
			<div class="site-upcoming-title">${ live ? 'Admin Base · open now' : 'Admin Base · opening soon' }</div>
			<div class="site-mut-row">
				<img class="site-mut-big" src="admin-base.png" alt="" />
				<div class="site-mut-text">
					<strong>Admin Base</strong>
					<span class="site-upcoming-when">${ live ? ( x.exact ? clock( x.when ) + ' to ' + clock( x.ends ) + ' · ' + left + ' left' : baseText( x, now ) ) : 'opens ' + clock( x.when ) + ' · in ' + left }</span>
				</div>
			</div>
			<p class="site-mut-note">Free brainrots to grab and carry to your base. Empty spaces refill every 2 minutes.</p>
			<a class="site-upcoming-more" href=${ EVENTS_PAGE + '#Admin_Base' }>How the Admin Base works</a>
			<${ TzNote } now=${ now } />
		</div>` }`;
}

// ---- the banner: everything else, one at a time ------------------------------------------
export function EventBanner( { figures, open, setOpen } ) {
	const { now, items } = useEvents( figures, 60000 );
	// the banner steps to the next announcement every 6 seconds
	const [ at, setAt ] = useState( 0 );
	useEffect( () => {
		const t = setInterval( () => setAt( ( a ) => a + 1 ), 6000 );
		return () => clearInterval( t );
	}, [] );
	if ( !items.length ) {
		return html`<div class="site-banner-wrap"></div>`;
	}
	const x = items[ at % items.length ];
	const on = open === 'upcoming';
	const name = ( y ) => y.name + ( y.note ? ' (' + y.note + ')' : '' );
	return html`<div class="site-banner-wrap">
		<button type="button" class=${ 'site-banner' + ( x.live ? ' site-banner-live' : '' ) } id="banner" aria-expanded=${ on ? 'true' : 'false' } aria-controls="upcoming"
			onClick=${ toggle( 'upcoming', open, setOpen ) }>
			<span class="site-banner-icon">${ x.live ? '🔴' : '📣' }</span>
			<span class="site-banner-text">${ x.live && html`<span class="site-banner-livetag">Live now</span> ` }<strong>${ name( x ) }</strong>${ ' ' +
				( x.base && x.started ? baseText( x, now ) : x.live ? 'ends ' + countdown( x.ends, now ) : x.when ? countdown( x.when, now ) : whenText( x ) ) }</span>
			${ items.length > 1 && html`<span class="site-banner-n">${ ( at % items.length + 1 ) + ' / ' + items.length }</span>` }
		</button>
		${ on && html`<div class="site-upcoming" id="upcoming" onClick=${ stop }>
			<div class="site-upcoming-title">${ ( items[ 0 ].live ? 'On now and coming up' : 'Coming up' ) + ' · ' + ( zoneName( now ) || 'your time' ) }</div>
			<ul class="site-upcoming-list">${ items.map( ( y, i ) => html`<li key=${ i } class=${ 'site-upcoming-row' + ( y.live ? ' site-upcoming-live' : '' ) }>
				<span class="site-upcoming-name">${ ( y.live ? '🔴 Live now: ' : '' ) + name( y ) }</span>
				<span class="site-upcoming-when">${ y.base && y.started ? 'opened ' + clock( y.when ) : y.live ? 'until ' + whenText( { when: y.ends } ) : whenText( y ) }</span>
				${ y.base && y.started ? html`<span class="site-upcoming-count">${ baseText( y, now ) }</span>` :
		y.live ? html`<span class="site-upcoming-count">ends ${ countdown( y.ends, now ) }</span>` :
			y.when ? html`<span class="site-upcoming-count">${ countdown( y.when, now ) }</span>` : null }
			</li>` ) }</ul>
			<a class="site-upcoming-more" href=${ EVENTS_PAGE }>All events on the wiki</a>
		</div>` }
	</div>`;
}
