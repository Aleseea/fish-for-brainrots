/**
 * Standalone calculator site: fetches the calculators' data from the wiki,
 * puts it on the page, then loads calc.js (the same script the wiki runs),
 * which builds the calculators from it exactly as it does on the wiki.
 *
 * The data comes from the wiki's own Lua modules through its public API
 * (anonymous, CORS-enabled with origin=*), so a new base value on the wiki
 * shows up here on the next page load with nothing to redeploy.
 */
( function () {
	'use strict';

	var WIKI = 'https://fortnite-creator-islands.fandom.com';
	var HUB = 'Fish for Brainrots';
	var TABS = [ 'value', 'trade', 'fuze', 'collection', 'catch', 'codes', 'beta' ];
	var CODES_KEY = 'ffb-site-codes';

	// tells calc.js it runs on this page, so it hands over its brainrot picker
	// noPrefill: here ?brainrot= picks the Value tab's brainrot; it must not
	// also start a new trade (which would stop the last trade coming back)
	// planner: the My base tab uses the new planner (the wiki keeps My
	// collection until its script review is through)
	window.ffbStandalone = { noPrefill: true, planner: true };
	var SAVED_KEY = 'ffb-site-figures';
	var catalog = null;

	var params = new URLSearchParams( location.search );
	// with no ?brainrot=, the Value tab opens on the best brainrot (highest
	// base; user, 2026-10-08). The last one found is remembered, so the
	// first request usually already asks for the right one.
	var BEST_KEY = 'ffb-site-best';
	var asked = params.get( 'brainrot' );
	var chosen = asked || rememberedBest() || 'Skeleton Dragon';
	// the Value tab's brainrot when the page opened, and the searchable picker
	var firstChosen = null, pickerInput = null;

	function rememberedBest() {
		try {
			return localStorage.getItem( BEST_KEY );
		} catch ( err ) {
			return null;
		}
	}

	// light theme when the phone asks for it; the calculator styles key off
	// the same class Fandom uses
	if ( window.matchMedia && window.matchMedia( '(prefers-color-scheme: light)' ).matches ) {
		document.documentElement.className += ' theme-fandom-light';
	}

	// Anonymous visit counting (GoatCounter: no cookies, nothing personal).
	// The page view counts itself; each tab opened afterwards counts as an
	// event, so the dashboard shows which calculators get used. Offline, or
	// with the counter blocked, this quietly does nothing.
	var countedTab = null;
	function countTab( name ) {
		if ( countedTab === name ) {
			return;
		}
		countedTab = name;
		try {
			if ( window.goatcounter && typeof window.goatcounter.count === 'function' ) {
				window.goatcounter.count( { path: 'tab-' + name, title: 'Tab: ' + name, event: true } );
			}
		} catch ( e ) {}
	}

	// one anonymous event, like the tab counts (no cookies, nothing personal)
	function countEvent( path, title ) {
		try {
			if ( window.goatcounter && typeof window.goatcounter.count === 'function' ) {
				window.goatcounter.count( { path: path, title: title, event: true } );
			}
		} catch ( e ) {}
	}
	// beta mode is one switch for the whole site. Turning it on or off is counted once, with the
	// page it happened on (value, trade or mine): beta-on-value, beta-off-mine...
	function setBetaMode( on, where ) {
		var was = false;
		try {
			was = localStorage.getItem( 'ffb-beta-mode' ) === '1';
			localStorage.setItem( 'ffb-beta-mode', on ? '1' : '0' );
		} catch ( e ) {}
		if ( was !== on ) {
			countEvent( ( on ? 'beta-on-' : 'beta-off-' ) + where, ( on ? 'Beta turned on from ' : 'Switched back to classic from ' ) + where );
		}
		window.dispatchEvent( new Event( 'ffb-beta-mode' ) );
	}
	window.ffbSetBetaMode = setBetaMode;

	function show( name ) {
		// beta mode (opted in on the Value or Trade page, beta.js): Value, Trading and the home
		// page open the beta instead; #beta-trade opens it in trade mode, #beta-value without
		var betaMode = false;
		try {
			betaMode = localStorage.getItem( 'ffb-beta-mode' ) === '1';
		} catch ( e ) {}
		if ( betaMode && ( name === 'value' || name === 'trade' || !name ) ) {
			location.replace( '#beta-' + ( name === 'trade' ? 'trade' : 'value' ) );
			return;
		}
		var lit = name === 'beta-trade' ? 'trade' : 'value';
		if ( /^beta(-trade|-value)?$/.test( name ) ) {
			name = 'beta';
			// trying the beta turns beta mode on, until "Switch back to classic" (beta.js)
			setBetaMode( true, lit );
		}
		// Value is the home page (user, 2026-10-23)
		if ( TABS.indexOf( name ) === -1 ) {
			name = 'value';
		}
		TABS.forEach( function ( t ) {
			document.getElementById( 'panel-' + t ).hidden = t !== name;
			var tab = document.getElementById( 'tab-' + t );
			tab.setAttribute( 'aria-selected', t === name ? 'true' : 'false' );
		} );
		// the beta page has no slot of its own: Value (or Trading, when opened from it) stays lit
		if ( name === 'beta' ) {
			document.getElementById( 'tab-' + lit ).setAttribute( 'aria-selected', 'true' );
		}
		countTab( name );
	}
	window.addEventListener( 'hashchange', function () {
		show( location.hash.slice( 1 ) );
	} );
	show( location.hash.slice( 1 ) || 'value' );

	function status( text, isError ) {
		var el = document.getElementById( 'status' );
		el.hidden = !text;
		el.textContent = text || '';
		el.className = 'site-status' + ( isError ? ' site-status-error' : '' );
	}

	function wikiUrl( title ) {
		return WIKI + '/wiki/' + encodeURIComponent( title.replace( / /g, '_' ) ).replace( /%2F/g, '/' );
	}

	/**
	 * Brainrots most valuable first, like the wiki's dropdowns (ties A-Z);
	 * only brainrots with a measured base can be calculated.
	 */
	function byValue( catalog ) {
		return catalog.brainrots.filter( function ( b ) {
			return b[ 2 ] !== null;
		} ).sort( function ( x, y ) {
			return y[ 2 ] - x[ 2 ] || ( x[ 0 ] < y[ 0 ] ? -1 : 1 );
		} );
	}

	function buildPicker( catalog ) {
		var pick = document.getElementById( 'pick' );
		var list = byValue( catalog );
		list.forEach( function ( b ) {
			var o = document.createElement( 'option' );
			o.value = b[ 0 ];
			o.textContent = b[ 0 ] + ' (' + b[ 1 ] + ')';
			pick.appendChild( o );
		} );
		pick.value = chosen;
		firstChosen = chosen;
		pick.addEventListener( 'change', function () {
			switchTo( pick.value, true );
		} );
		moreLink( chosen );
	}

	/**
	 * "Every brainrot by rarity" (the wiki's Module:Brainrot rarityStrip chart)
	 * in a fold under the Value calculator, like its "Who earns the same" fold
	 * (user, 2026-12-04). Fetched the first time it's opened; the brainrot on the
	 * Value tab is the big dot, and tapping a dot loads that brainrot.
	 */
	var stripBody = null;
	function markStrip( name ) {
		if ( !stripBody ) {
			return;
		}
		Array.prototype.forEach.call( stripBody.querySelectorAll( '.ffb-strip-dot' ), function ( d ) {
			d.classList.toggle( 'ffb-strip-mine', d.getAttribute( 'data-name' ) === name );
		} );
	}
	/**
	 * The chart's money figures for the Value calculator's setup (user, 2026-12-07):
	 * mutation, traits, evolution and level multiply every brainrot's income by the
	 * same factor, so the dots stay put and the figures (axis, hover cards, a zoomed
	 * rarity's range) become what each brainrot earns with that setup. calc.js puts
	 * the setup on its container and sends 'ffb-value-setup' on every change.
	 */
	function setupLabel( row ) {
		var bits = [];
		if ( row.mutation && row.mutation !== 'Default' ) {
			bits.push( row.mutation );
		}
		( row.traits || [] ).filter( Boolean ).forEach( function ( t ) {
			bits.push( t );
		} );
		bits.push( row.evolution ? 'Evo ' + row.evolution : 'unevolved' );
		bits.push( 'level ' + row.level );
		return bits.join( ', ' );
	}
	function relabelStrip() {
		if ( !stripBody ) {
			return;
		}
		var note = stripBody.querySelector( '.ffb-strip-note' );
		var calc = document.querySelector( '#slot-value .brainrot-calculator' );
		var s = calc && calc.ffbSetup;
		var k = s && typeof s.factor === 'number' && isFinite( s.factor ) && s.factor > 0 ? s.factor : 1;
		var plain = !s || Math.abs( k - 1 ) < 1e-9;
		Array.prototype.forEach.call( stripBody.querySelectorAll( '.ffb-strip-v' ), function ( f ) {
			if ( !f.hasAttribute( 'data-orig' ) ) {
				f.setAttribute( 'data-orig', f.textContent );
			}
			var v = parseFloat( f.getAttribute( 'data-v' ) );
			f.textContent = plain || !isFinite( v ) ? f.getAttribute( 'data-orig' ) : s.money( v * k );
		} );
		Array.prototype.forEach.call( stripBody.querySelectorAll( '.ffb-strip-base' ), function ( b ) {
			b.style.display = plain ? '' : 'none';
		} );
		if ( note ) {
			note.textContent = ( plain ?
				'Each dot is one brainrot at its base income (no mutation or traits, unevolved, level 1)' :
				'Showing what each brainrot earns with ' + setupLabel( s.row ) + ' (×' + ( k < 1000 ? k.toLocaleString( 'en-US', { maximumFractionDigits: 2 } ) : s.money( k ).replace( /^\$/, '' ) ) + ' base), as picked above' ) +
				'. Tap a rarity\'s name to zoom in on it, and a dot to load that brainrot.';
		}
	}
	/** A rarity's name zooms the chart in on it; the lit name again shows every rarity. */
	function zoomStrip( id ) {
		var chart = stripBody && stripBody.querySelector( '.ffb-strip' );
		if ( !chart ) {
			return;
		}
		Array.prototype.forEach.call( chart.querySelectorAll( '.ffb-strip-zoom' ), function ( z ) {
			z.classList.toggle( 'ffb-strip-on', z.id === id );
		} );
		chart.classList.toggle( 'ffb-strip-zoomed', id !== 'ffb-strip-all' );
	}
	function addStripFold() {
		var slot = document.getElementById( 'slot-value' );
		if ( !slot || document.querySelector( '.ffb-strip-fold' ) ) {
			return;
		}
		var fold = document.createElement( 'details' );
		fold.className = 'ffb-same-fold ffb-strip-fold';
		var sum = document.createElement( 'summary' );
		sum.className = 'ffb-same-fold-sum';
		sum.textContent = 'Every brainrot by rarity';
		fold.appendChild( sum );
		stripBody = document.createElement( 'div' );
		stripBody.className = 'ffb-strip-body';
		fold.appendChild( stripBody );
		slot.parentNode.insertBefore( fold, slot.nextSibling );
		var loaded = false;
		function load() {
			if ( loaded ) {
				return;
			}
			loaded = true;
			stripBody.textContent = 'Loading…';
			getHtml( '{{#invoke:Brainrot|rarityStrip}}' ).then( function ( html ) {
				// Fandom serves a placeholder picture unless no referrer is sent (as
				// elsewhere on this site), so the hover cards' pictures get that set
				// before they go into the page
				var tpl = document.createElement( 'template' );
				tpl.innerHTML = html;
				Array.prototype.forEach.call( tpl.content.querySelectorAll( 'img' ), function ( img ) {
					img.referrerPolicy = 'no-referrer';
					img.setAttribute( 'referrerpolicy', 'no-referrer' );
					// and the address calc.js uses (?nr=4, past a placeholder the browser
					// may have cached), at twice the shown size for sharp screens. A new
					// size can fail while Fandom makes it, so one retry.
					var src = ( img.getAttribute( 'src' ) || '' ).split( '/revision/' )[ 0 ];
					if ( /^https:\/\/static\.wikia\.nocookie\.net\//.test( src ) ) {
						img.removeAttribute( 'srcset' );
						img.setAttribute( 'src', src + '/revision/latest/scale-to-width-down/96?nr=4' );
						img.addEventListener( 'error', function retry() {
							img.removeEventListener( 'error', retry );
							setTimeout( function () {
								img.setAttribute( 'src', src + '/revision/latest/scale-to-width-down/96?nr=4&r=1' );
							}, 2000 );
						} );
					}
				} );
				stripBody.innerHTML = '<p class="ffb-strip-note"></p>';
				stripBody.appendChild( tpl.content );
				markStrip( chosen );
				relabelStrip();
			} ).catch( function () {
				loaded = false;
				stripBody.textContent = 'The chart didn\'t load. Close and open this to try again.';
			} );
		}
		try { fold.open = localStorage.getItem( 'ffb-strip-open' ) === '1'; } catch ( e ) {}
		if ( fold.open ) {
			load();
		}
		fold.addEventListener( 'toggle', function () {
			try { localStorage.setItem( 'ffb-strip-open', fold.open ? '1' : '0' ); } catch ( e ) {}
			if ( fold.open ) {
				load();
			}
		} );
		// a dot is a link to its wiki page; here it loads the brainrot instead
		// the calculator's setup changed (or a new brainrot's calculator went in)
		slot.parentNode.addEventListener( 'ffb-value-setup', relabelStrip );
		stripBody.addEventListener( 'click', function ( e ) {
			var dot = e.target.closest && e.target.closest( '.ffb-strip-dot' );
			var link = e.target.closest && e.target.closest( 'a' );
			// a rarity's name: zoom here rather than move the page's #hash (its tabs use it)
			var to = link && !dot && stripBody.contains( link ) && /^#ffb-strip-[A-Za-z0-9-]+$/.test( link.getAttribute( 'href' ) || '' ) ?
				link.getAttribute( 'href' ).slice( 1 ) : null;
			if ( to ) {
				e.preventDefault();
				zoomStrip( to );
				return;
			}
			if ( !dot && link && stripBody.contains( link ) ) {
				dot = link.querySelector( '.ffb-strip-dot' );
			}
			if ( !dot ) {
				return;
			}
			e.preventDefault();
			var name = dot.getAttribute( 'data-name' );
			if ( pickerInput ) {
				pickerInput.value = name;
			}
			switchTo( name, true );
			markStrip( name );
			slot.scrollIntoView( { behavior: 'smooth', block: 'start' } );
		} );
	}

	function moreLink( name ) {
		var more = document.getElementById( 'value-more' );
		var a = document.createElement( 'a' );
		a.href = wikiUrl( HUB + ' - ' + name );
		a.textContent = name + ' on the wiki';
		more.textContent = '';
		more.appendChild( document.createTextNode( 'Every mutation and level in full: ' ) );
		more.appendChild( a );
		more.appendChild( document.createTextNode( '.' ) );
	}

	/**
	 * Another brainrot on the Value tab without reloading the page: its
	 * calculator is fetched and swapped in, keeping the mutation, traits,
	 * evolution and level picked (user, 2026-10-30: a reload flashed and
	 * cleared them). Falls back to loading the page if anything is missing.
	 */
	function switchTo( name, push ) {
		var url = '?brainrot=' + encodeURIComponent( name ) + '#value';
		var slot = document.getElementById( 'slot-value' );
		var old = slot.querySelector( '.brainrot-calculator' );
		var mount = window.ffbStandalone && window.ffbStandalone.mountValue;
		if ( name === chosen ) {
			return;
		}
		if ( !old || !mount || typeof old.ffbValueRow !== 'function' ) {
			location.href = url;
			return;
		}
		var carry = old.ffbValueRow();
		chosen = name;
		if ( push ) {
			history.pushState( { brainrot: name }, '', url );
		}
		getHtml( calculatorMount( name ) ).then( function ( html ) {
			if ( chosen !== name ) {
				return; // picked another one while this loaded
			}
			var holder = document.createElement( 'div' );
			holder.innerHTML = html;
			var fresh = holder.querySelector( '.brainrot-calculator' );
			if ( !fresh ) {
				throw new Error( 'no calculator' );
			}
			// built before it goes in, so the page never shows it empty
			mount( fresh, carry );
			placePicker( fresh );
			old.parentNode.replaceChild( fresh, old );
			moreLink( name );
			markStrip( name );
			relabelStrip(); // built off the page, so its setup event went nowhere
		} ).catch( function () {
			location.href = url;
		} );
	}
	window.addEventListener( 'popstate', function () {
		// back to the page as first opened (no ?brainrot=): its brainrot
		var name = new URLSearchParams( location.search ).get( 'brainrot' ) || firstChosen;
		if ( name && name !== chosen ) {
			if ( pickerInput ) {
				pickerInput.value = name;
			}
			switchTo( name, false );
		}
	} );

	// the same searchable picker as the calculator's cards, in place of the
	// plain dropdown (which stays as the fallback if calc.js fails)
	function usePicker() {
		var make = window.ffbStandalone && window.ffbStandalone.namePicker;
		var select = document.getElementById( 'pick' );
		if ( !make || !catalog || !select ) {
			return;
		}
		var picker = make( catalog, 'pick', chosen, function ( name ) {
			switchTo( name, true );
		} );
		picker.input.id = 'pick';
		pickerInput = picker.input;
		picker.node.className += ' site-pick-search';
		select.parentNode.replaceChild( picker.node, select );
		placePicker();
	}

	// the Brainrot picker sits at the top of the calculator's grey box, above
	// Mutation (user, 2026-11-21); it moves into each new box on a switch
	var pickTries = 0;
	function placePicker( into ) {
		var input = document.getElementById( 'pick' );
		var node = input && ( input.closest( '.site-pick-search' ) || input );
		var label = document.querySelector( '.site-pick-label[for="pick"]' );
		var card = ( into || document.getElementById( 'slot-value' ) ).querySelector( '.ffb-v2-dd' );
		if ( !node || !label ) {
			return;
		}
		if ( !card ) {
			if ( !into && ( pickTries += 1 ) < 40 ) {
				setTimeout( placePicker, 100 );
			}
			return;
		}
		var box = card.querySelector( ':scope > .site-pick-field' );
		if ( !box ) {
			box = document.createElement( 'div' );
			box.className = 'site-pick-field';
			card.insertBefore( box, card.firstChild );
		}
		box.appendChild( label );
		box.appendChild( node );
		// "In My Collection" (your saved copies of this brainrot) goes straight
		// under the picker, so it reads as part of the choice; it hides itself
		// when you have none (user, 2026-11-23)
		var strip = ( into || document.getElementById( 'slot-value' ) ).querySelector( '.ffb-v2-strip' );
		if ( strip && strip.previousSibling !== box ) {
			card.insertBefore( strip, box.nextSibling );
		}
	}

	function move( holder, selector, slotId ) {
		var el = holder.querySelector( selector );
		if ( el ) {
			document.getElementById( slotId ).appendChild( el );
		}
		return !!el;
	}

	function loadScript() {
		var s = document.createElement( 'script' );
		s.src = 'calc.js?v=8ed595a6f4';
		s.onload = function () {
			usePicker();
			// the Fuze page builds from the same figures, with calc.js's picker
			if ( window.ffbFuzeStart ) {
				window.ffbFuzeStart();
			}
		};
		s.onerror = function () {
			status( 'The calculator script did not load. Try reloading the page.', true );
		};
		document.body.appendChild( s );
	}

	function calculatorMount( name ) {
		return '{{#invoke:Brainrot|calculatorMount|brainrot=' + name.replace( /[|{}\[\]]/g, '' ) + '}}';
	}
	function parseUrl( text ) {
		return WIKI + '/api.php?action=parse&format=json&formatversion=2&origin=*' +
			'&prop=text&disablelimitreport=1&contentmodel=wikitext&text=' + encodeURIComponent( text );
	}
	function getHtml( text ) {
		return fetch( parseUrl( text ) ).then( function ( r ) {
			if ( !r.ok ) {
				throw new Error( 'HTTP ' + r.status );
			}
			return r.json();
		} ).then( function ( res ) {
			return res.parse.text;
		} );
	}
	var text = '{{#invoke:Brainrot|tradeMount}}\n' +
		'{{#invoke:Brainrot|eventsJson}}\n' +
		'{{#invoke:Brainrot|collectionMount}}\n' +
		'{{#invoke:Brainrot|catchMount}}\n' +
		calculatorMount( chosen );

	/**
	 * With no ?brainrot=, makes sure the Value tab got the best brainrot:
	 * when the remembered one isn't the best any more, fetches the best
	 * one's calculator and swaps it in. Resolves to the page's HTML.
	 */
	function withBest( html ) {
		if ( asked ) {
			return html;
		}
		var holder = document.createElement( 'div' );
		holder.innerHTML = html;
		var catalogEl = holder.querySelector( '.ffb-trade-data' );
		var best = catalogEl ? byValue( JSON.parse( catalogEl.textContent ) )[ 0 ] : null;
		if ( !best ) {
			return html;
		}
		try {
			localStorage.setItem( BEST_KEY, best[ 0 ] );
		} catch ( err ) {}
		if ( best[ 0 ] === chosen ) {
			return html;
		}
		return getHtml( calculatorMount( best[ 0 ] ) ).then( function ( calcHtml ) {
			var fresh = document.createElement( 'div' );
			fresh.innerHTML = calcHtml;
			var old = holder.querySelector( '.brainrot-calculator' );
			var mount = fresh.querySelector( '.brainrot-calculator' );
			if ( mount ) {
				if ( old ) {
					old.parentNode.replaceChild( mount, old );
				} else {
					holder.appendChild( mount );
				}
				chosen = best[ 0 ];
			}
			return holder.innerHTML;
		}, function () {
			return html;
		} );
	}

	function useFigures( html, offlineAt ) {
		var holder = document.createElement( 'div' );
		holder.innerHTML = html;
		var catalogEl = holder.querySelector( '.ffb-trade-data' );
		if ( !catalogEl ) {
			throw new Error( 'no calculator data' );
		}
		catalog = JSON.parse( catalogEl.textContent );
		window.ffbCatalog = catalog;
		setTimeout( placeMine, 0 );
		var eventsEl = holder.querySelector( '.ffb-events-data' );
		var miniEl = holder.querySelector( '.ffb-mini-data' );
		if ( miniEl ) {
			try {
				miniRotation = JSON.parse( miniEl.textContent );
			} catch ( err ) {}
		}
		var baseEl = holder.querySelector( '.ffb-base-data' );
		if ( baseEl ) {
			try {
				adminBase = JSON.parse( baseEl.textContent );
			} catch ( err ) {}
		}
		if ( eventsEl ) {
			try {
				showUpcoming( JSON.parse( eventsEl.textContent ) );
			} catch ( err ) {}
		}
		buildPicker( catalog );
		move( holder, '.ffb-trade', 'slot-trade' );
		move( holder, '.ffb-collection', 'slot-collection' );
		// "What can I catch?" (needs the wiki's Module:Brainrot to have catchMount)
		if ( !move( holder, '.ffb-catch', 'slot-catch' ) ) {
			document.getElementById( 'slot-catch' ).textContent =
				'The catch calculator isn\'t on the wiki yet. Check back soon.';
		}
		if ( !move( holder, '.brainrot-calculator', 'slot-value' ) ) {
			document.getElementById( 'slot-value' ).textContent =
				chosen + ' has no measured base yet, so it can\'t be calculated.';
		}
		addStripFold();
		status( offlineAt ? 'Offline · figures from ' + new Date( offlineAt ).toLocaleString( [], {
			month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'
		} ) : '' );
		loadScript();
	}

	function savedFigures() {
		try {
			var saved = JSON.parse( localStorage.getItem( SAVED_KEY ) || 'null' );
			return saved && typeof saved.html === 'string' ? saved : null;
		} catch ( err ) {
			return null;
		}
	}

	getHtml( text ).then( withBest ).then( function ( html ) {
		try {
			localStorage.setItem( SAVED_KEY, JSON.stringify( { at: Date.now(), chosen: chosen, html: html } ) );
		} catch ( err ) {}
		useFigures( html, 0 );
	} ).catch( function () {
		// no signal (or the wiki is down): the last figures this phone got
		var saved = savedFigures();
		if ( saved ) {
			try {
				// the saved figures carry the Value tab's brainrot they were for
				chosen = saved.chosen || chosen;
				useFigures( saved.html, saved.at );
				return;
			} catch ( err ) {}
		}
		status( 'Couldn\'t reach the wiki for the latest figures. Check your connection and reload, or use the calculators on the wiki from a computer.', true );
	} );

	// ---- "Coming up": event start times in the reader's own time zone ------
	// The wiki lists the events; their start times follow two fixed schedules
	// (Events page and hub): Admin Abuse runs at 01:00 UTC on Sunday (Saturday
	// 8 PM EST / 9 PM EDT) and reruns at 15:00 UTC Sunday (10 AM EST / 11 AM
	// EDT); the game keeps them fixed in UTC, so in Eastern time they move an
	// hour with daylight saving (user, 2026-11-07). The Admin Pond runs twice a week for 48
	// hours (since 2026-10-06; see below). Eastern time is converted with the browser's own
	// time-zone data, so daylight saving is handled on both ends.
	var ET = 'America/New_York';

	/** The moment a wall-clock time in a time zone happens. */
	function zoned( y, mo, d, h, mi, tz ) {
		var guess = Date.UTC( y, mo - 1, d, h, mi );
		var parts = {};
		new Intl.DateTimeFormat( 'en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric',
			day: 'numeric', hour: 'numeric', minute: 'numeric' } ).formatToParts( new Date( guess ) ).forEach( function ( p ) {
			parts[ p.type ] = p.value;
		} );
		var shown = Date.UTC( +parts.year, +parts.month - 1, +parts.day, +parts.hour % 24, +parts.minute );
		return new Date( guess - ( shown - guess ) );
	}

	function isoParts( iso ) {
		var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec( iso || '' );
		return m ? [ +m[ 1 ], +m[ 2 ], +m[ 3 ] ] : null;
	}

	/**
	 * The mini events (data.miniEvents on the wiki): a fixed rotation that
	 * runs all day, the same for everyone. order[0] started at anchor; one
	 * starts every `every` minutes and runs for `runs`. Returns the one on
	 * now, if any, and the next one.
	 */
	var miniRotation = null;
	function miniTimes( mini, now ) {
		if ( !mini || !Array.isArray( mini.order ) || !mini.order.length || !( mini.every > 0 ) || !( mini.runs > 0 ) ) {
			return [];
		}
		var anchor = Date.parse( mini.anchor );
		if ( isNaN( anchor ) ) {
			return [];
		}
		var slot = mini.every * 60000, n = mini.order.length;
		var k = Math.floor( ( now.getTime() - anchor ) / slot );
		var out = [];
		for ( var i = k; i <= k + 2 && out.length < 2; i++ ) {
			var start = new Date( anchor + i * slot ), ends = new Date( start.getTime() + mini.runs * 60000 );
			if ( ends > now ) {
				out.push( { name: mini.order[ ( ( i % n ) + n ) % n ] + ' mini event', when: start, ends: ends,
					note: mini.runs + ' min', mini: true } );
			}
		}
		return out;
	}

	/**
	 * The Admin Base (data.adminBase on the wiki). Since Nov 17, 2026 a weekly
	 * schedule, fixed in UTC: within each window it opens every `every`
	 * minutes for `runs`; a window starts on UTC weekday `day` (0 = Sunday) at
	 * `start` and has `count` openings. Plus one-off `openings` players
	 * report: { start, minutes (how long it stayed open, or null) }. Shows the
	 * one that's on and the next one. For a one-off of unknown length: "started
	 * X min ago", then "may have ended" past `runs` (user, 2026-11-17); it goes
	 * after an hour.
	 */
	var adminBase = null;
	var BASE_SHOW = 60; // minutes after the start an opening of unknown length still shows
	function baseTimes( base, now ) {
		if ( !base ) {
			return [];
		}
		var runs = base.runs > 0 ? base.runs : 30;
		var all = [];
		var since = isoParts( base.since );
		var from = since ? Date.UTC( since[ 0 ], since[ 1 ] - 1, since[ 2 ] ) : 0;
		if ( base.every > 0 && Array.isArray( base.windows ) ) {
			// Sunday 00:00 UTC of this week; last week's windows may still run into this one
			var today = new Date( Date.UTC( now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() ) );
			var week = today.getTime() - today.getUTCDay() * 86400000;
			base.windows.forEach( function ( w ) {
				var m = /^(\d{2}):(\d{2})$/.exec( w && w.start || '' );
				if ( !m || !( w.day >= 0 && w.day <= 6 ) || !( w.count > 0 ) ) {
					return;
				}
				for ( var wk = -1; wk <= 1; wk++ ) {
					var first = week + ( wk * 7 + w.day ) * 86400000 + ( +m[ 1 ] * 60 + +m[ 2 ] ) * 60000;
					for ( var k = 0; k < w.count; k++ ) {
						var st = first + k * base.every * 60000;
						if ( st >= from ) {
							all.push( { start: st, minutes: runs } );
						}
					}
				}
			} );
		}
		( Array.isArray( base.openings ) ? base.openings : [] ).forEach( function ( o ) {
			var st = Date.parse( o && o.start );
			if ( !isNaN( st ) ) {
				all.push( { start: st, minutes: o.minutes > 0 ? o.minutes : null } );
			}
		} );
		all.sort( function ( a, b ) {
			return a.start - b.start;
		} );
		var out = [], next = false;
		all.forEach( function ( o ) {
			var st = new Date( o.start ), known = !!o.minutes;
			var ends = new Date( o.start + ( known ? o.minutes : runs ) * 60000 );
			if ( known ? ends <= now : o.start + BASE_SHOW * 60000 <= now.getTime() ) {
				return;
			}
			if ( st > now ) {
				if ( next ) {
					return; // only the next one that hasn't started
				}
				next = true;
			}
			out.push( { name: 'Admin Base', when: st, ends: ends, note: '', base: true, exact: known, usual: runs } );
		} );
		return out;
	}
	/** What the Admin Base's line says once it has started. */
	function baseText( x, now ) {
		var mins = Math.max( 0, Math.floor( ( now - x.when ) / 60000 ) );
		var ago = mins < 1 ? 'just started' : 'started ' + mins + 'm ago';
		if ( x.exact ) {
			return ago + ' · ends ' + countdown( x.ends, now );
		}
		return ago + ( now < x.ends ? ' · usually open about ' + x.usual + ' min' : ' · may have ended' );
	}

	/** The start times to show, soonest first: { name, when (Date), note }. */
	function upcomingTimes( events, now ) {
		var out = [];
		events.forEach( function ( e ) {
			var d = isoParts( e.from );
			// an exact start time, when the wiki has one, beats the schedule
			if ( typeof e.start === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test( e.start ) ) {
				var st = new Date( e.start ), to = isoParts( e.to ), ends = null;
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
				var main = new Date( Date.UTC( d[ 0 ], d[ 1 ] - 1, d[ 2 ] + 1, 1, 0 ) ), rerun = new Date( Date.UTC( d[ 0 ], d[ 1 ] - 1, d[ 2 ] + 1, 15, 0 ) );
				out.push( { name: e.name, when: main, ends: new Date( main.getTime() + 45 * 60000 ), note: 'main run', abuse: true, mutation: e.mutation } );
				out.push( { name: e.name, when: rerun, ends: new Date( rerun.getTime() + 45 * 60000 ), note: 'rerun', abuse: true, mutation: e.mutation } );
			} else {
				// no known start time (a weekend Admin Pond, a mini event): the day only
				out.push( { name: e.name, day: new Date( Date.UTC( d[ 0 ], d[ 1 ] - 1, d[ 2 ], 12 ) ), note: '' } );
			}
		} );
		// the Admin Pond, twice a week for 48 hours since October 6, 2026
		// (announcement; times 2 AM / 2 PM Mountain): midweek from Tuesday
		// 4 AM Eastern, weekend from Friday 4 PM Eastern. For each, the run
		// that's on now (it may have started up to 2 days ago) or the next.
		[ [ 'Tue', 4, 'Admin Pond (midweek)' ], [ 'Fri', 16, 'Admin Pond (weekend)' ] ].forEach( function ( w ) {
			var i, t, p;
			for ( i = -2; i < 8; i++ ) {
				t = new Date( now.getTime() + i * 86400000 );
				p = {};
				new Intl.DateTimeFormat( 'en-US', { timeZone: ET, weekday: 'short', year: 'numeric', month: 'numeric', day: 'numeric' } ).formatToParts( t ).forEach( function ( x ) {
					p[ x.type ] = x.value;
				} );
				if ( p.weekday === w[ 0 ] ) {
					var start = zoned( +p.year, +p.month, +p.day, w[ 1 ], 0, ET );
					var stop = new Date( start.getTime() + 2 * 86400000 );
					if ( stop > now ) {
						out.push( { name: w[ 2 ], when: start, ends: stop, note: '48 hours' } );
						return;
					}
				}
			}
		} );
		out = out.concat( baseTimes( adminBase, now ) );
		// the mini events don't run during an Admin Abuse (user, 2026-10-23)
		var runs = out.filter( function ( x ) {
			return x.abuse && x.when && x.ends;
		} );
		out = out.concat( miniTimes( miniRotation, now ).filter( function ( m ) {
			return !runs.some( function ( r ) {
				return m.when < r.ends && m.ends > r.when;
			} );
		} ) );
		return out.filter( function ( x ) {
			if ( x.base ) {
				return true; // baseTimes already dropped the ones that are over
			}
			if ( x.ends ) {
				return x.ends.getTime() > now.getTime();
			}
			// no known end: a run that started less than an hour ago still shows
			return x.when ? x.when.getTime() > now.getTime() - 3600000 : x.day.getTime() > now.getTime() - 86400000;
		} ).map( function ( x ) {
			// an Admin Base past its usual length isn't "live", only maybe on
			x.live = !!( x.when && x.ends && x.when <= now && ( !x.base || x.exact || now < x.ends ) );
			x.started = !!( x.base && x.when <= now );
			return x;
		} ).sort( function ( a, b ) {
			// what's on now first (ending soonest first), then what's next
			if ( a.live !== b.live ) {
				return a.live ? -1 : 1;
			}
			return a.live ? a.ends - b.ends : ( a.when || a.day ) - ( b.when || b.day );
		} ).slice( 0, 5 );
	}

	function countdown( when, now ) {
		var mins = Math.round( ( when - now ) / 60000 );
		if ( mins <= 0 ) {
			return 'on now';
		}
		var d = Math.floor( mins / 1440 ), h = Math.floor( ( mins % 1440 ) / 60 ), m = mins % 60;
		return 'in ' + ( d ? d + 'd ' : '' ) + ( d || h ? h + 'h ' : '' ) + ( d ? '' : m + 'm' );
	}

	var upcomingEvents = [];
	var bannerAt = 0;
	function whenText( x ) {
		return x.when ?
			x.when.toLocaleString( [], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' } ) :
			x.day.toLocaleDateString( [], { weekday: 'short', month: 'short', day: 'numeric' } ) + ' · time not announced';
	}
	/** The reader's time zone, short ("MDT"), or its region when there's no short name. */
	function zoneName( now ) {
		try {
			var tz = '';
			new Intl.DateTimeFormat( [], { timeZoneName: 'short' } ).formatToParts( now ).forEach( function ( p ) {
				if ( p.type === 'timeZoneName' ) {
					tz = p.value;
				}
			} );
			if ( /^(GMT|UTC)[+-]/.test( tz ) ) {
				var region = Intl.DateTimeFormat().resolvedOptions().timeZone;
				tz = region ? region.replace( /^.*\//, '' ).replace( /_/g, ' ' ) + ' time, ' + tz : tz;
			}
			return tz;
		} catch ( err ) {
			return '';
		}
	}
	function clock( d ) {
		return d.toLocaleTimeString( [], { hour: 'numeric', minute: '2-digit' } );
	}
	/**
	 * What's on lives in the header (user, 2026-10-23): the mutation mini
	 * event's icon beside the site name, and while the Admin Pond is on, a
	 * label under the tagline with its traits floating around the name, as
	 * they float around the pond in the game. Everything else (the Admin
	 * Abuse runs and other events) rotates in a one-line banner at the top
	 * of the page; tapping it opens the full list.
	 */
	function renderUpcoming() {
		var box = document.getElementById( 'upcoming' );
		var banner = document.getElementById( 'banner' );
		var now = new Date();
		var all = upcomingTimes( upcomingEvents, now );
		var abuse = all.filter( function ( x ) {
			return x.abuse && x.live;
		} )[ 0 ] || null;
		renderMutation( all.filter( function ( x ) {
			return x.mini;
		} ), abuse, now );
		renderPond( all.filter( isPond )[ 0 ] || null, abuse, now );
		// the Admin Base moves up beside the mutation from 5 minutes before it
		// opens until it closes (user, 2026-11-26), and leaves the list
		var baseHead = all.filter( function ( x ) {
			return x.base && x.when.getTime() - now.getTime() <= BASE_HEAD * 60000 && now < x.ends;
		} )[ 0 ] || null;
		renderBase( baseHead, now );
		var items = all.filter( function ( x ) {
			return !x.mini && !isPond( x ) && x !== abuse && x !== baseHead;
		} );
		box.textContent = '';
		if ( !items.length ) {
			banner.hidden = true;
			box.hidden = true;
			return;
		}
		var head = el( 'div', 'site-upcoming-title', ( items[ 0 ].live ? 'On now and coming up' : 'Coming up' ) + ' · ' + ( zoneName( now ) || 'your time' ) );
		box.appendChild( head );
		var list = el( 'ul', 'site-upcoming-list' );
		items.forEach( function ( x ) {
			var li = el( 'li', 'site-upcoming-row' + ( x.live ? ' site-upcoming-live' : '' ) );
			li.appendChild( el( 'span', 'site-upcoming-name', ( x.live ? '🔴 Live now: ' : '' ) + x.name + ( x.note ? ' (' + x.note + ')' : '' ) ) );
			li.appendChild( el( 'span', 'site-upcoming-when', x.base && x.started ? 'opened ' + clock( x.when ) : x.live ? 'until ' + whenText( { when: x.ends } ) : whenText( x ) ) );
			if ( x.base && x.started ) {
				li.appendChild( el( 'span', 'site-upcoming-count', baseText( x, now ) ) );
			} else if ( x.live ) {
				li.appendChild( el( 'span', 'site-upcoming-count', 'ends ' + countdown( x.ends, now ) ) );
			} else if ( x.when ) {
				li.appendChild( el( 'span', 'site-upcoming-count', countdown( x.when, now ) ) );
			}
			list.appendChild( li );
		} );
		box.appendChild( list );
		var more = el( 'a', 'site-upcoming-more', 'All events on the wiki' );
		more.href = WIKI + '/wiki/' + encodeURIComponent( ( HUB + ' - Events' ).replace( / /g, '_' ) );
		box.appendChild( more );
		var x = items[ bannerAt % items.length ];
		banner.hidden = false;
		banner.textContent = '';
		banner.className = 'site-banner' + ( x.live ? ' site-banner-live' : '' );
		banner.appendChild( el( 'span', 'site-banner-icon', x.live ? '🔴' : '📣' ) );
		var txt = el( 'span', 'site-banner-text' );
		if ( x.live ) {
			txt.appendChild( el( 'span', 'site-banner-livetag', 'Live now' ) );
			txt.appendChild( document.createTextNode( ' ' ) );
		}
		txt.appendChild( el( 'strong', null, x.name + ( x.note ? ' (' + x.note + ')' : '' ) ) );
		txt.appendChild( document.createTextNode( ' ' + ( x.base && x.started ? baseText( x, now ) : x.live ? 'ends ' + countdown( x.ends, now ) : x.when ? countdown( x.when, now ) : whenText( x ) ) ) );
		banner.appendChild( txt );
		if ( items.length > 1 ) {
			banner.appendChild( el( 'span', 'site-banner-n', ( bannerAt % items.length + 1 ) + ' / ' + items.length ) );
		}
	}

	function mutationIconPath( name ) {
		var path = catalog && catalog.mutationIcons && catalog.mutationIcons[ name ];
		return typeof path === 'string' && /^[0-9a-f]\/[0-9a-f]{2}\/[A-Za-z0-9_&.,()'+-]+\.png$/.test( path ) ? path : null;
	}
	/**
	 * A mutation with no game icon yet (a new one at its Admin Abuse): its
	 * name on a tile in its colour, or the admin purple, with NEW when the
	 * wiki doesn't have it yet.
	 */
	function mutationNameTile( name, cls ) {
		var t = el( 'span', cls + ' site-mut-nametile' );
		t.appendChild( el( 'span', 'site-mut-nametile-name', name ) );
		var c = catalog && catalog.mutationColors && catalog.mutationColors[ name ];
		if ( typeof c === 'string' && /^#[0-9a-fA-F]{3,8}$/.test( c ) ) {
			t.style.background = c;
		}
		if ( mutationMult( name ) === null ) {
			t.appendChild( el( 'span', 'site-mut-new', 'New' ) );
		}
		return t;
	}
	/** A mutation's game icon, or a square in its colour with its first letter. */
	function mutationMark( name, cls ) {
		var path = mutationIconPath( name );
		if ( path ) {
			var img = el( 'img', cls );
			img.referrerPolicy = 'no-referrer';
			img.setAttribute( 'referrerpolicy', 'no-referrer' );
			img.src = window.ffbIconUrl( path, 80 ); // the site's own copy when it has one (icons.js)
			img.alt = '';
			return img;
		}
		var sq = el( 'span', cls + ' site-mut-letter', name.charAt( 0 ) );
		var c = catalog && catalog.mutationColors && catalog.mutationColors[ name ];
		if ( typeof c === 'string' && /^#[0-9a-fA-F]{3,8}$/.test( c ) ) {
			sq.style.background = c;
		}
		return sq;
	}
	function mutationMult( name ) {
		var mult = null;
		( catalog && Array.isArray( catalog.mutations ) ? catalog.mutations : [] ).forEach( function ( m ) {
			if ( m[ 0 ] === name ) {
				mult = m[ 1 ];
			}
		} );
		return mult;
	}
	/** The mutation an Admin Abuse is for: the wiki's field, else read off its name. */
	function abuseMutation( x ) {
		if ( typeof x.mutation === 'string' && x.mutation ) {
			return x.mutation;
		}
		var best = '';
		( catalog && Array.isArray( catalog.mutations ) ? catalog.mutations : [] ).forEach( function ( m ) {
			if ( String( m[ 0 ] ).length > best.length && x.name.indexOf( m[ 0 ] ) === 0 ) {
				best = m[ 0 ];
			}
		} );
		return best || x.name.replace( /\s*\(.*?\)/g, '' ).replace( /\s*Admin Abuse.*$/, '' ).trim() || x.name;
	}
	/**
	 * The mutation mini event beside the site name: the one on now with the
	 * time left under it, or between them the next one, faded, with when it
	 * starts. Tapping it opens a card with the name, multiplier and times.
	 */
	function renderMutation( minis, abuse, now ) {
		var btn = document.getElementById( 'mut-btn' );
		var card = document.getElementById( 'mut-card' );
		var x = abuse || minis[ 0 ];
		btn.hidden = !x;
		if ( !x ) {
			card.hidden = true;
			return;
		}
		// within half a minute of its start counts as on (countdown would say 'on now')
		var live = x.when.getTime() <= now.getTime() + 30000;
		var name = abuse ? abuseMutation( abuse ) : x.name.replace( / mini event$/, '' ), mult = mutationMult( name );
		var left = live ? countdown( x.ends, now ).replace( /^in /, '' ) : countdown( x.when, now );
		var icon = !!mutationIconPath( name );
		btn.className = 'site-mutbtn' + ( live ? '' : ' site-mutbtn-next' ) + ( abuse ? ' site-mutbtn-abuse' : '' ) + ( icon ? '' : ' site-mutbtn-wide' );
		btn.textContent = '';
		btn.appendChild( icon ? mutationMark( name, 'site-mutbtn-icon' ) : mutationNameTile( name, 'site-mutbtn-tile' ) );
		btn.appendChild( el( 'span', 'site-mutbtn-when', left.replace( /^in /, '' ) ) );
		btn.setAttribute( 'aria-label', abuse ? name + ' Admin Abuse, ' + left + ' left' :
			live ? 'Mutation now: ' + name + ', ' + left + ' left' : 'Next mutation: ' + name + ', ' + left );
		card.textContent = '';
		card.appendChild( el( 'div', 'site-upcoming-title', abuse ? 'Admin Abuse · on now' : live ? 'Mutation mini event · on now' : 'Next mutation mini event' ) );
		var row = el( 'div', 'site-mut-row' );
		row.appendChild( icon ? mutationMark( name, 'site-mut-big' ) : mutationNameTile( name, 'site-mut-bigtile' ) );
		var t = el( 'div', 'site-mut-text' );
		t.appendChild( el( 'strong', null, name + ( mult ? ' ×' + mult : '' ) ) );
		if ( abuse ) {
			t.appendChild( el( 'span', 'site-upcoming-when', abuse.name + ( abuse.note ? ' (' + abuse.note + ')' : '' ) ) );
		}
		t.appendChild( el( 'span', 'site-upcoming-when', live ?
			clock( x.when ) + ' to ' + clock( x.ends ) + ' · ' + left + ' left' :
			'starts ' + clock( x.when ) + ' · ' + left ) );
		row.appendChild( t );
		card.appendChild( row );
		if ( abuse ) {
			if ( mult === null ) {
				card.appendChild( el( 'p', 'site-mut-note', 'New mutation: its multiplier isn\'t known yet.' ) );
			}
			card.appendChild( el( 'p', 'site-mut-note', 'Most traits are active during the Admin Abuse. Mini events pause until it ends.' ) );
			card.appendChild( tzNote( now ) );
			return;
		}
		var nx = minis[ 1 ];
		if ( nx ) {
			var n2 = nx.name.replace( / mini event$/, '' );
			var r2 = el( 'div', 'site-mut-row site-mut-row-next' );
			r2.appendChild( mutationMark( n2, 'site-mut-small' ) );
			r2.appendChild( el( 'span', null, 'Then ' + n2 + ( mutationMult( n2 ) ? ' ×' + mutationMult( n2 ) : '' ) + ' at ' + clock( nx.when ) ) );
			card.appendChild( r2 );
		}
		if ( miniRotation && miniRotation.runs > 0 && miniRotation.every > 0 ) {
			card.appendChild( el( 'p', 'site-mut-note', 'Mini events run all day, the same for everyone: each lasts ' + miniRotation.runs +
				' minutes and a new one starts every ' + miniRotation.every + '.' ) );
		}
		card.appendChild( tzNote( now ) );
	}
	/**
	 * The Admin Base in the header (user, 2026-11-26): its icon beside the
	 * mutation, faded with a countdown for the 5 minutes before it opens (the
	 * game warns 5 minutes ahead too), then with the time left while it's
	 * open. Tapping it opens a card with the times.
	 */
	var BASE_HEAD = 5;
	function renderBase( x, now ) {
		var btn = document.getElementById( 'base-btn' );
		var card = document.getElementById( 'base-card' );
		btn.hidden = !x;
		if ( !x ) {
			card.hidden = true;
			btn.setAttribute( 'aria-expanded', 'false' );
			return;
		}
		var live = x.when.getTime() <= now.getTime() + 30000;
		var left = ( live ? countdown( x.ends, now ) : countdown( x.when, now ) ).replace( /^in /, '' );
		btn.className = 'site-mutbtn site-basebtn' + ( live ? '' : ' site-mutbtn-next' );
		btn.textContent = '';
		var img = el( 'img', 'site-mutbtn-icon' );
		img.src = 'admin-base.png';
		img.alt = '';
		btn.appendChild( img );
		btn.appendChild( el( 'span', 'site-mutbtn-when', left ) );
		btn.setAttribute( 'aria-label', live ? 'Admin Base open now, ' + left + ' left' : 'Admin Base opens in ' + left );
		card.textContent = '';
		card.appendChild( el( 'div', 'site-upcoming-title', live ? 'Admin Base · open now' : 'Admin Base · opening soon' ) );
		var row = el( 'div', 'site-mut-row' );
		var big = el( 'img', 'site-mut-big' );
		big.src = 'admin-base.png';
		big.alt = '';
		row.appendChild( big );
		var t = el( 'div', 'site-mut-text' );
		t.appendChild( el( 'strong', null, 'Admin Base' ) );
		t.appendChild( el( 'span', 'site-upcoming-when', live ?
			( x.exact ? clock( x.when ) + ' to ' + clock( x.ends ) + ' · ' + left + ' left' : baseText( x, now ) ) :
			'opens ' + clock( x.when ) + ' · in ' + left ) );
		row.appendChild( t );
		card.appendChild( row );
		card.appendChild( el( 'p', 'site-mut-note', 'Free brainrots to grab and carry to your base. Empty spaces refill every 2 minutes.' ) );
		var more = el( 'a', 'site-upcoming-more', 'How the Admin Base works' );
		more.href = WIKI + '/wiki/' + encodeURIComponent( ( HUB + ' - Events' ).replace( / /g, '_' ) ) + '#Admin_Base';
		card.appendChild( more );
		card.appendChild( tzNote( now ) );
	}
	function tzNote( now ) {
		var z = zoneName( now );
		return el( 'p', 'site-mut-note site-tz-note', 'Times are in your time zone' + ( z ? ' (' + z + ')' : '' ) + '.' );
	}

	/**
	 * While the Admin Pond is on: a label under the tagline (tap for its
	 * traits and to report them). Floating out from the site name: the
	 * pond's reported traits, or during an Admin Abuse, when most traits are
	 * on at once, every trait in turn (user, 2026-10-23), with any reported
	 * ones coming round more often and a little bigger. The floaters are only
	 * rebuilt when that list changes, so the animation doesn't restart every
	 * time the header updates.
	 */
	var floatKey = '';
	function renderPond( pond, abuse, now ) {
		var tag = document.getElementById( 'pond-now' );
		var card = document.getElementById( 'pond-card' );
		var reported = pond ? pondTraits( pond, now ) : [];
		tag.hidden = !pond;
		if ( !pond ) {
			card.hidden = true;
		} else {
			tag.textContent = '';
			tag.appendChild( el( 'span', 'site-pondtag-live', 'Admin Pond on' ) );
			tag.appendChild( el( 'span', 'site-pondtag-when', reported.length || abuse ? 'ends ' + countdown( pond.ends, now ) : 'Traits? Tap to add them' ) );
			card.textContent = '';
			card.appendChild( el( 'div', 'site-upcoming-title', 'Admin Pond · on now' ) );
			card.appendChild( el( 'div', 'site-upcoming-when', 'until ' + whenText( { when: pond.ends } ) + ' · ends ' + countdown( pond.ends, now ) ) );
			card.appendChild( pondLine( pond, now ) );
		}
		// every trait with a picture to float (an icon or an emoji)
		var all = abuse && catalog && Array.isArray( catalog.traits ) ? catalog.traits.map( function ( t ) {
			return t[ 0 ];
		} ).filter( function ( t ) {
			return !!( ( catalog.traitIcons && catalog.traitIcons[ t ] ) || ( catalog.traitEmoji && catalog.traitEmoji[ t ] ) );
		} ) : [];
		var key = ( abuse ? 'abuse:' + all.length + ':' : '' ) + reported.join( '|' );
		if ( key !== floatKey ) {
			floatKey = key;
			buildFloats( all, reported );
		}
	}
	// where each floater drifts: [ side, how far up (-) or down (+) ]
	var FLOAT_PATHS = [ [ -1, -0.2 ], [ 1, -0.35 ], [ -1, 0.3 ], [ 1, 0.25 ], [ -1, -0.6 ], [ 1, 0.55 ], [ -1, 0.05 ], [ 1, -0.05 ] ];
	var FLOAT_TRIP = 9; // seconds, as the CSS animation
	function buildFloats( all, reported ) {
		var fl = document.getElementById( 'pond-float' );
		fl.textContent = '';
		var queue = [], i;
		if ( all.length ) {
			// every trait once, a reported one after every third
			for ( i = 0; i < all.length; i++ ) {
				queue.push( { name: all[ i ], hot: false } );
				if ( reported.length && i % 3 === 2 ) {
					queue.push( { name: reported[ ( i / 3 | 0 ) % reported.length ], hot: true } );
				}
			}
		} else {
			reported.forEach( function ( t ) {
				queue.push( { name: t, hot: false } );
			} );
		}
		if ( !queue.length ) {
			return;
		}
		// the pond's few traits: each twice, once drifting each way; every
		// trait: 8 in the air at once, each taking the next one on each trip
		var n = all.length ? FLOAT_PATHS.length : Math.min( FLOAT_PATHS.length, queue.length * 2 );
		var next = 0, len = queue.length;
		function fill( f ) {
			// the sides alternate left, right, …, so with an even number of
			// traits the second round starts one along, or each trait would
			// always drift the same way (user, 2026-11-10: Golden Dice always
			// left, Ghost always right)
			var k = next++;
			var q = queue[ ( k + ( len % 2 === 0 && len <= n ? Math.floor( k / len ) : 0 ) ) % len ];
			f.textContent = '';
			f.className = 'site-float' + ( q.hot ? ' site-float-hot' : '' );
			f.appendChild( traitMark( q.name, false ) );
		}
		for ( i = 0; i < n; i++ ) {
			var f = el( 'span', 'site-float' );
			fill( f );
			f.style.setProperty( '--dx', FLOAT_PATHS[ i ][ 0 ] );
			f.style.setProperty( '--dy', FLOAT_PATHS[ i ][ 1 ] );
			f.style.animationDelay = ( -i * FLOAT_TRIP / n ).toFixed( 2 ) + 's';
			if ( queue.length > n ) {
				f.addEventListener( 'animationiteration', function () {
					fill( this );
				} );
			}
			fl.appendChild( f );
		}
	}

	// the cards: one open at a time; a tap anywhere else or Escape closes it
	var CARDS = { banner: 'upcoming', 'base-btn': 'base-card', 'mut-btn': 'mut-card', 'pond-now': 'pond-card', 'pond-float': 'pond-card' };
	function openCard( id ) {
		Object.keys( CARDS ).forEach( function ( b ) {
			var open = CARDS[ b ] === id;
			document.getElementById( CARDS[ b ] ).hidden = !open;
			document.getElementById( b ).setAttribute( 'aria-expanded', open ? 'true' : 'false' );
		} );
	}
	Object.keys( CARDS ).forEach( function ( b ) {
		document.getElementById( b ).addEventListener( 'click', function ( e ) {
			e.stopPropagation();
			var id = CARDS[ b ];
			// a floating trait with no Admin Pond on (an Admin Abuse): its card
			if ( b === 'pond-float' && document.getElementById( 'pond-now' ).hidden ) {
				id = 'mut-card';
			}
			openCard( document.getElementById( id ).hidden ? id : null );
		} );
	} );
	document.addEventListener( 'click', function ( e ) {
		var inside = Object.keys( CARDS ).some( function ( b ) {
			return document.getElementById( CARDS[ b ] ).contains( e.target );
		} );
		if ( !inside ) {
			openCard( null );
		}
	} );
	document.addEventListener( 'keydown', function ( e ) {
		if ( e.key === 'Escape' ) {
			openCard( null );
		}
	} );
	// ---- Admin Pond traits, reported by players on a wiki page -------------
	// The traits over the Admin Pond change every 30 minutes: up to 3, picked
	// at random (user, 2026-10-14). Anyone with a wiki account can report the
	// current ones by editing one short wiki page; the page's last save time
	// says how fresh they are. Only real trait names count, and a report
	// shows only while it's from this pond and from the current 30 minutes.
	var POND_PAGE = HUB + ' - Admin Pond traits';
	// the traits change on the clock, at :00 and :30 (user, 2026-10-14), so a
	// report counts until the next change and no longer
	var POND_SLOT = 30 * 60000;
	function slotStart( now ) {
		return new Date( Math.floor( now.getTime() / POND_SLOT ) * POND_SLOT );
	}
	var pondReport = null;
	/**
	 * The wiki's "new section" editor with the picked traits already in as
	 * its heading, so reporting is one tap on Save. (A normal edit can't be
	 * pre-filled from another site: a cross-site POST arrives logged out.)
	 */
	function pondReportUrl( traits ) {
		return WIKI + '/index.php?title=' + encodeURIComponent( POND_PAGE.replace( / /g, '_' ) ) +
			'&action=edit&section=new&preloadtitle=' + encodeURIComponent( traits.join( ', ' ) );
	}
	function pondTraitNames( text ) {
		var known = {}, out = [];
		( catalog && Array.isArray( catalog.traits ) ? catalog.traits : [] ).forEach( function ( t ) {
			known[ String( t[ 0 ] ).toLowerCase() ] = t[ 0 ];
		} );
		text = String( text ).replace( /<!--[\s\S]*?-->/g, '' );
		// each report is a new section whose heading is the list; the newest is
		// last. A page edited by hand (a plain list, no headings) still works.
		var heads = text.match( /^=+[^=\n].*?=+\s*$/gm );
		if ( heads ) {
			text = heads[ heads.length - 1 ].replace( /^=+|=+\s*$/g, '' );
		}
		text.split( /[,;\n]+/ ).forEach( function ( w ) {
			var n = known[ w.replace( /[*#'\[\]]/g, '' ).trim().toLowerCase() ];
			if ( n && out.indexOf( n ) === -1 && out.length < 3 ) {
				out.push( n );
			}
		} );
		return out;
	}
	function fetchPondTraits() {
		fetch( WIKI + '/api.php?action=query&format=json&formatversion=2&origin=*&prop=revisions&rvprop=content|timestamp&rvslots=main&titles=' +
			encodeURIComponent( POND_PAGE ) ).then( function ( r ) {
			if ( !r.ok ) {
				throw new Error( 'HTTP ' + r.status );
			}
			return r.json();
		} ).then( function ( res ) {
			var page = res.query.pages[ 0 ], rev = page && page.revisions && page.revisions[ 0 ];
			pondReport = rev ? { traits: pondTraitNames( rev.slots.main.content ), at: new Date( rev.timestamp ) } : null;
			renderUpcoming();
		} ).catch( function () {} );
	}
	/** The live Admin Pond's current traits, or [] when nobody has reported them since the last change. */
	function pondTraits( pond, now ) {
		var r = pondReport;
		return r && r.traits.length && !isNaN( r.at ) && r.at >= pond.when && r.at >= slotStart( now ) ? r.traits : [];
	}
	function pondLive( now ) {
		return upcomingTimes( upcomingEvents, now ).some( isPond );
	}
	function isPond( x ) {
		return x.live && /^Admin Pond/.test( x.name );
	}
	/** A trait's game icon (or its emoji, or nothing) and its name. */
	function traitMark( name, withName ) {
		var span = el( 'span', 'site-pond-trait' );
		var path = catalog && catalog.traitIcons && catalog.traitIcons[ name ];
		if ( typeof path === 'string' && /^[0-9a-f]\/[0-9a-f]{2}\/[A-Za-z0-9_&.,()'+-]+\.png$/.test( path ) ) {
			var img = el( 'img', 'site-pond-icon' );
			// Fandom serves a placeholder picture instead unless no referrer is sent (as in calc.js)
			img.referrerPolicy = 'no-referrer';
			img.setAttribute( 'referrerpolicy', 'no-referrer' );
			img.src = window.ffbIconUrl( path, 40 ); // the site's own copy when it has one (icons.js); else as calc.js
			img.alt = withName ? '' : name;
			img.title = name;
			span.appendChild( img );
		} else if ( catalog && catalog.traitEmoji && catalog.traitEmoji[ name ] ) {
			span.appendChild( document.createTextNode( catalog.traitEmoji[ name ] + ' ' ) );
		}
		if ( withName ) {
			span.appendChild( document.createTextNode( name ) );
		}
		return span;
	}
	function nextChange( now ) {
		return new Date( slotStart( now ).getTime() + POND_SLOT ).toLocaleTimeString( [], { hour: 'numeric', minute: '2-digit' } );
	}
	function minsAgo( at, now ) {
		var m = Math.max( 0, Math.round( ( now - at ) / 60000 ) );
		return m < 1 ? 'just now' : m + ' min ago';
	}
	/** The traits line in the Admin Pond card. */
	function pondLine( pond, now ) {
		var box = el( 'div', 'site-pond' );
		var traits = pondTraits( pond, now );
		box.appendChild( el( 'span', 'site-pond-label', 'Traits over the pond:' ) );
		if ( traits.length ) {
			traits.forEach( function ( t ) {
				box.appendChild( traitMark( t, true ) );
			} );
			box.appendChild( el( 'span', 'site-pond-age', 'reported ' + minsAgo( pondReport.at, now ) + ' · they change at ' + nextChange( now ) ) );
		} else {
			box.appendChild( el( 'span', 'site-pond-age', 'nobody has reported them since they changed at ' + slotStart( now ).toLocaleTimeString( [], { hour: 'numeric', minute: '2-digit' } ) ) );
		}
		if ( pondSent && now - pondSent < 5 * 60000 && !( traits.length && pondReport.at >= pondSent - 60000 ) ) {
			box.appendChild( el( 'span', 'site-pond-note', 'Thanks! Tap Save on the wiki page; your report shows here within 2 minutes.' ) );
		}
		if ( pondFormOpen ) {
			box.appendChild( pondForm() );
		} else {
			var b = el( 'button', 'site-pond-open', traits.length ? 'Changed? Report the new traits' : 'Seen them? Report the traits' );
			b.type = 'button';
			b.addEventListener( 'click', function ( e ) {
				e.stopPropagation();
				pondFormOpen = true;
				renderUpcoming();
			} );
			box.appendChild( b );
		}
		return box;
	}

	// the report form: tap up to 3 traits, then send them to the wiki
	var pondFormOpen = false, pondPick = [], pondSent = 0, pondFormNode = null;
	function pondForm() {
		if ( !pondFormNode ) {
			pondFormNode = el( 'div', 'site-pond-form' );
		}
		var f = pondFormNode;
		f.textContent = '';
		f.appendChild( el( 'div', 'site-pond-form-title', 'Which traits are over the pond now? Pick up to 3.' ) );
		var chips = el( 'div', 'site-pond-chips' );
		// Leaf and Snow left the Admin Pond's trait rotation (November 10th Patch)
		var NOT_IN_POND = [ 'Leaf', 'Snow' ];
		( catalog && Array.isArray( catalog.traits ) ? catalog.traits.filter( function ( t ) {
			return NOT_IN_POND.indexOf( t[ 0 ] ) === -1 || pondPick.indexOf( t[ 0 ] ) !== -1;
		} ) : [] ).sort( function ( a, b ) {
			return b[ 1 ] - a[ 1 ];
		} ).forEach( function ( t ) {
			var on = pondPick.indexOf( t[ 0 ] ) !== -1;
			var c = el( 'button', 'site-pond-chip' );
			c.type = 'button';
			c.setAttribute( 'aria-pressed', on ? 'true' : 'false' );
			c.disabled = !on && pondPick.length >= 3;
			c.appendChild( traitMark( t[ 0 ], true ) );
			c.addEventListener( 'click', function ( e ) {
				e.stopPropagation();
				var i = pondPick.indexOf( t[ 0 ] );
				if ( i === -1 ) {
					if ( pondPick.length < 3 ) {
						pondPick.push( t[ 0 ] );
					}
				} else {
					pondPick.splice( i, 1 );
				}
				pondForm();
			} );
			chips.appendChild( c );
		} );
		f.appendChild( chips );
		var row = el( 'div', 'site-pond-actions' );
		var send = el( 'button', 'site-pond-send', pondPick.length ? 'Send ' + pondPick.length + ' to the wiki' : 'Send to the wiki' );
		send.type = 'button';
		send.disabled = !pondPick.length;
		send.addEventListener( 'click', function ( e ) {
			e.stopPropagation();
			window.open( pondReportUrl( pondPick ), '_blank', 'noopener' );
			pondSent = Date.now();
			pondPick = [];
			pondFormOpen = false;
			renderUpcoming();
		} );
		var cancel = el( 'button', 'site-pond-cancel', 'Cancel' );
		cancel.type = 'button';
		cancel.addEventListener( 'click', function ( e ) {
			e.stopPropagation();
			pondPick = [];
			pondFormOpen = false;
			renderUpcoming();
		} );
		row.appendChild( send );
		row.appendChild( cancel );
		f.appendChild( row );
		f.appendChild( el( 'div', 'site-pond-form-note', 'The wiki opens with your traits filled in: tap Save there. You need a free Fandom account, logged in.' ) );
		return f;
	}

	function showUpcoming( events ) {
		upcomingEvents = Array.isArray( events ) ? events.filter( function ( e ) {
			return e && typeof e.name === 'string';
		} ) : [];
		renderUpcoming();
		setInterval( renderUpcoming, 60000 );
		// while an Admin Pond is on, check for newly reported traits every 2 minutes
		if ( pondLive( new Date() ) ) {
			fetchPondTraits();
		}
		setInterval( function () {
			if ( !document.hidden && pondLive( new Date() ) ) {
				fetchPondTraits();
			}
		}, 120000 );
		document.addEventListener( 'visibilitychange', function () {
			if ( !document.hidden && pondLive( new Date() ) ) {
				fetchPondTraits();
			}
		} );
		// the banner steps to the next announcement every 6 seconds
		setInterval( function () {
			bannerAt++;
			renderUpcoming();
		}, 6000 );
	}

	// ---- the Codes tab: the wiki's "Active codes" table, read live ---------

	/** A wiki link, made absolute; anything else is dropped (text only). */
	function wikiHref( href ) {
		return typeof href === 'string' && /^\/wiki\/[^"'<>]+$/.test( href ) ? WIKI + href : null;
	}

	function showCodes( html, offlineAt ) {
		var holder = document.createElement( 'div' );
		holder.innerHTML = html;
		var heading = holder.querySelector( '#Active_codes' );
		var node = heading && heading.parentNode;
		var table = null;
		while ( node && !table ) {
			node = node.nextElementSibling;
			if ( node && node.tagName === 'TABLE' ) {
				table = node;
			} else if ( node && node.querySelector && node.querySelector( 'table' ) ) {
				table = node.querySelector( 'table' );
			}
		}
		var list = document.getElementById( 'codes-list' );
		list.textContent = '';
		if ( !table ) {
			list.appendChild( el( 'p', 'site-status site-status-error', 'Couldn\'t read the codes. See the Codes page on the wiki.' ) );
			return;
		}
		var rows = Array.prototype.slice.call( table.querySelectorAll( 'tr' ) ).slice( 1 );
		rows.forEach( function ( tr ) {
			var cells = tr.querySelectorAll( 'td' );
			if ( cells.length < 2 ) {
				return;
			}
			var code = cells[ 0 ].textContent.trim();
			if ( !/^[0-9A-Za-z-]{1,20}$/.test( code ) ) {
				return;
			}
			var card = el( 'div', 'site-code' );
			var top = el( 'div', 'site-code-top' );
			top.appendChild( el( 'span', 'site-code-value', code ) );
			var copy = el( 'button', 'site-code-copy', 'Copy' );
			copy.type = 'button';
			copy.setAttribute( 'aria-label', 'Copy code ' + code );
			copy.addEventListener( 'click', function () {
				var done = function ( text ) {
					copy.textContent = text;
					setTimeout( function () {
						copy.textContent = 'Copy';
					}, 1800 );
				};
				if ( navigator.clipboard && navigator.clipboard.writeText ) {
					navigator.clipboard.writeText( code ).then( function () {
						done( 'Copied' );
					}, function () {
						done( code );
					} );
				} else {
					done( code );
				}
			} );
			top.appendChild( copy );
			card.appendChild( top );
			// the reward, keeping the wiki's links to the brainrot, rod or potion
			var reward = el( 'div', 'site-code-reward' );
			Array.prototype.forEach.call( cells[ 1 ].childNodes, function ( n ) {
				var href = n.nodeType === 1 && n.tagName === 'A' ? wikiHref( n.getAttribute( 'href' ) ) : null;
				if ( href ) {
					var a = el( 'a', null, n.textContent );
					a.href = href;
					reward.appendChild( a );
				} else {
					reward.appendChild( document.createTextNode( n.textContent ) );
				}
			} );
			card.appendChild( reward );
			var added = cells[ 2 ] ? cells[ 2 ].textContent.trim() : '';
			if ( added && added !== '—' ) {
				card.appendChild( el( 'div', 'site-code-added', 'Added ' + added ) );
			}
			list.appendChild( card );
		} );
		document.getElementById( 'codes-intro' ).textContent = rows.length + ' working codes, straight from the wiki\'s list. Tap Copy, then type it into the keypad in front of your base.' +
			( offlineAt ? ' (Offline: the list from ' + new Date( offlineAt ).toLocaleDateString( [], { month: 'short', day: 'numeric' } ) + '.)' : '' );
		// the redeem steps, also from the wiki page
		var how = holder.querySelector( '#How_to_redeem_a_code' );
		var steps = how && how.parentNode;
		while ( steps && steps.tagName !== 'OL' ) {
			steps = steps.nextElementSibling;
		}
		var box = document.getElementById( 'codes-how' );
		box.textContent = '';
		if ( steps ) {
			var ol = el( 'ol', 'site-codes-how' );
			Array.prototype.forEach.call( steps.querySelectorAll( 'li' ), function ( li ) {
				ol.appendChild( el( 'li', null, li.textContent.trim() ) );
			} );
			box.appendChild( ol );
		}
	}

	function el( tag, cls, text ) {
		var n = document.createElement( tag );
		if ( cls ) {
			n.className = cls;
		}
		if ( text !== undefined ) {
			n.textContent = text;
		}
		return n;
	}

	fetch( WIKI + '/api.php?action=parse&format=json&formatversion=2&origin=*&prop=text&disablelimitreport=1&page=' +
		encodeURIComponent( HUB + ' - Codes' ) ).then( function ( r ) {
		if ( !r.ok ) {
			throw new Error( 'HTTP ' + r.status );
		}
		return r.json();
	} ).then( function ( res ) {
		try {
			localStorage.setItem( CODES_KEY, JSON.stringify( { at: Date.now(), html: res.parse.text } ) );
		} catch ( err ) {}
		showCodes( res.parse.text, 0 );
	} ).catch( function () {
		var saved = null;
		try {
			saved = JSON.parse( localStorage.getItem( CODES_KEY ) || 'null' );
		} catch ( err ) {}
		if ( saved && typeof saved.html === 'string' ) {
			showCodes( saved.html, saved.at );
		} else {
			var list = document.getElementById( 'codes-list' );
			list.textContent = '';
			list.appendChild( el( 'p', 'site-status site-status-error', 'Couldn\'t reach the wiki for the codes. Check your connection and reload.' ) );
		}
	} );

	/* ---- My Brainrots (beta), components/mine.js ----
	   Beta mode is one setting for the whole site ('ffb-beta-mode'): on, Value and Trading open
	   the new page (show(), beta.js) and Profile › Brainrots shows the new list in place of the
	   classic one; the classic page's other sections (Upgrade plan, My stats...) stay as they are. */
	function betaOn() {
		try {
			return localStorage.getItem( 'ffb-beta-mode' ) === '1';
		} catch ( e ) {
			return false;
		}
	}
	function setBeta( on ) {
		setBetaMode( on, 'mine' );
	}
	var mineNode = null, mineTry = null, mineLoading = false, mineShown = false;
	// which Profile section is on screen, counted like the tabs: profile-brainrots,
	// profile-upgrade-plan, profile-keep-or-swap, profile-same-level, profile-my-stats
	// (once each time it's shown; leaving Profile and coming back counts again)
	var lastSection = null;
	function countSection( on ) {
		var label = on && !document.getElementById( 'panel-collection' ).hidden ? on.textContent.trim().replace( /\s*\(\d+\)$/, '' ) : '';
		var key = label ? label.toLowerCase().replace( /[^a-z0-9]+/g, '-' ).replace( /^-|-$/g, '' ) : null;
		if ( key && key !== lastSection ) {
			countEvent( 'profile-' + key, 'Profile: ' + label );
		}
		lastSection = key;
	}
	function classicTab( label ) {
		return Array.prototype.filter.call( document.querySelectorAll( '#slot-collection .ffb-base-tab' ), function ( b ) {
			return b.textContent.trim().indexOf( label ) === 0;
		} )[ 0 ];
	}
	function placeMine() {
		var root = document.querySelector( '#slot-collection .ffb-base' );
		var on = document.querySelector( '#slot-collection .ffb-base-tab-on' );
		if ( !root || !catalog ) {
			return;
		}
		countSection( on );
		var listTab = !!on && /^Brainrots/.test( on.textContent.trim() );
		var use = betaOn() && listTab;
		// the classic list and its Your base card make way for the new page
		Array.prototype.forEach.call( root.children, function ( ch ) {
			if ( ch !== mineNode && ( ch.classList.contains( 'ffb-base-sum' ) || ch.classList.contains( 'ffb-base-panel' ) || ch.classList.contains( 'ffb-base-status' ) ) &&
				ch.classList.contains( 'm-hidden' ) !== use ) {
				ch.classList.toggle( 'm-hidden', use );
			}
		} );
		// the classic list offers the new one, like Value and Trading do
		if ( !mineTry ) {
			mineTry = document.createElement( 'p' );
			mineTry.className = 'site-beta';
			mineTry.innerHTML = '<span class="site-beta-tag">BETA</span> <a href="#collection">Try the new My Brainrots page</a>: your base and storage as squares, with the best swap and a quicker way to add brainrots. You can switch back any time.';
			mineTry.querySelector( 'a' ).addEventListener( 'click', function ( e ) {
				e.preventDefault();
				setBeta( true );
			} );
		}
		if ( mineTry.parentNode !== root ) {
			root.insertBefore( mineTry, root.firstChild );
		}
		mineTry.hidden = use || !listTab;
		if ( !mineNode ) {
			mineNode = document.createElement( 'div' );
			mineNode.id = 'mine-app';
		}
		if ( mineNode.parentNode !== root ) {
			root.appendChild( mineNode );
		}
		mineNode.hidden = !use;
		// on screen (Profile is the page showing, not just built behind another one)
		var seen = use && !document.getElementById( 'panel-collection' ).hidden;
		if ( seen && !mineShown ) {
			// shown again: it picks up anything changed on the classic page meanwhile
			window.dispatchEvent( new Event( 'ffb-mine-show' ) );
			countEvent( 'tab-beta-mine', 'Tab: My Brainrots beta' );
		}
		mineShown = seen;
		if ( !use || mineNode.firstChild || mineLoading ) {
			return;
		}
		mineLoading = true;
		import( 'ffb/mine' ).then( function ( m ) {
			m.mountMyBrainrots( mineNode, {
				D: catalog,
				onClassic: function () {
					setBeta( false );
				},
				onStats: function () {
					var b = classicTab( 'My stats' );
					if ( b ) {
						b.click();
						window.scrollTo( 0, 0 );
					}
				}
			} );
		} ).catch( function () {
			mineNode.textContent = 'This page needs a newer browser.';
		} );
	}
	var mineTimer = null;
	new MutationObserver( function ( list ) {
		// changes inside the new page itself don't need a look
		if ( mineNode && list.every( function ( m ) {
			return mineNode.contains( m.target );
		} ) ) {
			return;
		}
		clearTimeout( mineTimer );
		mineTimer = setTimeout( placeMine, 20 );
	} ).observe( document.getElementById( 'slot-collection' ), { subtree: true, childList: true, attributes: true, attributeFilter: [ 'class' ] } );
	window.addEventListener( 'ffb-beta-mode', placeMine );
	window.addEventListener( 'hashchange', function () {
		setTimeout( placeMine, 0 );
	} );

	// installable, and the page itself opens without a signal
	if ( 'serviceWorker' in navigator ) {
		window.addEventListener( 'load', function () {
			navigator.serviceWorker.register( 'sw.js' ).catch( function () {} );
		} );
	}
}() );
