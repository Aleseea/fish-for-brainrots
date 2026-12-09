/* Reel Value beta: the combined Value + Trade page (beta.html).
   Designed on the "Brainrot Value beta" canvas (Dec 2026). Figures come live from the
   wiki (the same catalog the Trade calculator uses: Module:Brainrot tradeMount), with the
   main page's saved copy as the offline fallback. Income and upgrade costs follow
   Module:Brainrot / personal-common.js:
     total  = (mutation + traits), 1 when neither applies
     income = base x total x evolution x growth(level)
     price of the upgrade bought at level L = base x total x evoPrice x priceCurve(L)
   The brainrots you add are kept in this browser only (localStorage 'ffb-beta'). */
( function () {
	'use strict';

	var WIKI = 'https://fortnite-creator-islands.fandom.com';
	var SAVED_KEY = 'ffb-site-figures'; // the main page's offline copy (app.js)
	var STATE_KEY = 'ffb-beta';
	var LETTERS = 'ABCDEF';
	var ORD = [ '1st', '2nd', '3rd', '4th', '5th', '6th' ];
	var SUFFIXES = [ [ 1e45, 'Qad' ], [ 1e42, 'Td' ], [ 1e39, 'Dd' ], [ 1e36, 'Ud' ], [ 1e33, 'Dc' ], [ 1e30, 'No' ], [ 1e27, 'Oc' ],
		[ 1e24, 'Sp' ], [ 1e21, 'Sx' ], [ 1e18, 'Qi' ], [ 1e15, 'Qa' ], [ 1e12, 'T' ], [ 1e9, 'B' ], [ 1e6, 'M' ], [ 1e3, 'K' ] ];
	var UNITS = [ [ '', 'none', 1 ], [ 'K', 'thousand', 1e3 ], [ 'M', 'million', 1e6 ], [ 'B', 'billion', 1e9 ], [ 'T', 'trillion', 1e12 ],
		[ 'Qa', 'quadrillion', 1e15 ], [ 'Qi', 'quintillion', 1e18 ], [ 'Sx', 'sextillion', 1e21 ], [ 'Sp', 'septillion', 1e24 ],
		[ 'Oc', 'octillion', 1e27 ], [ 'No', 'nonillion', 1e30 ], [ 'Dc', 'decillion', 1e33 ], [ 'Ud', 'undecillion', 1e36 ],
		[ 'Dd', 'duodecillion', 1e39 ], [ 'Td', 'tredecillion', 1e42 ], [ 'Qad', 'quattuordecillion', 1e45 ] ];
	// the colour blends a mutation may have instead of one colour (as personal-common.js)
	var BLENDS = {
		rainbow: 'linear-gradient(135deg, #ef4444, #f59e0b, #eab308, #22c55e, #3b82f6, #a855f7)',
		'fire-ice': 'linear-gradient(135deg, #ef4444 50%, #60a5fa 50%)',
		party: 'linear-gradient(135deg, #ec4899, #f59e0b, #22c55e, #3b82f6)'
	};
	var SHADOW = 'box-shadow: 0 3px 8px rgba(0,0,0,0.45)';

	var app = document.getElementById( 'b-app' );
	var statusEl = document.getElementById( 'b-status' );
	var D = null; // the catalog
	var BRS = [], BR = {}, MUTS = [], TRAITS = [], TM = {}, TRAITS_BEST = [], TRAIT_I = {};
	var ties = null;
	var st = null; // state
	var stripNode = null, stripLoading = false;

	/* ---------- small helpers ---------- */
	function esc( s ) {
		return String( s == null ? '' : s ).replace( /[&<>"']/g, function ( c ) {
			return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ c ];
		} );
	}
	function fmt( v ) {
		if ( !isFinite( v ) ) {
			return '—';
		}
		for ( var i = 0; i < SUFFIXES.length; i++ ) {
			if ( v >= SUFFIXES[ i ][ 0 ] ) {
				var t = Math.floor( v / SUFFIXES[ i ][ 0 ] * 10 ) / 10;
				return '$' + String( t ).replace( /\.0$/, '' ) + SUFFIXES[ i ][ 1 ];
			}
		}
		return '$' + Math.round( v );
	}
	function pStr( x ) {
		return x >= 99.5 && x < 100 ? 'over 99' : x >= 10 ? String( Math.round( x ) ) : String( Math.round( x * 10 ) / 10 );
	}
	function icon( path, w ) {
		if ( !path ) {
			return '';
		}
		return window.ffbIconUrl ? ( window.ffbIconUrl( path, w || 40 ) || '' ) : '';
	}
	function img( src, cls, alt ) {
		return src ? '<img class="' + cls + '" src="' + esc( src ) + '" alt="' + esc( alt || '' ) + '" referrerpolicy="no-referrer" loading="lazy">' : '';
	}
	function paint( c ) {
		return c && BLENDS[ c ] ? BLENDS[ c ] : ( c || '#8a8a90' );
	}
	function chevron( open ) {
		return '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="' + ( open ? 'M3 9l4-4 4 4' : 'M3 5l4 4 4-4' ) + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path></svg>';
	}
	function spritePic( name, px ) {
		var S = window.FFB_SPRITE;
		var k = S && S.index[ name ];
		if ( k == null ) {
			return '<span class="b-q" aria-hidden="true">?</span>';
		}
		var x = ( k % S.cols ) / ( S.cols - 1 ) * 100, y = Math.floor( k / S.cols ) / ( S.rows - 1 ) * 100;
		return '<span class="b-pic ffb-sprite" aria-hidden="true" style="' + ( px ? 'display: block; width: ' + px + 'px; height: ' + px + 'px; flex-shrink: 0; ' : '' ) +
			'background-repeat: no-repeat; background-size: ' + ( S.cols * 100 ) + '% ' + ( S.rows * 100 ) + '%; background-position: ' + x + '% ' + y + '%"></span>';
	}

	/* ---------- the game's maths (Module:Brainrot) ---------- */
	function growth( L ) {
		var from = D.highGrowthFrom || D.maxLevel + 1;
		return L < from ? Math.pow( D.growth, L - 1 ) : Math.pow( D.growth, from - 2 ) * Math.pow( D.highGrowth, L - from + 1 );
	}
	function priceCurve( L ) {
		var from = D.newCostFrom || D.maxLevel + 1, late = D.lateCostFrom || D.maxLevel + 1, mid = D.midCostFrom || from, g = D.costGrowth;
		if ( L < mid ) {
			return Math.pow( g, L - 1 );
		}
		if ( L < from ) {
			return Math.pow( g, mid - 2 ) * Math.pow( D.midCostGrowth, L - mid + 1 );
		}
		if ( L < late ) {
			return D.newCostStart * Math.pow( D.newCostGrowth, L - from );
		}
		return D.newCostStart * Math.pow( D.newCostGrowth, late - 1 - from ) * D.lateCostStep * Math.pow( D.lateCostGrowth, L - late );
	}
	function evoF( e ) {
		return e ? D.evolutions[ e ] : 1;
	}
	function evoPrice( e ) {
		if ( !e ) {
			return 1;
		}
		var p = D.evoPrices && D.evoPrices[ e ];
		return typeof p === 'number' ? p : Math.sqrt( D.evolutions[ e ] );
	}
	function climb( strength, stage, from, to ) {
		var t = 0;
		for ( var L = from; L < to; L++ ) {
			t += priceCurve( L );
		}
		return strength * evoPrice( stage ) * t;
	}
	function base( c ) {
		return c.name && BR[ c.name ] ? BR[ c.name ][ 2 ] : 0;
	}
	function total( c ) {
		var s = ( c.mut ? MUTS[ c.mut ][ 1 ] : 0 );
		c.traits.forEach( function ( n ) {
			s += TM[ n ] ? TM[ n ][ 1 ] : 0;
		} );
		return s || 1;
	}
	function inc( c ) {
		return base( c ) * total( c ) * evoF( c.evo ) * growth( c.level );
	}
	function maxed( c ) {
		return base( c ) * total( c ) * evoF( D.maxEvolution ) * growth( D.maxLevel );
	}
	function evoName( e ) {
		return e ? 'Evo ' + e : 'Not evolved';
	}
	function byBest( names ) {
		return names.slice().sort( function ( a, b ) {
			return ( TM[ b ] ? TM[ b ][ 1 ] : 0 ) - ( TM[ a ] ? TM[ a ][ 1 ] : 0 );
		} );
	}
	// how many of the mutation + trait versions share each total (x100), like "Who earns the same"
	function tieCounts() {
		var sets = [ [] ], max = D.maxTraits || 3;
		( function grow( from, picked ) {
			for ( var i = from; i < TRAITS.length; i++ ) {
				var next = picked.concat( [ i ] );
				sets.push( next );
				if ( next.length < max ) {
					grow( i + 1, next );
				}
			}
		}( 0, [] ) );
		var by = {}, vals = [], all = 0, most = 0;
		MUTS.forEach( function ( m, mi ) {
			sets.forEach( function ( t ) {
				var v = mi ? m[ 1 ] : 0;
				t.forEach( function ( i ) {
					v += TRAITS[ i ][ 1 ];
				} );
				var k = Math.round( ( v || 1 ) * 100 );
				if ( !by[ k ] ) {
					by[ k ] = [];
					vals.push( k );
				}
				by[ k ].push( { m: mi, t: t } );
				all++;
			} );
		} );
		vals.sort( function ( a, b ) {
			return a - b;
		} );
		vals.forEach( function ( k ) {
			most = Math.max( most, by[ k ].length );
		} );
		return { by: by, vals: vals, all: all, max: most };
	}

	/* ---------- state ---------- */
	function blank( id, side ) {
		return { id: id, name: '', mut: 0, traits: [], evo: 0, level: 1, side: side || '' };
	}
	function loadState() {
		var saved = null;
		try {
			saved = JSON.parse( localStorage.getItem( STATE_KEY ) || 'null' );
		} catch ( e ) {}
		var s = {
			cards: [ blank( 1 ) ], nextId: 2, activeId: 1, tradeOn: false, rankMode: 'now', cashUnit: 5,
			pickOpen: '', pickQ: '', pickAll: false, levelDraft: null, tgtE: null, tgtL: null, tgtDraft: null, cash: '',
			folds: {}, samePick: null, sameAll: false
		};
		if ( saved && Array.isArray( saved.cards ) ) {
			s.cards = saved.cards.filter( function ( c ) {
				return c && typeof c.id === 'number';
			} ).slice( 0, D.maxPerSide || 6 ).map( function ( c ) {
				return {
					id: c.id, name: BR[ c.name ] ? c.name : '', mut: c.mut >= 0 && c.mut < MUTS.length ? c.mut : 0,
					traits: ( c.traits || [] ).filter( function ( n ) {
						return TM[ n ];
					} ).slice( 0, D.maxTraits || 3 ),
					evo: c.evo >= 0 && c.evo <= D.maxEvolution ? c.evo : 0, level: c.level >= 1 && c.level <= D.maxLevel ? c.level : 100,
					side: c.side === 'give' || c.side === 'get' ? c.side : ''
				};
			} );
			s.nextId = Math.max.apply( null, [ saved.nextId || 1 ].concat( s.cards.map( function ( c ) {
				return c.id + 1;
			} ) ) );
			s.activeId = s.cards.some( function ( c ) {
				return c.id === saved.activeId;
			} ) ? saved.activeId : ( s.cards[ 0 ] ? s.cards[ 0 ].id : 0 );
			s.tradeOn = !!saved.tradeOn;
			s.rankMode = [ 'now', 'base', 'max' ].indexOf( saved.rankMode ) >= 0 ? saved.rankMode : 'now';
			s.cashUnit = saved.cashUnit >= 0 && saved.cashUnit < UNITS.length ? saved.cashUnit : 5;
			s.folds = saved.folds || {};
		}
		if ( location.hash === '#beta-trade' ) {
			s.tradeOn = true;
		} else if ( location.hash === '#beta-value' ) {
			s.tradeOn = false;
		}
		return s;
	}
	function save() {
		try {
			localStorage.setItem( STATE_KEY, JSON.stringify( {
				cards: st.cards, nextId: st.nextId, activeId: st.activeId, tradeOn: st.tradeOn,
				rankMode: st.rankMode, cashUnit: st.cashUnit, folds: st.folds
			} ) );
		} catch ( e ) {}
	}
	function set( patch, opts ) {
		for ( var k in patch ) {
			st[ k ] = patch[ k ];
		}
		save();
		render();
		if ( opts && opts.showCard ) {
			showCard();
		}
	}
	function active() {
		for ( var i = 0; i < st.cards.length; i++ ) {
			if ( st.cards[ i ].id === st.activeId ) {
				return st.cards[ i ];
			}
		}
		return null;
	}
	function letterOf( c ) {
		return LETTERS[ st.cards.indexOf( c ) ] || '?';
	}
	// any edit with nothing selected starts a new brainrot and applies to it
	function edit( fn, extra ) {
		var act = active();
		var patch = extra || {};
		// a change to the brainrot moves "Who earns the same" back to it, as on the classic page
		patch.samePick = null;
		patch.sameAll = false;
		if ( act ) {
			patch.cards = st.cards.map( function ( c ) {
				return c.id === act.id ? fn( Object.assign( {}, c ) ) : c;
			} );
		} else {
			var n = fn( blank( st.nextId ) );
			patch.cards = st.cards.concat( [ n ] );
			patch.nextId = st.nextId + 1;
			patch.activeId = n.id;
		}
		set( patch );
	}
	function addCard( side ) {
		if ( st.cards.length >= ( D.maxPerSide || 6 ) ) {
			return;
		}
		set( { cards: st.cards.concat( [ blank( st.nextId, side ) ] ), activeId: st.nextId, nextId: st.nextId + 1, pickOpen: '',
			tgtE: null, tgtL: null, tgtDraft: null, levelDraft: null }, { showCard: true } );
	}
	// stacked layout: after adding, scroll to the brainrot's panel (it's beside the squares when wide)
	function showCard() {
		var el = document.getElementById( 'b-card' );
		if ( !el || app.getBoundingClientRect().width > 780 ) {
			return;
		}
		var still = window.matchMedia && window.matchMedia( '(prefers-reduced-motion: reduce)' ).matches;
		el.scrollIntoView( { behavior: still ? 'auto' : 'smooth', block: 'start' } );
	}

	/* ---------- pieces of the page ---------- */
	function square( c, act ) {
		var on = act && c.id === act.id;
		var rc = c.name && BR[ c.name ] ? ( D.rarityColors[ BR[ c.name ][ 1 ] ] || '#38383d' ) : '#38383d';
		var mutIcon = c.mut ? icon( D.mutationIcons[ MUTS[ c.mut ][ 0 ] ] ) : '';
		var evoIcon = c.evo ? icon( D.evolutionIcons[ c.evo - 1 ] ) : '';
		var aria = letterOf( c ) + ': ' + ( c.mut ? MUTS[ c.mut ][ 0 ] + ' ' : '' ) + ( c.name || 'no brainrot chosen' ) + ', ' +
			( c.traits.join( ', ' ) || 'no traits' ) + ', ' + evoName( c.evo ) + ', level ' + c.level;
		var side = st.tradeOn && c.side ? '<span class="b-side" aria-hidden="true" style="background: ' + ( c.side === 'give' ? 'var(--b-orange)' : 'var(--b-blue)' ) + '"></span>' : '';
		return '<button type="button" role="tab" class="b-sq" data-act="pick-card" data-id="' + c.id + '" aria-selected="' + !!on + '" aria-label="' + esc( aria ) + '"' +
			( st.tradeOn ? ' draggable="true" data-drag="' + c.id + '"' : '' ) + ' style="border-color: ' + rc + '">' +
			( c.name ? spritePic( c.name ) : '<span class="b-q" aria-hidden="true">?</span>' ) +
			'<span class="b-letter">' + letterOf( c ) + '</span>' +
			( mutIcon ? img( mutIcon, 'b-mut' ) : '' ) +
			'<span class="b-traits">' + byBest( c.traits ).map( function ( n ) {
				return img( icon( D.traitIcons[ n ] ), '' );
			} ).join( '' ) + '</span>' +
			'<span class="b-lv">' + ( evoIcon ? img( evoIcon, '' ) : '' ) + '<span>Lv ' + c.level + '</span></span>' + side + '</button>';
	}
	function addButton( side, label ) {
		if ( st.cards.length >= ( D.maxPerSide || 6 ) ) {
			return '';
		}
		return '<button type="button" class="b-add" data-act="add" data-side="' + side + '" aria-label="' + esc( label ) + '">+</button>';
	}
	function squaresHtml( act, sums ) {
		if ( !st.tradeOn ) {
			return '<div class="b-grid" role="tablist" aria-label="Your brainrots">' + st.cards.map( function ( c ) {
				return square( c, act );
			} ).join( '' ) + addButton( '', 'Add a brainrot' ) + '</div>';
		}
		function zone( key, label, color, total ) {
			var list = st.cards.filter( function ( c ) {
				return ( c.side || 'out' ) === key;
			} );
			return '<div class="b-zone" data-zone="' + key + '"><div class="b-zone-head"><b style="color: ' + color + '">' + label + '</b><span>' + ( total || '' ) + '</span></div>' +
				'<div class="b-grid" role="tablist" aria-label="' + label + '">' + list.map( function ( c ) {
					return square( c, act );
				} ).join( '' ) + addButton( key === 'out' ? '' : key, 'Add a brainrot to ' + label ) + '</div></div>';
		}
		return '<div class="b-trade-rows">' + zone( 'give', 'I give', 'var(--b-orange)', sums.give ) + zone( 'get', 'I get', 'var(--b-blue)', sums.get ) +
			zone( 'out', 'Not in the trade', 'var(--b-soft)', '' ) + '</div>';
	}

	function picker( kind, label, placeholder, chosen, leadIcon, leadColor, items, onPick ) {
		var open = st.pickOpen === kind;
		var q = open ? st.pickQ.trim().toLowerCase() : '';
		var hits = items.filter( function ( o ) {
			return !q || o.hay.indexOf( q ) >= 0;
		} );
		var shown = open && !st.pickAll ? hits.slice( 0, 8 ) : hits;
		var lead = !open && leadIcon ? '<img class="b-picker-lead" src="' + esc( leadIcon ) + '" alt="" referrerpolicy="no-referrer">' :
			!open && leadColor ? '<span class="b-picker-swatch" style="background: ' + esc( paint( leadColor ) ) + '"></span>' : '';
		var h = '<div class="b-span2"><div class="b-picker-box' + ( open ? ' b-open' : '' ) + '">' + lead +
			'<input id="b-pick-' + kind + '" type="text" role="combobox" aria-expanded="' + open + '" aria-autocomplete="list" aria-label="' + esc( label ) + '" placeholder="' + esc( placeholder ) +
			'" autocomplete="off" value="' + esc( open ? st.pickQ : chosen ) + '" data-input="pick" data-kind="' + kind + '" data-focus="pick" style="padding-left: ' + ( lead ? 46 : 12 ) + 'px">' +
			'<button type="button" class="b-chev" data-act="pick-toggle" data-kind="' + kind + '" aria-label="' + ( open ? 'Close ' : 'Open ' ) + esc( label.toLowerCase() ) + ' list">' + chevron( open ) + '</button></div>';
		if ( open ) {
			h += '<div class="b-list" role="listbox" aria-label="' + esc( label ) + '">' + shown.map( function ( o ) {
				var on = o.name === chosen;
				return '<button type="button" role="option" class="b-opt" aria-selected="' + on + '" data-act="pick-choose" data-kind="' + kind + '" data-key="' + esc( o.key ) + '">' +
					( o.icon ? '<img class="b-opt-icon" src="' + esc( o.icon ) + '" alt="" referrerpolicy="no-referrer" loading="lazy">' : o.pic ? o.pic : '<span class="b-opt-sw" style="background: ' + esc( paint( o.color ) ) + '"></span>' ) +
					'<span class="b-opt-name"><b>' + esc( o.name ) + '</b>' + ( o.meta ? '<small style="color: ' + esc( o.metaColor || 'var(--b-muted)' ) + '">' + esc( o.meta ) + '</small>' : '' ) + '</span>' +
					'<span class="b-opt-right">' + esc( o.right ) + '</span></button>';
			} ).join( '' ) +
				( !hits.length ? '<div class="b-none">No matches. Try part of the name.</div>' : '' ) +
				( shown.length < hits.length ? '<button type="button" class="b-more" data-act="pick-all">Show all ' + hits.length + '</button>' : '' ) + '</div>';
		}
		picker.handlers[ kind ] = onPick;
		return h + '</div>';
	}
	picker.handlers = {};

	function levelControl( prefix, value, minL, label ) {
		var atMin = value <= minL, atMax = value >= D.maxLevel;
		return '<div class="b-level">' +
			'<button type="button" class="b-step b-mm" data-act="' + prefix + '-min" aria-label="Lowest level (' + minL + ')" title="Min: level ' + minL + '" aria-disabled="' + atMin + '"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5v14M20 12H9M14 7l-5 5 5 5" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"></path></svg></button>' +
			'<button type="button" class="b-step b-pm" data-act="' + prefix + '-down" aria-label="Level down" aria-disabled="' + atMin + '">−</button>' +
			'<label for="b-' + prefix + '-level">Lv</label>' +
			'<input id="b-' + prefix + '-level" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="3" autocomplete="off" enterkeyhint="done" data-select-all="1" value="' + esc( value ) + '" data-input="' + prefix + '-level" aria-label="' + esc( label ) + '">' +
			'<button type="button" class="b-step b-pm" data-act="' + prefix + '-up" aria-label="Level up" aria-disabled="' + atMax + '">+</button>' +
			'<button type="button" class="b-step b-mm" data-act="' + prefix + '-max" aria-label="Highest level (' + D.maxLevel + ')" title="Max: level ' + D.maxLevel + '" aria-disabled="' + atMax + '"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 5v14M4 12h11M10 7l5 5-5 5" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"></path></svg></button></div>';
	}
	function evoButton( kind, e, minE ) {
		var open = st.pickOpen === kind;
		var ic = e ? icon( D.evolutionIcons[ e - 1 ] ) : '';
		var face = ( ic ? '<img src="' + esc( ic ) + '" alt="" referrerpolicy="no-referrer">' :
			'<svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true" style="flex-shrink: 0"><circle cx="16" cy="16" r="11" fill="none" stroke="#8a8a90" stroke-width="2" stroke-dasharray="4 3"></circle></svg>' ) +
			'<span class="b-evo-text"><b>' + ( e ? 'Evo ' + e : 'None' ) + '</b><small>×' + Math.round( evoF( e ) * 100 ) / 100 + '</small></span>';
		if ( minE >= D.maxEvolution ) {
			return '<div class="b-evo-fixed" role="img" aria-label="' + esc( evoName( e ) ) + '">' + face + '</div>';
		}
		return '<button type="button" class="b-evo-btn" data-act="pick-toggle" data-kind="' + kind + '" aria-haspopup="listbox" aria-expanded="' + open + '" aria-label="' + ( kind === 'tevo' ? 'Target evolution: ' : 'Evolution: ' ) + esc( evoName( e ) ) + '" title="' + esc( evoName( e ) ) + '">' +
			face + '<span style="flex: 1"></span>' + chevron( open ) + '</button>';
	}
	function evoList( kind, e, minE ) {
		if ( st.pickOpen !== kind ) {
			return '';
		}
		var rows = '';
		for ( var i = minE; i <= D.maxEvolution; i++ ) {
			var ic = i ? icon( D.evolutionIcons[ i - 1 ] ) : '';
			rows += '<button type="button" role="option" class="b-opt" aria-selected="' + ( i === e ) + '" data-act="evo-choose" data-kind="' + kind + '" data-i="' + i + '">' +
				( ic ? '<img class="b-opt-icon" src="' + esc( ic ) + '" alt="" referrerpolicy="no-referrer">' : '<svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true" style="flex-shrink: 0"><circle cx="16" cy="16" r="11" fill="none" stroke="#8a8a90" stroke-width="2" stroke-dasharray="4 3"></circle></svg>' ) +
				'<span class="b-opt-name"><b>' + evoName( i ) + '</b></span><span class="b-opt-right">×' + Math.round( evoF( i ) * 100 ) / 100 + '</span></button>';
		}
		return '<div class="b-span2"><div class="b-list" role="listbox" aria-label="Evolutions">' + rows + '</div></div>';
	}
	function fold( key, title, body ) {
		var open = !!st.folds[ key ];
		return '<div class="b-fold' + ( open ? ' b-open' : '' ) + '" data-fold="' + key + '"><button type="button" class="b-fold-btn" data-act="fold" data-key="' + key + '" aria-expanded="' + open + '">' +
			'<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 1.5l6 4.5-6 4.5z" fill="#ffffff"></path></svg><span>' + title + '</span></button>' +
			'<div class="b-fold-body"><div class="b-fold-inner"><div class="b-fold-pad">' + body + '</div></div></div></div>';
	}

	var restoring = false; // render() putting focus back: not a new tap

	/* ---------- the whole page ---------- */
	function render() {
		var act = active();
		var ready = st.cards.filter( function ( c ) {
			return c.name;
		} );
		var ranked = ready.slice().sort( function ( a, b ) {
			return inc( b ) - inc( a );
		} );

		// the comparison line (not trading)
		var cmpText = 'Add another brainrot to see how they compare.', cmpColor = 'var(--b-soft)';
		if ( act && !act.name ) {
			cmpText = 'Choose a brainrot for ' + letterOf( act ) + ' to see how it compares.';
		} else if ( act && ranked.length > 1 ) {
			var pos = ranked.indexOf( act ), other = pos === 0 ? ranked[ 1 ] : ranked[ 0 ];
			var d = inc( act ) / inc( other ) - 1, diff = fmt( Math.abs( inc( act ) - inc( other ) ) );
			var head = letterOf( act ) + ' is ' + ORD[ pos ] + ' of ' + ranked.length + ' at current levels';
			if ( Math.abs( d ) < 0.0005 ) {
				cmpText = head + ', tied with ' + letterOf( other ) + '.';
			} else if ( d > 0 ) {
				cmpText = head + ': ' + pStr( d * 100 ) + '% more than ' + letterOf( other ) + ', the next best (+' + diff + '/s).';
				cmpColor = 'var(--b-blue)';
			} else {
				cmpText = head + ': ' + pStr( -d * 100 ) + '% less than ' + letterOf( other ) + ', the best (−' + diff + '/s).';
				cmpColor = 'var(--b-orange)';
			}
			cmpText += ' Fully upgraded: ' + ORD[ ready.slice().sort( function ( a, b ) {
				return maxed( b ) - maxed( a );
			} ).indexOf( act ) ] + '.';
		}

		// trade
		var give = ready.filter( function ( c ) {
			return c.side === 'give';
		} ), get = ready.filter( function ( c ) {
			return c.side === 'get';
		} );
		function sum( list, f ) {
			return list.reduce( function ( a, c ) {
				return a + f( c );
			}, 0 );
		}
		var verdictLines = [ { text: 'Put at least one brainrot on each side to see a verdict.', color: 'var(--b-soft)' } ], take = [], pass = [];
		if ( give.length && get.length ) {
			var dt = sum( get, inc ) / sum( give, inc ) - 1, dm = sum( get, maxed ) / sum( give, maxed ) - 1;
			var w = function ( x ) {
				return Math.abs( x ) < 0.005 ? 'about the same' : x >= 9 ? ( x + 1 >= 1000 ? 'over 1,000×' : Math.round( x + 1 ) + '×' ) + ' as much' :
					( x <= -0.995 ? 'over 99%' : Math.round( Math.abs( x ) * 100 ) + '%' ) + ' ' + ( x > 0 ? 'more' : 'less' );
			};
			var line = function ( when, x ) {
				return { text: when + ': what you get earns ' + ( Math.abs( x ) < 0.005 ? 'about the same as' : x >= 9 ? w( x ) + ' as' : w( x ) + ' than' ) + ' what you give.',
					color: Math.abs( x ) < 0.005 ? 'var(--b-soft)' : x > 0 ? 'var(--b-blue)' : 'var(--b-orange)' };
			};
			verdictLines = [ line( 'Today', dt ), line( 'Fully upgraded', dm ) ];
			// the live Trade page's reasons that matter most
			var nowT = '(' + fmt( sum( get, inc ) ) + '/s against ' + fmt( sum( give, inc ) ) + '/s).';
			if ( dt > 0 ) {
				take.push( 'You would earn ' + w( dt ) + ' per second right away ' + nowT );
			} else if ( dt < 0 ) {
				pass.push( 'You would earn ' + w( dt ) + ' per second right away ' + nowT );
			}
			var near = function ( x ) {
				return Math.abs( x ) < 0.1;
			};
			if ( dm > 0 ) {
				take.push( ( near( dm ) ? 'Fully upgraded, what you get earns a little more than what you give ever can' : 'Fully upgraded, what you get reaches ' + fmt( sum( get, maxed ) ) + '/s, ' + w( dm ) ) + '.' );
			} else if ( dm < 0 ) {
				pass.push( ( near( dm ) ? 'Fully upgraded, what you give earns a little more than what you get ever can' : 'Fully upgraded, what you give reaches ' + fmt( sum( give, maxed ) ) + '/s, and what you get earns ' + w( dm ) ) + '.' );
			}
			var lv = sum( get, function ( c ) {
				return D.maxLevel - c.level;
			} ), ev = sum( get, function ( c ) {
				return D.maxEvolution - c.evo;
			} );
			if ( lv || ev ) {
				pass.push( 'Reaching that ceiling takes upgrades: ' + [ ev ? ev + ( ev === 1 ? ' evolution' : ' evolutions' ) : '', lv ? lv + ( lv === 1 ? ' level' : ' levels' ) : '' ].filter( Boolean ).join( ' and ' ) + ' across what you get.' );
			} else {
				take.push( 'Everything you get is already fully upgraded, so it earns its best straight away.' );
			}
			var bestGet = Math.max.apply( null, get.map( inc ) ), bestGive = Math.max.apply( null, give.map( inc ) );
			var bg = get.filter( function ( c ) {
				return inc( c ) === bestGet;
			} )[ 0 ];
			if ( bestGet > bestGive ) {
				take.push( letterOf( bg ) + ' earns more than any one brainrot you give (' + fmt( bestGet ) + '/s against ' + fmt( bestGive ) + '/s).' );
			} else if ( give.length > get.length ) {
				pass.push( 'You give ' + give.length + ' brainrots for ' + get.length + ', and nothing you get earns more than your best one given.' );
			}
			if ( get.length > give.length ) {
				pass.push( 'Takes ' + ( get.length - give.length ) + ' more base ' + ( get.length - give.length === 1 ? 'slot' : 'slots' ) + ': you get ' + get.length + ' for ' + give.length + '.' );
			} else if ( get.length < give.length ) {
				take.push( 'Frees ' + ( give.length - get.length ) + ' base ' + ( give.length - get.length === 1 ? 'slot' : 'slots' ) + ': you get ' + get.length + ' for ' + give.length + '.' );
			}
		}

		var h = '<div class="b-page-inner" style="display: flex; flex-direction: column; gap: 16px">';
		h += '<div class="b-cols">';

		/* top: squares + comparison or verdict */
		h += '<div class="b-area-top">' + squaresHtml( act, { give: give.length ? fmt( sum( give, inc ) ) + '/s' : '', get: get.length ? fmt( sum( get, inc ) ) + '/s' : '' } );
		if ( !st.tradeOn ) {
			h += '<p class="b-box" style="color: ' + cmpColor + '">' + esc( cmpText ) + '</p>';
		} else {
			var names = function ( list ) {
				return list.length ? list.map( letterOf ).join( ', ' ) : 'nothing yet';
			};
			h += '<section class="b-section"><h2>Is this trade fair?</h2>' +
				'<div class="b-side-line"><b style="color: var(--b-orange)">I give:</b> ' + names( give ) + '<br><span style="color: var(--b-soft)">' + fmt( sum( give, inc ) ) + '/s today · ' + fmt( sum( give, maxed ) ) + '/s maxed</span></div>' +
				'<div class="b-side-line"><b style="color: var(--b-blue)">I get:</b> ' + names( get ) + '<br><span style="color: var(--b-soft)">' + fmt( sum( get, inc ) ) + '/s today · ' + fmt( sum( get, maxed ) ) + '/s maxed</span></div>' +
				'<div class="b-verdict">' + verdictLines.map( function ( l ) {
					return '<div style="color: ' + l.color + '">' + esc( l.text ) + '</div>';
				} ).join( '' ) + '</div>';
			if ( take.length + pass.length ) {
				h += '<div class="b-folds">' + fold( 'why', 'Why? ' + take.length + ' to take · ' + pass.length + ' to pass',
					'<div class="b-reasons" style="display: flex; flex-direction: column; gap: 10px">' +
					( take.length ? '<div><b style="color: var(--b-blue)">Reasons to take it</b><ul>' + take.map( function ( t ) {
						return '<li>' + esc( t ) + '</li>';
					} ).join( '' ) + '</ul></div>' : '' ) +
					( pass.length ? '<div><b style="color: var(--b-orange)">Reasons to pass</b><ul>' + pass.map( function ( t ) {
						return '<li>' + esc( t ) + '</li>';
					} ).join( '' ) + '</ul></div>' : '' ) +
					'<p style="margin: 0; color: var(--b-faint)">The verdict counts income only. What these could pass on in the Fuse or Mutation Machine isn\'t priced in.</p></div>' ) + '</div>';
			}
			h += '</section>';
		}
		h += '</div>';

		/* card: the selected brainrot */
		h += '<div class="b-area-card">' + cardHtml( act ) + '</div>';

		/* rest: ranking + folds */
		h += '<div class="b-area-rest">' + rankingHtml( act, ready ) + '</div>';
		// the rarity chart: along the bottom, full width (it needs the room)
		h += '<div class="b-area-foot"><div class="b-folds">' + fold( 'rarity', 'Every brainrot by rarity', '<div class="b-strip" id="b-strip-slot">' + ( stripNode ? '' : 'Loading…' ) + '</div>' ) + '</div></div>';
		h += '</div></div>';

		// keep focus and caret through the redraw
		var ae = document.activeElement, focusId = ae && ae.id && app.contains( ae ) ? ae.id : null, sel = null;
		if ( focusId ) {
			try {
				sel = [ ae.selectionStart, ae.selectionEnd ];
			} catch ( e ) {}
		}
		var keepY = window.scrollY;
		app.innerHTML = h;
		if ( focusId ) {
			var el = document.getElementById( focusId );
			if ( el ) {
				restoring = true;
				el.focus( { preventScroll: true } );
				restoring = false;
				if ( sel && sel[ 0 ] != null ) {
					try {
						el.setSelectionRange( sel[ 0 ], sel[ 1 ] );
					} catch ( e ) {}
				}
			}
		}
		placeStrip( act );
		// a tap shouldn't move the page: put the scroll back if the redraw shifted it
		if ( Math.abs( window.scrollY - keepY ) > 1 ) {
			window.scrollTo( 0, keepY );
		}
		// the Trade mode button, on the page title's line
		var slot = document.getElementById( 'b-trade-slot' );
		if ( slot ) {
			// the Trading icon from the sidebar / hotbar (nav.js draws it)
			var tIcon = document.querySelector( '#tab-trade svg' );
			slot.innerHTML = '<button type="button" class="b-raise b-trade-btn" aria-pressed="' + st.tradeOn + '">' + ( tIcon ? '<span class="b-trade-ic" aria-hidden="true">' + tIcon.outerHTML + '</span>' : '' ) + '<span>' + ( st.tradeOn ? 'Trade mode: on' : 'Trade mode: off' ) + '</span></button>';
		}
	}

	function cardHtml( act ) {
		var a = act || blank( 0 );
		var named = !!( act && act.name );
		var b = named ? BR[ act.name ] : null;
		var h = '<article class="b-card" id="b-card">';
		if ( st.tradeOn && act ) {
			h += '<div class="b-seg" role="group" aria-label="This brainrot in the trade">' +
				[ [ 'give', 'I give' ], [ '', 'Not in it' ], [ 'get', 'I get' ] ].map( function ( s ) {
					return '<button type="button" data-act="side" data-side="' + s[ 0 ] + '" aria-pressed="' + ( act.side === s[ 0 ] ) + '">' + s[ 1 ] + '</button>';
				} ).join( '' ) + '</div>';
		}
		h += '<div class="b-name-row"><div class="b-name"><div class="b-name-title">' + ( act ? letterOf( act ) + ' · ' : '' ) + esc( named ? act.name : 'Choose a brainrot' ) + '</div>' +
			( named ? '<div class="b-rarity" style="color: ' + esc( D.rarityColors[ b[ 1 ] ] || 'var(--b-soft)' ) + '">' + esc( b[ 1 ] ) + '</div>' : '' ) + '</div>' +
			( act ? '<button type="button" class="b-trash" data-act="remove" aria-label="Remove ' + letterOf( act ) + '" title="Remove"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path></svg></button>' : '' ) + '</div>';

		h += '<div class="b-controls">';
		h += picker( 'br', 'Brainrot', 'Choose a brainrot', named ? act.name : '', '', '', BRS.map( function ( r ) {
			return { key: r[ 0 ], name: r[ 0 ], meta: r[ 1 ], metaColor: D.rarityColors[ r[ 1 ] ] || 'var(--b-muted)', right: fmt( r[ 2 ] ) + '/s', pic: spritePic( r[ 0 ], 30 ), hay: ( r[ 0 ] + ' ' + r[ 1 ] ).toLowerCase() };
		} ), function ( key ) {
			edit( function ( c ) {
				c.name = key;
				return c;
			}, { pickOpen: '', pickQ: '', pickAll: false } );
		} );
		h += picker( 'mut', 'Mutation', 'Type a mutation', MUTS[ a.mut ][ 0 ], icon( D.mutationIcons[ MUTS[ a.mut ][ 0 ] ] ), D.mutationColors[ MUTS[ a.mut ][ 0 ] ] || '#8a8a90', MUTS.map( function ( m, i ) {
			return { key: String( i ), name: m[ 0 ], mult: m[ 1 ], right: '×' + m[ 1 ], icon: icon( D.mutationIcons[ m[ 0 ] ] ), color: D.mutationColors[ m[ 0 ] ] || '#8a8a90', hay: m[ 0 ].toLowerCase() };
		} ).sort( function ( x, y ) {
			return y.mult - x.mult || ( x.name < y.name ? -1 : 1 ); // best first
		} ), function ( key ) {
			edit( function ( c ) {
				c.mut = Number( key );
				return c;
			}, { pickOpen: '', pickQ: '', pickAll: false } );
		} );
		h += evoButton( 'evo', a.evo, 0 );
		h += levelControl( 'lv', st.levelDraft !== null ? st.levelDraft : a.level, 1, 'Level, 1 to ' + D.maxLevel );
		h += evoList( 'evo', a.evo, 0 );
		h += '</div>';

		// traits, strongest first
		h += '<fieldset class="b-traits-set"><legend><span class="b-label">Traits · pick up to ' + ( D.maxTraits || 3 ) + '</span><span style="font-size: 13px; font-weight: 700; color: ' + ( a.traits.length >= ( D.maxTraits || 3 ) ? '#f2c230' : 'var(--b-soft)' ) + '">' + a.traits.length + '/' + ( D.maxTraits || 3 ) + '</span></legend><div class="b-trait-grid">' +
			TRAITS_BEST.map( function ( t ) {
				var on = a.traits.indexOf( t[ 0 ] ) >= 0, locked = !on && a.traits.length >= ( D.maxTraits || 3 );
				return '<button type="button" class="b-trait" data-act="trait" data-name="' + esc( t[ 0 ] ) + '" aria-pressed="' + on + '" aria-disabled="' + locked + '" aria-label="' + esc( t[ 0 ] + ' trait, times ' + t[ 1 ] + ( on ? ', picked' : '' ) + ( locked ? ', unpick one first' : '' ) ) + '" title="' + esc( t[ 0 ] ) + '">' +
					img( icon( D.traitIcons[ t[ 0 ] ] ), '' ) + '<span class="b-trait-name">' + esc( t[ 0 ] ) + '</span><span class="b-trait-x">×' + t[ 1 ] + '</span></button>';
			} ).join( '' ) + '</div></fieldset>';

		h += '<div class="b-fig"><div class="b-label">Income</div><div class="b-money-big">' + ( named ? fmt( inc( a ) ) + '/s' : '—' ) + '</div></div>' +
			'<div class="b-two"><div class="b-fig"><div class="b-label">When maxed</div><div class="b-money">' + ( named ? fmt( maxed( a ) ) + '/s' : '—' ) + '</div></div>' +
			'<div class="b-fig"><div class="b-label">Sell price</div><div class="b-money">' + ( named ? fmt( inc( a ) * ( D.valueMult || 20 ) ) : '—' ) + '</div></div></div>';

		h += '<div class="b-folds">' + fold( 'plan', 'Upgrades and planning', planHtml( act ) ) + sameFold( act ) + fold( 'how', 'How it\'s worked out', '<span class="b-num">' + esc( formula( a ) ) + '</span>' ) + '</div>';
		return h + '</article>';
	}

	function formula( a ) {
		var parts = ( a.mut ? [ MUTS[ a.mut ][ 0 ] + ' ' + MUTS[ a.mut ][ 1 ] ] : [] ).concat( byBest( a.traits ).map( function ( n ) {
			return n + ' ' + TM[ n ][ 1 ];
		} ) );
		var from = D.highGrowthFrom || D.maxLevel + 1;
		var g = a.level < from ? D.growth + '^' + ( a.level - 1 ) : D.growth + '^' + ( from - 2 ) + ' × ' + D.highGrowth + '^' + ( a.level - from + 1 );
		return ( parts.length ? '(' + parts.join( ' + ' ) + ')' : '1' ) + ( a.evo ? ' × Evo ' + a.evo + ' ' + Math.round( evoF( a.evo ) * 100 ) / 100 : '' ) +
			' = ×' + Math.round( total( a ) * evoF( a.evo ) * 100 ) / 100 + ' × ' + g + ' (level ' + a.level + ')';
	}

	function planHtml( act ) {
		if ( !act || !act.name ) {
			return '<p style="margin: 0">Choose a brainrot to see its upgrade costs.</p>';
		}
		var strength = base( act ) * total( act ), E = act.evo, Lv = act.level, ME = D.maxEvolution, ML = D.maxLevel;
		var rows = [];
		var done = Lv >= ML && E >= ME;
		if ( done ) {
			rows.push( [ 'Earns at unevolved, level 1', fmt( base( act ) * total( act ) ) + '/s', '' ] );
		} else {
			var toMax = climb( strength, E, Lv, ML ), full = toMax;
			for ( var e = E + 1; e <= ME; e++ ) {
				full += climb( strength, e, 1, ML );
			}
			if ( Lv < ML ) {
				rows.push( [ 'Cost to level ' + ML + ( E ? ' (Evo ' + E + ')' : '' ), fmt( toMax ), '' ] );
			} else {
				rows.push( [ 'Cost to Evo ' + ( E + 1 ) + ', level ' + ML, fmt( climb( strength, E + 1, 1, ML ) ), 'Evolving is free, but it starts again at level 1.' ] );
			}
			if ( !( Lv >= ML && E + 1 >= ME ) ) {
				rows.push( [ 'Cost to max (Evo ' + ME + ', Lv ' + ML + ')', fmt( full ), '' ] );
			}
			if ( Lv >= ML ) {
				var now = inc( act ), nb = function ( L ) {
					return base( act ) * total( act ) * evoF( E + 1 ) * growth( L );
				};
				var L = 1, cost = 0;
				while ( L < ML && nb( L ) < now * ( 1 - 1e-9 ) ) {
					cost += strength * evoPrice( E + 1 ) * priceCurve( L );
					L++;
				}
				rows.push( [ 'Evo ' + ( E + 1 ) + ' earns this much again at level ' + L, fmt( cost ) + ' to get there', 'Evolving drops it to level 1 (' + fmt( nb( 1 ) ) + '/s). Evolve once you have this much and buy the levels straight away.' ] );
			}
		}
		var h = '<div class="b-plan">' + rows.map( function ( r ) {
			return '<div class="b-plan-row"><span>' + esc( r[ 0 ] ) + '</span><span class="b-plan-val">' + esc( r[ 1 ] ) + '</span>' + ( r[ 2 ] ? '<span class="b-plan-note">' + esc( r[ 2 ] ) + '</span>' : '' ) + '</div>';
		} ).join( '' );

		// cost to reach a target: evolution from the current one up, level from the current one
		if ( !done ) {
			var tE = Math.max( E, st.tgtE !== null ? st.tgtE : E ), tMinL = tE === E ? Lv : 1;
			var tL = Math.max( tMinL, st.tgtL !== null ? st.tgtL : Lv );
			var res, resColor = 'var(--b-good)';
			if ( tE === E && tL === Lv ) {
				res = 'Already there';
				resColor = 'var(--b-muted)';
			} else if ( tE === E ) {
				res = fmt( climb( strength, E, Lv, tL ) );
			} else {
				var c2 = climb( strength, E, Lv, ML );
				for ( var e2 = E + 1; e2 < tE; e2++ ) {
					c2 += climb( strength, e2, 1, ML );
				}
				res = fmt( c2 + climb( strength, tE, 1, tL ) );
			}
			st._tgt = { E: E, tE: tE, tL: tL, tMinL: tMinL };
			h += '<div class="b-plan-sub"><b>Cost to reach</b><div class="b-controls">' + evoButton( 'tevo', tE, E ) +
				levelControl( 'tl', st.tgtDraft !== null ? st.tgtDraft : tL, tMinL, 'Target level, ' + tMinL + ' to ' + ML ) + evoList( 'tevo', tE, E ) + '</div>' +
				'<span class="b-plan-val" style="color: ' + resColor + '">' + esc( res ) + '</span></div>';
		}

		// what the cash typed in buys
		var cashRes, cashColor = 'var(--b-muted)';
		var typedUnit = /[a-z]\s*$/i.test( st.cash || '' );
		var m = /^\s*\$?\s*([0-9]+(?:\.[0-9]+)?)\s*([a-z]*)\s*$/i.exec( st.cash || '' );
		var cash = null;
		if ( m ) {
			var u = null;
			UNITS.forEach( function ( x ) {
				if ( x[ 0 ].toLowerCase() === m[ 2 ].toLowerCase() ) {
					u = x[ 2 ];
				}
			} );
			cash = u === null ? null : Number( m[ 1 ] ) * ( typedUnit ? u : UNITS[ st.cashUnit ][ 2 ] );
		}
		if ( !String( st.cash ).trim() ) {
			cashRes = 'Type an amount and pick its unit, like 2.5 and Qa.';
		} else if ( cash === null ) {
			cashRes = 'That amount isn\'t clear. Type a number and pick its unit.';
			cashColor = 'var(--b-orange)';
		} else if ( Lv >= ML ) {
			cashRes = 'Already at level ' + ML + '. Evolving next is free; see the cost to the next evolution above.';
		} else {
			var left = cash, L2 = Lv, spent = 0, pr;
			while ( L2 < ML ) {
				pr = strength * evoPrice( E ) * priceCurve( L2 );
				if ( pr > left ) {
					break;
				}
				left -= pr;
				spent += pr;
				L2++;
			}
			cashColor = 'var(--b-soft)';
			cashRes = L2 === Lv ? 'Not enough for the next level yet: it costs ' + fmt( strength * evoPrice( E ) * priceCurve( Lv ) ) + '.' :
				'Takes ' + letterOf( act ) + ' from level ' + Lv + ' to ' + L2 + ' for ' + fmt( spent ) + ', earning ' + fmt( base( act ) * total( act ) * evoF( E ) * growth( L2 ) ) + '/s, with ' + fmt( left ) + ' left.' +
				( L2 < ML ? ' The next level costs ' + fmt( strength * evoPrice( E ) * priceCurve( L2 ) ) + '.' : '' );
		}
		var uOpen = st.pickOpen === 'unit';
		h += '<div class="b-plan-sub"><label for="b-cash">What can my cash do?</label><div class="b-cash-row">' +
			'<input id="b-cash" type="text" inputmode="decimal" autocomplete="off" placeholder="Amount, e.g. 2.5" value="' + esc( st.cash ) + '" data-input="cash">' +
			'<button type="button" class="b-raise b-unit-btn" data-act="pick-toggle" data-kind="unit" aria-haspopup="listbox" aria-expanded="' + uOpen + '" aria-label="Money unit: ' + esc( UNITS[ st.cashUnit ][ 0 ] ? UNITS[ st.cashUnit ][ 0 ] + ', ' + UNITS[ st.cashUnit ][ 1 ] : 'none' ) + '"><span>' + esc( UNITS[ st.cashUnit ][ 0 ] || '—' ) + '</span>' + chevron( uOpen ) + '</button></div>' +
			( uOpen ? '<div class="b-grid-list" role="listbox" aria-label="Money units">' + UNITS.map( function ( x, i ) {
				return '<button type="button" role="option" class="b-tile" aria-selected="' + ( i === st.cashUnit ) + '" data-act="unit" data-i="' + i + '"><b>' + esc( x[ 0 ] || '—' ) + '</b><small>' + esc( x[ 1 ] ) + '</small></button>';
			} ).join( '' ) + '</div>' : '' ) +
			'<span style="color: ' + cashColor + '">' + esc( cashRes ) + '</span></div>';
		return h + '</div>';
	}

	function rankingHtml( act, ready ) {
		var mode = st.rankMode;
		var val = mode === 'base' ? function ( c ) {
			return base( c ) * total( c );
		} : mode === 'max' ? maxed : inc;
		var list = ready.slice().sort( function ( a, b ) {
			return val( b ) - val( a );
		} );
		var top = Math.max.apply( null, [ 1 ].concat( list.map( val ) ) );
		var note = mode === 'base' ? 'Unevolved at level 1' : mode === 'max' ? 'Fully upgraded: Evo ' + D.maxEvolution + ', level ' + D.maxLevel : 'At each card\'s current level and evolution';
		var h = '<section class="b-section"><h2>All cards, best first</h2>' +
			'<div class="b-tabs" role="tablist" aria-label="Compare at">' + [ [ 'now', 'Now' ], [ 'base', 'Base' ], [ 'max', 'Max' ] ].map( function ( t ) {
				return '<button type="button" role="tab" data-act="rank" data-mode="' + t[ 0 ] + '" aria-selected="' + ( mode === t[ 0 ] ) + '">' + t[ 1 ] + '</button>';
			} ).join( '' ) + '</div><span class="b-rank-note">' + note + '</span>';
		if ( !list.length ) {
			h += '<p style="margin: 0; color: var(--b-muted); font-size: 14px">Choose a brainrot to start the ranking.</p>';
		}
		list.forEach( function ( c, i ) {
			var d = val( c ) / val( list[ 0 ] ) - 1, isAct = act && c.id === act.id;
			var mi = c.mut ? icon( D.mutationIcons[ MUTS[ c.mut ][ 0 ] ] ) : '';
			var mutBit = mi ? '<img src="' + esc( mi ) + '" alt="' + esc( MUTS[ c.mut ][ 0 ] + ' mutation' ) + '" title="' + esc( MUTS[ c.mut ][ 0 ] ) + '" referrerpolicy="no-referrer">' :
				'<span class="b-sw" role="img" aria-label="' + esc( MUTS[ c.mut ][ 0 ] + ' mutation' ) + '" title="' + esc( MUTS[ c.mut ][ 0 ] ) + '" style="background: ' + esc( paint( D.mutationColors[ MUTS[ c.mut ][ 0 ] ] || '#8a8a90' ) ) + '"></span>';
			h += '<div class="b-bar"><div class="b-bar-head"><span class="b-bar-label"><span>' + letterOf( c ) + '</span>' + mutBit + '<span class="b-bar-name">' + esc( c.name ) + '</span>' +
				( c.traits.length ? '<span class="b-bar-div" aria-hidden="true"></span>' + byBest( c.traits ).map( function ( n ) {
					return '<img class="b-bar-tr" src="' + esc( icon( D.traitIcons[ n ] ) ) + '" alt="' + esc( n + ' trait' ) + '" title="' + esc( n ) + '" referrerpolicy="no-referrer">';
				} ).join( '' ) : '' ) + '</span>' +
				'<span style="white-space: nowrap; color: ' + ( i === 0 ? 'var(--b-good)' : 'var(--b-soft)' ) + '">' + fmt( val( c ) ) + '/s' + ( i === 0 ? ' · best' : d <= -0.99 ? ' · <1% of best' : ' −' + pStr( -d * 100 ) + '%' ) + '</span></div>' +
				'<div class="b-bar-track"><div class="b-bar-fill' + ( isAct ? ' b-act' : '' ) + '" style="width: ' + Math.max( 2, val( c ) / top * 100 ) + '%"></div></div></div>';
		} );
		return h + '</section>';
	}

	// "Who earns the same": the classic Value page's chart and list (calc.js renderSame),
	// drawn with its class names so calc.css styles it the same way
	function sameFold( act ) {
		if ( !act || !act.name ) {
			return fold( 'same', 'Who earns the same', '<p style="margin: 0">Choose a brainrot to see who earns the same.</p>' );
		}
		var mine = Math.round( total( act ) * 100 );
		var shown = st.samePick !== null && ties.by[ st.samePick ] ? st.samePick : mine, list = ties.by[ shown ];
		var rateOf = function ( k ) {
			return base( act ) * evoF( act.evo ) * growth( act.level ) * k / 100;
		};
		var rateText = function ( k ) {
			return fmt( rateOf( k ) ) + '/s';
		};
		var versions = function ( n ) {
			return n.toLocaleString( 'en-US' ) + ( n === 1 ? ' version' : ' versions' );
		};
		var x2 = function ( k ) {
			return '×' + ( k / 100 ).toFixed( 2 );
		};
		var mineKey = act.traits.map( function ( n ) {
			return TRAIT_I[ n ];
		} ).sort( function ( a, b ) {
			return a - b;
		} ).join();
		var n = ties.by[ mine ].length;
		var h = '<div class="ffb-same b-same">';
		h += '<p class="ffb-same-sum">' + esc( MUTS[ act.mut ][ 0 ] + ( act.traits.length ? ' + ' + act.traits.join( ', ' ) : '' ) + ' ' + act.name + ', ' + ( act.evo ? 'Evo ' + act.evo + ', ' : '' ) + 'level ' + act.level + ': ' ) +
			'<b>' + x2( mine ) + ' · ' + esc( rateText( mine ) ) + '</b>' +
			( n > 1 ? '. ' + ( n - 1 ).toLocaleString( 'en-US' ) + ' other ' + ( n === 2 ? 'version earns' : 'versions earn' ) + ' exactly the same.' : '. No other version earns exactly this.' ) + '</p>';
		h += '<p class="ffb-same-note">Every brainrot has the same ' + ties.all.toLocaleString( 'en-US' ) + ' mutation and trait versions. Each bar is one income; its height is how many versions earn it. The gold bar is the brainrot above, and the $/s under the bars are for it at its level and evolution.</p>';
		h += '<div class="ffb-same-legend" aria-hidden="true">' + [ [ 't0', 'no traits' ], [ 't1', '1 trait' ], [ 't2', '2 traits' ], [ 't3', '3 traits' ], [ 'mine', 'this one' ] ].map( function ( x ) {
			return '<span><i class="ffb-same-key ffb-same-key-' + x[ 0 ] + '"></i>' + x[ 1 ] + '</span>';
		} ).join( '' ) + '</div>';

		// the chart: one bar per income, stacked by how many traits
		var W = 760, H = 290, L = 40, R = 10, T = 10, B = 44;
		var lo = ties.vals[ 0 ], hi = ties.vals[ ties.vals.length - 1 ];
		var pw = W - L - R, ph = H - T - B, step = pw / ( ( hi - lo ) / 25 + 1 ), bw = Math.max( 2, step - 1.5 );
		var xOf = function ( k ) {
			return L + ( k - lo ) / 25 * step;
		};
		var yOf = function ( c ) {
			return T + ph - c / ties.max * ph;
		};
		var r1 = function ( v ) {
			return Math.round( v * 100 ) / 100;
		};
		var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="How many mutation and trait versions earn each multiplier"><g class="ffb-same-axis">';
		[ 0, 100, 200, 300 ].forEach( function ( c ) {
			if ( c <= ties.max ) {
				svg += '<line x1="' + L + '" x2="' + ( W - R ) + '" y1="' + r1( yOf( c ) ) + '" y2="' + r1( yOf( c ) ) + '"></line><text x="' + ( L - 6 ) + '" y="' + r1( yOf( c ) + 4 ) + '" text-anchor="end">' + c + '</text>';
			}
		} );
		[ 1, 4, 7, 10, 13, 16, 19, 22 ].forEach( function ( v ) {
			if ( v * 100 <= hi ) {
				var x = r1( xOf( v * 100 ) + bw / 2 );
				svg += '<text x="' + x + '" y="' + ( T + ph + 16 ) + '" text-anchor="middle">×' + v + '</text><text x="' + x + '" y="' + ( T + ph + 31 ) + '" text-anchor="middle">' + esc( fmt( rateOf( v * 100 ) ) ) + '</text>';
			}
		} );
		svg += '</g>';
		ties.vals.forEach( function ( k ) {
			var vs = ties.by[ k ], counts = [ 0, 0, 0, 0 ], y = T + ph;
			vs.forEach( function ( c ) {
				counts[ Math.min( 3, c.t.length ) ]++;
			} );
			svg += '<g class="ffb-same-bar" data-act="same-bar" data-k="' + k + '" tabindex="0" role="button" aria-label="' + x2( k ) + ', ' + versions( vs.length ) + '">';
			counts.forEach( function ( c, t ) {
				if ( c ) {
					var hh = c / ties.max * ph;
					y -= hh;
					svg += '<rect x="' + r1( xOf( k ) ) + '" y="' + r1( y ) + '" width="' + r1( bw ) + '" height="' + r1( hh ) + '" class="' + ( k === mine ? 'ffb-same-mine' : 'ffb-same-t' + t + ( k !== shown && st.samePick !== null ? ' ffb-same-dim' : '' ) ) + '"></rect>';
				}
			} );
			if ( k === shown && k !== mine ) {
				svg += '<rect x="' + r1( xOf( k ) - 1 ) + '" y="' + r1( yOf( vs.length ) - 1 ) + '" width="' + r1( bw + 2 ) + '" height="' + r1( vs.length / ties.max * ph + 2 ) + '" class="ffb-same-ring"></rect>';
			}
			svg += '<rect x="' + r1( xOf( k ) ) + '" y="' + T + '" width="' + r1( Math.max( bw, step ) ) + '" height="' + ph + '" class="ffb-same-hit"></rect></g>';
		} );
		svg += '<line x1="' + L + '" x2="' + ( W - R ) + '" y1="' + ( T + ph ) + '" y2="' + ( T + ph ) + '" class="ffb-same-base"></line></svg>';
		h += '<div class="ffb-same-chart">' + svg + '</div>';
		h += '<p class="ffb-same-tip" aria-live="polite">' + sameTipHtml( shown, mine, act ) + '</p>';

		// the versions at the shown income, grouped by mutation (best first)
		h += '<h3 class="ffb-same-h">' + ( st.samePick !== null && shown !== mine ? 'Every version at ' + x2( shown ) + ' (' + esc( rateText( shown ) ) + '): ' + list.length.toLocaleString( 'en-US' ) : 'Earns the same as this one: ' + versions( list.length ) ) + '</h3>';
		var groups = {}, order = [];
		list.forEach( function ( c ) {
			if ( !groups[ c.m ] ) {
				groups[ c.m ] = [];
				order.push( c.m );
			}
			groups[ c.m ].push( c );
		} );
		order.sort( function ( a, b ) {
			return MUTS[ b ][ 1 ] - MUTS[ a ][ 1 ] || b - a;
		} );
		h += '<div class="ffb-same-ties">' + ( st.sameAll ? order : order.slice( 0, 5 ) ).map( function ( mi ) {
			var mn = MUTS[ mi ][ 0 ], mic = mi ? icon( D.mutationIcons[ mn ] ) : '';
			return '<div class="ffb-same-row"><div class="ffb-same-mut">' +
				( mi ? ( mic ? '<img class="ffb-icon b-same-mic" src="' + esc( mic ) + '" alt="" referrerpolicy="no-referrer">' : '<span class="b-same-sw" style="background: ' + esc( paint( D.mutationColors[ mn ] ) ) + '"></span>' ) : '' ) +
				'<span>' + esc( mn ) + '</span></div><div class="ffb-same-sets">' + groups[ mi ].map( function ( c ) {
					var names = c.t.map( function ( i ) {
						return TRAITS[ i ][ 0 ];
					} );
					var yours = c.m === act.mut && c.t.join() === mineKey;
					return '<span class="ffb-same-set' + ( c.t.length ? '' : ' ffb-same-none' ) + ( yours ? ' ffb-same-yours' : '' ) + '" title="' + esc( names.length ? names.join( ', ' ) : 'no traits' ) + '">' +
						( c.t.length ? names.map( function ( nm ) {
							var u = icon( D.traitIcons[ nm ] );
							return u ? '<img class="ffb-icon" src="' + esc( u ) + '" alt="' + esc( nm ) + '" referrerpolicy="no-referrer" loading="lazy">' : '<span class="ffb-same-tname">' + esc( nm ) + '</span>';
						} ).join( '' ) : 'no traits' ) + '</span>';
				} ).join( '' ) + '</div></div>';
		} ).join( '' ) +
			( order.length > 5 ? '<button type="button" class="ffb-same-link" data-act="same-all">' + ( st.sameAll ? 'Show fewer' : 'Show all ' + order.length + ' mutations' ) + '</button>' : '' ) + '</div>';
		if ( st.samePick !== null && shown !== mine ) {
			h += '<div class="ffb-same-links"><button type="button" class="ffb-same-link" data-act="same-back">Back to this brainrot</button></div>';
		}
		return fold( 'same', 'Who earns the same', h + '</div>' );
	}
	function sameTipHtml( k, mine, act ) {
		var vs = ties.by[ k ] || [];
		return '<strong>×' + ( k / 100 ).toFixed( 2 ) + ' · ' + esc( fmt( base( act ) * evoF( act.evo ) * growth( act.level ) * k / 100 ) ) + '/s</strong> · ' +
			vs.length.toLocaleString( 'en-US' ) + ( vs.length === 1 ? ' version' : ' versions' ) + ( k === mine ? ' (this one)' : '' ) + '. Tap a bar to list them.';
	}

	/* ---------- the wiki's rarity chart ---------- */
	function getHtml( text ) {
		return fetch( WIKI + '/api.php?action=parse&format=json&formatversion=2&origin=*&prop=text&disablelimitreport=1&contentmodel=wikitext&text=' + encodeURIComponent( text ) ).then( function ( r ) {
			if ( !r.ok ) {
				throw new Error( 'HTTP ' + r.status );
			}
			return r.json();
		} ).then( function ( res ) {
			return res.parse.text;
		} );
	}
	function loadStrip() {
		if ( stripNode || stripLoading ) {
			return;
		}
		stripLoading = true;
		getHtml( '{{#invoke:Brainrot|rarityStrip}}' ).then( function ( html ) {
			var tpl = document.createElement( 'template' );
			tpl.innerHTML = html;
			Array.prototype.forEach.call( tpl.content.querySelectorAll( 'img' ), function ( im ) {
				im.referrerPolicy = 'no-referrer';
				im.setAttribute( 'referrerpolicy', 'no-referrer' );
				var src = ( im.getAttribute( 'src' ) || '' ).split( '/revision/' )[ 0 ];
				if ( /^https:\/\/static\.wikia\.nocookie\.net\//.test( src ) ) {
					im.removeAttribute( 'srcset' );
					im.setAttribute( 'src', src + '/revision/latest/scale-to-width-down/96?nr=4' );
				}
			} );
			stripNode = document.createElement( 'div' );
			stripNode.innerHTML = '<p class="b-strip-note"></p>';
			stripNode.appendChild( tpl.content );
			stripLoading = false;
			placeStrip( active() );
		} ).catch( function () {
			stripLoading = false;
			var slot = document.getElementById( 'b-strip-slot' );
			if ( slot ) {
				slot.textContent = 'The chart didn\'t load. Close and open this to try again.';
			}
		} );
	}
	// the chart lives outside the redraws; it's moved into its fold after each one,
	// marked with the selected brainrot and relabelled with its setup
	function placeStrip( act ) {
		var slot = document.getElementById( 'b-strip-slot' );
		if ( !slot ) {
			return;
		}
		if ( !stripNode ) {
			if ( st.folds.rarity ) {
				loadStrip();
			}
			return;
		}
		slot.textContent = '';
		slot.appendChild( stripNode );
		var name = act && act.name;
		Array.prototype.forEach.call( stripNode.querySelectorAll( '.ffb-strip-dot' ), function ( d ) {
			d.classList.toggle( 'ffb-strip-mine', d.getAttribute( 'data-name' ) === name );
		} );
		var k = name ? total( act ) * evoF( act.evo ) * growth( act.level ) : 1;
		Array.prototype.forEach.call( stripNode.querySelectorAll( '.ffb-strip-v' ), function ( f ) {
			if ( !f.hasAttribute( 'data-orig' ) ) {
				f.setAttribute( 'data-orig', f.textContent );
			}
			var v = parseFloat( f.getAttribute( 'data-v' ) );
			f.textContent = !name || !isFinite( v ) ? f.getAttribute( 'data-orig' ) : fmt( v * k );
		} );
		Array.prototype.forEach.call( stripNode.querySelectorAll( '.ffb-strip-base' ), function ( b ) {
			b.style.display = name ? 'none' : '';
		} );
		var note = stripNode.querySelector( '.b-strip-note' );
		if ( note ) {
			note.textContent = name ? 'Each dot is one brainrot with ' + letterOf( act ) + '\'s setup (mutation, traits, evolution and level). Tap a dot to make it ' + letterOf( act ) + '.' :
				'Each dot is one brainrot at its base income. Tap a dot to choose it.';
		}
	}

	/* ---------- beta mode: Value and Trading open the beta until it's switched off ---------- */
	var MODE_KEY = 'ffb-beta-mode';
	function drawMode() {
		var el = document.getElementById( 'b-mode' );
		if ( !el ) {
			return;
		}
		// the same box as the "Try the new Value page" one on the classic pages
		el.innerHTML = '<span class="site-beta-tag">BETA</span> You\'re using the new page: Value and Trading open here. <a href="#value" data-beta-mode="off">Switch back to classic</a> any time.';
	}
	document.addEventListener( 'click', function ( e ) {
		var b = e.target.closest && e.target.closest( '[data-beta-mode]' );
		if ( !b ) {
			return;
		}
		// "Switch back to classic": beta mode off, then the classic page you were on
		e.preventDefault();
		try {
			localStorage.setItem( MODE_KEY, '0' );
		} catch ( err ) {}
		location.hash = st && st.tradeOn ? '#trade' : '#value';
	} );
	drawMode();

	/* ---------- events ---------- */
	var tradeSlot = document.getElementById( 'b-trade-slot' );
	if ( tradeSlot ) {
		tradeSlot.addEventListener( 'click', function ( e ) {
			if ( st && e.target.closest( '.b-trade-btn' ) ) {
				set( { tradeOn: !st.tradeOn, pickOpen: '' } );
			}
		} );
	}
	app.addEventListener( 'click', function ( e ) {
		var dot = e.target.closest && e.target.closest( '.ffb-strip-dot' );
		if ( dot && BR[ dot.getAttribute( 'data-name' ) ] ) {
			var nm = dot.getAttribute( 'data-name' );
			edit( function ( c ) {
				c.name = nm;
				return c;
			} );
			return;
		}
		var t = e.target.closest && e.target.closest( '[data-act]' );
		if ( !t || !app.contains( t ) ) {
			return;
		}
		if ( t.getAttribute( 'aria-disabled' ) === 'true' ) {
			return;
		}
		var a = t.getAttribute( 'data-act' ), act = active(), kind = t.getAttribute( 'data-kind' );
		var tg = st._tgt || { E: 0, tE: 0, tL: 1, tMinL: 1 };
		switch ( a ) {
			case 'trade':
				set( { tradeOn: !st.tradeOn, pickOpen: '' } );
				break;
			case 'pick-card':
				set( { activeId: Number( t.getAttribute( 'data-id' ) ), pickOpen: '', levelDraft: null, tgtE: null, tgtL: null, tgtDraft: null } );
				break;
			case 'add':
				addCard( t.getAttribute( 'data-side' ) );
				break;
			case 'remove':
				if ( act ) {
					var rest = st.cards.filter( function ( c ) {
						return c.id !== act.id;
					} );
					set( { cards: rest, activeId: rest[ 0 ] ? rest[ 0 ].id : 0, pickOpen: '' } );
				}
				break;
			case 'side':
				var sd = t.getAttribute( 'data-side' );
				edit( function ( c ) {
					c.side = sd;
					return c;
				} );
				break;
			case 'pick-toggle':
				set( { pickOpen: st.pickOpen === kind ? '' : kind, pickQ: '', pickAll: false } );
				break;
			case 'pick-all':
				set( { pickAll: true } );
				break;
			case 'pick-choose':
				if ( document.activeElement && document.activeElement.blur ) {
					document.activeElement.blur(); // don't reopen the list on redraw
				}
				if ( picker.handlers[ kind ] ) {
					picker.handlers[ kind ]( t.getAttribute( 'data-key' ) );
				}
				break;
			case 'evo-choose':
				var i = Number( t.getAttribute( 'data-i' ) );
				if ( kind === 'tevo' ) {
					set( { pickOpen: '', tgtE: i, tgtL: tg.tL } );
				} else {
					edit( function ( c ) {
						c.evo = i;
						return c;
					}, { pickOpen: '' } );
				}
				break;
			case 'lv-min':
			case 'lv-down':
			case 'lv-up':
			case 'lv-max':
				var cur = act ? act.level : 100;
				var nl = a === 'lv-min' ? 1 : a === 'lv-max' ? D.maxLevel : cur + ( a === 'lv-up' ? 1 : -1 );
				nl = Math.min( D.maxLevel, Math.max( 1, nl ) );
				edit( function ( c ) {
					c.level = nl;
					return c;
				}, { levelDraft: null } );
				break;
			case 'tl-min':
			case 'tl-down':
			case 'tl-up':
			case 'tl-max':
				var tl = a === 'tl-min' ? tg.tMinL : a === 'tl-max' ? D.maxLevel : tg.tL + ( a === 'tl-up' ? 1 : -1 );
				set( { tgtL: Math.min( D.maxLevel, Math.max( tg.tMinL, tl ) ), tgtE: tg.tE, tgtDraft: null } );
				break;
			case 'trait':
				var tn = t.getAttribute( 'data-name' );
				edit( function ( c ) {
					var on = c.traits.indexOf( tn ) >= 0;
					c.traits = on ? c.traits.filter( function ( n ) {
						return n !== tn;
					} ) : c.traits.concat( [ tn ] ).slice( 0, D.maxTraits || 3 );
					return c;
				} );
				break;
			case 'unit':
				set( { cashUnit: Number( t.getAttribute( 'data-i' ) ), pickOpen: '' } );
				break;
			case 'rank':
				set( { rankMode: t.getAttribute( 'data-mode' ) } );
				break;
			case 'same-bar':
				var sk = Number( t.getAttribute( 'data-k' ) ), sa = active();
				set( { samePick: sa && sk === Math.round( total( sa ) * 100 ) ? null : sk, sameAll: false } );
				break;
			case 'same-all':
				set( { sameAll: !st.sameAll } );
				break;
			case 'same-back':
				set( { samePick: null, sameAll: false } );
				break;
			case 'fold':
				// slide open/closed in place (no redraw, so it animates)
				var key = t.getAttribute( 'data-key' ), box = t.closest( '.b-fold' );
				st.folds[ key ] = !st.folds[ key ];
				save();
				box.classList.toggle( 'b-open', !!st.folds[ key ] );
				t.setAttribute( 'aria-expanded', String( !!st.folds[ key ] ) );
				if ( key === 'rarity' && st.folds.rarity ) {
					placeStrip( act );
				}
				break;
		}
	} );
	// "Who earns the same": pointing at a bar shows its income and count; Enter or Space picks it
	app.addEventListener( 'mouseover', function ( e ) {
		var g = e.target.closest && e.target.closest( '.ffb-same-bar' ), a = active();
		var tipEl = g && app.querySelector( '.ffb-same-tip' );
		if ( tipEl && a && a.name ) {
			tipEl.innerHTML = sameTipHtml( Number( g.getAttribute( 'data-k' ) ), Math.round( total( a ) * 100 ), a );
		}
	} );
	app.addEventListener( 'keydown', function ( e ) {
		var g = e.target.closest && e.target.closest( '.ffb-same-bar' );
		if ( g && ( e.key === 'Enter' || e.key === ' ' ) ) {
			e.preventDefault();
			g.dispatchEvent( new MouseEvent( 'click', { bubbles: true } ) );
		}
	} );
	app.addEventListener( 'focusin', function ( e ) {
		var t = e.target;
		// tapping a level box selects the number, so typing replaces it
		if ( !restoring && t.getAttribute && t.getAttribute( 'data-select-all' ) ) {
			t.setAttribute( 'data-fresh', '1' );
			setTimeout( function () {
				try {
					t.setSelectionRange( 0, t.value.length );
				} catch ( err ) {}
			}, 0 );
		}
		if ( t.getAttribute && t.getAttribute( 'data-input' ) === 'pick' ) {
			var kind = t.getAttribute( 'data-kind' );
			if ( st.pickOpen !== kind ) {
				set( { pickOpen: kind, pickQ: '', pickAll: false } );
			}
		}
	} );
	// the tap that focused a level box would otherwise drop the selection: select on release too
	[ 'mouseup', 'touchend' ].forEach( function ( type ) {
		app.addEventListener( type, function ( e ) {
			var t = e.target;
			if ( t.getAttribute && t.getAttribute( 'data-fresh' ) ) {
				t.removeAttribute( 'data-fresh' );
				e.preventDefault();
				try {
					t.setSelectionRange( 0, t.value.length );
				} catch ( err ) {}
			}
		} );
	} );
	app.addEventListener( 'input', function ( e ) {
		var t = e.target, w = t.getAttribute && t.getAttribute( 'data-input' );
		if ( !w ) {
			return;
		}
		if ( ( w === 'lv-level' || w === 'tl-level' ) && /\D/.test( t.value ) ) {
			t.value = t.value.replace( /\D/g, '' ); // digits only
		}
		var raw = t.value, n = Number( raw );
		if ( w === 'pick' ) {
			set( { pickOpen: t.getAttribute( 'data-kind' ), pickQ: raw, pickAll: false } );
		} else if ( w === 'lv-level' ) {
			if ( raw !== '' && Number.isInteger( n ) && n >= 1 && n <= D.maxLevel ) {
				edit( function ( c ) {
					c.level = n;
					return c;
				}, { levelDraft: raw } );
			} else {
				set( { levelDraft: raw } );
			}
		} else if ( w === 'tl-level' ) {
			var tg = st._tgt || { tE: 0, tMinL: 1 };
			set( raw !== '' && Number.isInteger( n ) && n >= tg.tMinL && n <= D.maxLevel ? { tgtDraft: null, tgtL: n, tgtE: tg.tE } : { tgtDraft: raw } );
		} else if ( w === 'cash' ) {
			set( { cash: raw } );
		}
	} );
	app.addEventListener( 'focusout', function ( e ) {
		var w = e.target.getAttribute && e.target.getAttribute( 'data-input' );
		if ( w === 'lv-level' && st.levelDraft !== null ) {
			setTimeout( function () {
				set( { levelDraft: null } );
			}, 0 );
		} else if ( w === 'tl-level' && st.tgtDraft !== null ) {
			setTimeout( function () {
				set( { tgtDraft: null } );
			}, 0 );
		}
	} );
	// computer: drag squares between I give / I get / Not in the trade (touch screens tap instead)
	var dragId = null;
	app.addEventListener( 'dragstart', function ( e ) {
		var sq = e.target.closest && e.target.closest( '[data-drag]' );
		if ( !sq ) {
			return;
		}
		dragId = Number( sq.getAttribute( 'data-drag' ) );
		if ( e.dataTransfer ) {
			e.dataTransfer.effectAllowed = 'move';
			e.dataTransfer.setData( 'text/plain', String( dragId ) );
		}
	} );
	function zoneOf( e ) {
		return e.target.closest && e.target.closest( '[data-zone]' );
	}
	function clearOver() {
		Array.prototype.forEach.call( app.querySelectorAll( '[data-zone]' ), function ( z ) {
			z.classList.remove( 'b-over-give', 'b-over-get', 'b-over-out' );
		} );
	}
	app.addEventListener( 'dragover', function ( e ) {
		var z = zoneOf( e );
		if ( dragId === null || !z ) {
			return;
		}
		e.preventDefault();
		clearOver();
		z.classList.add( 'b-over-' + z.getAttribute( 'data-zone' ) );
	} );
	app.addEventListener( 'drop', function ( e ) {
		var z = zoneOf( e );
		if ( dragId === null || !z ) {
			return;
		}
		e.preventDefault();
		var id = dragId, side = z.getAttribute( 'data-zone' );
		dragId = null;
		set( { activeId: id, cards: st.cards.map( function ( c ) {
			if ( c.id === id ) {
				c = Object.assign( {}, c );
				c.side = side === 'out' ? '' : side;
			}
			return c;
		} ) } );
	} );
	app.addEventListener( 'dragend', function () {
		dragId = null;
		clearOver();
	} );

	/* ---------- start ---------- */
	function start( html, offlineAt ) {
		var holder = document.createElement( 'div' );
		holder.innerHTML = html;
		var el = holder.querySelector( '.ffb-trade-data' );
		if ( !el ) {
			throw new Error( 'no calculator data' );
		}
		D = JSON.parse( el.textContent );
		BRS = D.brainrots.filter( function ( b ) {
			return b[ 2 ] != null;
		} ).sort( function ( x, y ) {
			return y[ 2 ] - x[ 2 ] || ( x[ 0 ] < y[ 0 ] ? -1 : 1 );
		} );
		BR = {};
		BRS.forEach( function ( b ) {
			BR[ b[ 0 ] ] = b;
		} );
		MUTS = D.mutations;
		TRAITS = D.traits;
		TM = {};
		TRAITS.forEach( function ( t ) {
			TM[ t[ 0 ] ] = t;
		} );
		TRAIT_I = {};
		TRAITS.forEach( function ( t, i ) {
			TRAIT_I[ t[ 0 ] ] = i;
		} );
		TRAITS_BEST = TRAITS.slice().sort( function ( a, b ) {
			return b[ 1 ] - a[ 1 ];
		} );
		ties = tieCounts();
		st = loadState();
		statusEl.hidden = !offlineAt;
		statusEl.textContent = offlineAt ? 'Offline · figures from ' + new Date( offlineAt ).toLocaleString( [], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' } ) : '';
		render();
	}
	// load the figures the first time the beta page is opened (#beta, or #beta-trade from Trade)
	var started = false;
	function boot() {
		if ( started || !/^#beta/.test( location.hash ) ) {
			if ( started && st && ( location.hash === '#beta-trade' ) !== st.tradeOn && /^#beta-(trade|value)$/.test( location.hash ) ) {
				set( { tradeOn: location.hash === '#beta-trade', pickOpen: '' } );
			}
			return;
		}
		started = true;
		getHtml( '{{#invoke:Brainrot|tradeMount}}' ).then( function ( html ) {
			start( html, 0 );
		} ).catch( function () {
			// no signal: the figures the main page saved last time
			var saved = null;
			try {
				saved = JSON.parse( localStorage.getItem( SAVED_KEY ) || 'null' );
			} catch ( e ) {}
			try {
				if ( !saved || typeof saved.html !== 'string' ) {
					throw new Error( 'none' );
				}
				start( saved.html, saved.at );
			} catch ( e ) {
				statusEl.textContent = 'Couldn\'t reach the wiki for the figures. Check your connection and reload.';
				statusEl.className = 'b-status b-bad';
			}
		} );
	}
	window.addEventListener( 'hashchange', boot );
	boot();
}() );
