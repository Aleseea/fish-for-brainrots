/* The whole page: the island behind it, the header, the "what's on" banner, the pages, the
   footer and the hotbar / sidebar. index.html only has <div id="app"> and calls boot(); the
   older scripts (app.js, fuze.js, craft.js, beta.js) run after it and fill the pages' slots.

   Which page shows comes from the #hash (Value is the home page, user 2026-10-23). Beta mode
   is one switch for the whole site ('ffb-beta-mode'): on, Value, Trading and the home page
   open the beta instead; #beta-trade opens it in trade mode, #beta-value without.

   app.js hands over what it reads from the wiki through window.ffbShell:
     ffbShell.status( text, isError )            the line under the banner ('' hides it)
     ffbShell.figures( { catalog, events, mini, base } )   for the header's events */
import { html, render } from 'ffb/ui';
import { useState, useEffect, useLayoutEffect } from 'preact/hooks';
import { SiteHeader, EventBanner } from 'ffb/header';
import { Hotbar } from 'ffb/hotbar';
import { Pages, World, Footer } from 'ffb/pages';

const TABS = [ 'value', 'trade', 'fuze', 'collection', 'catch', 'codes', 'beta' ];
const MODE_KEY = 'ffb-beta-mode';

// ---- anonymous counting (GoatCounter: no cookies, nothing personal) ------------------------
// The page view counts itself; each page opened afterwards counts as an event, so the
// dashboard shows which calculators get used. Offline, or with the counter blocked, this
// quietly does nothing.
export function countEvent( path, title ) {
	try {
		if ( window.goatcounter && typeof window.goatcounter.count === 'function' ) {
			window.goatcounter.count( { path, title, event: true } );
		}
	} catch ( e ) {}
}
let countedTab = null;
function countTab( name ) {
	if ( countedTab !== name ) {
		countedTab = name;
		countEvent( 'tab-' + name, 'Tab: ' + name );
	}
}

function betaMode() {
	try {
		return localStorage.getItem( MODE_KEY ) === '1';
	} catch ( e ) {
		return false;
	}
}
// Turning beta mode on or off is counted once, with the page it happened on (value, trade
// or mine): beta-on-value, beta-off-mine...
function setBetaMode( on, where ) {
	const was = betaMode();
	try {
		localStorage.setItem( MODE_KEY, on ? '1' : '0' );
	} catch ( e ) {}
	if ( was !== on ) {
		countEvent( ( on ? 'beta-on-' : 'beta-off-' ) + where, ( on ? 'Beta turned on from ' : 'Switched back to classic from ' ) + where );
	}
	window.dispatchEvent( new Event( 'ffb-beta-mode' ) );
}

/** The page for the #hash now: { page, lit }, or null while it moves to the beta's address. */
function route() {
	let name = location.hash.slice( 1 ) || 'value';
	if ( betaMode() && ( name === 'value' || name === 'trade' ) ) {
		location.replace( '#beta-' + name );
		return null;
	}
	// the beta page has no slot of its own: Value (or Trading, when opened from it) stays lit
	const lit = name === 'beta-trade' ? 'trade' : 'value';
	if ( /^beta(-trade|-value)?$/.test( name ) ) {
		name = 'beta';
		// trying the beta turns beta mode on, until "Switch back to classic" (beta.js)
		setBetaMode( true, lit );
	}
	if ( TABS.indexOf( name ) === -1 ) {
		name = 'value';
	}
	countTab( name );
	return { page: name, lit };
}

// ---- what app.js hands over ----------------------------------------------------------------
const store = { status: { text: 'Loading the latest figures from the wiki…', error: false }, figures: null };
const listeners = new Set();
function update( patch ) {
	Object.assign( store, patch );
	listeners.forEach( ( f ) => f() );
}
function useStore() {
	const [ , bump ] = useState( 0 );
	// right after the first draw, before app.js runs; and once more, for anything handed over before
	useLayoutEffect( () => {
		const f = () => bump( ( n ) => n + 1 );
		listeners.add( f );
		f();
		return () => listeners.delete( f );
	}, [] );
	return store;
}

function App( { first } ) {
	const { status, figures } = useStore();
	const [ at, setAt ] = useState( first || { page: null, lit: 'value' } );
	useLayoutEffect( () => {
		const go = () => {
			const r = route();
			if ( r ) {
				setAt( r );
			}
		};
		window.addEventListener( 'hashchange', go );
		return () => window.removeEventListener( 'hashchange', go );
	}, [] );
	// the header's and banner's cards: one open at a time; a tap anywhere else or Escape closes it
	const [ open, setOpen ] = useState( null );
	useEffect( () => {
		const close = () => setOpen( null );
		const key = ( e ) => {
			if ( e.key === 'Escape' ) {
				close();
			}
		};
		document.addEventListener( 'click', close );
		document.addEventListener( 'keydown', key );
		return () => {
			document.removeEventListener( 'click', close );
			document.removeEventListener( 'keydown', key );
		};
	}, [] );
	return html`
		<${ World } />
		<${ SiteHeader } figures=${ figures } open=${ open } setOpen=${ setOpen } />
		<main>
			<!-- what's on or coming up, on top of every page -->
			<${ EventBanner } figures=${ figures } open=${ open } setOpen=${ setOpen } />
			<${ Pages } page=${ at.page } status=${ status } />
		</main>
		<${ Footer } />
		<${ Hotbar } page=${ at.page } lit=${ at.lit } />`;
}

export function boot( node ) {
	// light theme when the phone asks for it; the calculator styles key off the same class Fandom uses
	if ( window.matchMedia && window.matchMedia( '(prefers-color-scheme: light)' ).matches ) {
		document.documentElement.classList.add( 'theme-fandom-light' );
	}
	window.ffbSetBetaMode = setBetaMode;
	window.ffbShell = {
		status: ( text, isError ) => update( { status: { text: text || '', error: !!isError } } ),
		figures: ( f ) => update( { figures: f } )
	};
	render( html`<${ App } first=${ route() } />`, node );
}
