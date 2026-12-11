/* Reel Value's navigation, built from the Game Style Mockup (2026-10-23): the pages as a
   hotbar along the bottom on phones, like the game's backpack bar (numbered slots with drawn
   icons, the open one lifted with a blue ring; its name flashes up when you switch). On
   larger screens it's a sidebar, with each page's own tabs under it (user, 2026-10-23).

   Hotbar props:
     page   the page showing ('value', 'fuze', 'trade', 'collection', 'catch', 'codes', 'beta')
     lit    the slot lit while the beta shows: 'value' or 'trade'

   The sidebar's sub-items press the page's own tab buttons (craft.js's Workshop tabs and My
   Collection's sections, from calc.js), which stay in the page (hidden on large screens) and
   keep working on phones. useDom() watches them. */
import { html } from 'ffb/ui';
import { useState, useEffect, useRef } from 'preact/hooks';

const O = 'stroke="#081408" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"';
// drawn icons, chunky with a dark outline like the game's HUD (user, 2026-10-23: no brainrot
// pictures for the pages)
const ICONS = {
	// Value: a gold coin with a $
	value: '<svg viewBox="0 0 40 40" width="40" height="40"><circle cx="20" cy="21" r="15" fill="#e8a417" ' + O + '/><circle cx="20" cy="19" r="15" fill="#ffc93a" ' + O + '/><circle cx="20" cy="19" r="10.5" fill="none" stroke="#e8a417" stroke-width="2"/><path d="M24 14.5c-1-1.3-2.4-1.9-4-1.9-2.4 0-4 1.2-4 3 0 4.2 8.2 2.4 8.2 6.6 0 1.9-1.8 3.2-4.2 3.2-1.8 0-3.4-.7-4.4-2.1M20 10.5v2.1M20 25.4v2.1" fill="none" stroke="#7a4b00" stroke-width="2.4" stroke-linecap="round"/></svg>',
	// Trade: two arrows swapping
	trade: '<svg viewBox="0 0 40 40" width="40" height="40"><path d="M7 14h20v-5l9 8-9 8v-5H7z" fill="#2e9bf0" ' + O + '/><path d="M33 26H13v-5l-9 8 9 8v-5h20z" fill="#6fe82a" ' + O + ' transform="translate(0 -3)"/></svg>',
	// Workshop (Fuze Machine | Rod Crafting | Potion Brewing | Mutation Machine): a potion
	// flask inside a gear (user, 2026-10-26)
	fuze: '<svg viewBox="0 0 40 40" width="40" height="40"><path d="M33.9 16.2 L38.2 17.4 L38.2 23.6 L33.9 24.8 L32.8 27.3 L35.1 31.2 L30.7 35.6 L26.8 33.3 L24.3 34.4 L23.1 38.7 L16.9 38.7 L15.7 34.4 L13.2 33.3 L9.3 35.6 L4.9 31.2 L7.2 27.3 L6.1 24.8 L1.8 23.6 L1.8 17.4 L6.1 16.2 L7.2 13.7 L4.9 9.8 L9.3 5.4 L13.2 7.7 L15.7 6.6 L16.9 2.3 L23.1 2.3 L24.3 6.6 L26.8 7.7 L30.7 5.4 L35.1 9.8 L32.8 13.7Z" fill="#9aa8ba" ' + O + '/><circle cx="20" cy="20.5" r="11.5" fill="#2b3e55" ' + O + ' stroke-width="2.2"/><g transform="translate(20 20.5) scale(1.22) translate(-20 -20.2)"><path d="M17.6 12.5h4.8v4.3l4.6 7.6a2.8 2.8 0 0 1-2.4 4.2h-9.2a2.8 2.8 0 0 1-2.4-4.2l4.6-7.6z" fill="#3ad6ff" ' + O + ' stroke-width="2"/><path d="M14.3 23.2h11.4l1.3 2.2a2.8 2.8 0 0 1-2.4 4.2h-9.2a2.8 2.8 0 0 1-2.4-4.2z" fill="#a34dff" ' + O + ' stroke-width="1.6"/><rect x="16.4" y="10" width="7.2" height="3.2" rx="1" fill="#e09a48" ' + O + ' stroke-width="1.6"/><circle cx="18" cy="26" r="1.1" fill="#fff"/><circle cx="21.6" cy="24.6" r="0.8" fill="#fff"/></g></svg>',
	// Codes: the keypad in front of your base, where codes are typed
	codes: '<svg viewBox="0 0 40 40" width="40" height="40"><rect x="7" y="4" width="26" height="32" rx="5" fill="#6b7a8f" ' + O + '/><rect x="11" y="8" width="18" height="6" rx="1.5" fill="#6fe82a" stroke="#081408" stroke-width="2"/>' +
		[ [ 14, 20 ], [ 20, 20 ], [ 26, 20 ], [ 14, 26 ], [ 20, 26 ], [ 26, 26 ], [ 20, 32 ] ].map( ( p ) =>
			'<rect x="' + ( p[ 0 ] - 2.3 ) + '" y="' + ( p[ 1 ] - 2.3 ) + '" width="4.6" height="4.6" rx="1" fill="#e6edf5" stroke="#081408" stroke-width="1.4"/>' ).join( '' ) + '</svg>',
	// Profile: your collection and what you can catch, under a backpack
	collection: '<svg viewBox="0 0 40 40" width="40" height="40"><path d="M15 9V7a5 5 0 0 1 10 0v2" fill="none" ' + O + '/><rect x="8" y="9" width="24" height="27" rx="7" fill="#f05a3c" ' + O + '/><rect x="12" y="22" width="16" height="10" rx="3" fill="#d23f25" ' + O + ' stroke-width="2.2"/><path d="M12 17h16" ' + O + ' stroke-width="2.2"/></svg>'
};

// the hotbar's slots, in order (More was replaced by Profile + Codes, user 2026-10-23)
const SLOTS = [ [ 'value', 'Brainrot Value' ], [ 'fuze', 'Workshop' ], [ 'trade', 'Trading' ], [ 'collection', 'Profile' ], [ 'codes', 'Codes' ] ];
const WORKSHOP = [ 'Fuze Machine', 'Rod Crafting', 'Potion Brewing', 'Mutation Machine' ];

/**
 * Something read off the page, kept up to date: read() runs again (30 ms after the page
 * stops changing) whenever anything is added or removed, or a class or aria-pressed changes.
 * It only redraws when what it returns changes.
 */
export function useDom( read ) {
	const [ snap, setSnap ] = useState( read );
	const fn = useRef( read );
	fn.current = read;
	useEffect( () => {
		let t = null, last = JSON.stringify( snap );
		const look = () => {
			const v = fn.current(), k = JSON.stringify( v );
			if ( k !== last ) {
				last = k;
				setSnap( v );
			}
		};
		const mo = new MutationObserver( () => {
			clearTimeout( t );
			t = setTimeout( look, 30 );
		} );
		mo.observe( document.body, { subtree: true, childList: true, attributes: true, attributeFilter: [ 'aria-pressed', 'class' ] } );
		look();
		return () => {
			mo.disconnect();
			clearTimeout( t );
		};
	}, [] );
	return snap;
}

/** The Workshop's own tabs (craft.js): the one whose name starts with `label`. */
function workshopTab( label ) {
	return Array.prototype.filter.call( document.querySelectorAll( '#panel-fuze .mk-craft-nav button' ),
		( b ) => b.textContent.trim().toLowerCase().indexOf( label.toLowerCase() ) === 0 )[ 0 ];
}
/** My Collection's own sections (calc.js), not the Profile tabs above them. */
function collectionTabs() {
	const g = document.querySelector( '#slot-collection .ffb-base-nav:not(.mk-profile-tabs)' );
	return g ? Array.prototype.slice.call( g.querySelectorAll( '.ffb-base-tab' ) ) : [];
}
// a section's name without its count: 'Brainrots (12)' -> 'Brainrots'
const key = ( t ) => t.replace( /\s*\(\d+\)\s*$/, '' );

function readSubs() {
	// the planner's Profile section is called My stats, last in the list (user, 2026-10-23)
	collectionTabs().forEach( ( s ) => {
		if ( s.textContent.trim() === 'Profile' ) {
			s.textContent = 'My stats';
		}
	} );
	return {
		workshop: WORKSHOP.map( ( l ) => {
			const b = workshopTab( l );
			return !!b && ( b.getAttribute( 'aria-pressed' ) === 'true' || b.getAttribute( 'aria-selected' ) === 'true' );
		} ),
		sections: collectionTabs().map( ( s ) => ( { label: s.textContent.trim(), on: s.classList.contains( 'ffb-base-tab-on' ) } ) )
	};
}

const go = ( hash ) => {
	if ( location.hash !== hash ) {
		location.hash = hash;
	}
	window.scrollTo( 0, 0 );
};

function Sub( { on, last, onClick, children, ...rest } ) {
	return html`<button type="button" class=${ 'mk-side-sub' + ( last ? ' mk-side-last' : '' ) } aria-current=${ on ? 'page' : 'false' } onClick=${ onClick } ...${ rest }>${ children }</button>`;
}

export function Hotbar( { page, lit } ) {
	const subs = useDom( readSubs );
	const [ flash, setFlash ] = useState( null );
	const flashT = useRef( null );
	const selected = ( id ) => id === page || ( page === 'beta' && id === lit );
	const slot = ( [ id, label ], i ) => html`<a role="tab" href=${ '#' + id } id=${ 'tab-' + id } data-n=${ i + 1 } aria-label=${ label }
		aria-selected=${ selected( id ) ? 'true' : 'false' } class=${ id === 'collection' && page === 'catch' ? 'mk-profile-on' : undefined }
		onClick=${ () => {
		window.scrollTo( 0, 0 );
		// the name shows for a moment, then fades
		clearTimeout( flashT.current );
		setFlash( id );
		flashT.current = setTimeout( () => setFlash( null ), 1200 );
	} }>
		<span class="mk-slot-pic" aria-hidden="true" dangerouslySetInnerHTML=${ { __html: ICONS[ id ] } }></span>
		<span class="mk-slot-n">${ i + 1 }</span>
		<span class=${ 'mk-slot-name' + ( flash === id ? ' mk-flash' : '' ) }>${ label }</span>
	</a>`;
	const after = {
		fuze: html`<div class="mk-side-subs">${ WORKSHOP.map( ( l, i ) => html`<${ Sub } key=${ l } on=${ page === 'fuze' && subs.workshop[ i ] } onClick=${ () => {
			go( '#fuze' );
			const b = workshopTab( l );
			if ( b ) {
				b.click();
			}
		} }>${ l }</${ Sub }>` ) }</div>`,
		collection: html`<div class="mk-side-subs">
			<${ Sub } data-mycol="" on=${ page === 'collection' } onClick=${ () => go( '#collection' ) }>My Collection</${ Sub }>
			<div class="mk-side-subs mk-side-subs-2">${ subs.sections.map( ( s ) => html`<${ Sub } key=${ key( s.label ) } data-k=${ key( s.label ) }
				on=${ page === 'collection' && s.on } last=${ s.label === 'My stats' } onClick=${ () => {
				go( '#collection' );
				const b = collectionTabs().filter( ( x ) => key( x.textContent.trim() ) === key( s.label ) )[ 0 ];
				if ( b ) {
					b.click();
				}
			} }>${ s.label }</${ Sub }>` ) }</div>
			<${ Sub } on=${ page === 'catch' } onClick=${ () => go( '#catch' ) }>What can I catch?</${ Sub }>
		</div>`
	};
	return html`<nav class="site-tabs mk-hotbar" role="tablist" aria-label="Pages">
		${ SLOTS.map( ( s, i ) => [ slot( s, i ), after[ s[ 0 ] ] || null ] ) }
		<a role="tab" href="#catch" id="tab-catch" class="mk-sub-tab" aria-selected=${ page === 'catch' ? 'true' : 'false' }>What can I catch?</a>
		<a role="tab" href="#beta" id="tab-beta" class="mk-sub-tab" hidden aria-selected=${ page === 'beta' ? 'true' : 'false' }>Brainrot Value (beta)</a>
	</nav>`;
}
