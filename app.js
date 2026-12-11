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

	// the line under the banner: components/shell.js draws it
	function status( text, isError ) {
		window.ffbShell.status( text, isError );
	}
	// one anonymous event (GoatCounter: no cookies, nothing personal)
	function countEvent( path, title ) {
		try {
			if ( window.goatcounter && typeof window.goatcounter.count === 'function' ) {
				window.goatcounter.count( { path: path, title: title, event: true } );
			}
		} catch ( e ) {}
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
		// what's on: the header and banner (components/header.js) work out the times
		var json = function ( cls, fallback ) {
			var n = holder.querySelector( cls );
			try {
				return n ? JSON.parse( n.textContent ) : fallback;
			} catch ( err ) {
				return fallback;
			}
		};
		var events = json( '.ffb-events-data', [] );
		window.ffbShell.figures( {
			catalog: catalog,
			events: Array.isArray( events ) ? events.filter( function ( e ) {
				return e && typeof e.name === 'string';
			} ) : [],
			mini: json( '.ffb-mini-data', null ),
			base: json( '.ffb-base-data', null )
		} );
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
		window.ffbSetBetaMode( on, 'mine' ); // counted (components/shell.js)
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
